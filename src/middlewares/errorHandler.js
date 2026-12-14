const multer = require("multer");
const ApiError = require("../utils/ApiError");
const env = require("../config/env");

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal server error";
  let errors = err.errors || [];

  if (err instanceof multer.MulterError) {
    statusCode = 400;
    if (err.code === "LIMIT_FILE_SIZE") {
      message = "Image exceeds maximum allowed size of 5MB.";
    } else if (err.code === "LIMIT_FILE_COUNT") {
      message = "Too many images uploaded at once (maximum 5).";
    } else {
      message = err.message;
    }
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Database validation failed";
    errors = Object.values(err.errors || {}).map((e) => ({
      path: e.path,
      message: e.message,
    }));
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid identifier for ${err.path}`;
  } else if (err.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyPattern || {});
    message = fields.length
      ? `Duplicate value for ${fields.join(", ")}`
      : "Duplicate record conflict";
  } else if (!(err instanceof ApiError) && statusCode >= 500) {
    console.error("Unhandled server error:", err);
    if (env.nodeEnv === "production") {
      message = "Internal server error";
    }
  }

  return res.status(statusCode).json({
    success: false,
    statusCode,
    message,
    ...(errors.length > 0 ? { errors } : {}),
  });
};

module.exports = errorHandler;
