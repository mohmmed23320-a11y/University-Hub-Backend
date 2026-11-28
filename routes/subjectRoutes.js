
const express = require("express");

const router = express.Router();

// Middlewares
const protect = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");

// Controllers
const {
  createSubject,
  getAllSubjects,
  updateSubject,
  deleteSubject,
} = require("../controllers/subjectController");

// Get All Subjects
// متاح للمستخدمين المسجلين
router.get("/", protect, getAllSubjects);

// Create Subject
// Admin Only
router.post("/", protect, admin, createSubject);

// Update Subject
// Admin Only
router.put("/:id", protect, admin, updateSubject);

// Delete Subject
// Admin Only
router.delete("/:id", protect, admin, deleteSubject);

module.exports = router;
