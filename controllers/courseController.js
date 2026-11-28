
const mongoose = require("mongoose");
const Course = require("../models/Course");

// ==================================
// Create Course
// ==================================

const createCourse = async (req, res) => {
  try {
    const {
      title,
      description,
      instructor,
      category,
      image,
      duration,
      level,
    } = req.body;

    // Validate required fields
    if (!title || !description || !instructor || !category) {
      return res.status(400).json({
        success: false,
        message: "Title, description, instructor and category are required",
      });
    }

    // Create Course
    const course = await Course.create({
      title,
      description,
      instructor,
      category,
      image,
      duration,
      level,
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
      message: "Server error while creating course",
    });
  }
};


// ==================================
// Get All Courses
// ==================================

const getAllCourses = async (req, res) => {
  try {
    const courses = await Course.find().sort({
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      count: courses.length,
      courses,
    });

  } catch (error) {
    console.error("Get Courses Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching courses",
    });
  }
};


// ==================================
// Update Course
// ==================================

const updateCourse = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID",
      });
    }

    const {
      title,
      description,
      instructor,
      category,
      image,
      duration,
      level,
    } = req.body;

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    // Update only supplied fields
    const allowedFields = [
      "title",
      "description",
      "instructor",
      "category",
      "image",
      "duration",
      "level",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        course[field] = req.body[field];
      }
    });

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
      message: "Server error while updating course",
    });
  }
};


// ==================================
// Delete Course
// ==================================

const deleteCourse = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID",
      });
    }

    const course = await Course.findByIdAndDelete(id);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Course deleted successfully",
    });

  } catch (error) {
    console.error("Delete Course Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while deleting course",
    });
  }
};


// ==================================
// Export Controllers
// ==================================

module.exports = {
  createCourse,
  getAllCourses,
  updateCourse,
  deleteCourse,
};
