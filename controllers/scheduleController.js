
const mongoose = require("mongoose");
const Schedule = require("../models/Schedule");
const Subject = require("../models/Subject");

// ==================================
// Create Schedule
// ==================================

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

    const schedule = await Schedule.create({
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
    });

    const populatedSchedule = await Schedule.findById(schedule._id)
      .populate("subject", "name code");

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
    const schedules = await Schedule.find()
      .populate("subject", "name code")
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


// ==================================
// Update Schedule
// ==================================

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

    if (
      req.body.subject !== undefined &&
      !mongoose.Types.ObjectId.isValid(req.body.subject)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID",
      });
    }

    if (req.body.subject !== undefined) {
      const existingSubject = await Subject.findById(req.body.subject);

      if (!existingSubject) {
        return res.status(404).json({
          success: false,
          message: "Subject not found",
        });
      }
    }

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        schedule[field] = req.body[field];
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
      .populate("subject", "name code");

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


// ==================================
// Export Controllers
// ==================================

module.exports = {
  createSchedule,
  getAllSchedules,
  updateSchedule,
  deleteSchedule,
};
