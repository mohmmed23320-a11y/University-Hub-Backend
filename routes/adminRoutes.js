
const express = require("express");
const router = express.Router();

// Middlewares
const protect = require("../middleware/authMiddleware");

// Controllers
const {
  getAdminDashboard,
  getAllStudents,
  getStudentById,
  deleteStudent,
  updateStudent,
  createDepartmentAdmin,
  getDepartmentAdmins,
  updateDepartmentAdmin,
  deleteDepartmentAdmin,
} = require("../controllers/adminController");

// ==================================
// Super Admin Middleware
// ==================================

const superAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== "super_admin") {
    return res.status(403).json({
      success: false,
      message: "Only Super Admin can access this resource",
    });
  }

  next();
};

// ==================================
// Admin Dashboard
// Super Admin + Department Admin
// ==================================

router.get(
  "/dashboard",
  protect,
  getAdminDashboard
);

// ==================================
// Students Management
// Super Admin Only
// ==================================

router.get(
  "/students",
  protect,
  superAdmin,
  getAllStudents
);

router.get(
  "/students/:id",
  protect,
  superAdmin,
  getStudentById
);

router.delete(
  "/students/:id",
  protect,
  superAdmin,
  deleteStudent
);

router.put(
  "/students/:id",
  protect,
  superAdmin,
  updateStudent
);

// ==================================
// Department Admin Management
// Super Admin Only
// ==================================

router.get(
  "/department-admins",
  protect,
  superAdmin,
  getDepartmentAdmins
);

router.post(
  "/department-admins",
  protect,
  superAdmin,
  createDepartmentAdmin
);

router.put(
  "/department-admins/:id",
  protect,
  superAdmin,
  updateDepartmentAdmin
);

router.delete(
  "/department-admins/:id",
  protect,
  superAdmin,
  deleteDepartmentAdmin
);

module.exports = router;
