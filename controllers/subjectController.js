
const mongoose = require("mongoose");
const Subject = require("../models/Subject");
const Schedule = require("../models/Schedule");
const User = require("../models/User");

// ==========================================
// 1. توحيد الأقسام الدراسية
// ==========================================

const departmentGroups = {
  chemistry: ["chemistry", "كيمياء", "كمياء"],
  physics: ["physics", "فيزياء"],
  biology: ["biology", "أحياء", "احياء"],
  mathematics: ["mathematics", "رياضيات"],
};

// ==========================================
// 2. توحيد السنوات الدراسية
// ==========================================

const academicYearGroups = {
  "first year": [
    "first year",
    "الأولى",
    "الاولى",
    "الفرقة الأولى",
    "الفرقة الاولى",
    "الفرقة الأولى",
    "اولى",
  ],

  "second year": [
    "second year",
    "التانية",
    "الثانية",
    "التانيه",
    "الفرقة الثانية",
    "الفرقة التانية",
    "تانية",
    "ثانية",
  ],

  "third year": [
    "third year",
    "التالته",
    "الثالثة",
    "الثالثه",
    "الفرقة الثالثة",
    "الفرقة التالته",
    "تالتة",
    "ثالثة",
  ],

  "fourth year": [
    "fourth year",
    "الرابعة",
    "الرابعه",
    "الفرقة الرابعة",
    "رابعة",
    "رابعه",
  ],
};

// ==========================================
// 3. توحيد الفصول الدراسية
// ==========================================

const semesterGroups = {
  first: [
    "first",
    "first semester",
    "الترم الأول",
    "الترم الاول",
    "الفصل الأول",
    "الفصل الاول",
  ],

  second: [
    "second",
    "second semester",
    "الترم الثاني",
    "الترم التاني",
    "الفصل الثاني",
    "الفصل التاني",
  ],

  summer: [
    "summer",
    "summer semester",
    "الترم الصيفي",
    "الفصل الصيفي",
  ],
};

// ==========================================
// 4. تنظيف النصوص وتوحيدها
// ==========================================

const cleanText = (value) => {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ");
};

const normalizeValue = (value, groups) => {
  const cleanedValue = cleanText(value);

  if (!cleanedValue) return "";

  for (const [canonicalValue, aliases] of Object.entries(groups)) {
    const allValues = [canonicalValue, ...aliases];

    const matched = allValues.some(
      (item) => cleanText(item) === cleanedValue
    );

    if (matched) {
      return canonicalValue;
    }
  }

  return cleanedValue;
};

// ==========================================
// 5. إنشاء مادة - الأدمن فقط
// ==========================================

const createSubject = async (req, res) => {
  try {
    const {
      name,
      code,
      description,
      department,
      academicYear,
      semester,
      instructor,
      credits,
      image,
    } = req.body;

    if (!name || !code || !department || !academicYear) {
      return res.status(400).json({
        success: false,
        message:
          "Name, code, department and academic year are required",
      });
    }

    const normalizedCode = String(code).trim().toUpperCase();

    const existingSubject = await Subject.findOne({
      code: normalizedCode,
    });

    if (existingSubject) {
      return res.status(409).json({
        success: false,
        message: "Subject code already exists",
      });
    }

    const subject = await Subject.create({
      name: name.trim(),
      code: normalizedCode,
      description,
      department: department.trim(),
      academicYear: academicYear.trim(),
      semester: semester || "First",
      instructor,
      credits,
      image,
    });

    return res.status(201).json({
      success: true,
      message: "Subject created successfully",
      subject,
    });
  } catch (error) {
    console.error("Create Subject Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Subject code already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while creating subject",
    });
  }
};

// ==========================================
// 6. عرض المواد
// الأدمن يرى كل المواد
// الطالب يرى مواد قسمه وسنته وترمه
// ==========================================

const getAllSubjects = async (req, res) => {
  try {
    let filter = {};

    if (req.user.role !== "admin") {
      const user = await User.findById(req.user.id).select(
        "department academicYear semester role"
      );

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      const studentDepartment = normalizeValue(
        user.department,
        departmentGroups
      );

      const studentYear = normalizeValue(
        user.academicYear,
        academicYearGroups
      );

      const studentSemester = normalizeValue(
        user.semester,
        semesterGroups
      );

      if (
        !studentDepartment ||
        !studentYear ||
        !studentSemester
      ) {
        return res.status(200).json({
          success: true,
          count: 0,
          subjects: [],
          message: "Student academic information is incomplete",
        });
      }

      // جلب المواد ثم المقارنة بعد توحيد القيم
      const allSubjects = await Subject.find({}).sort({
        createdAt: -1,
      });

      const subjects = allSubjects.filter((subject) => {
        const subjectDepartment = normalizeValue(
          subject.department,
          departmentGroups
        );

        const subjectYear = normalizeValue(
          subject.academicYear,
          academicYearGroups
        );

        const subjectSemester = normalizeValue(
          subject.semester,
          semesterGroups
        );

        return (
          subjectDepartment === studentDepartment &&
          subjectYear === studentYear &&
          subjectSemester === studentSemester
        );
      });

      console.log("========== SUBJECT FILTER DEBUG ==========");
      console.log("Student:", {
        department: user.department,
        academicYear: user.academicYear,
        semester: user.semester,
      });
      console.log("Normalized Student:", {
        department: studentDepartment,
        academicYear: studentYear,
        semester: studentSemester,
      });
      console.log("Total Subjects:", allSubjects.length);
      console.log("Matched Subjects:", subjects.length);
      console.log("==========================================");

      return res.status(200).json({
        success: true,
        count: subjects.length,
        subjects,
      });
    }

    // الأدمن يرى جميع المواد
    const subjects = await Subject.find(filter).sort({
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      count: subjects.length,
      subjects,
    });
  } catch (error) {
    console.error("Get Subjects Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching subjects",
    });
  }
};

// ==========================================
// 7. تعديل مادة - الأدمن فقط
// ==========================================

const updateSubject = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID",
      });
    }

    const subject = await Subject.findById(id);

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found",
      });
    }

    const allowedFields = [
      "name",
      "code",
      "description",
      "department",
      "academicYear",
      "semester",
      "instructor",
      "credits",
      "image",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        subject[field] =
          typeof req.body[field] === "string"
            ? req.body[field].trim()
            : req.body[field];
      }
    });

    if (req.body.code !== undefined) {
      subject.code = req.body.code.trim().toUpperCase();
    }

    await subject.save();

    return res.status(200).json({
      success: true,
      message: "Subject updated successfully",
      subject,
    });
  } catch (error) {
    console.error("Update Subject Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Subject code already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error while updating subject",
    });
  }
};

// ==========================================
// 8. حذف مادة - الأدمن فقط
// ==========================================

const deleteSubject = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID",
      });
    }

    const subject = await Subject.findById(id);

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found",
      });
    }

    const linkedSchedules = await Schedule.countDocuments({
      subject: id,
    });

    if (linkedSchedules > 0) {
      return res.status(409).json({
        success: false,
        message:
          "Cannot delete this subject because it has linked schedules. Delete its schedules first.",
        linkedSchedules,
      });
    }

    await Subject.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "Subject deleted successfully",
    });
  } catch (error) {
    console.error("Delete Subject Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while deleting subject",
    });
  }
};

module.exports = {
  createSubject,
  getAllSubjects,
  updateSubject,
  deleteSubject,
};
