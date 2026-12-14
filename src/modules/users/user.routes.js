const express = require("express");
const { authenticate } = require("../../middlewares/authenticate");
const authorize = require("../../middlewares/authorize");
const validateRequest = require("../../middlewares/validateRequest");
const userController = require("./user.controller");
const {
  updateMyProfileSchema,
  listUsersSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
} = require("./user.validation");

const router = express.Router();

router.use(authenticate);

router.get("/me", userController.getMe);
router.patch(
  "/me",
  validateRequest(updateMyProfileSchema),
  userController.updateMe
);

router.get(
  "/",
  authorize("admin"),
  validateRequest(listUsersSchema),
  userController.listUsers
);

router.patch(
  "/:id/role",
  authorize("admin"),
  validateRequest(updateUserRoleSchema),
  userController.updateUserRole
);

router.patch(
  "/:id/status",
  authorize("admin"),
  validateRequest(updateUserStatusSchema),
  userController.updateUserStatus
);

module.exports = router;
