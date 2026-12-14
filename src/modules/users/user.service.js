const { User } = require("./user.model");
const { Department } = require("../departments/department.model");
const ApiError = require("../../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../../utils/pagination");
const { runInTransaction } = require("../../utils/transactions");

const getUserProfileById = async (userId) => {
  const user = await User.findById(userId)
    .populate("departmentId", "name slug categories isActive")
    .lean();

  if (!user) {
    throw new ApiError(404, "User profile not found.");
  }

  return user;
};

const updateMyProfile = async (userId, payload) => {
  const allowedUpdates = {};
  if (payload.name !== undefined) allowedUpdates.name = payload.name;
  if (payload.phone !== undefined) allowedUpdates.phone = payload.phone;
  if (payload.profileImage !== undefined) {
    allowedUpdates.profileImage = payload.profileImage;
  }

  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: allowedUpdates },
    { returnDocument: 'after', runValidators: true }
  )
    .populate("departmentId", "name slug categories isActive")
    .lean();

  if (!updated) {
    throw new ApiError(404, "User profile not found.");
  }

  return updated;
};

const listUsers = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.role) filter.role = query.role;
  if (query.isActive === "true") filter.isActive = true;
  if (query.isActive === "false") filter.isActive = false;
  if (query.departmentId) filter.departmentId = query.departmentId;

  if (query.search) {
    const regex = new RegExp(
      query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i"
    );
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }

  const sortField = query.sortBy || "createdAt";
  const sortDirection = query.sortOrder === "asc" ? 1 : -1;

  const [items, totalItems] = await Promise.all([
    User.find(filter)
      .populate("departmentId", "name slug")
      .sort({ [sortField]: sortDirection })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, totalItems }),
  };
};

const updateUserRole = async (actor, targetUserId, { role, departmentId }) => {
  if (String(actor._id) === String(targetUserId) && role !== "admin") {
    throw new ApiError(
      400,
      "Administrators cannot revoke their own admin role."
    );
  }

  const targetUser = await User.findById(targetUserId);
  if (!targetUser) {
    throw new ApiError(404, "Target user not found.");
  }

  const requiresDepartment =
    role === "department_manager" || role === "maintenance_staff";

  let nextDepartmentId = null;
  if (requiresDepartment) {
    nextDepartmentId = departmentId || targetUser.departmentId;
    if (!nextDepartmentId) {
      throw new ApiError(
        400,
        "A valid departmentId is required for department managers and maintenance staff."
      );
    }
    const department = await Department.findById(nextDepartmentId);
    if (!department) {
      throw new ApiError(404, "Selected department does not exist.");
    }
  }

  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const prevDeptId = targetUser.departmentId;

    // Remove previous department links if department or role changed
    if (prevDeptId) {
      await Department.updateOne(
        { _id: prevDeptId },
        {
          $pull: { staffIds: targetUser._id },
          ...(String(prevDeptId) !== String(nextDepartmentId)
            ? {}
            : {}),
        },
        opts
      );
      await Department.updateOne(
        { _id: prevDeptId, managerId: targetUser._id },
        { $set: { managerId: null } },
        opts
      );
    }

    targetUser.role = role;
    targetUser.departmentId = nextDepartmentId;
    await targetUser.save(opts);

    if (role === "department_manager" && nextDepartmentId) {
      await Department.updateOne(
        { _id: nextDepartmentId },
        { $set: { managerId: targetUser._id } },
        opts
      );
    } else if (role === "maintenance_staff" && nextDepartmentId) {
      await Department.updateOne(
        { _id: nextDepartmentId },
        { $addToSet: { staffIds: targetUser._id } },
        opts
      );
    }

    return User.findById(targetUser._id)
      .populate("departmentId", "name slug")
      .session(session).lean();
  });
};

const updateUserStatus = async (actor, targetUserId, { isActive }) => {
  if (String(actor._id) === String(targetUserId) && !isActive) {
    throw new ApiError(400, "Administrators cannot deactivate their own account.");
  }

  const updated = await User.findByIdAndUpdate(
    targetUserId,
    { $set: { isActive } },
    { returnDocument: 'after' }
  )
    .populate("departmentId", "name slug")
    .lean();

  if (!updated) {
    throw new ApiError(404, "User not found.");
  }

  return updated;
};

module.exports = {
  getUserProfileById,
  updateMyProfile,
  listUsers,
  updateUserRole,
  updateUserStatus,
};
