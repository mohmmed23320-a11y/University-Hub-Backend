
const mongoose = require("mongoose");
const Schedule = require("../models/Schedule");
const Subject = require("../models/Subject");
const User = require("../models/User");

const {
  normalizeDepartment,
  normalizeAcademicYear,
  normalizeSemester,
} = require("../utils/academicNormalization");

const subjectFields = "name code department academicYear semester";

// ==================================
// Helpers
// ==================================

const isSuperAdmin = (req) => {
  return ["super_admin", "admin"].includes(req.user.role);
};

const getCurrentUser = async (req) => {
  return User.findById(req.user.id).select(
    "department managedDepartment academicYear semester role"
  );
};

const getManagedDepartment = async (req) => {
  const user = await getCurrentUser(req);

  if (!user || user.role !== "department_admin") {
    return null;
  }

  return normalizeDepartment(user.managedDepartment);
};

const canManageDepartment = async (req, subject) => {
  if (isSuperAdmin(req)) {
    return true;
  }

  if (req.user.role !== "department_admin") {
    return false;
  }

  const managedDepartment = await getManagedDepartment(req);

  if (!managedDepartment) {
    return false;
  }

  return (
    normalizeDepartment(subject.department) === managedDepartment
  );
};

// ==================================
// Create Schedule
// ==================================

const createSchedule = async (req, res) => {
  try {
    if (
      !isSuperAdmin(req) &&
      req.user.role !== "department_admin"
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    const {
      title,
      subject,
      instructor,
      day,
      startTime,
      endTime,
      location,
      type,
      academicYear,
      semester,
    } = req.body;

    if (
      !title ||
      !subject ||
      !instructor ||
      !day ||
      !startTime ||
      !endTime ||
      !location ||
      !academicYear
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(subject)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID",
      });
    }

    if (startTime >= endTime) {
      return res.status(400).json({
        success: false,
        message: "End time must be after start time",
      });
    }

    const existingSubject = await Subject.findById(subject);

    if (!existingSubject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found",
      });
    }

    // Department Admin can create schedules for their department only
    if (!(await canManageDepartment(req, existingSubject))) {
      return res.status(403).json({
        success: false,
        message:
          req.user.role === "department_admin"
            ? "You can only create schedules for your department"
            : "Access denied",
      });
    }

    const selectedYear = normalizeAcademicYear(academicYear);
    const subjectYear = normalizeAcademicYear(
      existingSubject.academicYear
    );

    const selectedSemester = normalizeSemester(
      semester || existingSubject.semester || "First"
    );

    const subjectSemester = normalizeSemester(
      existingSubject.semester
    );

    if (
      !selectedYear ||
      !selectedSemester ||
      selectedYear !== subjectYear ||
      selectedSemester !== subjectSemester
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Schedule academic year and semester must match the selected subject",
      });
    }

    const schedule = await Schedule.create({
      title: title.trim(),
      subject,
      instructor: instructor.trim(),
      day,
      startTime,
      endTime,
      location: location.trim(),
      type: type || "Lecture",
      academicYear: existingSubject.academicYear.trim(),
      semester: existingSubject.semester,
    });

    const populatedSchedule = await Schedule.findById(
      schedule._id
    ).populate("subject", subjectFields);

    return res.status(201).json({
      success: true,
      message: "Schedule created successfully",
      schedule: populatedSchedule,
    });
  } catch (error) {
    console.error("Create Schedule Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while creating schedule",
    });
  }
};

// ==================================
// Get All Schedules
// ==================================

const getAllSchedules = async (req, res) => {
  try {
    let subjects = [];

    // Super Admin sees all subjects
    if (isSuperAdmin(req)) {
      subjects = await Subject.find({}).select(
        "_id department academicYear semester"
      );
    } else {
      const user = await getCurrentUser(req);

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      if (user.role === "department_admin") {
        const managedDepartment = normalizeDepartment(
          user.managedDepartment
        );

        if (!managedDepartment) {
          return res.status(403).json({
            success: false,
            message: "No department assigned to this admin",
          });
        }

        const allSubjects = await Subject.find({}).select(
          "_id department academicYear semester"
        );

        subjects = allSubjects.filter(
          (subject) =>
            normalizeDepartment(subject.department) ===
            managedDepartment
        );
      } else if (user.role === "student") {
        const studentDepartment = normalizeDepartment(
          user.department
        );

        const studentYear = normalizeAcademicYear(
          user.academicYear
        );

        const studentSemester = normalizeSemester(
          user.semester
        );

        if (
          !studentDepartment ||
          !studentYear ||
          !studentSemester
        ) {
          return res.status(200).json({
            success: true,
            count: 0,
            schedules: [],
            message: "Student academic information is incomplete",
          });
        }

        const allSubjects = await Subject.find({}).select(
          "_id department academicYear semester"
        );

        subjects = allSubjects.filter((subject) => {
          return (
            normalizeDepartment(subject.department) ===
              studentDepartment &&
            normalizeAcademicYear(subject.academicYear) ===
              studentYear &&
            normalizeSemester(subject.semester) ===
              studentSemester
          );
        });
      } else {
        return res.status(403).json({
          success: false,
          message: "Access denied",
        });
      }
    }

    const subjectIds = subjects.map((subject) => subject._id);

    if (subjectIds.length === 0) {
      return res.status(200).json({
        success: true,
        count: 0,
        schedules: [],
      });
    }

    let schedules = await Schedule.find({
      subject: { $in: subjectIds },
    })
      .populate("subject", subjectFields)
      .sort({ day: 1, startTime: 1 });

    // Students must also match the schedule's academic year and semester
    if (!isSuperAdmin(req)) {
      const user = await getCurrentUser(req);

      if (user && user.role === "student") {
        const studentYear = normalizeAcademicYear(
          user.academicYear
        );

        const studentSemester = normalizeSemester(
          user.semester
        );

        schedules = schedules.filter((lecture) => {
          return (
            lecture.subject &&
            normalizeAcademicYear(lecture.subject.academicYear) ===
              studentYear &&
            normalizeSemester(lecture.subject.semester) ===
              studentSemester &&
            normalizeAcademicYear(lecture.academicYear) ===
              studentYear &&
            normalizeSemester(lecture.semester) ===
              studentSemester
          );
        });
      }
    }

    return res.status(200).json({
      success: true,
      count: schedules.length,
      schedules,
    });
  } catch (error) {
    console.error("Get Schedules Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching schedules",
    });
  }
};

// ==================================
// Update Schedule
// ==================================

const updateSchedule = async (req, res) => {
  try {
    if (
      !isSuperAdmin(req) &&
      req.user.role !== "department_admin"
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid schedule ID",
      });
    }

    const schedule = await Schedule.findById(id);

    if (!schedule) {
      return res.status(404).json({
        success: false,
        message: "Schedule not found",
      });
    }

    const currentSubject = await Subject.findById(schedule.subject);

    if (!currentSubject) {
      return res.status(404).json({
        success: false,
        message: "Current subject not found",
      });
    }

    // Check ownership of the existing schedule
    if (!(await canManageDepartment(req, currentSubject))) {
      return res.status(403).json({
        success: false,
        message: "You cannot update schedules outside your department",
      });
    }

    const allowedFields = [
      "title",
      "subject",
      "instructor",
      "day",
      "startTime",
      "endTime",
      "location",
      "type",
      "academicYear",
      "semester",
    ];

    const nextSubjectId =
      req.body.subject !== undefined
        ? req.body.subject
        : schedule.subject.toString();

    if (!mongoose.Types.ObjectId.isValid(nextSubjectId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID",
      });
    }

    const selectedSubject = await Subject.findById(nextSubjectId);

    if (!selectedSubject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found",
      });
    }

    // Prevent moving a schedule to another department
    if (!(await canManageDepartment(req, selectedSubject))) {
      return res.status(403).json({
        success: false,
        message: "You cannot move schedules to another department",
      });
    }

    const nextAcademicYear =
      req.body.academicYear !== undefined
        ? req.body.academicYear
        : schedule.academicYear;

    const nextSemester =
      req.body.semester !== undefined
        ? req.body.semester
        : schedule.semester;

    if (
      normalizeAcademicYear(nextAcademicYear) !==
        normalizeAcademicYear(selectedSubject.academicYear) ||
      normalizeSemester(nextSemester) !==
        normalizeSemester(selectedSubject.semester)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Schedule academic year and semester must match the selected subject",
      });
    }

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        schedule[field] =
          typeof req.body[field] === "string" &&
          ["title", "instructor", "location"].includes(field)
            ? req.body[field].trim()
            : req.body[field];
      }
    });

    schedule.academicYear = selectedSubject.academicYear.trim();
    schedule.semester = selectedSubject.semester;

    if (schedule.startTime >= schedule.endTime) {
      return res.status(400).json({
        success: false,
        message: "End time must be after start time",
      });
    }

    await schedule.save();

    const updatedSchedule = await Schedule.findById(id).populate(
      "subject",
      subjectFields
    );

    return res.status(200).json({
      success: true,
      message: "Schedule updated successfully",
      schedule: updatedSchedule,
    });
  } catch (error) {
    console.error("Update Schedule Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while updating schedule",
    });
  }
};

// ==================================
// Delete Schedule
// ==================================

const deleteSchedule = async (req, res) => {
  try {
    if (
      !isSuperAdmin(req) &&
      req.user.role !== "department_admin"
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid schedule ID",
      });
    }

    const schedule = await Schedule.findById(id);

    if (!schedule) {
      return res.status(404).json({
        success: false,
        message: "Schedule not found",
      });
    }

    const subject = await Subject.findById(schedule.subject);

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found",
      });
    }

    // Department Admin can delete schedules for their department only
    if (!(await canManageDepartment(req, subject))) {
      return res.status(403).json({
        success: false,
        message: "You cannot delete schedules outside your department",
      });
    }

    await Schedule.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "Schedule deleted successfully",
    });
  } catch (error) {
    console.error("Delete Schedule Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while deleting schedule",
    });
  }
};

module.exports = {
  createSchedule,
  getAllSchedules,
  updateSchedule,
  deleteSchedule,
};
