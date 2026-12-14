const { z } = require("zod");
const { ISSUE_CATEGORY_ENUM } = require("./department.model");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const listDepartmentsSchema = {
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    search: z.string().trim().max(100).optional(),
    isActive: z.enum(["true", "false"]).optional(),
  }),
};

const createDepartmentSchema = {
  body: z.object({
    name: z.string().trim().min(2).max(120),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9-]+$/, "Slug must use lowercase letters, numbers, and hyphens")
      .optional(),
    description: z.string().trim().max(500).optional(),
    categories: z.array(z.enum(ISSUE_CATEGORY_ENUM)).optional(),
    managerId: z.string().regex(objectIdRegex).nullable().optional(),
    isActive: z.boolean().optional(),
  }),
};

const updateDepartmentSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid department ID"),
  }),
  body: z.object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(500).optional(),
    categories: z.array(z.enum(ISSUE_CATEGORY_ENUM)).optional(),
    managerId: z.string().regex(objectIdRegex).nullable().optional(),
    isActive: z.boolean().optional(),
  }),
};

const assignStaffSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid department ID"),
  }),
  body: z.object({
    staffId: z.string().regex(objectIdRegex, "Invalid staff user ID"),
  }),
};

const removeStaffSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid department ID"),
    staffId: z.string().regex(objectIdRegex, "Invalid staff user ID"),
  }),
};

module.exports = {
  listDepartmentsSchema,
  createDepartmentSchema,
  updateDepartmentSchema,
  assignStaffSchema,
  removeStaffSchema,
};
