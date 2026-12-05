
const User = require("../models/User");
const Schedule = require("../models/Schedule");

const {
  normalizeDepartment,
  normalizeAcademicYear,
  normalizeSemester,
} = require("../utils/academicNormalization");

// ==================================
// Get My Schedule
// ==================================

const getMySchedule = async (req, res) => {
  try {
    const student = await User.findById(req.user.id).select(
      "name role department academicYear semester"
    );

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    if (student.role !== "student") {
      return res.status(403).json({
        success: false,
        message: "This feature is available for students only",
      });
    }

    const studentDepartment = normalizeDepartment(
      student.department
    );

    const studentYear = normalizeAcademicYear(
      student.academicYear
    );

    const studentSemester = normalizeSemester(
      student.semester
    );

    if (
      !studentDepartment ||
      !studentYear ||
      !studentSemester
    ) {
      return res.status(400).json({
        success: false,
        message: "Please complete your academic profile first",
      });
    }

    // جلب الجداول مع بيانات المواد المرتبطة بها
    const allSchedules = await Schedule.find({})
      .populate({
        path: "subject",
        select: "name code department academicYear semester",
      })
      .sort({
        day: 1,
        startTime: 1,
      });

    // عرض الجداول المطابقة لبيانات الطالب فقط
    const studentSchedules = allSchedules.filter((schedule) => {
      const subject = schedule.subject;

      if (!subject) {
        return false;
      }

      return (
        normalizeDepartment(subject.department) ===
          studentDepartment &&
        normalizeAcademicYear(subject.academicYear) ===
          studentYear &&
        normalizeSemester(subject.semester) ===
          studentSemester &&
        normalizeAcademicYear(schedule.academicYear) ===
          studentYear &&
        normalizeSemester(schedule.semester) ===
          studentSemester
      );
    });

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

module.exports = {
  getMySchedule,
};
