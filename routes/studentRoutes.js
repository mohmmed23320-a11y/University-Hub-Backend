
const express = require("express");
const router = express.Router();

// Middleware
const protect = require("../middleware/authMiddleware");

// Controller
const {
  getMySchedule,
} = require("../controllers/studentController");

// Get Student Personal Schedule
router.get("/my-schedule", protect, getMySchedule);

module.exports = router;
