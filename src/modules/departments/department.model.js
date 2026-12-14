const mongoose = require("mongoose");

const ISSUE_CATEGORY_ENUM = [
  "road_damage",
  "streetlight",
  "drainage",
  "footpath",
  "waste_management",
  "public_infrastructure",
];

const departmentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    categories: {
      type: [String],
      enum: ISSUE_CATEGORY_ENUM,
      default: [],
    },
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    staffIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

departmentSchema.index({ categories: 1, isActive: 1 });

const Department =
  mongoose.models.Department || mongoose.model("Department", departmentSchema);

module.exports = { Department, ISSUE_CATEGORY_ENUM };
