const express = require("express");
const { authenticate } = require("../../middlewares/authenticate");
const authorize = require("../../middlewares/authorize");
const asyncHandler = require("../../utils/asyncHandler");
const ApiResponse = require("../../utils/ApiResponse");
const analyticsService = require("./analytics.service");

const router = express.Router();

router.use(authenticate);

router.get(
  "/overview",
  authorize("admin", "department_manager"),
  asyncHandler(async (req, res) => {
    const data = await analyticsService.getAnalyticsOverview(req.user);
    return res
      .status(200)
      .json(new ApiResponse(200, data, "Analytics overview retrieved"));
  })
);

router.get(
  "/map-issues",
  authorize("admin", "department_manager", "citizen"),
  asyncHandler(async (req, res) => {
    const items = await analyticsService.getMapIssues(req.user, req.query);
    return res
      .status(200)
      .json(new ApiResponse(200, items, "Map issues retrieved"));
  })
);

module.exports = router;
