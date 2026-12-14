const express = require("express");
const { z } = require("zod");
const { authenticate } = require("../../middlewares/authenticate");
const { uploadImagesMiddleware } = require("../../middlewares/upload");
const { uploadLimiter } = require("../../middlewares/rateLimiter");
const validateRequest = require("../../middlewares/validateRequest");
const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const ApiResponse = require("../../utils/ApiResponse");
const {
  isCloudinaryConfigured,
  uploadBufferToCloudinary,
  deleteFromCloudinary,
} = require("../../config/cloudinary");

const router = express.Router();

const ALLOWED_FOLDERS = {
  issues: "civicpulse/issues",
  tasks: "civicpulse/tasks",
  avatars: "civicpulse/avatars",
};

router.use(authenticate);

router.post(
  "/images",
  uploadLimiter,
  uploadImagesMiddleware.array("images", 5),
  asyncHandler(async (req, res) => {
    if (!isCloudinaryConfigured) {
      throw new ApiError(
        503,
        "Image upload service is not configured yet. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET."
      );
    }

    const files = req.files || [];
    if (files.length === 0) {
      throw new ApiError(400, "Please select at least one image file to upload.");
    }

    const folderKey = req.body?.folder || "issues";
    const folder = ALLOWED_FOLDERS[folderKey] || ALLOWED_FOLDERS.issues;

    const uploaded = await Promise.all(
      files.map((file) => uploadBufferToCloudinary(file.buffer, folder))
    );

    return res
      .status(201)
      .json(new ApiResponse(201, uploaded, "Images uploaded successfully"));
  })
);

router.delete(
  "/images",
  validateRequest({
    body: z.object({
      publicId: z
        .string()
        .trim()
        .min(3)
        .refine((val) => val.startsWith("civicpulse/"), {
          message: "Invalid CivicPulse image publicId",
        }),
    }),
  }),
  asyncHandler(async (req, res) => {
    await deleteFromCloudinary(req.body.publicId);
    return res
      .status(200)
      .json(new ApiResponse(200, null, "Image removed successfully"));
  })
);

module.exports = router;
