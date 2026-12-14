const mongoose = require("mongoose");

const ISSUE_CATEGORIES = [
  "road_damage",
  "streetlight",
  "drainage",
  "footpath",
  "waste_management",
  "public_infrastructure",
];

const ISSUE_PRIORITIES = ["low", "medium", "high", "critical"];

const ISSUE_STATUSES = [
  "submitted",
  "under_review",
  "assigned",
  "in_progress",
  "resolved",
  "closed",
  "rejected",
  "cancelled",
  "duplicate",
];

const imageSubSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const issueSchema = new mongoose.Schema(
  {
    issueNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 160,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 3000,
    },
    category: {
      type: String,
      enum: ISSUE_CATEGORIES,
      required: true,
      index: true,
    },
    images: {
      type: [imageSubSchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 5,
        message: "An issue may contain at most 5 images.",
      },
    },
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
      index: true,
    },
    priority: {
      type: String,
      enum: ISSUE_PRIORITIES,
      default: "medium",
      index: true,
    },
    status: {
      type: String,
      enum: ISSUE_STATUSES,
      default: "submitted",
      index: true,
    },
    assignedTaskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      default: null,
    },
    duplicateOfIssueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Issue",
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    location: {
      type: {
        type: String,
        enum: ["Point"],
        required: true,
        default: "Point",
      },
      coordinates: {
        // GeoJSON standard order: [longitude, latitude]
        type: [Number],
        required: true,
        validate: {
          validator: (coords) =>
            Array.isArray(coords) &&
            coords.length === 2 &&
            Number.isFinite(coords[0]) &&
            Number.isFinite(coords[1]) &&
            coords[0] >= -180 &&
            coords[0] <= 180 &&
            coords[1] >= -90 &&
            coords[1] <= 90,
          message:
            "Location coordinates must be valid [longitude, latitude] numbers.",
        },
      },
      address: {
        type: String,
        required: true,
        trim: true,
        maxlength: 300,
      },
      area: {
        type: String,
        trim: true,
        maxlength: 120,
        default: "",
        index: true,
      },
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    verifiedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  }
);

issueSchema.index({ location: "2dsphere" });
issueSchema.index({ departmentId: 1, status: 1, createdAt: -1 });
issueSchema.index({ reporterId: 1, createdAt: -1 });
issueSchema.index({ status: 1, priority: 1, createdAt: -1 });
issueSchema.index({ title: "text", description: "text", issueNumber: "text", "location.address": "text" });

const Issue = mongoose.models.Issue || mongoose.model("Issue", issueSchema);

module.exports = {
  Issue,
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
};
