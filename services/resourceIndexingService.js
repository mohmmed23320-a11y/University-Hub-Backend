const { GoogleGenAI } = require("@google/genai");
const ResourceChunk = require("../models/ResourceChunk");

const {
  normalizeDepartment,
  normalizeAcademicYear,
  normalizeSemester,
} = require("../utils/academicNormalization");

const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 768;

const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 150;
const EMBEDDING_BATCH_SIZE = 20;

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  return new GoogleGenAI({ apiKey });
};

// ==================================
// Text Cleaning
// ==================================

const cleanExtractedText = (text) => {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

// ==================================
// Text Chunking
// ==================================

const splitTextIntoChunks = (text) => {
  const cleanText = cleanExtractedText(text);

  if (!cleanText) return [];

  const chunks = [];
  let start = 0;

  while (start < cleanText.length) {
    let end = Math.min(start + CHUNK_SIZE, cleanText.length);

    if (end < cleanText.length) {
      // Prefer paragraph boundaries.
      const paragraphBoundary = cleanText.lastIndexOf(
        "\n\n",
        end
      );

      // Otherwise prefer a line boundary.
      const lineBoundary = cleanText.lastIndexOf("\n", end);

      // Finally fall back to a word boundary.
      const wordBoundary = cleanText.lastIndexOf(" ", end);

      if (paragraphBoundary > start + CHUNK_SIZE * 0.5) {
        end = paragraphBoundary;
      } else if (lineBoundary > start + CHUNK_SIZE * 0.5) {
        end = lineBoundary;
      } else if (wordBoundary > start) {
        end = wordBoundary;
      }
    }

    const chunk = cleanText.slice(start, end).trim();

    if (chunk) {
      chunks.push(chunk);
    }

    if (end >= cleanText.length) {
      break;
    }

    // Keep overlap to preserve context between adjacent chunks.
    let nextStart = Math.max(
      end - CHUNK_OVERLAP,
      start + 1
    );

    // Avoid starting in the middle of a word when possible.
    const nextBoundary = cleanText.indexOf(" ", nextStart);

    if (
      nextBoundary !== -1 &&
      nextBoundary < end
    ) {
      nextStart = nextBoundary + 1;
    }

    start = nextStart;
  }

  return chunks;
};

// ==================================
// Embeddings
// ==================================

const normalizeEmbedding = (values) => {
  if (
    !Array.isArray(values) ||
    values.length !== EMBEDDING_DIMENSIONS ||
    !values.every(
      (value) =>
        typeof value === "number" &&
        Number.isFinite(value)
    )
  ) {
    throw new Error(
      "Invalid Gemini embedding dimensions or values"
    );
  }

  const magnitude = Math.sqrt(
    values.reduce(
      (sum, value) => sum + value * value,
      0
    )
  );

  if (!Number.isFinite(magnitude) || magnitude === 0) {
    throw new Error("Gemini returned an invalid embedding");
  }

  return values.map((value) => value / magnitude);
};

const generateEmbeddings = async (client, texts, title) => {
  const response = await client.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: texts,
    config: {
      taskType: "RETRIEVAL_DOCUMENT",
      outputDimensionality: EMBEDDING_DIMENSIONS,
      title: String(title || "University Lecture"),
    },
  });

  const embeddings = response.embeddings || [];

  if (embeddings.length !== texts.length) {
    throw new Error(
      "Gemini returned an incomplete embeddings batch"
    );
  }

  return embeddings.map((item) =>
    normalizeEmbedding(item.values)
  );
};

// ==================================
// PDF Indexing
// ==================================

const indexPdfResource = async (resource, subject, pages) => {
  if (!resource?._id || !subject?._id) {
    throw new Error("Valid resource and subject are required");
  }

  if (!Array.isArray(pages) || pages.length === 0) {
    throw new Error("PDF pages are required");
  }

  const department = normalizeDepartment(subject.department);
  const academicYear = normalizeAcademicYear(
    subject.academicYear
  );
  const semester = normalizeSemester(subject.semester);

  if (!department || !academicYear) {
    throw new Error(
      "Subject department and academic year are required"
    );
  }

  if (!["First", "Second", "Summer"].includes(semester)) {
    throw new Error("Subject semester is invalid");
  }

  const chunks = [];
  const seenPages = new Set();

  for (const page of pages) {
    const pageNumber = Number(page.pageNumber);

    if (
      !Number.isInteger(pageNumber) ||
      pageNumber < 1 ||
      typeof page.text !== "string" ||
      !page.text.trim()
    ) {
      continue;
    }

    if (seenPages.has(pageNumber)) {
      throw new Error(
        `Duplicate PDF page number detected: ${pageNumber}`
      );
    }

    seenPages.add(pageNumber);

    const pageChunks = splitTextIntoChunks(page.text);

    pageChunks.forEach((text, chunkIndex) => {
      chunks.push({
        resource: resource._id,
        subject: subject._id,
        department,
        academicYear,
        semester,
        pageNumber,
        chunkIndex,
        text,
      });
    });
  }

  if (chunks.length === 0) {
    throw new Error(
      "No valid text chunks were generated from the PDF"
    );
  }

  const client = getGeminiClient();
  const documents = [];

  // Generate embeddings before modifying existing chunks.
  for (
    let start = 0;
    start < chunks.length;
    start += EMBEDDING_BATCH_SIZE
  ) {
    const batch = chunks.slice(
      start,
      start + EMBEDDING_BATCH_SIZE
    );

    const embeddings = await generateEmbeddings(
      client,
      batch.map((chunk) => chunk.text),
      resource.title
    );

    batch.forEach((chunk, index) => {
      documents.push({
        ...chunk,
        embedding: embeddings[index],
      });
    });
  }

  // Preserve previous chunks until replacement succeeds.
  const previousChunks = await ResourceChunk.find({
    resource: resource._id,
  }).lean();

  try {
    await ResourceChunk.deleteMany({
      resource: resource._id,
    });

    await ResourceChunk.insertMany(documents, {
      ordered: true,
    });
  } catch (error) {
    // Attempt to restore the previous index if insertion fails.
    try {
      await ResourceChunk.deleteMany({
        resource: resource._id,
      });

      if (previousChunks.length > 0) {
        await ResourceChunk.insertMany(
          previousChunks.map(({ _id, ...chunk }) => chunk),
          { ordered: true }
        );
      }
    } catch (restoreError) {
      console.error(
        "Previous PDF chunks restoration failed:",
        restoreError
      );
    }

    throw error;
  }

  return {
    chunksCount: documents.length,
    pagesCount: seenPages.size,
  };
};

module.exports = {
  indexPdfResource,
  splitTextIntoChunks,
};