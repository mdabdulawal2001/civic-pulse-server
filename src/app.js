const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const env = require("./config/env");
const { connectDB } = require("./config/db");
const { apiLimiter } = require("./middlewares/rateLimiter");
const notFound = require("./middlewares/notFound");
const errorHandler = require("./middlewares/errorHandler");
const ApiResponse = require("./utils/ApiResponse");

const userRoutes = require("./modules/users/user.routes");
const departmentRoutes = require("./modules/departments/department.routes");
const issueRoutes = require("./modules/issues/issue.routes");
const taskRoutes = require("./modules/tasks/task.routes");
const uploadRoutes = require("./modules/uploads/upload.routes");
const notificationRoutes = require("./modules/notifications/notification.routes");
const feedbackRoutes = require("./modules/feedbacks/feedback.routes");
const settingsRoutes = require("./modules/settings/systemSettings.routes");
const analyticsRoutes = require("./modules/analytics/analytics.routes");

const app = express();

app.set("trust proxy", 1);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  })
);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use("/api", apiLimiter);

// Ensure Mongoose connection is ready on serverless or cold starts
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    next(error);
  }
});

app.get("/", (req, res) => {
  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { service: "civicpulse-api" },
        "CivicPulse Server is running"
      )
    );
});

app.get("/api/v1/health", (req, res) => {
  res.status(200).json(
    new ApiResponse(
      200,
      {
        status: "ok",
        environment: env.nodeEnv,
        timestamp: new Date().toISOString(),
      },
      "Service healthy"
    )
  );
});

app.use("/api/v1/users", userRoutes);
app.use("/api/v1/departments", departmentRoutes);
app.use("/api/v1/issues", issueRoutes);
app.use("/api/v1/tasks", taskRoutes);
app.use("/api/v1/uploads", uploadRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1/feedbacks", feedbackRoutes);
app.use("/api/v1/settings", settingsRoutes);
app.use("/api/v1/analytics", analyticsRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
