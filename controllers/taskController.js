
const mongoose = require("mongoose");

const Task = require("../models/Task");
const TaskCompletion = require("../models/TaskCompletion");
const User = require("../models/User");

const {
  normalizeDepartment,
} = require("../utils/academicNormalization");

// ==================================
// Get Current User
// ==================================

const getCurrentUser = async (req) => {
  if (!req.user?.id || !mongoose.isValidObjectId(req.user.id)) {
    return null;
  }

  return User.findById(req.user.id).select(
    "name email role department managedDepartment"
  );
};

// ==================================
// Get Managed Department
// ==================================

const getManagedDepartment = (user) => {
  return normalizeDepartment(
    user.managedDepartment || user.department
  );
};

// ==================================
// Create Task
// ==================================

const createTask = async (req, res) => {
  try {
    const currentUser = await getCurrentUser(req);

    if (!currentUser) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    const {
      title,
      description,
      dueDate,
      priority,
      type,
      department,
    } = req.body;

    if (typeof title !== "string" || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: "Task title is required",
      });
    }

    const taskPriority = priority || "Medium";

    if (!["Low", "Medium", "High"].includes(taskPriority)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task priority",
      });
    }

    if (
      dueDate &&
      Number.isNaN(new Date(dueDate).getTime())
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid due date",
      });
    }

    const taskData = {
      title: title.trim(),
      description: description || "",
      dueDate: dueDate || null,
      priority: taskPriority,
      status: "Pending",
      user: currentUser._id,
    };

    // Student: Personal Tasks Only
    if (currentUser.role === "student") {
      if (type && type !== "personal") {
        return res.status(403).json({
          success: false,
          message: "Students can only create personal tasks",
        });
      }

      taskData.type = "personal";
    }

    // Department Admin: Academic Tasks for Own Department
    else if (currentUser.role === "department_admin") {
      const managedDepartment = getManagedDepartment(currentUser);

      if (!managedDepartment) {
        return res.status(403).json({
          success: false,
          message: "No department assigned to this admin",
        });
      }

      if (type && type !== "academic") {
        return res.status(403).json({
          success: false,
          message: "Department Admin can only create academic tasks",
        });
      }

      taskData.type = "academic";
      taskData.department = managedDepartment;
      taskData.createdBy = currentUser._id;
    }

    // Super Admin: Academic Tasks for Any Department
    else if (currentUser.role === "super_admin") {
      if (type && type !== "academic") {
        return res.status(403).json({
          success: false,
          message: "Super Admin can only create academic tasks here",
        });
      }

      const normalizedDepartment = normalizeDepartment(department);

      if (!normalizedDepartment) {
        return res.status(400).json({
          success: false,
          message: "A valid department is required",
        });
      }

      taskData.type = "academic";
      taskData.department = normalizedDepartment;
      taskData.createdBy = currentUser._id;
    } else {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    const task = await Task.create(taskData);

    return res.status(201).json({
      success: true,
      message: "Task created successfully",
      task,
    });
  } catch (error) {
    console.error("Create Task Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while creating task",
    });
  }
};

// ==================================
// Get Tasks
// ==================================

const getMyTasks = async (req, res) => {
  try {
    const currentUser = await getCurrentUser(req);

    if (!currentUser) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    let query = {};

    if (currentUser.role === "student") {
      const department = normalizeDepartment(currentUser.department);

      query = {
        $or: [
          {
            type: "personal",
            user: currentUser._id,
          },
          ...(department
            ? [
                {
                  type: "academic",
                  department,
                },
              ]
            : []),
        ],
      };
    } else if (currentUser.role === "department_admin") {
      const department = getManagedDepartment(currentUser);

      if (!department) {
        return res.status(403).json({
          success: false,
          message: "No department assigned to this admin",
        });
      }

      query = {
        type: "academic",
        department,
      };
    } else if (currentUser.role === "super_admin") {
      query = {
        type: "academic",
      };
    } else {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    const tasks = await Task.find(query).sort({
      dueDate: 1,
      createdAt: -1,
    });

    // Student gets an individual completion status for each academic task.
    if (currentUser.role === "student") {
      const academicTaskIds = tasks
        .filter((task) => task.type === "academic")
        .map((task) => task._id);

      const completions = await TaskCompletion.find({
        user: currentUser._id,
        task: { $in: academicTaskIds },
      });

      const completionMap = new Map(
        completions.map((completion) => [
          completion.task.toString(),
          completion,
        ])
      );

      const formattedTasks = tasks.map((task) => {
        const taskObject = task.toObject();

        if (task.type === "personal") {
          return taskObject;
        }

        const completion = completionMap.get(
          task._id.toString()
        );

        return {
          ...taskObject,
          status: completion?.status || "Pending",
          completionId: completion?._id || null,
          completedAt: completion?.completedAt || null,
        };
      });

      return res.status(200).json({
        success: true,
        count: formattedTasks.length,
        tasks: formattedTasks,
      });
    }

    return res.status(200).json({
      success: true,
      count: tasks.length,
      tasks,
    });
  } catch (error) {
    console.error("Get Tasks Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching tasks",
    });
  }
};

// ==================================
// Update Task
// ==================================

const updateTask = async (req, res) => {
  try {
    const currentUser = await getCurrentUser(req);

    if (!currentUser) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID",
      });
    }

    const { status } = req.body;

    // Student can update completion of an academic task only for themselves.
    if (currentUser.role === "student") {
      const task = await Task.findOne({
        _id: id,
        type: "academic",
        department: normalizeDepartment(currentUser.department),
      });

      if (task) {
        if (
          !["Pending", "In Progress", "Completed"].includes(status)
        ) {
          return res.status(400).json({
            success: false,
            message: "A valid task status is required",
          });
        }

        const completionData = {
          status,
          completedAt:
            status === "Completed" ? new Date() : null,
        };

        const completion = await TaskCompletion.findOneAndUpdate(
          {
            task: task._id,
            user: currentUser._id,
          },
          {
            $set: completionData,
            $setOnInsert: {
              task: task._id,
              user: currentUser._id,
            },
          },
          {
            new: true,
            upsert: true,
            runValidators: true,
            setDefaultsOnInsert: true,
          }
        );

        return res.status(200).json({
          success: true,
          message: "Your task progress updated successfully",
          completion,
        });
      }

      // Personal tasks belong to the student only.
      const personalTask = await Task.findOne({
        _id: id,
        type: "personal",
        user: currentUser._id,
      });

      if (!personalTask) {
        return res.status(404).json({
          success: false,
          message: "Task not found or access denied",
        });
      }

      const allowedFields = [
        "title",
        "description",
        "dueDate",
        "priority",
        "status",
      ];

      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          personalTask[field] = req.body[field];
        }
      }

      if (
        typeof personalTask.title !== "string" ||
        !personalTask.title.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Task title cannot be empty",
        });
      }

      if (!["Low", "Medium", "High"].includes(personalTask.priority)) {
        return res.status(400).json({
          success: false,
          message: "Invalid task priority",
        });
      }

      if (
        !["Pending", "In Progress", "Completed"].includes(
          personalTask.status
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid task status",
        });
      }

      personalTask.title = personalTask.title.trim();

      await personalTask.save();

      return res.status(200).json({
        success: true,
        message: "Personal task updated successfully",
        task: personalTask,
      });
    }

    // Admins can update shared academic task details.
    if (
      !["super_admin", "department_admin"].includes(currentUser.role)
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    const query = {
      _id: id,
      type: "academic",
    };

    if (currentUser.role === "department_admin") {
      const department = getManagedDepartment(currentUser);

      if (!department) {
        return res.status(403).json({
          success: false,
          message: "No department assigned to this admin",
        });
      }

      query.department = department;
    }

    const task = await Task.findOne(query);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found or access denied",
      });
    }

    // Shared academic task status must not be changed by admins.
    if (status !== undefined) {
      return res.status(400).json({
        success: false,
        message: "Academic task progress is tracked per student",
      });
    }

    const allowedFields = [
      "title",
      "description",
      "dueDate",
      "priority",
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        task[field] = req.body[field];
      }
    }

    if (typeof task.title !== "string" || !task.title.trim()) {
      return res.status(400).json({
        success: false,
        message: "Task title cannot be empty",
      });
    }

    if (!["Low", "Medium", "High"].includes(task.priority)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task priority",
      });
    }

    if (
      task.dueDate &&
      Number.isNaN(new Date(task.dueDate).getTime())
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid due date",
      });
    }

    task.title = task.title.trim();

    await task.save();

    return res.status(200).json({
      success: true,
      message: "Academic task updated successfully",
      task,
    });
  } catch (error) {
    console.error("Update Task Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while updating task",
    });
  }
};

// ==================================
// Delete Task
// ==================================

const deleteTask = async (req, res) => {
  try {
    const currentUser = await getCurrentUser(req);

    if (!currentUser) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID",
      });
    }

    let query = {
      _id: id,
    };

    if (currentUser.role === "student") {
      query.type = "personal";
      query.user = currentUser._id;
    } else if (currentUser.role === "department_admin") {
      const department = getManagedDepartment(currentUser);

      if (!department) {
        return res.status(403).json({
          success: false,
          message: "No department assigned to this admin",
        });
      }

      query.type = "academic";
      query.department = department;
    } else if (currentUser.role === "super_admin") {
      query.type = "academic";
    } else {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    const task = await Task.findOneAndDelete(query);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found or access denied",
      });
    }

    // Remove individual completion records when the task is deleted.
    if (task.type === "academic") {
      await TaskCompletion.deleteMany({
        task: task._id,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Task deleted successfully",
    });
  } catch (error) {
    console.error("Delete Task Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while deleting task",
    });
  }
};

// ==================================
// Export Controllers
// ==================================

module.exports = {
  createTask,
  getMyTasks,
  updateTask,
  deleteTask,
};
