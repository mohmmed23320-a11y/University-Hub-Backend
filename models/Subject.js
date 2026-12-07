
const mongoose = require("mongoose");

const subjectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    department: {
      type: String,
      required: true,
      trim: true,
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

    instructor: {
      type: String,
      default: "",
      trim: true,
    },

    credits: {
      type: Number,
      default: 3,
      min: 1,
    },

    image: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

// Supports department/year/semester lookups for student resources and schedules.
subjectSchema.index({ department: 1, academicYear: 1, semester: 1 });

const Subject = mongoose.model("Subject", subjectSchema);

module.exports = Subject;
