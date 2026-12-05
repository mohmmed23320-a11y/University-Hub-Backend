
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

// جميع المستخدمين المسجلين يمكنهم عرض الكورسات
router.get("/", protect, getAllCourses);

// Super Admin و Department Admin
router.post("/", protect, admin, createCourse);
router.put("/:id", protect, admin, updateCourse);
router.delete("/:id", protect, admin, deleteCourse);

module.exports = router;
