const express = require("express");
const { authenticate } = require("../../middlewares/authenticate");
const authorize = require("../../middlewares/authorize");
const validateRequest = require("../../middlewares/validateRequest");
const issueController = require("./issue.controller");
const {
  createIssueSchema,
  updateMyIssueSchema,
  listIssuesSchema,
  nearbyIssuesSchema,
  issueIdParamSchema,
  reviewIssueSchema,
  reassignIssueSchema,
  closeIssueSchema,
} = require("./issue.validation");

const router = express.Router();

// Non-sensitive aggregate counter for public landing page
router.get("/public-stats", issueController.getPublicStats);

router.use(authenticate);

router.get(
  "/nearby",
  validateRequest(nearbyIssuesSchema),
  issueController.findNearby
);

router.get(
  "/audit-logs",
  authorize("admin"),
  issueController.listAuditLogs
);

router.get("/", validateRequest(listIssuesSchema), issueController.listIssues);
router.post("/", validateRequest(createIssueSchema), issueController.createIssue);

router.get(
  "/:id",
  validateRequest(issueIdParamSchema),
  issueController.getIssueById
);

router.patch(
  "/:id",
  validateRequest(updateMyIssueSchema),
  issueController.updateMyIssue
);

router.patch(
  "/:id/cancel",
  validateRequest(issueIdParamSchema),
  issueController.cancelMyIssue
);

router.patch(
  "/:id/review",
  authorize("admin", "department_manager"),
  validateRequest(reviewIssueSchema),
  issueController.reviewIssue
);

router.patch(
  "/:id/reassign",
  authorize("admin"),
  validateRequest(reassignIssueSchema),
  issueController.reassignIssue
);

router.post(
  "/:id/close",
  validateRequest(closeIssueSchema),
  issueController.closeIssue
);

module.exports = router;
