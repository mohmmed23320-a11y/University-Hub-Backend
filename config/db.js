
const dns = require("node:dns");

// Google DNS for local development only
if (process.env.NODE_ENV !== "production") {
  dns.setServers(["8.8.8.8", "8.8.4.4"]);
}

const mongoose = require("mongoose");

// Reuse MongoDB connection between requests
const cached =
  global.mongooseConnectionCache ||
  (global.mongooseConnectionCache = {
    promise: null,
  });

const connectDB = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing");
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(process.env.MONGO_URI, {
        serverSelectionTimeoutMS: 10000,
        maxPoolSize: 10,
      })
      .catch((error) => {
        cached.promise = null;
        throw error;
      });
  }

  try {await cached.promise;

console.log("MongoDB Connected Successfully");

return mongoose.connection;
  } catch (error) {
    cached.promise = null;
    throw error;
  }
};

module.exports = connectDB;
