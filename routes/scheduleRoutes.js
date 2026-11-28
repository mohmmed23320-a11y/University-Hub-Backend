
const express = require("express");

const router = express.Router();

// Middlewares
const protect = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");

// Controllers
const {
  createSchedule,
  getAllSchedules,
  updateSchedule,
  deleteSchedule,
} = require("../controllers/scheduleController");

// Get All Schedules
// Available for logged-in users
router.get("/", protect, getAllSchedules);

// Create Schedule
// Admin Only
router.post("/", protect, admin, createSchedule);

// Update Schedule
// Admin Only
router.put("/:id", protect, admin, updateSchedule);

// Delete Schedule
// Admin Only
router.delete("/:id", protect, admin, deleteSchedule);

module.exports = router;
