
const express = require("express");
const router = express.Router();

// Middlewares
const protect = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");

// Controllers
const {
  createNotification,
  getMyNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  deleteAllNotifications,
} = require("../controllers/notificationController");

// All Routes Require Authentication
router.use(protect);

// Create Notification (Admin Only)
router.post("/", admin, createNotification);

// Get My Notifications
router.get("/", getMyNotifications);

// Mark All As Read
router.patch("/read-all", markAllAsRead);

// Mark One Notification As Read
router.patch("/:id/read", markAsRead);

// Delete All Notifications
router.delete("/all", deleteAllNotifications);

// Delete One Notification
router.delete("/:id", deleteNotification);

module.exports = router;
