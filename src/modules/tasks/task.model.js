const mongoose = require("mongoose");

const TASK_STATUSES = [
  "assigned",
  "in_progress",
  "completed",
  "reviewed",
  "rework_requested",
  "cancelled",
];

const imageSubSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema(
  {
    taskNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    issueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Issue",
      required: true,
      index: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      required: true,
      index: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: TASK_STATUSES,
      default: "assigned",
      index: true,
    },
    instructions: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: "",
    },
    assignedAt: { type: Date, default: Date.now },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedAt: { type: Date, default: null },
    reviewNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    completionNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },
    completionImages: {
      type: [imageSubSchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 5,
        message: "Completion submission may contain at most 5 images.",
      },
    },
  },
  {
    timestamps: true,
  }
);

taskSchema.index({ assignedTo: 1, status: 1, createdAt: -1 });
taskSchema.index({ departmentId: 1, status: 1, createdAt: -1 });

const Task = mongoose.models.Task || mongoose.model("Task", taskSchema);

module.exports = { Task, TASK_STATUSES };
