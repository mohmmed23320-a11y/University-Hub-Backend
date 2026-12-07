
const mongoose = require("mongoose");

const Task = require("../models/Task");
const TaskCompletion = require("../models/TaskCompletion");
const User = require("../models/User");

const {
  normalizeDepartment,
  getDepartmentValues,
} = require("../utils/academicNormalization");

// ==================================
// Get Academic Task Progress
// ==================================

const getTaskProgress = async (req, res) => {
  try {
    if (!["super_admin", "department_admin"].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID",
      });
    }

    const task = await Task.findOne({
      _id: id,
      type: "academic",
    });

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Academic task not found",
      });
    }

    const taskDepartment = normalizeDepartment(task.department);

    // Department Admin can monitor own department only.
    if (req.user.role === "department_admin") {
      const adminDepartment = normalizeDepartment(
        req.user.managedDepartment || req.user.department
      );

      if (!adminDepartment || adminDepartment !== taskDepartment) {
        return res.status(403).json({
          success: false,
          message: "You can only monitor your department tasks",
        });
      }
    }

    // Get students belonging to the task department.
    const students = await User.find({
      role: "student",
      department: { $in: getDepartmentValues(task.department) },
    })
      .select("_id name email department")
      .lean();

    const studentIds = students.map((student) => student._id);

    const completions = studentIds.length
      ? await TaskCompletion.find({
          task: task._id,
          user: { $in: studentIds },
        }).lean()
      : [];

    const completionMap = new Map(
      completions.map((completion) => [
        completion.user.toString(),
        completion,
      ])
    );

    const studentProgress = students.map((student) => {
      const completion = completionMap.get(
        student._id.toString()
      );

      return {
        studentId: student._id,
        name: student.name,
        email: student.email,
        status: completion?.status || "Pending",
        completedAt: completion?.completedAt || null,
      };
    });

    const completed = studentProgress.filter(
      (student) => student.status === "Completed"
    ).length;

    const inProgress = studentProgress.filter(
      (student) => student.status === "In Progress"
    ).length;

    const pending = studentProgress.filter(
      (student) => student.status === "Pending"
    ).length;

    return res.status(200).json({
      success: true,
      task: {
        _id: task._id,
        title: task.title,
        department: task.department,
        dueDate: task.dueDate,
      },
      summary: {
        totalStudents: students.length,
        completed,
        inProgress,
        pending,
        completionPercentage:
          students.length > 0
            ? Math.round((completed / students.length) * 100)
            : 0,
      },
      students: studentProgress,
    });
  } catch (error) {
    console.error("Get Task Progress Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching task progress",
    });
  }
};

module.exports = {
  getTaskProgress,
};
