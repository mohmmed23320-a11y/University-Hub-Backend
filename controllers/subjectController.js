
const mongoose = require("mongoose");
const Subject = require("../models/Subject");
const Schedule = require("../models/Schedule");
const User = require("../models/User");

// إنشاء مادة - الأدمن فقط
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

    const normalizedCode = code.trim().toUpperCase();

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
      department: department.trim(),
      academicYear: academicYear.trim(),
      semester: semester || "First",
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

// عرض المواد:
// الأدمن يرى جميع المواد.
// الطالب يرى مواد قسمه وسنته وترمه فقط.
const getAllSubjects = async (req, res) => {
  try {
    let filter = {};

    if (req.user.role !== "admin") {
      const user = await User.findById(req.user.id).select(
        "department academicYear semester role"
      );

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      if (
        !user.department ||
        !user.academicYear ||
        !user.semester
      ) {
        return res.status(200).json({
          success: true,
          count: 0,
          subjects: [],
        });
      }

      filter = {
        department: user.department,
        academicYear: user.academicYear,
        semester: user.semester,
      };
    }

    const subjects = await Subject.find(filter).sort({
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      count: subjects.length,
      subjects,
    });
  } catch (error) {
    console.error("Get Subjects Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching subjects",
    });
  }
};

// تعديل مادة - الأدمن فقط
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

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        subject[field] =
          typeof req.body[field] === "string"
            ? req.body[field].trim()
            : req.body[field];
      }
    });

    if (req.body.code !== undefined) {
      subject.code = req.body.code.trim().toUpperCase();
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

// حذف مادة - الأدمن فقط
// يمنع الحذف إذا كانت هناك محاضرات مرتبطة بها.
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
