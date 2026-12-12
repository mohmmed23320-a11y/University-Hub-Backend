
const mongoose = require("mongoose");

const sourceSchema = new mongoose.Schema(
  {
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Resource",
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    subject: {
      type: String,
      default: "Unknown subject",
      trim: true,
      maxlength: 150,
    },

    pageNumber: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["user", "model"],
      required: true,
    },

    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 12000,
    },

    sources: {
      type: [sourceSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

const aiConversationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    title: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "محادثة جديدة",
    },

    messages: {
      type: [messageSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

aiConversationSchema.index({
  user: 1,
  updatedAt: -1,
});

const AIConversation = mongoose.model(
  "AIConversation",
  aiConversationSchema
);

module.exports = AIConversation;
