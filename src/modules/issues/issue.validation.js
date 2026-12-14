const { z } = require("zod");
const {
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
} = require("./issue.model");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const imageSchema = z.object({
  url: z.string().trim().url("Invalid image URL"),
  publicId: z.string().trim().min(1, "Image publicId is required"),
});

const locationSchema = z.object({
  coordinates: z
    .tuple([
      z.number().min(-180, "Longitude must be >= -180").max(180, "Longitude must be <= 180"),
      z.number().min(-90, "Latitude must be >= -90").max(90, "Latitude must be <= 90"),
    ]),
  address: z.string().trim().min(3, "Address is required").max(300),
  area: z.string().trim().max(120).optional(),
});

const createIssueSchema = {
  body: z.object({
    title: z.string().trim().min(5).max(160),
    description: z.string().trim().min(10).max(3000),
    category: z.enum(ISSUE_CATEGORIES),
    images: z.array(imageSchema).max(5).optional(),
    location: locationSchema,
  }),
};

const updateMyIssueSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid issue ID"),
  }),
  body: z.object({
    title: z.string().trim().min(5).max(160).optional(),
    description: z.string().trim().min(10).max(3000).optional(),
    category: z.enum(ISSUE_CATEGORIES).optional(),
    images: z.array(imageSchema).max(5).optional(),
    location: locationSchema.optional(),
  }),
};

const listIssuesSchema = {
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    search: z.string().trim().max(120).optional(),
    category: z.enum(ISSUE_CATEGORIES).optional(),
    status: z.enum(ISSUE_STATUSES).optional(),
    priority: z.enum(ISSUE_PRIORITIES).optional(),
    departmentId: z.string().regex(objectIdRegex).optional(),
    area: z.string().trim().max(120).optional(),
    fromDate: z.string().optional(),
    toDate: z.string().optional(),
    sortBy: z.enum(["createdAt", "updatedAt", "priority", "status"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  }),
};

const nearbyIssuesSchema = {
  query: z.object({
    longitude: z.coerce.number().min(-180).max(180),
    latitude: z.coerce.number().min(-90).max(90),
    radiusMeters: z.coerce.number().min(20).max(10000).optional(),
    category: z.enum(ISSUE_CATEGORIES).optional(),
  }),
};

const issueIdParamSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid issue ID"),
  }),
};

const reviewIssueSchema = {
  params: issueIdParamSchema.params,
  body: z.object({
    action: z.enum(["verify", "reject", "duplicate", "set_priority"]),
    priority: z.enum(ISSUE_PRIORITIES).optional(),
    reason: z.string().trim().max(1000).optional(),
    duplicateOfIssueId: z.string().regex(objectIdRegex).optional(),
  }),
};

const reassignIssueSchema = {
  params: issueIdParamSchema.params,
  body: z.object({
    departmentId: z.string().regex(objectIdRegex, "Invalid department ID"),
    priority: z.enum(ISSUE_PRIORITIES).optional(),
    reason: z.string().trim().min(5, "A reason is required for admin override").max(1000),
  }),
};

const closeIssueSchema = {
  params: issueIdParamSchema.params,
  body: z.object({
    note: z.string().trim().max(500).optional(),
  }),
};

module.exports = {
  createIssueSchema,
  updateMyIssueSchema,
  listIssuesSchema,
  nearbyIssuesSchema,
  issueIdParamSchema,
  reviewIssueSchema,
  reassignIssueSchema,
  closeIssueSchema,
};
