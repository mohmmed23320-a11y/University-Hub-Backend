
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");

const {
  normalizeDepartment,
} = require("../utils/academicNormalization");

const promoteAdmin = async () => {
  try {
    const email = process.argv[2]?.trim().toLowerCase();
    const departmentInput = process.argv[3];

    if (!email || !departmentInput) {
      console.log(
        'Usage: node scripts/promoteAdmin.js "email@example.com" "Biology"'
      );
      process.exitCode = 1;
      return;
    }

    const department = normalizeDepartment(departmentInput);

    if (!department) {
      console.log("Invalid department.");
      process.exitCode = 1;
      return;
    }

    await connectDB();

    const user = await User.findOne({ email });

    if (!user) {
      console.log("User not found. Register this email first.");
      process.exitCode = 1;
      return;
    }

    if (user.role === "super_admin") {
      console.log(
        "This account is already Super Admin. It will not be downgraded."
      );
      process.exitCode = 1;
      return;
    }

    user.role = "department_admin";
    user.department = department;
    user.managedDepartment = department;

    await user.save();

    console.log("Department Admin updated successfully.");
    console.log("Email:", user.email);
    console.log("Role:", user.role);
    console.log("Managed Department:", user.managedDepartment);
  } catch (error) {
    console.error("Promotion Error:", error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
};

promoteAdmin();
