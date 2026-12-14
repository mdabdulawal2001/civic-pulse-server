const asyncHandler = require("../../utils/asyncHandler");
const ApiResponse = require("../../utils/ApiResponse");
const issueService = require("./issue.service");

const getPublicStats = asyncHandler(async (req, res) => {
  const stats = await issueService.getPublicStats();
  return res
    .status(200)
    .json(new ApiResponse(200, stats, "Public summary retrieved"));
});

const findNearby = asyncHandler(async (req, res) => {
  const nearby = await issueService.findNearbyIssues(req.validated.query);
  return res
    .status(200)
    .json(new ApiResponse(200, nearby, "Nearby issues retrieved"));
});

const listAuditLogs = asyncHandler(async (req, res) => {
  const { items, meta } = await issueService.listAuditLogs(req.query);
  return res
    .status(200)
    .json(new ApiResponse(200, items, "Audit logs retrieved", meta));
});

const createIssue = asyncHandler(async (req, res) => {
  const issue = await issueService.createIssue(req.user, req.body);
  return res
    .status(201)
    .json(new ApiResponse(201, issue, "Issue submitted successfully"));
});

const listIssues = asyncHandler(async (req, res) => {
  const { items, meta } = await issueService.listIssues(
    req.user,
    req.validated.query
  );
  return res
    .status(200)
    .json(new ApiResponse(200, items, "Issues retrieved successfully", meta));
});

const getIssueById = asyncHandler(async (req, res) => {
  const issue = await issueService.getIssueById(
    req.user,
    req.validated.params.id
  );
  return res
    .status(200)
    .json(new ApiResponse(200, issue, "Issue details retrieved"));
});

const updateMyIssue = asyncHandler(async (req, res) => {
  const issue = await issueService.updateMyIssue(
    req.user,
    req.validated.params.id,
    req.body
  );
  return res
    .status(200)
    .json(new ApiResponse(200, issue, "Issue updated successfully"));
});

const cancelMyIssue = asyncHandler(async (req, res) => {
  const issue = await issueService.cancelMyIssue(
    req.user,
    req.validated.params.id
  );
  return res
    .status(200)
    .json(new ApiResponse(200, issue, "Issue cancelled successfully"));
});

const reviewIssue = asyncHandler(async (req, res) => {
  const issue = await issueService.reviewIssue(
    req.user,
    req.validated.params.id,
    req.body
  );
  return res
    .status(200)
    .json(new ApiResponse(200, issue, "Issue review action completed"));
});

const reassignIssue = asyncHandler(async (req, res) => {
  const issue = await issueService.reassignIssueDepartment(
    req.user,
    req.validated.params.id,
    req.body
  );
  return res
    .status(200)
    .json(new ApiResponse(200, issue, "Issue department reassigned"));
});

const closeIssue = asyncHandler(async (req, res) => {
  const issue = await issueService.closeIssue(
    req.user,
    req.validated.params.id,
    req.body.note
  );
  return res
    .status(200)
    .json(new ApiResponse(200, issue, "Issue resolution confirmed and closed"));
});

module.exports = {
  getPublicStats,
  findNearby,
  listAuditLogs,
  createIssue,
  listIssues,
  getIssueById,
  updateMyIssue,
  cancelMyIssue,
  reviewIssue,
  reassignIssue,
  closeIssue,
};
