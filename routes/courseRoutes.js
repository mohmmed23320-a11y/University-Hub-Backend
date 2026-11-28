
const express = require("express");

const router = express.Router();

// Middlewares
const protect = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");

// Controllers
const {
  createCourse,
  getAllCourses,
  updateCourse,
  deleteCourse,
} = require("../controllers/courseController");

// Get All Courses
// متاح لأي مستخدم مسجل دخوله
router.get("/", protect, getAllCourses);

// Create Course
// Admin Only
router.post("/", protect, admin, createCourse);

// Update Course
// Admin Only
router.put("/:id", protect, admin, updateCourse);

// Delete Course
// Admin Only
router.delete("/:id", protect, admin, deleteCourse);

module.exports = router;
