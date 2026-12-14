const asyncHandler = require("../../utils/asyncHandler");
const ApiResponse = require("../../utils/ApiResponse");
const userService = require("./user.service");

const getMe = asyncHandler(async (req, res) => {
  const user = await userService.getUserProfileById(req.user._id);
  return res
    .status(200)
    .json(new ApiResponse(200, user, "User profile retrieved successfully"));
});

const updateMe = asyncHandler(async (req, res) => {
  const updated = await userService.updateMyProfile(req.user._id, req.body);
  return res
    .status(200)
    .json(new ApiResponse(200, updated, "Profile updated successfully"));
});

const listUsers = asyncHandler(async (req, res) => {
  const { items, meta } = await userService.listUsers(req.validated.query);
  return res
    .status(200)
    .json(new ApiResponse(200, items, "Users retrieved successfully", meta));
});

const updateUserRole = asyncHandler(async (req, res) => {
  const updated = await userService.updateUserRole(
    req.user,
    req.validated.params.id,
    req.body
  );
  return res
    .status(200)
    .json(new ApiResponse(200, updated, "User role updated successfully"));
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const updated = await userService.updateUserStatus(
    req.user,
    req.validated.params.id,
    req.body
  );
  return res
    .status(200)
    .json(new ApiResponse(200, updated, "User activation status updated"));
});

module.exports = {
  getMe,
  updateMe,
  listUsers,
  updateUserRole,
  updateUserStatus,
};
