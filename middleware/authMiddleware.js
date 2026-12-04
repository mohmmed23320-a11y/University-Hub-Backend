
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Not authorized, no token provided",
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "JWT secret is not configured",
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (!decoded.id) {
      return res.status(401).json({
        success: false,
        message: "Invalid token",
      });
    }

    // Get the latest user data from database
    const user = await User.findById(decoded.id).select(
      "_id name email role department managedDepartment academicYear semester"
    );

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User no longer exists",
      });
    }

    // Legacy admin role is treated as Department Admin
    const currentRole =
      user.role === "admin" ? "department_admin" : user.role;

    const allowedRoles = [
      "super_admin",
      "department_admin",
      "student",
    ];

    if (!allowedRoles.includes(currentRole)) {
      return res.status(403).json({
        success: false,
        message: "Invalid user role",
      });
    }

    // Always trust the current database role, not the old token role
    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: currentRole,
      department: user.department,
      managedDepartment: user.managedDepartment,
      academicYear: user.academicYear,
      semester: user.semester,
    };

    next();
  } catch (error) {
    console.error("Authentication Error:", error);

    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
};

module.exports = protect;
