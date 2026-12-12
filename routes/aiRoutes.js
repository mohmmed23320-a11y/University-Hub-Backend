
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");

const {
  chatWithAI,
  getConversations,
  getConversationById,
  deleteConversation,
} = require("../controllers/aiController");

// All AI routes require authentication
router.use(protect);

// Send a message and save it
router.post("/chat", chatWithAI);

// Get the current user's conversations
router.get("/conversations", getConversations);

// Get one conversation
router.get("/conversations/:id", getConversationById);

// Delete one conversation
router.delete("/conversations/:id", deleteConversation);

module.exports = router;
