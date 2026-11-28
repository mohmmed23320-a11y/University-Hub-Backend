
const express = require("express");

const router = express.Router();

// Middlewares
const protect = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");

// Controllers
const {
  getAllStudents,
  getStudentById,
  deleteStudent,
  updateStudent,
} = require("../controllers/adminController");

// Admin Dashboard
router.get("/dashboard", protect, admin, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to University Hub Admin Dashboard",
    user: req.user,
  });
});

// Get All Students
router.get("/students", protect, admin, getAllStudents);

// Get Student By ID
router.get("/students/:id", protect, admin, getStudentById);

// Delete Student
router.delete("/students/:id", protect, admin, deleteStudent);

// Update Student
router.put("/students/:id", protect, admin, updateStudent);

module.exports = router;
