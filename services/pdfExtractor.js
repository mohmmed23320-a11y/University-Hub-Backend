// Load Canvas APIs before PDF parser
const {
  DOMMatrix,
  ImageData,
  Path2D,
} = require("@napi-rs/canvas");

// Provide browser APIs required by PDF.js
if (DOMMatrix) globalThis.DOMMatrix = DOMMatrix;
if (ImageData) globalThis.ImageData = ImageData;
if (Path2D) globalThis.Path2D = Path2D;

// Load PDF parser after polyfills
const { PDFParse } = require("pdf-parse");
const { GoogleGenAI } = require("@google/genai");
const OCR_MODEL =
  process.env.GEMINI_OCR_MODEL ||
  process.env.GEMINI_MODEL ||
  "gemini-2.5-flash";

const OCR_BATCH_SIZE = 8;
const OCR_MIN_TEXT_LENGTH = 80;

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  return new GoogleGenAI({ apiKey });
};

// ==================================
// Parse Gemini OCR Response
// ==================================

const parseOCRResponse = (responseText) => {
  if (typeof responseText !== "string" || !responseText.trim()) {
    throw new Error("Gemini returned an empty OCR response");
  }

  const cleaned = responseText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "");

  const parsed = JSON.parse(cleaned);

  if (!Array.isArray(parsed)) {
    throw new Error("Invalid OCR response format");
  }

  return parsed
    .map((page) => ({
      pageNumber: Number(page.pageNumber),
      text: typeof page.text === "string" ? page.text.trim() : "",
    }))
    .filter(
      (page) =>
        Number.isInteger(page.pageNumber) &&
        page.pageNumber > 0
    );
};

// ==================================
// OCR PDF Pages with Gemini
// ==================================

const extractScannedPages = async (buffer, requestedPages) => {
  if (!requestedPages.length) {
    return [];
  }

  const client = getGeminiClient();
  const extractedPages = [];

  // Process pages in small batches to reduce response truncation.
  for (
    let start = 0;
    start < requestedPages.length;
    start += OCR_BATCH_SIZE
  ) {
    const batch = requestedPages.slice(
      start,
      start + OCR_BATCH_SIZE
    );

    const prompt = `
You are an OCR engine specialized in academic documents.

Read the attached PDF visually and extract the text from ONLY
these original PDF page numbers:

${batch.join(", ")}

Instructions:
1. Extract all readable visible text from each requested page.
2. Preserve mathematical equations, scientific symbols,
   chemical formulas, headings, tables, and paragraphs.
3. Preserve the original language.
4. Do not summarize, translate, explain, or invent text.
5. Do not include content from pages that are not requested.
6. If a requested page has no readable text, return an empty string.
7. Return valid JSON only, using this structure:

[
  {
    "pageNumber": 1,
    "text": "Extracted page text"
  }
]

Return exactly one object for every requested page.
Use numeric pageNumber values and original PDF page numbers.
`;

    const response = await client.models.generateContent({
      model: OCR_MODEL,
      contents: [
        {
          inlineData: {
            mimeType: "application/pdf",
            data: buffer.toString("base64"),
          },
        },
        prompt,
      ],
      config: {
        responseMimeType: "application/json",
      },
    });

    const batchPages = parseOCRResponse(response.text);
    const requestedSet = new Set(batch);

    const validPages = batchPages.filter((page) =>
      requestedSet.has(page.pageNumber)
    );

    extractedPages.push(...validPages);
  }

  const uniquePages = new Map();

  for (const page of extractedPages) {
    if (!uniquePages.has(page.pageNumber)) {
      uniquePages.set(page.pageNumber, page);
    }
  }

  return [...uniquePages.values()];
};

// ==================================
// Extract Text from PDF
// ==================================

const extractPdfPages = async (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("A valid PDF buffer is required");
  }

  const parser = new PDFParse({ data: buffer });

  try {
    const result = await parser.getText();

    const allPages = (result.pages || []).map((page, index) => {
      const extractedPageNumber = Number(page.num);

      return {
        pageNumber:
          Number.isInteger(extractedPageNumber) &&
          extractedPageNumber > 0
            ? extractedPageNumber
            : index + 1,
        text:
          typeof page.text === "string"
            ? page.text.trim()
            : "",
      };
    });

    if (allPages.length === 0) {
      throw new Error("The PDF contains no readable pages");
    }

    const seenPages = new Set();

    for (const page of allPages) {
      if (seenPages.has(page.pageNumber)) {
        throw new Error(
          `Duplicate PDF page number detected: ${page.pageNumber}`
        );
      }

      seenPages.add(page.pageNumber);
    }

    // Set GEMINI_OCR_ALL_PAGES=true to OCR every page,
    // including pages containing some extractable text.
    const ocrAllPages =
      process.env.GEMINI_OCR_ALL_PAGES === "true";

    const pagesToOCR = allPages
      .filter(
        (page) =>
          ocrAllPages ||
          page.text.length < OCR_MIN_TEXT_LENGTH
      )
      .map((page) => page.pageNumber);

    let ocrPages = [];

    if (pagesToOCR.length > 0) {
      console.log(
        `Gemini OCR required for ${pagesToOCR.length} PDF page(s)`
      );

      ocrPages = await extractScannedPages(
        buffer,
        pagesToOCR
      );
    }

    const ocrMap = new Map(
      ocrPages.map((page) => [page.pageNumber, page.text])
    );

    const finalPages = allPages
      .map((page) => {
        const ocrText = ocrMap.get(page.pageNumber) || "";

        // Prefer OCR for pages selected for OCR.
        // Fall back to normal extraction if OCR returns no text.
        const text = ocrText || page.text;

        return {
          pageNumber: page.pageNumber,
          text: text.trim(),
        };
      })
      .filter((page) => page.text.length > 0);

    if (finalPages.length === 0) {
      throw new Error(
        "No readable text could be extracted from this PDF, even after OCR."
      );
    }

    return finalPages;
  } finally {
    await parser.destroy();
  }
};

module.exports = {
  extractPdfPages,
};