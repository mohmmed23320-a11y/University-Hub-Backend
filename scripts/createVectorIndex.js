
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const INDEX_NAME = "lecture_vector_index";
const COLLECTION_NAME = "resourcechunks";

const createVectorIndex = async () => {
  try {
    await connectDB();

    const collection =
      mongoose.connection.db.collection(COLLECTION_NAME);

    console.log("Connected to MongoDB Atlas.");
    console.log("Checking existing Vector Search Index...");

    const existingIndexes = await collection
      .listSearchIndexes()
      .toArray();

    const alreadyExists = existingIndexes.some(
      (index) => index.name === INDEX_NAME
    );

    if (alreadyExists) {
      console.log("Vector Search Index already exists.");
      return;
    }

    const indexDefinition = {
      name: INDEX_NAME,
      type: "vectorSearch",
      definition: {
        fields: [
          {
            type: "vector",
            path: "embedding",
            numDimensions: 768,
            similarity: "cosine",
          },
          {
            type: "filter",
            path: "department",
          },
          {
            type: "filter",
            path: "academicYear",
          },
          {
            type: "filter",
            path: "semester",
          },
          {
            type: "filter",
            path: "subject",
          },
        ],
      },
    };

    await collection.createSearchIndexes([indexDefinition]);

    console.log("Vector Search Index creation requested!");
    console.log("Index name:", INDEX_NAME);
  } catch (error) {
    console.error("Vector Search Index Error:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

createVectorIndex();
