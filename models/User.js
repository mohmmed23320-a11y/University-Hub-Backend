
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      minlength: 8,
    },

    // User Role: 3 roles only
    role: {
      type: String,
      enum: ["student", "department_admin", "super_admin"],
      default: "student",
    },

    // Student Department
    department: {
      type: String,
      default: "",
      trim: true,
    },

    // Department Managed By Department Admin
    managedDepartment: {
      type: String,
      default: "",
      trim: true,
    },

    academicYear: {
      type: String,
      default: "",
      trim: true,
    },

    semester: {
      type: String,
      enum: ["First", "Second", "Summer"],
      default: "First",
    },
  },
  {
    timestamps: true,
  }
);

// Supports department student lookups used by academic-task progress.
userSchema.index({ role: 1, department: 1 });

const User = mongoose.model("User", userSchema);

module.exports = User;
