
const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");

const Resource = require("../models/Resource");
const Subject = require("../models/Subject");

// Create Resource
const createResource = async (req, res) => {
  try {
    const {
      title,
      description,
      subject,
      academicYear,
      semester,
      type,
    } = req.body;

    if (
      !title ||
      !subject ||
      !academicYear ||
      !req.file
    ) {
      if (req.file) {
        fs.unlinkSync(req.file.path);
      }

      return res.status(400).json({
        success: false,
        message: "Title, subject, academic year and file are required",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(subject)) {
      fs.unlinkSync(req.file.path);

      return res.status(400).json({
        success: false,
        message: "Invalid subject ID",
      });
    }

    const existingSubject = await Subject.findById(subject);

    if (!existingSubject) {
      fs.unlinkSync(req.file.path);

      return res.status(404).json({
        success: false,
        message: "Subject not found",
      });
    }

    const resource = await Resource.create({
      title,
      description,
      subject,
      academicYear,
      semester,
      type,
      fileUrl: `/uploads/${req.file.filename}`,
      fileName: req.file.originalname,
      uploadedBy: req.user.id,
    });

    const populatedResource = await Resource.findById(resource._id)
      .populate("subject", "name code")
      .populate("uploadedBy", "name email");

    return res.status(201).json({
      success: true,
      message: "Resource uploaded successfully",
      resource: populatedResource,
    });
  } catch (error) {
    console.error("Create Resource Error:", error);

    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    return res.status(500).json({
      success: false,
      message: "Server error while uploading resource",
    });
  }
};

// Get All Resources
const getAllResources = async (req, res) => {
  try {
    const { subject, academicYear, semester, type } = req.query;

    const filter = {};

    if (subject) filter.subject = subject;
    if (academicYear) filter.academicYear = academicYear;
    if (semester) filter.semester = semester;
    if (type) filter.type = type;

    const resources = await Resource.find(filter)
      .populate("subject", "name code")
      .populate("uploadedBy", "name")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: resources.length,
      resources,
    });
  } catch (error) {
    console.error("Get Resources Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching resources",
    });
  }
};

// Update Resource
const updateResource = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid resource ID",
      });
    }

    const resource = await Resource.findById(id);

    if (!resource) {
      return res.status(404).json({
        success: false,
        message: "Resource not found",
      });
    }

    const allowedFields = [
      "title",
      "description",
      "subject",
      "academicYear",
      "semester",
      "type",
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        resource[field] = req.body[field];
      }
    }

    if (req.file) {
      const oldFilePath = path.join(
        process.cwd(),
        resource.fileUrl.replace(/^\/+/, "")
      );

      resource.fileUrl = `/uploads/${req.file.filename}`;
      resource.fileName = req.file.originalname;

      await resource.save();

      if (fs.existsSync(oldFilePath)) {
        fs.unlinkSync(oldFilePath);
      }
    } else {
      await resource.save();
    }

    if (!mongoose.Types.ObjectId.isValid(resource.subject)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID",
      });
    }

    const existingSubject = await Subject.findById(resource.subject);

    if (!existingSubject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found",
      });
    }

    const updatedResource = await Resource.findById(resource._id)
      .populate("subject", "name code")
      .populate("uploadedBy", "name email");

    return res.status(200).json({
      success: true,
      message: "Resource updated successfully",
      resource: updatedResource,
    });
  } catch (error) {
    console.error("Update Resource Error:", error);

    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    return res.status(500).json({
      success: false,
      message: "Server error while updating resource",
    });
  }
};

// Delete Resource
const deleteResource = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid resource ID",
      });
    }

    const resource = await Resource.findById(id);

    if (!resource) {
      return res.status(404).json({
        success: false,
        message: "Resource not found",
      });
    }

    const filePath = path.join(
      process.cwd(),
      resource.fileUrl.replace(/^\/+/, "")
    );

    await Resource.findByIdAndDelete(id);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    return res.status(200).json({
      success: true,
      message: "Resource deleted successfully",
    });
  } catch (error) {
    console.error("Delete Resource Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while deleting resource",
    });
  }
};

module.exports = {
  createResource,
  getAllResources,
  updateResource,
  deleteResource,
};
