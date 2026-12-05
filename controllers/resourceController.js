
const mongoose = require("mongoose");
const cloudinary = require("cloudinary").v2;
const path = require("path");

const Resource = require("../models/Resource");
const Subject = require("../models/Subject");

const {
  normalizeDepartment,
  normalizeAcademicYear,
  normalizeSemester,
} = require("../utils/academicNormalization");

// ==================================
// Cloudinary Configuration
// ==================================

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const isCloudinaryConfigured = () => {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );
};

// ==================================
// Cloudinary Helpers
// ==================================

const uploadToCloudinary = (file) => {
  return new Promise((resolve, reject) => {
    if (!file?.buffer) {
      return reject(new Error("Uploaded file buffer is missing"));
    }

    const extension = path
      .extname(file.originalname)
      .toLowerCase();

    const isImage = [
      ".jpg",
      ".jpeg",
      ".png",
    ].includes(extension);

    const resourceType = isImage ? "image" : "raw";

    const publicId =
      `resource-${Date.now()}-${Math.round(Math.random() * 1e9)}` +
      (isImage ? "" : extension);

    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "university-hub/resources",
        public_id: publicId,
        resource_type: resourceType,
        overwrite: false,
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }

        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          resourceType,
        });
      }
    );

    stream.end(file.buffer);
  });
};

const deleteFromCloudinary = async (
  publicId,
  resourceType = "raw"
) => {
  if (!publicId || !isCloudinaryConfigured()) {
    return;
  }

  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      invalidate: true,
    });
  } catch (error) {
    console.error("Cloudinary Delete Error:", error);
  }
};

// ==================================
// Permissions
// ==================================

const getManagedDepartment = (user) => {
  return normalizeDepartment(
    user.managedDepartment || user.department
  );
};

const isAllowedToManageSubject = (user, subject) => {
  if (user.role === "super_admin") {
    return true;
  }

  if (user.role !== "department_admin") {
    return false;
  }

  const managedDepartment = getManagedDepartment(user);
  const subjectDepartment = normalizeDepartment(
    subject.department
  );

  return Boolean(
    managedDepartment &&
    subjectDepartment &&
    managedDepartment === subjectDepartment
  );
};

const getSubjectForUser = async (subjectId, user) => {
  if (!mongoose.Types.ObjectId.isValid(subjectId)) {
    return {
      error: "Invalid subject ID",
      status: 400,
    };
  }

  const subject = await Subject.findById(subjectId);

  if (!subject) {
    return {
      error: "Subject not found",
      status: 404,
    };
  }

  if (!isAllowedToManageSubject(user, subject)) {
    return {
      error: "You cannot manage resources for this subject",
      status: 403,
    };
  }

  return { subject };
};

// ==================================
// Create Resource
// ==================================

const createResource = async (req, res) => {
  let uploadedFile = null;

  try {
    const {
      title,
      description,
      subject: subjectId,
      academicYear,
      semester,
      type,
    } = req.body;

    if (!title || !subjectId || !academicYear || !req.file) {
      return res.status(400).json({
        success: false,
        message: "Title, subject, academic year and file are required",
      });
    }

    if (!isCloudinaryConfigured()) {
      return res.status(500).json({
        success: false,
        message: "Cloudinary is not configured",
      });
    }

    const subjectResult = await getSubjectForUser(
      subjectId,
      req.user
    );

    if (subjectResult.error) {
      return res.status(subjectResult.status).json({
        success: false,
        message: subjectResult.error,
      });
    }

    const subject = subjectResult.subject;

    if (
      normalizeAcademicYear(academicYear) !==
      normalizeAcademicYear(subject.academicYear)
    ) {
      return res.status(400).json({
        success: false,
        message: "Academic year does not match the selected subject",
      });
    }

    const resourceSemester = normalizeSemester(
      semester || subject.semester
    );

    if (
      resourceSemester !== normalizeSemester(subject.semester)
    ) {
      return res.status(400).json({
        success: false,
        message: "Semester does not match the selected subject",
      });
    }

    uploadedFile = await uploadToCloudinary(req.file);

    const resource = await Resource.create({
      title: title.trim(),
      description: description || "",
      subject: subject._id,
      academicYear: subject.academicYear,
      semester: subject.semester,
      type: type || "Other",
      fileUrl: uploadedFile.url,
      fileName: req.file.originalname,
      filePublicId: uploadedFile.publicId,
      fileResourceType: uploadedFile.resourceType,
      uploadedBy: req.user.id,
    });

    const populatedResource = await Resource.findById(resource._id)
      .populate(
        "subject",
        "name code department academicYear semester"
      )
      .populate("uploadedBy", "name email");

    return res.status(201).json({
      success: true,
      message: "Resource uploaded successfully",
      resource: populatedResource,
    });
  } catch (error) {
    console.error("Create Resource Error:", error);

    if (uploadedFile?.publicId) {
      await deleteFromCloudinary(
        uploadedFile.publicId,
        uploadedFile.resourceType
      );
    }

    return res.status(500).json({
      success: false,
      message: "Server error while uploading resource",
    });
  }
};

// ==================================
// Get All Resources
// ==================================

const getAllResources = async (req, res) => {
  try {
    const {
      subject,
      academicYear,
      semester,
      type,
    } = req.query;

    const user = req.user;
    const subjectFilter = {};

    if (user.role === "student") {
      const department = normalizeDepartment(user.department);
      const year = normalizeAcademicYear(user.academicYear);
      const studentSemester = normalizeSemester(user.semester);

      if (!department || !year || !studentSemester) {
        return res.status(200).json({
          success: true,
          count: 0,
          resources: [],
        });
      }

      const subjects = await Subject.find({}).select(
        "_id department academicYear semester"
      );

      const allowedSubjectIds = subjects
        .filter((item) => {
          return (
            normalizeDepartment(item.department) === department &&
            normalizeAcademicYear(item.academicYear) === year &&
            normalizeSemester(item.semester) === studentSemester
          );
        })
        .map((item) => item._id);

      subjectFilter.subject = {
        $in: allowedSubjectIds,
      };
    } else if (user.role === "department_admin") {
      const department = getManagedDepartment(user);

      if (!department) {
        return res.status(403).json({
          success: false,
          message: "No department assigned to this admin",
        });
      }

      const subjects = await Subject.find({}).select(
        "_id department"
      );

      const allowedSubjectIds = subjects
        .filter(
          (item) =>
            normalizeDepartment(item.department) === department
        )
        .map((item) => item._id);

      subjectFilter.subject = {
        $in: allowedSubjectIds,
      };
    } else if (user.role !== "super_admin") {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    if (subject) {
      if (!mongoose.Types.ObjectId.isValid(subject)) {
        return res.status(400).json({
          success: false,
          message: "Invalid subject ID",
        });
      }

      if (subjectFilter.subject) {
        const allowedIds = subjectFilter.subject.$in;

        const isAllowed = allowedIds.some(
          (id) => id.toString() === subject
        );

        if (!isAllowed) {
          return res.status(200).json({
            success: true,
            count: 0,
            resources: [],
          });
        }
      }

      subjectFilter.subject = subject;
    }

    const filter = { ...subjectFilter };

    if (type) {
      filter.type = type;
    }

    let resources = await Resource.find(filter)
      .populate(
        "subject",
        "name code department academicYear semester"
      )
      .populate("uploadedBy", "name")
      .sort({ createdAt: -1 });

    const requestedYear = academicYear
      ? normalizeAcademicYear(academicYear)
      : user.role === "student"
        ? normalizeAcademicYear(user.academicYear)
        : null;

    if (requestedYear) {
      resources = resources.filter(
        (item) =>
          normalizeAcademicYear(item.academicYear) === requestedYear
      );
    }

    const requestedSemester = semester
      ? normalizeSemester(semester)
      : user.role === "student"
        ? normalizeSemester(user.semester)
        : null;

    if (requestedSemester) {
      resources = resources.filter(
        (item) =>
          normalizeSemester(item.semester) === requestedSemester
      );
    }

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

// ==================================
// Update Resource
// ==================================

const updateResource = async (req, res) => {
  let uploadedFile = null;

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

    const currentSubject = await Subject.findById(resource.subject);

    if (!currentSubject) {
      return res.status(404).json({
        success: false,
        message: "Resource subject not found",
      });
    }

    if (!isAllowedToManageSubject(req.user, currentSubject)) {
      return res.status(403).json({
        success: false,
        message: "You cannot manage this resource",
      });
    }

    const nextSubjectId = req.body.subject || resource.subject;

    const subjectResult = await getSubjectForUser(
      nextSubjectId,
      req.user
    );

    if (subjectResult.error) {
      return res.status(subjectResult.status).json({
        success: false,
        message: subjectResult.error,
      });
    }

    const nextSubject = subjectResult.subject;

    const nextAcademicYear =
      req.body.academicYear || nextSubject.academicYear;

    const nextSemester =
      req.body.semester || nextSubject.semester;

    if (
      normalizeAcademicYear(nextAcademicYear) !==
      normalizeAcademicYear(nextSubject.academicYear)
    ) {
      return res.status(400).json({
        success: false,
        message: "Academic year does not match the selected subject",
      });
    }

    if (
      normalizeSemester(nextSemester) !==
      normalizeSemester(nextSubject.semester)
    ) {
      return res.status(400).json({
        success: false,
        message: "Semester does not match the selected subject",
      });
    }

    if (req.body.title !== undefined) {
      if (
        typeof req.body.title !== "string" ||
        !req.body.title.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Resource title cannot be empty",
        });
      }

      resource.title = req.body.title.trim();
    }

    if (req.body.description !== undefined) {
      resource.description = req.body.description;
    }

    if (req.body.type !== undefined) {
      resource.type = req.body.type;
    }

    resource.subject = nextSubject._id;
    resource.academicYear = nextSubject.academicYear;
    resource.semester = nextSubject.semester;

    const oldPublicId = resource.filePublicId;
    const oldResourceType = resource.fileResourceType || "raw";

    if (req.file) {
      if (!isCloudinaryConfigured()) {
        return res.status(500).json({
          success: false,
          message: "Cloudinary is not configured",
        });
      }

      uploadedFile = await uploadToCloudinary(req.file);

      resource.fileUrl = uploadedFile.url;
      resource.fileName = req.file.originalname;
      resource.filePublicId = uploadedFile.publicId;
      resource.fileResourceType = uploadedFile.resourceType;
    }

    await resource.save();

    // Delete the previous Cloudinary file only after DB save succeeds.
    if (req.file && oldPublicId) {
      await deleteFromCloudinary(
        oldPublicId,
        oldResourceType
      );
    }

    const updatedResource = await Resource.findById(resource._id)
      .populate(
        "subject",
        "name code department academicYear semester"
      )
      .populate("uploadedBy", "name email");

    return res.status(200).json({
      success: true,
      message: "Resource updated successfully",
      resource: updatedResource,
    });
  } catch (error) {
    console.error("Update Resource Error:", error);

    if (uploadedFile?.publicId) {
      await deleteFromCloudinary(
        uploadedFile.publicId,
        uploadedFile.resourceType
      );
    }

    return res.status(500).json({
      success: false,
      message: "Server error while updating resource",
    });
  }
};

// ==================================
// Delete Resource
// ==================================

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

    const subject = await Subject.findById(resource.subject);

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Resource subject not found",
      });
    }

    if (!isAllowedToManageSubject(req.user, subject)) {
      return res.status(403).json({
        success: false,
        message: "You cannot delete this resource",
      });
    }

    await Resource.findByIdAndDelete(id);

    if (resource.filePublicId) {
      await deleteFromCloudinary(
        resource.filePublicId,
        resource.fileResourceType || "raw"
      );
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
