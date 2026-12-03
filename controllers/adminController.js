
const User = require("../models/User");
const bcrypt = require("bcryptjs");

const {
  normalizeDepartment,
} = require("../utils/academicNormalization");

// ==================================
// Get All Students
// ==================================

const getAllStudents = async (req, res) => {
  try {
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
    const { id } = req.params;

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
    const { id } = req.params;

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
    const { id } = req.params;
    const { name, email } = req.body;

    if (!name || !email) {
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

    student.name = name.trim();
    student.email = email.trim().toLowerCase();

    await student.save();

    return res.status(200).json({
      success: true,
      message: "Student updated successfully",
      student: {
        id: student._id,
        name: student.name,
        email: student.email,
        role: student.role,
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
// Create Department Admin
// ==================================

const createDepartmentAdmin = async (req, res) => {
  try {
    const { name, email, password, department } = req.body;

    if (!name || !email || !password || !department) {
      return res.status(400).json({
        success: false,
        message: "Name, email, password and department are required",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    const normalizedDepartment = normalizeDepartment(department);

    if (!normalizedDepartment) {
      return res.status(400).json({
        success: false,
        message: "Invalid department",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const departmentAdmin = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: "department_admin",
      department: normalizedDepartment,
      managedDepartment: normalizedDepartment,
      academicYear: "",
      semester: "First",
    });

    return res.status(201).json({
      success: true,
      message: "Department admin created successfully",
      departmentAdmin: {
        id: departmentAdmin._id,
        name: departmentAdmin.name,
        email: departmentAdmin.email,
        role: departmentAdmin.role,
        managedDepartment: departmentAdmin.managedDepartment,
      },
    });
  } catch (error) {
    console.error("Create Department Admin Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while creating department admin",
    });
  }
};

// ==================================
// Get All Department Admins
// ==================================

const getDepartmentAdmins = async (req, res) => {
  try {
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
    const { id } = req.params;
    const { name, email, department } = req.body;

    if (!name || !email || !department) {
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
    const { id } = req.params;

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
// Export Controllers
// ==================================

module.exports = {
  getAllStudents,
  getStudentById,
  deleteStudent,
  updateStudent,
  createDepartmentAdmin,
  getDepartmentAdmins,
  updateDepartmentAdmin,
  deleteDepartmentAdmin,
};
