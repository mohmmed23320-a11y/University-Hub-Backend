const User = require("../models/User");
const Subject = require("../models/Subject");
const Schedule = require("../models/Schedule");

const {
  normalizeDepartment,
  normalizeAcademicYear,
  normalizeSemester,
  getDepartmentValues,
  getAcademicYearValues,
  getSemesterValues,
} = require("../utils/academicNormalization");

// ==================================
// Get My Schedule
// ==================================

const getMySchedule = async (req, res) => {
  try {
    const student = await User.findById(req.user.id)
      .select("name role department academicYear semester")
      .lean();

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

    const studentDepartment = normalizeDepartment(student.department);
    const studentYear = normalizeAcademicYear(student.academicYear);
    const studentSemester = normalizeSemester(student.semester);

    if (!studentDepartment || !studentYear || !studentSemester) {
      return res.status(400).json({
        success: false,
        message: "Please complete your academic profile first",
      });
    }

    // First find only subjects matching the student's academic profile.
    const matchingSubjects = await Subject.find({
      department: { $in: getDepartmentValues(student.department) },
      academicYear: { $in: getAcademicYearValues(student.academicYear) },
      semester: { $in: getSemesterValues(student.semester) },
    })
      .select("_id")
      .lean();

    const subjectIds = matchingSubjects.map((subject) => subject._id);

    // Then fetch only schedules linked to those subjects and matching the student year/semester.
    const studentSchedules = subjectIds.length
      ? await Schedule.find({
          subject: { $in: subjectIds },
          academicYear: { $in: getAcademicYearValues(student.academicYear) },
          semester: { $in: getSemesterValues(student.semester) },
        })
          .populate({
            path: "subject",
            select: "name code department academicYear semester",
          })
          .sort({ day: 1, startTime: 1 })
          .lean()
      : [];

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
