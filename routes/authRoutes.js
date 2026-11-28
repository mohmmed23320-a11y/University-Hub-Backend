
const express = require("express");

const router = express.Router();

// Middleware
const protect = require("../middleware/authMiddleware");

// Controllers
const {
  register,
  login,
  getProfile,
  updateProfile,
} = require("../controllers/authController");

// ==================================
// Authentication Routes
// ==================================

// Register
router.post("/register", register);

// Login
router.post("/login", login);

// ==================================
// Profile Routes
// ==================================

// Get Profile
router.get("/profile", protect, getProfile);

// Update Profile
router.put("/profile", protect, updateProfile);

module.exports = router;
