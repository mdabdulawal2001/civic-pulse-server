const mongoose = require("mongoose");

const ROLES = ["admin", "department_manager", "maintenance_staff", "citizen"];

/**
 * Application User profile linked 1-to-1 with Better Auth's user identity
 * via `authUserId`. Stored in `user_profiles` so Better Auth's internal
 * `user`, `account`, and `session` collections remain untouched.
 */
const userSchema = new mongoose.Schema(
  {
    authUserId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    role: {
      type: String,
      enum: ROLES,
      default: "citizen",
      required: true,
      index: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      default: null,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: "",
    },
    profileImage: {
      type: String,
      trim: true,
      default: "",
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "user_profiles",
  }
);

userSchema.index({ role: 1, departmentId: 1, isActive: 1 });

const User = mongoose.models.User || mongoose.model("User", userSchema);

module.exports = { User, ROLES };
