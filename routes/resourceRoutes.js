
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");

const upload = require("../config/upload");

const {
  createResource,
  getAllResources,
  updateResource,
  deleteResource,
} = require("../controllers/resourceController");

// Authentication
router.use(protect);

// Get all resources
router.get("/", getAllResources);

// Admin only
router.post("/", admin, upload.single("file"), createResource);

router.put("/:id", admin, upload.single("file"), updateResource);

router.delete("/:id", admin, deleteResource);

module.exports = router;
