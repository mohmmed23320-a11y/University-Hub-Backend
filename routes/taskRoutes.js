
const express = require("express");
const router = express.Router();

// Middlewares
const protect = require("../middleware/authMiddleware");

// Task Controllers
const {
  createTask,
  getMyTasks,
  updateTask,
  deleteTask,
} = require("../controllers/taskController");

// Task Completion Controllers
const {
  getTaskProgress,
} = require("../controllers/taskCompletionController");

// All routes require authentication
router.use(protect);

// Create Task
router.post("/", createTask);

// Get Tasks
router.get("/", getMyTasks);

// Monitor Academic Task Progress
// Super Admin: All departments
// Department Admin: Own department only
router.get("/:id/progress", getTaskProgress);

// Update Task
router.put("/:id", updateTask);

// Delete Task
router.delete("/:id", deleteTask);

module.exports = router;
