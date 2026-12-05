
const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const User = require("../models/User");

const {
  normalizeDepartment,
} = require("../utils/academicNormalization");

// ==================================
// Create Notification
// ==================================

const createNotification = async (req, res) => {
  try {
    const {
      user: recipientId,
      title,
      message,
      type,
    } = req.body;

    if (!recipientId || !title || !message) {
      return res.status(400).json({
        success: false,
        message: "User, title and message are required",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(recipientId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    if (
      typeof title !== "string" ||
      !title.trim() ||
      typeof message !== "string" ||
      !message.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Title and message must be valid text",
      });
    }

    const allowedTypes = [
      "assignment",
      "course",
      "schedule",
      "system",
      "general",
    ];

    const notificationType = type || "general";

    if (!allowedTypes.includes(notificationType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification type",
      });
    }

    const recipient = await User.findById(recipientId).select(
      "role department managedDepartment"
    );

    if (!recipient) {
      return res.status(404).json({
        success: false,
        message: "Notification recipient not found",
      });
    }

    if (req.user.role === "department_admin") {
      const managedDepartment = normalizeDepartment(
        req.user.managedDepartment || req.user.department
      );

      const recipientDepartment = normalizeDepartment(
        recipient.department
      );

      if (
        recipient.role !== "student" ||
        !managedDepartment ||
        recipientDepartment !== managedDepartment
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You can only send notifications to students in your department",
        });
      }
    } else if (req.user.role !== "super_admin") {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to create notifications",
      });
    }

    const notification = await Notification.create({
      user: recipient._id,
      title: title.trim(),
      message: message.trim(),
      type: notificationType,
    });

    return res.status(201).json({
      success: true,
      message: "Notification created successfully",
      notification,
    });
  } catch (error) {
    console.error("Create Notification Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while creating notification",
    });
  }
};

// ==================================
// Get My Notifications
// ==================================

const getMyNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({
      user: req.user.id,
    }).sort({
      createdAt: -1,
    });

    const unreadCount = notifications.filter(
      (notification) => !notification.read
    ).length;

    return res.status(200).json({
      success: true,
      count: notifications.length,
      unreadCount,
      notifications,
    });
  } catch (error) {
    console.error("Get Notifications Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching notifications",
    });
  }
};

// ==================================
// Mark Notification As Read
// ==================================

const markAsRead = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID",
      });
    }

    const notification = await Notification.findOneAndUpdate(
      {
        _id: id,
        user: req.user.id,
      },
      {
        $set: { read: true },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification marked as read",
      notification,
    });
  } catch (error) {
    console.error("Mark Notification Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while updating notification",
    });
  }
};

// ==================================
// Mark All Notifications As Read
// ==================================

const markAllAsRead = async (req, res) => {
  try {
    const result = await Notification.updateMany(
      {
        user: req.user.id,
        read: false,
      },
      {
        $set: { read: true },
      }
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error("Mark All Notifications Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while updating notifications",
    });
  }
};

// ==================================
// Delete Notification
// ==================================

const deleteNotification = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID",
      });
    }

    const notification = await Notification.findOneAndDelete({
      _id: id,
      user: req.user.id,
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification deleted successfully",
    });
  } catch (error) {
    console.error("Delete Notification Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while deleting notification",
    });
  }
};

// ==================================
// Delete All Notifications
// ==================================

const deleteAllNotifications = async (req, res) => {
  try {
    const result = await Notification.deleteMany({
      user: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: "All notifications deleted successfully",
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    console.error("Delete All Notifications Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while deleting notifications",
    });
  }
};

// ==================================
// Export Controllers
// ==================================

module.exports = {
  createNotification,
  getMyNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  deleteAllNotifications,
};
