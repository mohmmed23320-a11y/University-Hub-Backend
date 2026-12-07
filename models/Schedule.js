
const mongoose = require("mongoose");

const scheduleSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    subject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: true,
    },

    instructor: {
      type: String,
      required: true,
      trim: true,
    },

    day: {
      type: String,
      required: true,
      enum: [
        "Saturday",
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
      ],
    },

    startTime: {
      type: String,
      required: true,
    },

    endTime: {
      type: String,
      required: true,
    },

    location: {
      type: String,
      required: true,
      trim: true,
    },

    type: {
      type: String,
      enum: ["Lecture", "Section", "Lab"],
      default: "Lecture",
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
  },
  {
    timestamps: true,
  }
);

// Supports targeted schedule retrieval for a subject and academic term.
scheduleSchema.index({ subject: 1, academicYear: 1, semester: 1, day: 1, startTime: 1 });

const Schedule = mongoose.model("Schedule", scheduleSchema);

module.exports = Schedule;
