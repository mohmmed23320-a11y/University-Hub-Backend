
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const {
  normalizeDepartment,
  normalizeAcademicYear,
  normalizeSemester,
} = require("../utils/academicNormalization");

// ==================================
// Generate JWT
// ==================================

const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
};

// ==================================
// Format User Response
// ==================================

const formatUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  department: user.department,
  managedDepartment: user.managedDepartment,
  academicYear: user.academicYear,
  semester: user.semester,
});

// ==================================
// Register Student
// ==================================

const register = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      department,
      academicYear,
      semester,
    } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required",
      });
    }

    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "JWT secret is not configured",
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

    const normalizedDepartment = department
      ? normalizeDepartment(department)
      : undefined;

    const normalizedYear = academicYear
      ? normalizeAcademicYear(academicYear)
      : undefined;

    const normalizedSemester = semester
      ? normalizeSemester(semester)
      : undefined;

    if (department && !normalizedDepartment) {
      return res.status(400).json({
        success: false,
        message: "Invalid department",
      });
    }

    if (academicYear && !normalizedYear) {
      return res.status(400).json({
        success: false,
        message: "Invalid academic year",
      });
    }

    if (semester && !normalizedSemester) {
      return res.status(400).json({
        success: false,
        message: "Invalid semester",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    // Public registration always creates a student.
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      department: normalizedDepartment,
      academicYear: normalizedYear,
      semester: normalizedSemester,
      role: "student",
    });

    const token = generateToken(user);

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      token,
      user: formatUser(user),
    });
  } catch (error) {
    console.error("Register Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error during registration",
    });
  }
};

// ==================================
// Login
// ==================================

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "JWT secret is not configured",
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const isPasswordMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // Migrate legacy admin accounts to department_admin.
    if (user.role === "admin") {
      const department = normalizeDepartment(user.department);

      await User.updateOne(
        { _id: user._id },
        {
          $set: {
            role: "department_admin",
            ...(department
              ? { managedDepartment: department }
              : {}),
          },
        }
      );

      user.role = "department_admin";

      if (department) {
        user.department = department;
        user.managedDepartment = department;
      }
    }

    const allowedRoles = [
      "student",
      "department_admin",
      "super_admin",
    ];

    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "This account has an invalid role",
      });
    }

    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: formatUser(user),
    });
  } catch (error) {
    console.error("Login Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error during login",
    });
  }
};

// ==================================
// Get Profile
// ==================================

const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Migrate legacy admin accounts.
    if (user.role === "admin") {
      const department = normalizeDepartment(user.department);

      user.role = "department_admin";

      if (department) {
        user.department = department;
        user.managedDepartment = department;
      }

      await user.save();
    }

    return res.status(200).json({
      success: true,
      user: formatUser(user),
    });
  } catch (error) {
    console.error("Get Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching profile",
    });
  }
};

// ==================================
// Update Profile
// ==================================

const updateProfile = async (req, res) => {
  try {
    const {
      name,
      department,
      academicYear,
      semester,
    } = req.body;

    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // لا نسمح بتغيير الدور أو managedDepartment من هذا المسار.
    if (
      req.body.role !== undefined ||
      req.body.managedDepartment !== undefined
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot change account permissions",
      });
    }

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Name must be a valid non-empty string",
        });
      }

      user.name = name.trim();
    }

    // البيانات الأكاديمية قابلة للتعديل للطالب فقط.
    if (
      user.role !== "student" &&
      (
        department !== undefined ||
        academicYear !== undefined ||
        semester !== undefined
      )
    ) {
      return res.status(403).json({
        success: false,
        message: "Only students can update academic information",
      });
    }

    if (department !== undefined) {
      const normalized = normalizeDepartment(department);

      if (!normalized) {
        return res.status(400).json({
          success: false,
          message: "Invalid department",
        });
      }

      user.department = normalized;
    }

    if (academicYear !== undefined) {
      const normalized = normalizeAcademicYear(academicYear);

      if (!normalized) {
        return res.status(400).json({
          success: false,
          message: "Invalid academic year",
        });
      }

      user.academicYear = normalized;
    }

    if (semester !== undefined) {
      const normalized = normalizeSemester(semester);

      if (!normalized) {
        return res.status(400).json({
          success: false,
          message: "Invalid semester",
        });
      }

      user.semester = normalized;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: formatUser(user),
    });
  } catch (error) {
    console.error("Update Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while updating profile",
    });
  }
};

// ==================================
// Export Controllers
// ==================================

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
};
