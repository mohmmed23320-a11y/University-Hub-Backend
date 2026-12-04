
const mongoose = require("mongoose");

const taskCompletionSchema = new mongoose.Schema(
  {
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      required: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    status: {
      type: String,
      enum: ["Pending", "In Progress", "Completed"],
      default: "Pending",
    },

    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Each student has only one completion record per task.
taskCompletionSchema.index(
  { task: 1, user: 1 },
  { unique: true }
);

// Useful for monitoring completion progress.
taskCompletionSchema.index({ user: 1, status: 1 });
taskCompletionSchema.index({ task: 1, status: 1 });

module.exports = mongoose.model(
  "TaskCompletion",
  taskCompletionSchema
);
