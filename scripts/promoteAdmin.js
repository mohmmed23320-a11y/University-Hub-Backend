require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");

const promoteAdmin = async () => {
  try {
    await connectDB();

    const email = "mohmmed23320@gmail.com";

    const user = await User.findOne({ email });

    if (!user) {
      console.log("User not found. Register this email first.");
      return;
    }

    user.role = "admin";
    await user.save();

    console.log("Admin account updated successfully!");
    console.log("Email:", user.email);
    console.log("Role:", user.role);
  } catch (error) {
    console.error("Error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
};

promoteAdmin();
