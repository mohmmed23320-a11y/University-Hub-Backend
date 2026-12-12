
const mongoose = require("mongoose");

const resourceChunkSchema = new mongoose.Schema(
  {
    resource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Resource",
      required: true,
      index: true,
    },

    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: true,
      index: true,
    },

    department: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    academicYear: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    semester: {
      type: String,
      enum: ["First", "Second", "Summer"],
      required: true,
      index: true,
    },

    pageNumber: {
      type: Number,
      required: true,
      min: 1,
    },

    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },

    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 12000,
    },

    embedding: {
      type: [Number],
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate chunks for the same resource page and position.
resourceChunkSchema.index(
  {
    resource: 1,
    pageNumber: 1,
    chunkIndex: 1,
  },
  {
    unique: true,
  }
);

// Support filtering chunks by academic access.
resourceChunkSchema.index({
  department: 1,
  academicYear: 1,
  semester: 1,
  subject: 1,
});

const ResourceChunk = mongoose.model(
  "ResourceChunk",
  resourceChunkSchema
);

module.exports = ResourceChunk;
