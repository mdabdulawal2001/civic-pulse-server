const { Department } = require("./department.model");
const { User } = require("../users/user.model");
const { Task } = require("../tasks/task.model");
const ApiError = require("../../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../../utils/pagination");
const { runInTransaction } = require("../../utils/transactions");

const slugify = (text) =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const listDepartments = async (actor, query = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (actor.role !== "admin") {
    filter.isActive = true;
  } else {
    if (query.isActive === "true") filter.isActive = true;
    if (query.isActive === "false") filter.isActive = false;
  }

  if (query.search) {
    const regex = new RegExp(
      query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i"
    );
    filter.$or = [{ name: regex }, { description: regex }, { slug: regex }];
  }

  const [items, totalItems] = await Promise.all([
    Department.find(filter)
      .populate("managerId", "name email profileImage isActive")
      .populate("staffIds", "name email isActive")
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Department.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, totalItems }),
  };
};

const getDepartmentById = async (actor, departmentId) => {
  if (
    actor.role === "department_manager" &&
    String(actor.departmentId) !== String(departmentId)
  ) {
    throw new ApiError(403, "You can only access your assigned department.");
  }

  const dept = await Department.findById(departmentId)
    .populate("managerId", "name email phone profileImage isActive")
    .populate("staffIds", "name email phone profileImage isActive")
    .lean();

  if (!dept) {
    throw new ApiError(404, "Department not found.");
  }

  return dept;
};

const createDepartment = async (payload) => {
  const slug = payload.slug || slugify(payload.name);

  const existing = await Department.findOne({
    $or: [{ name: payload.name }, { slug }],
  });
  if (existing) {
    throw new ApiError(409, "A department with this name or slug already exists.");
  }

  if (payload.managerId) {
    const manager = await User.findById(payload.managerId);
    if (!manager || !manager.isActive) {
      throw new ApiError(400, "Selected manager must be an active user.");
    }
  }

  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const [department] = await Department.create(
      [
        {
          name: payload.name,
          slug,
          description: payload.description || "",
          categories: payload.categories || [],
          managerId: payload.managerId || null,
          isActive: payload.isActive ?? true,
        },
      ],
      opts
    );

    if (payload.managerId) {
      await User.updateOne(
        { _id: payload.managerId },
        {
          $set: {
            role: "department_manager",
            departmentId: department._id,
          },
        },
        opts
      );
    }

    return Department.findById(department._id)
      .populate("managerId", "name email profileImage")
      .session(session).lean();
  });
};

const updateDepartment = async (departmentId, payload) => {
  const department = await Department.findById(departmentId);
  if (!department) {
    throw new ApiError(404, "Department not found.");
  }

  if (payload.managerId) {
    const newManager = await User.findById(payload.managerId);
    if (!newManager || !newManager.isActive) {
      throw new ApiError(400, "Selected manager must be an active user.");
    }
  }

  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};

    if (
      payload.managerId !== undefined &&
      String(department.managerId || "") !== String(payload.managerId || "")
    ) {
      if (department.managerId) {
        await User.updateOne(
          { _id: department.managerId, departmentId: department._id },
          { $set: { departmentId: null } },
          opts
        );
      }
      if (payload.managerId) {
        await User.updateOne(
          { _id: payload.managerId },
          {
            $set: {
              role: "department_manager",
              departmentId: department._id,
            },
          },
          opts
        );
      }
      department.managerId = payload.managerId;
    }

    if (payload.name !== undefined) department.name = payload.name;
    if (payload.description !== undefined) {
      department.description = payload.description;
    }
    if (payload.categories !== undefined) {
      department.categories = payload.categories;
    }
    if (payload.isActive !== undefined) department.isActive = payload.isActive;

    await department.save(opts);

    return Department.findById(department._id)
      .populate("managerId", "name email profileImage")
      .populate("staffIds", "name email isActive")
      .session(session).lean();
  });
};

const assignStaffToDepartment = async (departmentId, staffId) => {
  const [department, staffUser] = await Promise.all([
    Department.findById(departmentId),
    User.findById(staffId),
  ]);

  if (!department) throw new ApiError(404, "Department not found.");
  if (!staffUser) throw new ApiError(404, "Staff user not found.");
  if (!staffUser.isActive) {
    throw new ApiError(400, "Cannot assign an inactive user to a department.");
  }
  if (staffUser.role === "admin") {
    throw new ApiError(400, "Administrators cannot be assigned as department staff.");
  }

  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};

    if (
      staffUser.departmentId &&
      String(staffUser.departmentId) !== String(department._id)
    ) {
      await Department.updateOne(
        { _id: staffUser.departmentId },
        { $pull: { staffIds: staffUser._id } },
        opts
      );
    }

    await User.updateOne(
      { _id: staffUser._id },
      {
        $set: {
          role: "maintenance_staff",
          departmentId: department._id,
        },
      },
      opts
    );

    await Department.updateOne(
      { _id: department._id },
      { $addToSet: { staffIds: staffUser._id } },
      opts
    );

    return Department.findById(department._id)
      .populate("managerId", "name email")
      .populate("staffIds", "name email isActive")
      .session(session).lean();
  });
};

const removeStaffFromDepartment = async (departmentId, staffId) => {
  const department = await Department.findById(departmentId);
  if (!department) throw new ApiError(404, "Department not found.");

  const activeTasks = await Task.countDocuments({
    departmentId,
    assignedTo: staffId,
    status: { $in: ["assigned", "in_progress", "rework_requested"] },
  });
  if (activeTasks > 0) {
    throw new ApiError(
      400,
      "Reassign active maintenance tasks before removing this staff member."
    );
  }

  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    await Department.updateOne(
      { _id: departmentId },
      { $pull: { staffIds: staffId } },
      opts
    );
    await User.updateOne(
      { _id: staffId, departmentId },
      { $set: { departmentId: null } },
      opts
    );

    return Department.findById(departmentId)
      .populate("managerId", "name email")
      .populate("staffIds", "name email isActive")
      .session(session).lean();
  });
};

const getMyDepartmentStaff = async (actor) => {
  if (!actor.departmentId) {
    throw new ApiError(400, "No department is linked to your account.");
  }

  const staff = await User.find({
    departmentId: actor.departmentId,
    role: "maintenance_staff",
  })
    .select("name email phone profileImage isActive createdAt")
    .sort({ name: 1 })
    .lean();

  const staffIds = staff.map((s) => s._id);
  const workloadAgg = await Task.aggregate([
    { $match: { assignedTo: { $in: staffIds } } },
    {
      $group: {
        _id: "$assignedTo",
        activeTasks: {
          $sum: {
            $cond: [
              { $in: ["$status", ["assigned", "in_progress", "rework_requested"]] },
              1,
              0,
            ],
          },
        },
        pendingReviewTasks: {
          $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] },
        },
        completedTasks: {
          $sum: { $cond: [{ $eq: ["$status", "reviewed"] }, 1, 0] },
        },
      },
    },
  ]);

  const workloadMap = new Map(workloadAgg.map((w) => [String(w._id), w]));

  return staff.map((member) => {
    const stats = workloadMap.get(String(member._id)) || {};
    return {
      ...member,
      activeTasks: stats.activeTasks || 0,
      pendingReviewTasks: stats.pendingReviewTasks || 0,
      completedTasks: stats.completedTasks || 0,
    };
  });
};

module.exports = {
  listDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  assignStaffToDepartment,
  removeStaffFromDepartment,
  getMyDepartmentStaff,
};
