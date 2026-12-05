
const mongoose = require("mongoose");
const Subject = require("../models/Subject");
const Schedule = require("../models/Schedule");
const User = require("../models/User");

const {
  normalizeDepartment,
  normalizeAcademicYear,
  normalizeSemester,
} = require("../utils/academicNormalization");

// ==================================
// Helpers
// ==================================

const getManagedDepartment = async (req) => {
  const user = await User.findById(req.user.id).select(
    "managedDepartment department role"
  );

  if (!user || user.role !== "department_admin") {
    return null;
  }

  return normalizeDepartment(
    user.managedDepartment || user.department
  );
};

const isSuperAdmin = (req) => {
  return req.user?.role === "super_admin";
};

// ==================================
// Create Subject
// ==================================

const createSubject = async (req, res) => {
  try {
    const {
      name,
      code,
      description,
      department,
      academicYear,
      semester,
      instructor,
      credits,
      image,
    } = req.body;

    if (!name || !code || !department || !academicYear) {
      return res.status(400).json({
        success: false,
        message: "Name, code, department and academic year are required",
      });
    }

    let normalizedDepartment;

    if (isSuperAdmin(req)) {
      normalizedDepartment = normalizeDepartment(department);
    } else if (req.user?.role === "department_admin") {
      normalizedDepartment = await getManagedDepartment(req);

      if (!normalizedDepartment) {
        return res.status(403).json({
          success: false,
          message: "No department assigned to this admin",
        });
      }

      const requestedDepartment = normalizeDepartment(department);

      if (requestedDepartment !== normalizedDepartment) {
        return res.status(403).json({
          success: false,
          message: "You can only create subjects for your department",
        });
      }
    } else {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    const normalizedYear = normalizeAcademicYear(academicYear);
    const normalizedSemester = normalizeSemester(semester || "First");

    if (!normalizedDepartment || !normalizedYear || !normalizedSemester) {
      return res.status(400).json({
        success: false,
        message: "Invalid department, academic year or semester",
      });
    }

    const normalizedCode = String(code).trim().toUpperCase();

    const existingSubject = await Subject.findOne({
      code: normalizedCode,
    });

    if (existingSubject) {
      return res.status(409).json({
        success: false,
        message: "Subject code already exists",
      });
    }

    const subject = await Subject.create({
      name: name.trim(),
      code: normalizedCode,
      description,
      department: normalizedDepartment,
      academicYear: normalizedYear,
      semester: normalizedSemester,
      instructor,
      credits,
      image,
    });

    return res.status(201).json({
      success: true,
      message: "Subject created successfully",
      subject,
    });
  } catch (error) {
    console.error("Create Subject Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Subject code already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while creating subject",
    });
  }
};

// ==================================
// Get All Subjects
// ==================================

const getAllSubjects = async (req, res) => {
  try {
    if (isSuperAdmin(req)) {
      const subjects = await Subject.find({}).sort({
        createdAt: -1,
      });

      return res.status(200).json({
        success: true,
        count: subjects.length,
        subjects,
      });
    }

    const user = await User.findById(req.user.id).select(
      "department managedDepartment academicYear semester role"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Department Admin sees their department only
    if (user.role === "department_admin") {
      const managedDepartment = normalizeDepartment(
        user.managedDepartment || user.department
      );

      if (!managedDepartment) {
        return res.status(403).json({
          success: false,
          message: "No department assigned to this admin",
        });
      }

      const allSubjects = await Subject.find({}).sort({
        createdAt: -1,
      });

      const subjects = allSubjects.filter(
        (subject) =>
          normalizeDepartment(subject.department) === managedDepartment
      );

      return res.status(200).json({
        success: true,
        count: subjects.length,
        subjects,
      });
    }

    // Student sees department + academic year + semester
    if (user.role === "student") {
      const studentDepartment = normalizeDepartment(user.department);
      const studentYear = normalizeAcademicYear(user.academicYear);
      const studentSemester = normalizeSemester(user.semester);

      if (
        !studentDepartment ||
        !studentYear ||
        !studentSemester
      ) {
        return res.status(200).json({
          success: true,
          count: 0,
          subjects: [],
          message: "Student academic information is incomplete",
        });
      }

      const allSubjects = await Subject.find({}).sort({
        createdAt: -1,
      });

      const subjects = allSubjects.filter((subject) => {
        return (
          normalizeDepartment(subject.department) === studentDepartment &&
          normalizeAcademicYear(subject.academicYear) === studentYear &&
          normalizeSemester(subject.semester) === studentSemester
        );
      });

      return res.status(200).json({
        success: true,
        count: subjects.length,
        subjects,
      });
    }

    return res.status(403).json({
      success: false,
      message: "Access denied",
    });
  } catch (error) {
    console.error("Get Subjects Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching subjects",
    });
  }
};

// ==================================
// Update Subject
// ==================================

const updateSubject = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID",
      });
    }

    const subject = await Subject.findById(id);

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found",
      });
    }

    // Department Admin can only update their own department
    if (!isSuperAdmin(req)) {
      if (req.user?.role !== "department_admin") {
        return res.status(403).json({
          success: false,
          message: "Access denied",
        });
      }

      const managedDepartment = await getManagedDepartment(req);

      if (!managedDepartment) {
        return res.status(403).json({
          success: false,
          message: "No department assigned to this admin",
        });
      }

      if (
        normalizeDepartment(subject.department) !== managedDepartment
      ) {
        return res.status(403).json({
          success: false,
          message: "You cannot update subjects outside your department",
        });
      }

      if (req.body.department !== undefined) {
        const requestedDepartment = normalizeDepartment(
          req.body.department
        );

        if (requestedDepartment !== managedDepartment) {
          return res.status(403).json({
            success: false,
            message: "You cannot move subjects to another department",
          });
        }
      }
    }

    const allowedFields = [
      "name",
      "code",
      "description",
      "department",
      "academicYear",
      "semester",
      "instructor",
      "credits",
      "image",
    ];

    const nextDepartment =
      req.body.department !== undefined
        ? normalizeDepartment(req.body.department)
        : normalizeDepartment(subject.department);

    const nextYear =
      req.body.academicYear !== undefined
        ? normalizeAcademicYear(req.body.academicYear)
        : normalizeAcademicYear(subject.academicYear);

    const nextSemester =
      req.body.semester !== undefined
        ? normalizeSemester(req.body.semester)
        : normalizeSemester(subject.semester);

    if (!nextDepartment || !nextYear || !nextSemester) {
      return res.status(400).json({
        success: false,
        message: "Invalid department, academic year or semester",
      });
    }

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        subject[field] =
          typeof req.body[field] === "string"
            ? req.body[field].trim()
            : req.body[field];
      }
    });

    subject.department = nextDepartment;
    subject.academicYear = nextYear;
    subject.semester = nextSemester;

    if (req.body.code !== undefined) {
      subject.code = String(req.body.code).trim().toUpperCase();
    }

    await subject.save();

    return res.status(200).json({
      success: true,
      message: "Subject updated successfully",
      subject,
    });
  } catch (error) {
    console.error("Update Subject Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Subject code already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while updating subject",
    });
  }
};

// ==================================
// Delete Subject
// ==================================

const deleteSubject = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID",
      });
    }

    const subject = await Subject.findById(id);

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found",
      });
    }

    // Department Admin can only delete subjects in their department
    if (!isSuperAdmin(req)) {
      if (req.user?.role !== "department_admin") {
        return res.status(403).json({
          success: false,
          message: "Access denied",
        });
      }

      const managedDepartment = await getManagedDepartment(req);

      if (!managedDepartment) {
        return res.status(403).json({
          success: false,
          message: "No department assigned to this admin",
        });
      }

      if (
        normalizeDepartment(subject.department) !== managedDepartment
      ) {
        return res.status(403).json({
          success: false,
          message: "You cannot delete subjects outside your department",
        });
      }
    }

    const linkedSchedules = await Schedule.countDocuments({
      subject: id,
    });

    if (linkedSchedules > 0) {
      return res.status(409).json({
        success: false,
        message:
          "Cannot delete this subject because it has linked schedules. Delete its schedules first.",
        linkedSchedules,
      });
    }

    await Subject.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "Subject deleted successfully",
    });
  } catch (error) {
    console.error("Delete Subject Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while deleting subject",
    });
  }
};

module.exports = {
  createSubject,
  getAllSubjects,
  updateSubject,
  deleteSubject,
};
