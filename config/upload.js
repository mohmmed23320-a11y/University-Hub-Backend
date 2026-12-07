
const multer = require("multer");
const path = require("path");

const allowedTypes = [
  ".pdf",
  ".doc",
  ".docx",
  ".ppt",
  ".pptx",
  ".jpg",
  ".jpeg",
  ".png",
];

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const extension = path
    .extname(file.originalname)
    .toLowerCase();

  if (!allowedTypes.includes(extension)) {
    return cb(new Error("File type is not allowed"));
  }

  cb(null, true);
};

const multerUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
});

const hasValidSignature = (file) => {
  if (!file?.buffer || file.buffer.length < 8) {
    return false;
  }

  const extension = path
    .extname(file.originalname)
    .toLowerCase();

  const buffer = file.buffer;

  // PDF
  if (extension === ".pdf") {
    return buffer.subarray(0, 5).toString() === "%PDF-";
  }

  // JPEG
  if ([".jpg", ".jpeg"].includes(extension)) {
    return (
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  // PNG
  if (extension === ".png") {
    return buffer.subarray(0, 8).equals(
      Buffer.from([
        0x89, 0x50, 0x4e, 0x47,
        0x0d, 0x0a, 0x1a, 0x0a,
      ])
    );
  }

  // Legacy Word / PowerPoint
  if ([".doc", ".ppt"].includes(extension)) {
    return buffer.subarray(0, 8).equals(
      Buffer.from([
        0xd0, 0xcf, 0x11, 0xe0,
        0xa1, 0xb1, 0x1a, 0xe1,
      ])
    );
  }

  // Modern Word / PowerPoint (ZIP-based formats)
  if ([".docx", ".pptx"].includes(extension)) {
    return (
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04
    );
  }

  return false;
};

const uploadSingle = (req, res, next) => {
  multerUpload.single("file")(req, res, (error) => {
    if (error) {
      return res.status(400).json({
        success: false,
        message:
          error.code === "LIMIT_FILE_SIZE"
            ? "File size must not exceed 10MB"
            : "File upload failed or file type is not allowed",
      });
    }

    if (req.file && !hasValidSignature(req.file)) {
      return res.status(400).json({
        success: false,
        message: "File content does not match its extension",
      });
    }

    next();
  });
};

module.exports = {
  single: uploadSingle,
};
