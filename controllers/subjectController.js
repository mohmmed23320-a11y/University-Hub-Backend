
const mongoose = require("mongoose");
const Subject = require("../models/Subject");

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

    const existingSubject = await Subject.findOne({
      code: code.trim().toUpperCase(),
    });

    if (existingSubject) {
      return res.status(409).json({
        success: false,
        message: "Subject code already exists",
      });
    }

    const subject = await Subject.create({
      name,
      code,
      description,
      department,
      academicYear,
      semester,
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
    const subjects = await Subject.find().sort({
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
          field === "code" && typeof req.body[field] === "string"
            ? req.body[field].trim().toUpperCase()
            : req.body[field];
      }
    });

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

    const subject = await Subject.findByIdAndDelete(id);

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found",
      });
    }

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


// ==================================
// Export Controllers
// ==================================

module.exports = {
  createSubject,
  getAllSubjects,
  updateSubject,
  deleteSubject,
};
