const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
require("dotenv").config();

const app = express();

const PORT = process.env.PORT || 5000;

const allowedOrigins = process.env.NEXT_PUBLIC_BETTER_AUTH_URL
  ? [new URL(process.env.NEXT_PUBLIC_BETTER_AUTH_URL).origin]
  : [];

// ENVIRONMENT VARIABLES
const uri = process.env.MONGODB_URI;
const BETTER_AUTH_URL = process.env.NEXT_PUBLIC_BETTER_AUTH_URL;

// BASIC VALIDATION
if (!uri) {
  console.error("❌ MONGODB_URI is missing");
}

if (!BETTER_AUTH_URL) {
  console.error(
    "⚠️ BETTER_AUTH_URL is missing (CORS might block browser requests if needed)",
  );
}

// MIDDLEWARE
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  }),
);

app.use(express.json());

// MONGODB CONNECTION
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: false,
    deprecationErrors: true,
  },
});

let db = null;
let dbConnectionPromise = null;

async function connectDB() {
  if (db) return db;
  if (dbConnectionPromise) return dbConnectionPromise;

  dbConnectionPromise = client
    .connect()
    .then(() => {
      db = client.db("CivicPulseDB");
      console.log("✅ MongoDB connected successfully");
      return db;
    })
    .catch((error) => {
      dbConnectionPromise = null;
      console.error("❌ MongoDB connection failed:", error);
      throw error;
    });

  return dbConnectionPromise;
}

// DATABASE COLLECTIONS
async function getCollections() {
  const database = await connectDB();
  return {
    issuesCollection: database.collection("issues"),
  };
}

// ROUTES
app.get("/", (req, res) => {
  res.send("CivicPulse Server is running!");
});

app.get("/issues", async (req, res) => {
  try {
    const { issuesCollection } = await getCollections();
    const issues = await issuesCollection.find({}).toArray();
    res.status(200).json(issues);
  } catch (error) {
    console.error("Error fetching issues:", error);
    res.status(500).json({
      success: false,
      error: "Internal server error",
      details: error.message,
    });
  }
});

// GLOBAL ERROR HANDLER
app.use((error, req, res, next) => {
  console.error("Unhandled Server Error:", error);
  res.status(500).json({
    success: false,
    message: "Internal server error",
    error: error.message,
  });
});

// START SERVER
app.listen(PORT, () => {
  console.log(`🚀 Server listening on http://localhost:${PORT}`);
});

// VERCEL EXPORT
module.exports = app;
