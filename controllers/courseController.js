
const mongoose = require("mongoose");

const Course = require("../models/Course");
const User = require("../models/User");

const {
  normalizeDepartment,
  normalizeAcademicYear,
  normalizeSemester,
} = require("../utils/academicNormalization");

// ==================================
// Get Current User
// ==================================

const getCurrentUser = async (req) => {
  if (!req.user?.id || !mongoose.isValidObjectId(req.user.id)) {
    throw new Error("Invalid user authentication");
  }

  const user = await User.findById(req.user.id).select(
    "name email role department managedDepartment academicYear semester"
  );

  if (!user) {
    throw new Error("User not found");
  }

  const allowedRoles = [
    "super_admin",
    "department_admin",
    "student",
  ];

  if (!allowedRoles.includes(user.role)) {
    throw new Error("Invalid user role");
  }

  return user;
};

// ==================================
// Get Managed Department
// ==================================

const getManagedDepartment = (user) => {
  return normalizeDepartment(
    user.managedDepartment || user.department
  );
};

// ==================================
// Validate Academic Data
// ==================================

const validateAcademicData = (academicYear, semester) => {
  const normalizedYear =
    academicYear !== undefined
      ? normalizeAcademicYear(academicYear)
      : undefined;

  const normalizedSemester =
    semester !== undefined
      ? normalizeSemester(semester)
      : undefined;

  if (academicYear !== undefined && !normalizedYear) {
    return {
      valid: false,
      message: "Invalid academic year",
    };
  }

  if (semester !== undefined && !normalizedSemester) {
    return {
      valid: false,
      message: "Invalid semester",
    };
  }

  return {
    valid: true,
    normalizedYear,
    normalizedSemester,
  };
};

// ==================================
// Create Course
// ==================================

const createCourse = async (req, res) => {
  try {
    const user = await getCurrentUser(req);

    if (!["super_admin", "department_admin"].includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to create courses",
      });
    }

    const {
      title,
      code,
      description,
      instructor,
      category,
      image,
      duration,
      level,
      department,
      academicYear,
      semester,
      credits,
    } = req.body;

    if (typeof title !== "string" || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: "Course title is required",
      });
    }

    let courseDepartment;

    if (user.role === "department_admin") {
      courseDepartment = getManagedDepartment(user);

      if (!courseDepartment) {
        return res.status(403).json({
          success: false,
          message: "Your account has no assigned department",
        });
      }

      // مسؤول القسم لا يستطيع إنشاء كورس لقسم آخر
      if (
        department !== undefined &&
        normalizeDepartment(department) !== courseDepartment
      ) {
        return res.status(403).json({
          success: false,
          message: "You can only create courses for your department",
        });
      }
    } else {
      courseDepartment = normalizeDepartment(department);

      if (!courseDepartment) {
        return res.status(400).json({
          success: false,
          message: "Please select a valid department",
        });
      }
    }

    const academicValidation = validateAcademicData(
      academicYear,
      semester === undefined ? "First" : semester
    );

    if (!academicValidation.valid) {
      return res.status(400).json({
        success: false,
        message: academicValidation.message,
      });
    }

    const parsedCredits =
      credits === undefined ? 3 : Number(credits);

    if (
      !Number.isFinite(parsedCredits) ||
      parsedCredits < 1
    ) {
      return res.status(400).json({
        success: false,
        message: "Credits must be at least 1",
      });
    }

    if (
      level !== undefined &&
      !["Beginner", "Intermediate", "Advanced"].includes(level)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid course level",
      });
    }

    const normalizedCode = String(code || "")
      .trim()
      .toUpperCase();

    if (normalizedCode) {
      const existingCourse = await Course.findOne({
        code: normalizedCode,
      });

      if (existingCourse) {
        return res.status(409).json({
          success: false,
          message: "Course code already exists",
        });
      }
    }

    const course = await Course.create({
      title: title.trim(),
      code: normalizedCode,
      description: String(
        description || "لا يوجد وصف متاح"
      ).trim(),
      instructor: String(instructor || "غير محدد").trim(),
      category: String(category || "General").trim(),
      image: image || "",
      duration: duration || "",
      level: level || "Beginner",
      department: courseDepartment,
      academicYear: academicValidation.normalizedYear || "",
      semester: academicValidation.normalizedSemester || "First",
      credits: parsedCredits,
      createdBy: user._id,
    });

    return res.status(201).json({
      success: true,
      message: "Course created successfully",
      course,
    });
  } catch (error) {
    console.error("Create Course Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Server error while creating course",
    });
  }
};

// ==================================
// Get All Courses
// ==================================

const getAllCourses = async (req, res) => {
  try {
    const user = await getCurrentUser(req);

    let courses = await Course.find({}).sort({
      createdAt: -1,
    });

    if (user.role === "super_admin") {
      // Super Admin sees all courses
    } else if (user.role === "department_admin") {
      const department = getManagedDepartment(user);

      if (!department) {
        return res.status(200).json({
          success: true,
          count: 0,
          courses: [],
        });
      }

      courses = courses.filter(
        (course) =>
          normalizeDepartment(course.department) === department
      );
    } else if (user.role === "student") {
      const department = normalizeDepartment(user.department);
      const academicYear = normalizeAcademicYear(
        user.academicYear
      );
      const semester = normalizeSemester(user.semester);

      if (!department || !academicYear || !semester) {
        return res.status(200).json({
          success: true,
          count: 0,
          courses: [],
          message: "Please complete your academic profile first",
        });
      }

      courses = courses.filter((course) => {
        return (
          normalizeDepartment(course.department) === department &&
          normalizeAcademicYear(course.academicYear) ===
            academicYear &&
          normalizeSemester(course.semester) === semester
        );
      });
    } else {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    return res.status(200).json({
      success: true,
      count: courses.length,
      courses,
    });
  } catch (error) {
    console.error("Get Courses Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Server error while fetching courses",
    });
  }
};

// ==================================
// Update Course
// ==================================

const updateCourse = async (req, res) => {
  try {
    const user = await getCurrentUser(req);

    if (!["super_admin", "department_admin"].includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to update courses",
      });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID",
      });
    }

    const course = await Course.findById(req.params.id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    if (user.role === "department_admin") {
      const department = getManagedDepartment(user);

      if (!department) {
        return res.status(403).json({
          success: false,
          message: "Your account has no assigned department",
        });
      }

      if (normalizeDepartment(course.department) !== department) {
        return res.status(403).json({
          success: false,
          message: "You cannot update courses outside your department",
        });
      }
    }

    const {
      title,
      code,
      description,
      instructor,
      category,
      image,
      duration,
      level,
      academicYear,
      semester,
      credits,
      department,
    } = req.body;

    if (title !== undefined) {
      if (typeof title !== "string" || !title.trim()) {
        return res.status(400).json({
          success: false,
          message: "Course title cannot be empty",
        });
      }

      course.title = title.trim();
    }

    if (code !== undefined) {
      const normalizedCode = String(code).trim().toUpperCase();

      if (normalizedCode) {
        const existingCourse = await Course.findOne({
          code: normalizedCode,
          _id: { $ne: course._id },
        });

        if (existingCourse) {
          return res.status(409).json({
            success: false,
            message: "Course code already exists",
          });
        }
      }

      course.code = normalizedCode;
    }

    if (description !== undefined) {
      course.description = String(description).trim();
    }

    if (instructor !== undefined) {
      course.instructor =
        String(instructor).trim() || "غير محدد";
    }

    if (category !== undefined) {
      course.category =
        String(category).trim() || "General";
    }

    if (image !== undefined) {
      course.image = image;
    }

    if (duration !== undefined) {
      course.duration = duration;
    }

    if (level !== undefined) {
      if (!["Beginner", "Intermediate", "Advanced"].includes(level)) {
        return res.status(400).json({
          success: false,
          message: "Invalid course level",
        });
      }

      course.level = level;
    }

    const academicValidation = validateAcademicData(
      academicYear,
      semester
    );

    if (!academicValidation.valid) {
      return res.status(400).json({
        success: false,
        message: academicValidation.message,
      });
    }

    if (academicYear !== undefined) {
      course.academicYear = academicValidation.normalizedYear;
    }

    if (semester !== undefined) {
      course.semester = academicValidation.normalizedSemester;
    }

    if (credits !== undefined) {
      const parsedCredits = Number(credits);

      if (
        !Number.isFinite(parsedCredits) ||
        parsedCredits < 1
      ) {
        return res.status(400).json({
          success: false,
          message: "Credits must be at least 1",
        });
      }

      course.credits = parsedCredits;
    }

    // تغيير القسم مسموح للـ Super Admin فقط
    if (department !== undefined) {
      if (user.role !== "super_admin") {
        return res.status(403).json({
          success: false,
          message: "Only Super Admin can change course department",
        });
      }

      const normalized = normalizeDepartment(department);

      if (!normalized) {
        return res.status(400).json({
          success: false,
          message: "Invalid department",
        });
      }

      course.department = normalized;
    }

    await course.save();

    return res.status(200).json({
      success: true,
      message: "Course updated successfully",
      course,
    });
  } catch (error) {
    console.error("Update Course Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Server error while updating course",
    });
  }
};

// ==================================
// Delete Course
// ==================================

const deleteCourse = async (req, res) => {
  try {
    const user = await getCurrentUser(req);

    if (!["super_admin", "department_admin"].includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to delete courses",
      });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID",
      });
    }

    const course = await Course.findById(req.params.id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    if (user.role === "department_admin") {
      const department = getManagedDepartment(user);

      if (!department) {
        return res.status(403).json({
          success: false,
          message: "Your account has no assigned department",
        });
      }

      if (normalizeDepartment(course.department) !== department) {
        return res.status(403).json({
          success: false,
          message: "You cannot delete courses outside your department",
        });
      }
    }

    await Course.findByIdAndDelete(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Course deleted successfully",
    });
  } catch (error) {
    console.error("Delete Course Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Server error while deleting course",
    });
  }
};

module.exports = {
  createCourse,
  getAllCourses,
  updateCourse,
  deleteCourse,
};
