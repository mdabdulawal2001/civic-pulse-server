const mongoose = require("mongoose");

const imageSubSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const taskUpdateSchema = new mongoose.Schema(
  {
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      required: true,
      index: true,
    },
    staffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 1500,
    },
    images: {
      type: [imageSubSchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 4,
        message: "Progress update may contain at most 4 images.",
      },
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

taskUpdateSchema.index({ taskId: 1, createdAt: -1 });

const TaskUpdate =
  mongoose.models.TaskUpdate || mongoose.model("TaskUpdate", taskUpdateSchema);

module.exports = { TaskUpdate };
