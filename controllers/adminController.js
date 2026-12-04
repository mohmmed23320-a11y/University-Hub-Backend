
const mongoose = require("mongoose");
const User = require("../models/User");

const {
  normalizeDepartment,
  normalizeAcademicYear,
  normalizeSemester,
} = require("../utils/academicNormalization");

// ==================================
// Helpers
// ==================================

const isSuperAdmin = (req) => req.user?.role === "super_admin";

const isDepartmentAdmin = (req) =>
  req.user?.role === "department_admin";

const getDepartmentAdminDepartment = async (req) => {
  const user = await User.findById(req.user.id).select(
    "role department managedDepartment"
  );

  if (!user || user.role !== "department_admin") {
    return null;
  }

  return normalizeDepartment(
    user.managedDepartment || user.department
  );
};

// ==================================
// Get All Students
// ==================================

const getAllStudents = async (req, res) => {
  try {
    if (!isSuperAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only Super Admin can access students",
      });
    }

    const students = await User.find({ role: "student" })
      .select("-password")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: students.length,
      students,
    });
  } catch (error) {
    console.error("Get Students Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching students",
    });
  }
};

// ==================================
// Get Student By ID
// ==================================

const getStudentById = async (req, res) => {
  try {
    if (!isSuperAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only Super Admin can access this resource",
      });
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID",
      });
    }

    const student = await User.findOne({
      _id: id,
      role: "student",
    }).select("-password");

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    return res.status(200).json({
      success: true,
      student,
    });
  } catch (error) {
    console.error("Get Student Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching student",
    });
  }
};

// ==================================
// Delete Student
// ==================================

const deleteStudent = async (req, res) => {
  try {
    if (!isSuperAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only Super Admin can delete students",
      });
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID",
      });
    }

    const student = await User.findOne({
      _id: id,
      role: "student",
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    await User.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "Student deleted successfully",
    });
  } catch (error) {
    console.error("Delete Student Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while deleting student",
    });
  }
};

// ==================================
// Update Student
// ==================================

const updateStudent = async (req, res) => {
  try {
    if (!isSuperAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only Super Admin can update students",
      });
    }

    const { id } = req.params;
    const { name, email, department, academicYear, semester } =
      req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID",
      });
    }

    if (!name?.trim() || !email?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Name and email are required",
      });
    }

    const student = await User.findOne({
      _id: id,
      role: "student",
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
      _id: { $ne: id },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already exists",
      });
    }

    student.name = name.trim();
    student.email = normalizedEmail;

    if (department !== undefined) {
      const normalized = normalizeDepartment(department);

      if (!normalized) {
        return res.status(400).json({
          success: false,
          message: "Invalid department",
        });
      }

      student.department = normalized;
    }

    if (academicYear !== undefined) {
      const normalized = normalizeAcademicYear(academicYear);

      if (!normalized) {
        return res.status(400).json({
          success: false,
          message: "Invalid academic year",
        });
      }

      student.academicYear = normalized;
    }

    if (semester !== undefined) {
      const normalized = normalizeSemester(semester);

      if (!normalized) {
        return res.status(400).json({
          success: false,
          message: "Invalid semester",
        });
      }

      student.semester = normalized;
    }

    await student.save();

    return res.status(200).json({
      success: true,
      message: "Student updated successfully",
      student: {
        id: student._id,
        name: student.name,
        email: student.email,
        role: student.role,
        department: student.department,
        academicYear: student.academicYear,
        semester: student.semester,
      },
    });
  } catch (error) {
    console.error("Update Student Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while updating student",
    });
  }
};

// ==================================
// Create / Promote Department Admin
// ==================================

const createDepartmentAdmin = async (req, res) => {
  try {
    if (!isSuperAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only Super Admin can promote students",
      });
    }

    const { email } = req.body;

    if (!email?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Student email is required",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: "No user found with this email",
      });
    }

    if (existingUser.role === "super_admin") {
      return res.status(403).json({
        success: false,
        message: "Cannot change super admin role",
      });
    }

    if (existingUser.role === "department_admin") {
      return res.status(409).json({
        success: false,
        message: "This user is already a department admin",
      });
    }

    if (existingUser.role !== "student") {
      return res.status(400).json({
        success: false,
        message: "Only students can be promoted",
      });
    }

    const normalizedDepartment = normalizeDepartment(
      existingUser.department
    );

    if (!normalizedDepartment) {
      return res.status(400).json({
        success: false,
        message: "Student does not have a valid department",
      });
    }

    existingUser.role = "department_admin";
    existingUser.department = normalizedDepartment;
    existingUser.managedDepartment = normalizedDepartment;

    await existingUser.save();

    return res.status(200).json({
      success: true,
      message: "Student promoted to department admin successfully",
      departmentAdmin: {
        id: existingUser._id,
        name: existingUser.name,
        email: existingUser.email,
        role: existingUser.role,
        department: existingUser.department,
        managedDepartment: existingUser.managedDepartment,
      },
    });
  } catch (error) {
    console.error("Promote Student To Department Admin Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while promoting student",
    });
  }
};

// ==================================
// Get All Department Admins
// ==================================

const getDepartmentAdmins = async (req, res) => {
  try {
    if (!isSuperAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only Super Admin can access department admins",
      });
    }

    const departmentAdmins = await User.find({
      role: "department_admin",
    })
      .select("-password")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: departmentAdmins.length,
      departmentAdmins,
    });
  } catch (error) {
    console.error("Get Department Admins Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching department admins",
    });
  }
};

// ==================================
// Update Department Admin
// ==================================

const updateDepartmentAdmin = async (req, res) => {
  try {
    if (!isSuperAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only Super Admin can update department admins",
      });
    }

    const { id } = req.params;
    const { name, email, department } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid department admin ID",
      });
    }

    if (!name?.trim() || !email?.trim() || !department) {
      return res.status(400).json({
        success: false,
        message: "Name, email and department are required",
      });
    }

    const normalizedDepartment = normalizeDepartment(department);

    if (!normalizedDepartment) {
      return res.status(400).json({
        success: false,
        message: "Invalid department",
      });
    }

    const departmentAdmin = await User.findOne({
      _id: id,
      role: "department_admin",
    });

    if (!departmentAdmin) {
      return res.status(404).json({
        success: false,
        message: "Department admin not found",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
      _id: { $ne: id },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already exists",
      });
    }

    departmentAdmin.name = name.trim();
    departmentAdmin.email = normalizedEmail;
    departmentAdmin.department = normalizedDepartment;
    departmentAdmin.managedDepartment = normalizedDepartment;

    await departmentAdmin.save();

    return res.status(200).json({
      success: true,
      message: "Department admin updated successfully",
      departmentAdmin: {
        id: departmentAdmin._id,
        name: departmentAdmin.name,
        email: departmentAdmin.email,
        role: departmentAdmin.role,
        department: departmentAdmin.department,
        managedDepartment: departmentAdmin.managedDepartment,
      },
    });
  } catch (error) {
    console.error("Update Department Admin Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while updating department admin",
    });
  }
};

// ==================================
// Delete Department Admin
// ==================================

const deleteDepartmentAdmin = async (req, res) => {
  try {
    if (!isSuperAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Only Super Admin can delete department admins",
      });
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid department admin ID",
      });
    }

    const departmentAdmin = await User.findOneAndDelete({
      _id: id,
      role: "department_admin",
    });

    if (!departmentAdmin) {
      return res.status(404).json({
        success: false,
        message: "Department admin not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Department admin deleted successfully",
    });
  } catch (error) {
    console.error("Delete Department Admin Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while deleting department admin",
    });
  }
};

// ==================================
// Get Admin Dashboard Statistics
// ==================================

const getAdminDashboard = async (req, res) => {
  try {
    const currentUser = await User.findById(req.user.id).select(
      "role department managedDepartment"
    );

    if (!currentUser) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    // ==================================
    // Super Admin Dashboard
    // ==================================

    if (currentUser.role === "super_admin") {
      const [
        totalStudents,
        totalDepartmentAdmins,
        totalSuperAdmins,
        departments,
        studentsByDepartment,
        studentsByYear,
        recentStudents,
      ] = await Promise.all([
        User.countDocuments({ role: "student" }),

        User.countDocuments({ role: "department_admin" }),

        User.countDocuments({ role: "super_admin" }),

        User.distinct("department", {
          role: "student",
          department: { $nin: ["", null] },
        }),

        User.aggregate([
          { $match: { role: "student" } },
          {
            $group: {
              _id: "$department",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
        ]),

        User.aggregate([
          { $match: { role: "student" } },
          {
            $group: {
              _id: "$academicYear",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
        ]),

        User.find({ role: "student" })
          .select("name email department academicYear createdAt")
          .sort({ createdAt: -1 })
          .limit(5),
      ]);

      return res.status(200).json({
        success: true,
        dashboardType: "super_admin",
        stats: {
          totalStudents,
          totalDepartmentAdmins,
          totalSuperAdmins,
          totalDepartments: departments.length,
        },
        studentsByDepartment,
        studentsByYear,
        recentStudents,
      });
    }

    // ==================================
    // Department Admin Dashboard
    // ==================================

    if (currentUser.role === "department_admin") {
      const department = normalizeDepartment(
        currentUser.managedDepartment || currentUser.department
      );

      if (!department) {
        return res.status(403).json({
          success: false,
          message: "No valid managed department assigned to this account",
        });
      }

      const studentFilter = {
        role: "student",
        department,
      };

      const [
        totalStudents,
        departments,
        studentsByYear,
        recentStudents,
        totalDepartmentAdmins,
      ] = await Promise.all([
        User.countDocuments(studentFilter),

        User.distinct("department", studentFilter),

        User.aggregate([
          { $match: studentFilter },
          {
            $group: {
              _id: "$academicYear",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
        ]),

        User.find(studentFilter)
          .select("name email department academicYear createdAt")
          .sort({ createdAt: -1 })
          .limit(5),

        User.countDocuments({
          role: "department_admin",
          managedDepartment: department,
        }),
      ]);

      return res.status(200).json({
        success: true,
        dashboardType: "department_admin",
        department,
        stats: {
          totalStudents,
          totalDepartmentAdmins,
          totalSuperAdmins: 0,
          totalDepartments: departments.length,
        },
        studentsByDepartment: [
          {
            _id: department,
            count: totalStudents,
          },
        ],
        studentsByYear,
        recentStudents,
      });
    }

    return res.status(403).json({
      success: false,
      message: "You are not authorized to access this dashboard",
    });
  } catch (error) {
    console.error("Get Admin Dashboard Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching dashboard statistics",
    });
  }
};

// ==================================
// Export Controllers
// ==================================

module.exports = {
  getAdminDashboard,
  getAllStudents,
  getStudentById,
  deleteStudent,
  updateStudent,
  createDepartmentAdmin,
  getDepartmentAdmins,
  updateDepartmentAdmin,
  deleteDepartmentAdmin,
};
