
const mongoose = require("mongoose");
const Schedule = require("../models/Schedule");
const Subject = require("../models/Subject");
const User = require("../models/User");

// الحقول التي نحتاجها عند عرض المادة المرتبطة بالمحاضرة
const subjectFields = "name code department academicYear semester";

// إنشاء محاضرة - الأدمن فقط
const createSchedule = async (req, res) => {
  try {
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

    const selectedSemester =
      semester || existingSubject.semester || "First";

    if (
      existingSubject.academicYear !== academicYear ||
      existingSubject.semester !== selectedSemester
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
      academicYear,
      semester: selectedSemester,
    });

    const populatedSchedule = await Schedule.findById(schedule._id)
      .populate("subject", subjectFields);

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

// عرض المحاضرات:
// الأدمن يرى جميع المحاضرات.
// الطالب يرى محاضرات مواد قسمه وسنته وترمه فقط.
const getAllSchedules = async (req, res) => {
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
          schedules: [],
        });
      }

      const studentSubjects = await Subject.find({
        department: user.department,
        academicYear: user.academicYear,
        semester: user.semester,
      }).select("_id");

      const subjectIds = studentSubjects.map(
        (subject) => subject._id
      );

      filter = {
        subject: { $in: subjectIds },
        academicYear: user.academicYear,
        semester: user.semester,
      };
    }

    const schedules = await Schedule.find(filter)
      .populate("subject", subjectFields)
      .sort({ day: 1, startTime: 1 });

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

// تعديل محاضرة - الأدمن فقط
const updateSchedule = async (req, res) => {
  try {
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

    const nextAcademicYear =
      req.body.academicYear !== undefined
        ? req.body.academicYear
        : schedule.academicYear;

    const nextSemester =
      req.body.semester !== undefined
        ? req.body.semester
        : schedule.semester;

    if (
      selectedSubject.academicYear !== nextAcademicYear ||
      selectedSubject.semester !== nextSemester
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

    if (schedule.startTime >= schedule.endTime) {
      return res.status(400).json({
        success: false,
        message: "End time must be after start time",
      });
    }

    await schedule.save();

    const updatedSchedule = await Schedule.findById(id)
      .populate("subject", subjectFields);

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

// حذف محاضرة - الأدمن فقط
const deleteSchedule = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid schedule ID",
      });
    }

    const schedule = await Schedule.findByIdAndDelete(id);

    if (!schedule) {
      return res.status(404).json({
        success: false,
        message: "Schedule not found",
      });
    }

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
