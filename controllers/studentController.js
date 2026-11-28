
const User = require("../models/User");
const Schedule = require("../models/Schedule");

// ==================================
// Get My Schedule
// ==================================

const getMySchedule = async (req, res) => {
  try {
    // Get Student From Database
    const student = await User.findById(req.user.id).select(
      "-password"
    );

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    // Check Student Role
    if (student.role !== "student") {
      return res.status(403).json({
        success: false,
        message: "This feature is available for students only",
      });
    }

    // Check Academic Information
    if (
      !student.department ||
      !student.academicYear ||
      !student.semester
    ) {
      return res.status(400).json({
        success: false,
        message: "Please complete your academic profile first",
      });
    }

    // Find Matching Schedules
    const schedules = await Schedule.find({
      academicYear: student.academicYear,
      semester: student.semester,
    })
      .populate({
        path: "subject",
        match: {
          department: student.department,
        },
        select: "name code department",
      })
      .sort({
        day: 1,
        startTime: 1,
      });

    // Filter Matching Subjects
    const studentSchedules = schedules.filter(
      (schedule) => schedule.subject !== null
    );

    return res.status(200).json({
      success: true,
      count: studentSchedules.length,
      student: {
        name: student.name,
        department: student.department,
        academicYear: student.academicYear,
        semester: student.semester,
      },
      schedule: studentSchedules,
    });

  } catch (error) {
    console.error("Get My Schedule Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching student schedule",
    });
  }
};

// ==================================
// Export
// ==================================

module.exports = {
  getMySchedule,
};
