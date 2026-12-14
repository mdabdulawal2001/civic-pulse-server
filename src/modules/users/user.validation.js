const { z } = require("zod");
const { ROLES } = require("./user.model");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const updateMyProfileSchema = {
  body: z.object({
    name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(30).optional(),
    profileImage: z
      .string()
      .trim()
      .url("Profile image must be a valid URL")
      .or(z.literal(""))
      .optional(),
  }),
};

const listUsersSchema = {
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    search: z.string().trim().max(120).optional(),
    role: z.enum(ROLES).optional(),
    isActive: z.enum(["true", "false"]).optional(),
    departmentId: z.string().regex(objectIdRegex).optional(),
    sortBy: z.enum(["createdAt", "name", "email", "role"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  }),
};

const updateUserRoleSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid user ID"),
  }),
  body: z.object({
    role: z.enum(ROLES),
    departmentId: z
      .string()
      .regex(objectIdRegex, "Invalid department ID")
      .nullable()
      .optional(),
  }),
};

const updateUserStatusSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid user ID"),
  }),
  body: z.object({
    isActive: z.boolean(),
  }),
};

module.exports = {
  updateMyProfileSchema,
  listUsersSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
};
