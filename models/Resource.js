
const mongoose = require("mongoose");

const resourceSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: true,
    },

    academicYear: {
      type: String,
      required: true,
      trim: true,
    },

    semester: {
      type: String,
      enum: ["First", "Second", "Summer"],
      default: "First",
    },

    type: {
      type: String,
      enum: ["Lecture", "Summary", "Book", "Exam", "Other"],
      default: "Other",
    },

    fileUrl: {
      type: String,
      required: true,
      trim: true,
    },

    fileName: {
      type: String,
      required: true,
      trim: true,
    },

    filePublicId: {
      type: String,
      default: "",
      trim: true,
    },

    fileResourceType: {
      type: String,
      enum: ["image", "raw", "video", "auto"],
      default: "raw",
    },

    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Supports filtered resource lists and newest-first ordering.
resourceSchema.index({ subject: 1, academicYear: 1, semester: 1, createdAt: -1 });

const Resource = mongoose.model("Resource", resourceSchema);

module.exports = Resource;
