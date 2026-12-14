const express = require("express");
const { z } = require("zod");
const { authenticate } = require("../../middlewares/authenticate");
const authorize = require("../../middlewares/authorize");
const validateRequest = require("../../middlewares/validateRequest");
const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const ApiResponse = require("../../utils/ApiResponse");
const { Feedback } = require("./feedback.model");
const { Issue } = require("../issues/issue.model");
const { IssueHistory } = require("../issueHistory/issueHistory.model");
const { Department } = require("../departments/department.model");
const { createNotification } = require("../notifications/notification.service");
const { parsePagination, buildPaginationMeta } = require("../../utils/pagination");
const { runInTransaction } = require("../../utils/transactions");

const router = express.Router();
const objectIdRegex = /^[0-9a-fA-F]{24}$/;

router.use(authenticate);

router.post(
  "/",
  validateRequest({
    body: z.object({
      issueId: z.string().regex(objectIdRegex, "Invalid issue ID"),
      rating: z.number().int().min(1).max(5),
      comment: z.string().trim().max(1200).optional(),
      confirmClosure: z.boolean().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { issueId, rating, comment = "", confirmClosure = true } = req.body;

    const feedback = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const issue = await Issue.findById(issueId, null, opts);
      if (!issue) throw new ApiError(404, "Issue not found.");

      if (String(issue.reporterId) !== String(req.user._id)) {
        throw new ApiError(
          403,
          "Only the reporting citizen can submit feedback for this issue."
        );
      }

      if (!["resolved", "closed"].includes(issue.status)) {
        throw new ApiError(
          400,
          "Feedback can only be submitted once the issue is resolved or closed."
        );
      }

      const existing = await Feedback.findOne({ issueId: issue._id }, null, opts);
      if (existing) {
        throw new ApiError(
          409,
          "Feedback has already been submitted for this issue."
        );
      }

      if (issue.status === "resolved" && confirmClosure) {
        issue.status = "closed";
        issue.closedAt = new Date();
        await issue.save(opts);

        await IssueHistory.create(
          [
            {
              issueId: issue._id,
              action: "ISSUE_CLOSED",
              previousStatus: "resolved",
              newStatus: "closed",
              changedBy: req.user._id,
              note: "Resolution confirmed with citizen feedback.",
            },
          ],
          opts
        );
      }

      const [created] = await Feedback.create(
        [
          {
            issueId: issue._id,
            citizenId: req.user._id,
            rating,
            comment,
          },
        ],
        opts
      );

      if (issue.departmentId) {
        const dept = await Department.findById(issue.departmentId, null, opts);
        if (dept?.managerId) {
          await createNotification(
            {
              recipientId: dept.managerId,
              title: `Citizen Feedback (${issue.issueNumber})`,
              message: `Rated ${rating}/5 stars${comment ? `: "${comment.slice(0, 80)}"` : "."}`,
              type: "issue_closed",
              relatedIssueId: issue._id,
            },
            session
          );
        }
      }

      return created;
    });

    return res
      .status(201)
      .json(new ApiResponse(201, feedback, "Feedback submitted successfully"));
  })
);

router.get(
  "/",
  authorize("admin", "department_manager", "citizen"),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === "citizen") {
      filter.citizenId = req.user._id;
    } else if (req.user.role === "department_manager") {
      const deptIssues = await Issue.find({
        departmentId: req.user.departmentId,
      })
        .select("_id")
        .lean();
      filter.issueId = { $in: deptIssues.map((i) => i._id) };
    }

    const [items, totalItems] = await Promise.all([
      Feedback.find(filter)
        .populate("issueId", "issueNumber title category status departmentId")
        .populate("citizenId", "name email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Feedback.countDocuments(filter),
    ]);

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          items,
          "Feedback records retrieved",
          buildPaginationMeta({ page, limit, totalItems })
        )
      );
  })
);

module.exports = router;
