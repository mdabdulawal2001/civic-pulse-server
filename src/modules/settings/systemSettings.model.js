const mongoose = require("mongoose");

const systemSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "global",
    },
    platformName: {
      type: String,
      trim: true,
      default: "CivicPulse",
      maxlength: 80,
    },
    cityName: {
      type: String,
      trim: true,
      default: "Metro City",
      maxlength: 120,
    },
    defaultMapCenter: {
      // [longitude, latitude]
      type: [Number],
      default: [90.4125, 23.8103],
      validate: {
        validator: (coords) =>
          Array.isArray(coords) &&
          coords.length === 2 &&
          coords[0] >= -180 &&
          coords[0] <= 180 &&
          coords[1] >= -90 &&
          coords[1] <= 90,
        message: "defaultMapCenter must be [longitude, latitude].",
      },
    },
    duplicateRadiusMeters: {
      type: Number,
      default: 150,
      min: 20,
      max: 2000,
    },
    maxImagesPerIssue: {
      type: Number,
      default: 5,
      min: 1,
      max: 5,
    },
    autoSuggestDepartment: {
      type: Boolean,
      default: true,
    },
    allowCitizenRegistration: {
      type: Boolean,
      default: true,
    },
    maintenanceBanner: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const SystemSettings =
  mongoose.models.SystemSettings ||
  mongoose.model("SystemSettings", systemSettingsSchema);

module.exports = { SystemSettings };
