const { z } = require("zod");
const { TASK_STATUSES } = require("./task.model");
const { ISSUE_PRIORITIES } = require("../issues/issue.model");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const imageSchema = z.object({
  url: z.string().trim().url("Invalid image URL"),
  publicId: z.string().trim().min(1, "Image publicId is required"),
});

const createTaskSchema = {
  body: z.object({
    issueId: z.string().regex(objectIdRegex, "Invalid issue ID"),
    assignedTo: z.string().regex(objectIdRegex, "Invalid staff user ID"),
    instructions: z.string().trim().max(1500).optional(),
    priority: z.enum(ISSUE_PRIORITIES).optional(),
  }),
};

const listTasksSchema = {
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    status: z.enum(TASK_STATUSES).optional(),
    departmentId: z.string().regex(objectIdRegex).optional(),
    assignedTo: z.string().regex(objectIdRegex).optional(),
    search: z.string().trim().max(120).optional(),
    sortBy: z.enum(["createdAt", "assignedAt", "completedAt", "status"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  }),
};

const taskIdParamSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid task ID"),
  }),
};

const reassignTaskSchema = {
  params: taskIdParamSchema.params,
  body: z.object({
    assignedTo: z.string().regex(objectIdRegex, "Invalid staff user ID"),
    reason: z.string().trim().min(3).max(500).optional(),
  }),
};

const progressUpdateSchema = {
  params: taskIdParamSchema.params,
  body: z.object({
    message: z.string().trim().min(3, "Progress note is required").max(1500),
    images: z.array(imageSchema).max(4).optional(),
  }),
};

const completeTaskSchema = {
  params: taskIdParamSchema.params,
  body: z.object({
    completionNotes: z
      .string()
      .trim()
      .min(5, "Completion notes are required")
      .max(2000),
    completionImages: z.array(imageSchema).max(5).optional(),
  }),
};

const reviewTaskSchema = {
  params: taskIdParamSchema.params,
  body: z.object({
    decision: z.enum(["approve", "rework"]),
    reviewNote: z.string().trim().max(1000).optional(),
  }),
};

module.exports = {
  createTaskSchema,
  listTasksSchema,
  taskIdParamSchema,
  reassignTaskSchema,
  progressUpdateSchema,
  completeTaskSchema,
  reviewTaskSchema,
};
