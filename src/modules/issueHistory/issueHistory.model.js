const mongoose = require("mongoose");

/**
 * Immutable audit trail of every workflow transition and administrative
 * override on an Issue. Protected from normal edit/delete routes.
 */
const issueHistorySchema = new mongoose.Schema(
  {
    issueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Issue",
      required: true,
      index: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    previousStatus: {
      type: String,
      default: null,
    },
    newStatus: {
      type: String,
      required: true,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: "",
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

issueHistorySchema.index({ issueId: 1, createdAt: 1 });

const IssueHistory =
  mongoose.models.IssueHistory ||
  mongoose.model("IssueHistory", issueHistorySchema);

module.exports = { IssueHistory };
