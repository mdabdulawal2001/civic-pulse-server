const express = require("express");
const { z } = require("zod");
const { authenticate } = require("../../middlewares/authenticate");
const authorize = require("../../middlewares/authorize");
const validateRequest = require("../../middlewares/validateRequest");
const asyncHandler = require("../../utils/asyncHandler");
const ApiResponse = require("../../utils/ApiResponse");
const { SystemSettings } = require("./systemSettings.model");

const router = express.Router();

router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    let settings = await SystemSettings.findOne({ key: "global" }).lean();
    if (!settings) {
      settings = await SystemSettings.create({ key: "global" });
    }
    return res
      .status(200)
      .json(new ApiResponse(200, settings, "System settings retrieved"));
  })
);

router.patch(
  "/",
  authorize("admin"),
  validateRequest({
    body: z.object({
      platformName: z.string().trim().min(2).max(80).optional(),
      cityName: z.string().trim().min(2).max(120).optional(),
      defaultMapCenter: z
        .tuple([
          z.number().min(-180).max(180),
          z.number().min(-90).max(90),
        ])
        .optional(),
      duplicateRadiusMeters: z.number().int().min(20).max(2000).optional(),
      maxImagesPerIssue: z.number().int().min(1).max(5).optional(),
      autoSuggestDepartment: z.boolean().optional(),
      allowCitizenRegistration: z.boolean().optional(),
      maintenanceBanner: z.string().trim().max(300).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const allowed = {};
    const fields = [
      "platformName",
      "cityName",
      "defaultMapCenter",
      "duplicateRadiusMeters",
      "maxImagesPerIssue",
      "autoSuggestDepartment",
      "allowCitizenRegistration",
      "maintenanceBanner",
    ];
    for (const key of fields) {
      if (req.body[key] !== undefined) allowed[key] = req.body[key];
    }
    allowed.updatedBy = req.user._id;

    const updated = await SystemSettings.findOneAndUpdate(
      { key: "global" },
      { $set: allowed },
      { returnDocument: 'after', upsert: true, runValidators: true }
    ).lean();

    return res
      .status(200)
      .json(new ApiResponse(200, updated, "System settings updated"));
  })
);

module.exports = router;
