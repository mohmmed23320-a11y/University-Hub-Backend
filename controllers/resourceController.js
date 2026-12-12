const mongoose = require("mongoose");
const cloudinary = require("cloudinary").v2;
const path = require("path");

const Resource = require("../models/Resource");
const ResourceChunk = require("../models/ResourceChunk");
const Subject = require("../models/Subject");

const { extractPdfPages } = require("../services/pdfExtractor");
const {
  indexPdfResource,
} = require("../services/resourceIndexingService");

const {
  normalizeDepartment,
  normalizeAcademicYear,
  normalizeSemester,
  getDepartmentValues,
  getAcademicYearValues,
  getSemesterValues,
} = require("../utils/academicNormalization");

const VALID_SEMESTERS = ["First", "Second", "Summer"];

const VALID_RESOURCE_TYPES = [
  "Lecture",
  "Summary",
  "Book",
  "Exam",
  "Other",
];

// ==================================
// Cloudinary Configuration
// ==================================

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const isCloudinaryConfigured = () =>
  Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );

// ==================================
// Cloudinary Helpers
// ==================================

const uploadToCloudinary = (file) =>
  new Promise((resolve, reject) => {
    if (!file?.buffer || !Buffer.isBuffer(file.buffer)) {
      return reject(
        new Error("Uploaded file buffer is missing")
      );
    }

    const extension = path
      .extname(file.originalname)
      .toLowerCase();

    const isImage = [".jpg", ".jpeg", ".png"].includes(
      extension
    );

    const resourceType = isImage ? "image" : "raw";

    const publicId =
      `resource-${Date.now()}-${Math.round(
        Math.random() * 1e9
      )}` + (isImage ? "" : extension);

    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "university-hub/resources",
        public_id: publicId,
        resource_type: resourceType,
        overwrite: false,
      },
      (error, result) => {
        if (error) return reject(error);

        if (!result?.secure_url || !result?.public_id) {
          return reject(
            new Error("Invalid Cloudinary upload response")
          );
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

const deleteFromCloudinary = async (
  publicId,
  resourceType = "raw"
) => {
  if (!publicId || !isCloudinaryConfigured()) return;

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
// PDF Helpers
// ==================================

const isPdfFile = (fileName) =>
  path.extname(fileName || "").toLowerCase() === ".pdf";

const indexPdfSafely = async (
  resource,
  subject,
  fileBuffer
) => {
  try {
    const pages = await extractPdfPages(fileBuffer);

    const result = await indexPdfResource(
      resource,
      subject,
      pages
    );

    return {
      status: "completed",
      chunksCount: result.chunksCount,
      pagesCount: result.pagesCount,
    };
  } catch (error) {
    console.error("PDF Indexing Error:", error);

    // The resource now points to the new file.
    // Remove old chunks to prevent AI from using stale content.
    try {
      await ResourceChunk.deleteMany({
        resource: resource._id,
      });
    } catch (cleanupError) {
      console.error(
        "PDF Chunk Cleanup Error:",
        cleanupError
      );
    }

    return {
      status: "failed",
      message:
        "The file was uploaded, but AI indexing could not be completed.",
    };
  }
};

// ==================================
// Permissions
// ==================================

const getManagedDepartment = (user) =>
  normalizeDepartment(
    user.managedDepartment || user.department
  );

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
  let createdResourceId = null;

  try {
    const {
      title,
      description,
      subject: subjectId,
      academicYear,
      semester,
      type,
    } = req.body;

    if (
      typeof title !== "string" ||
      !title.trim() ||
      !subjectId ||
      !academicYear ||
      !req.file
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Title, subject, academic year and file are required",
      });
    }

    if (
      type !== undefined &&
      !VALID_RESOURCE_TYPES.includes(type)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid resource type",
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

    const normalizedYear =
      normalizeAcademicYear(academicYear);

    const subjectYear = normalizeAcademicYear(
      subject.academicYear
    );

    if (
      !normalizedYear ||
      normalizedYear !== subjectYear
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Academic year does not match the selected subject",
      });
    }

    const resourceSemester = normalizeSemester(
      semester || subject.semester
    );

    const subjectSemester = normalizeSemester(
      subject.semester
    );

    if (
      !VALID_SEMESTERS.includes(resourceSemester) ||
      resourceSemester !== subjectSemester
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Semester does not match the selected subject",
      });
    }

    uploadedFile = await uploadToCloudinary(req.file);

    const resource = await Resource.create({
      title: title.trim(),
      description:
        typeof description === "string"
          ? description.trim()
          : "",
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

    createdResourceId = resource._id;

    let aiIndexing = {
      status: "not_applicable",
    };

    if (isPdfFile(req.file.originalname)) {
      aiIndexing = await indexPdfSafely(
        resource,
        subject,
        req.file.buffer
      );
    }

    const populatedResource = await Resource.findById(
      resource._id
    )
      .populate(
        "subject",
        "name code department academicYear semester"
      )
      .populate("uploadedBy", "name email");

    return res.status(201).json({
      success: true,
      message: "Resource uploaded successfully",
      resource: populatedResource,
      aiIndexing,
    });
  } catch (error) {
    console.error("Create Resource Error:", error);

    let canDeleteUploadedFile = !createdResourceId;

    if (createdResourceId) {
      try {
        await ResourceChunk.deleteMany({
          resource: createdResourceId,
        });

        await Resource.findByIdAndDelete(
          createdResourceId
        );

        canDeleteUploadedFile = true;
      } catch (rollbackError) {
        console.error(
          "Create Resource Rollback Error:",
          rollbackError
        );
      }
    }

    if (canDeleteUploadedFile && uploadedFile?.publicId) {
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

    // Student access is restricted to their own
    // department, academic year and semester.
    if (user.role === "student") {
      const department = normalizeDepartment(
        user.department
      );

      const year = normalizeAcademicYear(
        user.academicYear
      );

      const studentSemester = normalizeSemester(
        user.semester
      );

      if (
        !department ||
        !year ||
        !VALID_SEMESTERS.includes(studentSemester)
      ) {
        return res.status(200).json({
          success: true,
          count: 0,
          resources: [],
        });
      }

      const allowedSubjects = await Subject.find({
        department: {
          $in: getDepartmentValues(user.department),
        },
        academicYear: {
          $in: getAcademicYearValues(
            user.academicYear
          ),
        },
        semester: {
          $in: getSemesterValues(user.semester),
        },
      })
        .select("_id")
        .lean();

      subjectFilter.subject = {
        $in: allowedSubjects.map((item) => item._id),
      };
    } else if (user.role === "department_admin") {
      const department = getManagedDepartment(user);

      if (!department) {
        return res.status(403).json({
          success: false,
          message:
            "No department assigned to this admin",
        });
      }

      const allowedSubjects = await Subject.find({
        department: {
          $in: getDepartmentValues(
            user.managedDepartment || user.department
          ),
        },
      })
        .select("_id")
        .lean();

      subjectFilter.subject = {
        $in: allowedSubjects.map((item) => item._id),
      };
    } else if (user.role !== "super_admin") {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    // Optional subject filter.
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

    // Optional resource type filter.
    if (type) {
      if (!VALID_RESOURCE_TYPES.includes(type)) {
        return res.status(400).json({
          success: false,
          message: "Invalid resource type",
        });
      }

      filter.type = type;
    }

    // Students cannot override their own academic year.
    const requestedYear =
      user.role === "student"
        ? user.academicYear
        : academicYear;

    // Students cannot override their own semester.
    const requestedSemester =
      user.role === "student"
        ? user.semester
        : semester;

    if (requestedYear) {
      const normalizedYear =
        normalizeAcademicYear(requestedYear);

      const yearValues =
        getAcademicYearValues(requestedYear);

      if (!normalizedYear || !yearValues.length) {
        return res.status(400).json({
          success: false,
          message: "Invalid academic year",
        });
      }

      filter.academicYear = {
        $in: yearValues,
      };
    }

    if (requestedSemester) {
      const normalizedSemester =
        normalizeSemester(requestedSemester);

      const semesterValues =
        getSemesterValues(requestedSemester);

      if (
        !VALID_SEMESTERS.includes(normalizedSemester) ||
        !semesterValues.length
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid semester",
        });
      }

      filter.semester = {
        $in: semesterValues,
      };
    }

    const resources = await Resource.find(filter)
      .populate(
        "subject",
        "name code department academicYear semester"
      )
      .populate("uploadedBy", "name")
      .sort({ createdAt: -1 })
      .lean();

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
  let databaseSaved = false;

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

    const currentSubject = await Subject.findById(
      resource.subject
    );

    if (!currentSubject) {
      return res.status(404).json({
        success: false,
        message: "Resource subject not found",
      });
    }

    if (
      !isAllowedToManageSubject(
        req.user,
        currentSubject
      )
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot manage this resource",
      });
    }

    const nextSubjectId =
      req.body.subject || resource.subject;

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
      req.body.academicYear ||
      nextSubject.academicYear;

    const nextSemester =
      req.body.semester ||
      nextSubject.semester;

    const normalizedYear =
      normalizeAcademicYear(nextAcademicYear);

    const subjectYear = normalizeAcademicYear(
      nextSubject.academicYear
    );

    if (
      !normalizedYear ||
      normalizedYear !== subjectYear
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Academic year does not match the selected subject",
      });
    }

    const normalizedSemester =
      normalizeSemester(nextSemester);

    const subjectSemester = normalizeSemester(
      nextSubject.semester
    );

    if (
      !VALID_SEMESTERS.includes(normalizedSemester) ||
      normalizedSemester !== subjectSemester
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Semester does not match the selected subject",
      });
    }

    // Validate title.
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

    // Validate description.
    if (req.body.description !== undefined) {
      if (typeof req.body.description !== "string") {
        return res.status(400).json({
          success: false,
          message: "Invalid resource description",
        });
      }

      resource.description =
        req.body.description.trim();
    }

    // Validate resource type.
    if (req.body.type !== undefined) {
      if (
        !VALID_RESOURCE_TYPES.includes(req.body.type)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid resource type",
        });
      }

      resource.type = req.body.type;
    }

    const subjectChanged =
      resource.subject.toString() !==
      nextSubject._id.toString();

    const oldPublicId = resource.filePublicId;
    const oldResourceType =
      resource.fileResourceType || "raw";

    resource.subject = nextSubject._id;
    resource.academicYear = nextSubject.academicYear;
    resource.semester = nextSubject.semester;

    let aiIndexing = {
      status: "not_changed",
    };

    // Upload a replacement file when provided.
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
      resource.fileResourceType =
        uploadedFile.resourceType;
    }

    // Save the resource before deleting the previous file.
    await resource.save();
    databaseSaved = true;

    // Delete the previous Cloudinary file only after saving.
    if (req.file && oldPublicId) {
      await deleteFromCloudinary(
        oldPublicId,
        oldResourceType
      );
    }

    // ==================================
    // Re-index replacement file
    // ==================================

    if (req.file) {
      if (isPdfFile(req.file.originalname)) {
        /*
         * Important:
         * Do NOT delete the old chunks here.
         *
         * indexPdfResource generates the new embeddings first
         * and then replaces the old chunks.
         *
         * If indexing fails, indexPdfSafely removes stale chunks
         * so the AI cannot answer from the previous PDF.
         */
        aiIndexing = await indexPdfSafely(
          resource,
          nextSubject,
          req.file.buffer
        );
      } else {
        // A non-PDF file cannot have PDF text chunks.
        await ResourceChunk.deleteMany({
          resource: resource._id,
        });

        aiIndexing = {
          status: "not_applicable",
        };
      }
    } else if (subjectChanged) {
      // Update chunk metadata when only the subject changes.
      const updateResult = await ResourceChunk.updateMany(
        {
          resource: resource._id,
        },
        {
          $set: {
            subject: nextSubject._id,
            department: normalizeDepartment(
              nextSubject.department
            ),
            academicYear: normalizeAcademicYear(
              nextSubject.academicYear
            ),
            semester: normalizeSemester(
              nextSubject.semester
            ),
          },
        }
      );

      aiIndexing = {
        status: "metadata_updated",
        modifiedCount: updateResult.modifiedCount,
      };
    }

    const updatedResource = await Resource.findById(
      resource._id
    )
      .populate(
        "subject",
        "name code department academicYear semester"
      )
      .populate("uploadedBy", "name email");

    return res.status(200).json({
      success: true,
      message: "Resource updated successfully",
      resource: updatedResource,
      aiIndexing,
    });
  } catch (error) {
    console.error("Update Resource Error:", error);

    /*
     * If the database has not saved the new file reference,
     * it is safe to remove the newly uploaded Cloudinary file.
     *
     * If the database has saved it, never delete that file here.
     */
    if (!databaseSaved && uploadedFile?.publicId) {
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

    const subject = await Subject.findById(
      resource.subject
    );

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Resource subject not found",
      });
    }

    if (
      !isAllowedToManageSubject(req.user, subject)
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot delete this resource",
      });
    }

    // Delete the main resource first.
    const deletedResource =
      await Resource.findByIdAndDelete(id);

    if (!deletedResource) {
      return res.status(404).json({
        success: false,
        message: "Resource not found",
      });
    }

    // Remove related AI chunks.
    try {
      await ResourceChunk.deleteMany({
        resource: resource._id,
      });
    } catch (cleanupError) {
      console.error(
        "Resource Chunk Cleanup Error:",
        cleanupError
      );
    }

    // Remove the file from Cloudinary.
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