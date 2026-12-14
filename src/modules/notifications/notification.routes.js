const express = require("express");
const { z } = require("zod");
const { authenticate } = require("../../middlewares/authenticate");
const validateRequest = require("../../middlewares/validateRequest");
const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const ApiResponse = require("../../utils/ApiResponse");
const { Notification } = require("./notification.model");
const { parsePagination, buildPaginationMeta } = require("../../utils/pagination");

const router = express.Router();
const objectIdRegex = /^[0-9a-fA-F]{24}$/;

router.use(authenticate);

router.get(
  "/unread-count",
  asyncHandler(async (req, res) => {
    const unreadCount = await Notification.countDocuments({
      recipientId: req.user._id,
      isRead: false,
    });
    return res
      .status(200)
      .json(new ApiResponse(200, { unreadCount }, "Unread count retrieved"));
  })
);

router.get(
  "/",
  validateRequest({
    query: z.object({
      page: z.string().optional(),
      limit: z.string().optional(),
      unreadOnly: z.enum(["true", "false"]).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.validated.query);
    const filter = { recipientId: req.user._id };
    if (req.validated.query.unreadOnly === "true") {
      filter.isRead = false;
    }

    const [items, totalItems] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Notification.countDocuments(filter),
    ]);

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          items,
          "Notifications retrieved successfully",
          buildPaginationMeta({ page, limit, totalItems })
        )
      );
  })
);

router.patch(
  "/read-all",
  asyncHandler(async (req, res) => {
    await Notification.updateMany(
      { recipientId: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );
    return res
      .status(200)
      .json(new ApiResponse(200, null, "All notifications marked as read"));
  })
);

router.patch(
  "/:id/read",
  validateRequest({
    params: z.object({
      id: z.string().regex(objectIdRegex, "Invalid notification ID"),
    }),
  }),
  asyncHandler(async (req, res) => {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.validated.params.id, recipientId: req.user._id },
      { $set: { isRead: true } },
      { returnDocument: 'after' }
    ).lean();

    if (!notification) {
      throw new ApiError(404, "Notification not found.");
    }

    return res
      .status(200)
      .json(new ApiResponse(200, notification, "Notification marked as read"));
  })
);

module.exports = router;
