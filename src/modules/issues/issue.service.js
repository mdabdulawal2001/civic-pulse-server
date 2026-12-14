const { Issue } = require("./issue.model");
const { Department } = require("../departments/department.model");
const { User } = require("../users/user.model");
const { Task } = require("../tasks/task.model");
const { TaskUpdate } = require("../tasks/taskUpdate.model");
const { IssueHistory } = require("../issueHistory/issueHistory.model");
const { Feedback } = require("../feedbacks/feedback.model");
const ApiError = require("../../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../../utils/pagination");
const { generateIssueNumber } = require("../../utils/sequenceGenerator");
const { runInTransaction } = require("../../utils/transactions");
const { deleteFromCloudinary } = require("../../config/cloudinary");
const {
  createNotification,
  createNotificationsBulk,
} = require("../notifications/notification.service");

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const assertIssueReadAccess = async (actor, issue) => {
  if (actor.role === "admin") return;

  if (actor.role === "citizen") {
    if (String(issue.reporterId?._id || issue.reporterId) !== String(actor._id)) {
      throw new ApiError(403, "You can only access your own reported issues.");
    }
    return;
  }

  if (actor.role === "department_manager") {
    if (
      !actor.departmentId ||
      String(issue.departmentId?._id || issue.departmentId) !==
        String(actor.departmentId)
    ) {
      throw new ApiError(403, "You can only access issues in your department.");
    }
    return;
  }

  if (actor.role === "maintenance_staff") {
    const task = await Task.findOne({
      issueId: issue._id,
      assignedTo: actor._id,
    }).lean();
    if (!task) {
      throw new ApiError(
        403,
        "You can only view issues linked to tasks assigned to you."
      );
    }
  }
};

const getPublicStats = async () => {
  const [totalIssues, resolvedIssues, activeDepartments] = await Promise.all([
    Issue.countDocuments({}),
    Issue.countDocuments({ status: { $in: ["resolved", "closed"] } }),
    Department.countDocuments({ isActive: true }),
  ]);

  return { totalIssues, resolvedIssues, activeDepartments };
};

const findSuggestedDepartment = async (category, session = null) => {
  const opts = session ? { session } : {};
  const byCategory = await Department.findOne(
    { categories: category, isActive: true },
    null,
    opts
  );
  if (byCategory) return byCategory;
  return Department.findOne({ isActive: true }, null, opts);
};

const createIssue = async (actor, payload) => {
  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const suggestedDept = await findSuggestedDepartment(
      payload.category,
      session
    );
    const issueNumber = await generateIssueNumber(session);

    const [created] = await Issue.create(
      [
        {
          issueNumber,
          title: payload.title,
          description: payload.description,
          category: payload.category,
          images: payload.images || [],
          reporterId: actor._id,
          departmentId: suggestedDept?._id || null,
          priority: "medium",
          status: "submitted",
          location: {
            type: "Point",
            coordinates: payload.location.coordinates,
            address: payload.location.address,
            area: payload.location.area || "",
          },
        },
      ],
      opts
    );

    await IssueHistory.create(
      [
        {
          issueId: created._id,
          action: "ISSUE_SUBMITTED",
          previousStatus: null,
          newStatus: "submitted",
          changedBy: actor._id,
          note: suggestedDept
            ? `Submitted and routed to ${suggestedDept.name}`
            : "Submitted by citizen",
        },
      ],
      opts
    );

    const notifications = [
      {
        recipientId: actor._id,
        title: `Report ${issueNumber} Submitted`,
        message: `Your issue "${created.title}" has been logged for review.`,
        type: "issue_submitted",
        relatedIssueId: created._id,
      },
    ];

    if (suggestedDept?.managerId) {
      notifications.push({
        recipientId: suggestedDept.managerId,
        title: `New Issue ${issueNumber}`,
        message: `A new ${payload.category.replace("_", " ")} report requires verification.`,
        type: "issue_submitted",
        relatedIssueId: created._id,
      });
    }

    await createNotificationsBulk(notifications, session);

    return Issue.findById(created._id)
      .populate("departmentId", "name slug")
      .session(session).lean();
  });
};

const listIssues = async (actor, query = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (actor.role === "citizen") {
    filter.reporterId = actor._id;
  } else if (actor.role === "department_manager") {
    if (!actor.departmentId) {
      return { items: [], meta: buildPaginationMeta({ page, limit, totalItems: 0 }) };
    }
    filter.departmentId = actor.departmentId;
  } else if (actor.role === "maintenance_staff") {
    const assignedTasks = await Task.find({ assignedTo: actor._id })
      .select("issueId")
      .lean();
    const issueIds = assignedTasks.map((t) => t.issueId);
    filter._id = { $in: issueIds };
  } else if (actor.role === "admin" && query.departmentId) {
    filter.departmentId = query.departmentId;
  }

  if (query.category) filter.category = query.category;
  if (query.status) filter.status = query.status;
  if (query.priority) filter.priority = query.priority;
  if (query.area) {
    filter["location.area"] = new RegExp(escapeRegex(query.area), "i");
  }

  if (query.fromDate || query.toDate) {
    filter.createdAt = {};
    if (query.fromDate) filter.createdAt.$gte = new Date(query.fromDate);
    if (query.toDate) {
      const end = new Date(query.toDate);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { issueNumber: regex },
      { title: regex },
      { description: regex },
      { "location.address": regex },
      { "location.area": regex },
    ];
  }

  const sortField = query.sortBy || "createdAt";
  const sortOrder = query.sortOrder === "asc" ? 1 : -1;

  const [items, totalItems] = await Promise.all([
    Issue.find(filter)
      .populate("reporterId", "name email profileImage")
      .populate("departmentId", "name slug")
      .populate({
        path: "assignedTaskId",
        select: "taskNumber status assignedTo",
        populate: { path: "assignedTo", select: "name email" },
      })
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    Issue.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, totalItems }),
  };
};

const getIssueById = async (actor, issueId) => {
  const issue = await Issue.findById(issueId)
    .populate("reporterId", "name email phone profileImage")
    .populate("departmentId", "name slug description")
    .populate("verifiedBy", "name email role")
    .populate({
      path: "assignedTaskId",
      populate: [
        { path: "assignedTo", select: "name email phone profileImage" },
        { path: "assignedBy", select: "name email" },
      ],
    })
    .populate("duplicateOfIssueId", "issueNumber title status")
    .lean();

  if (!issue) {
    throw new ApiError(404, "Issue not found.");
  }

  await assertIssueReadAccess(actor, issue);

  const [history, taskUpdates, feedback] = await Promise.all([
    IssueHistory.find({ issueId: issue._id })
      .populate("changedBy", "name role")
      .sort({ createdAt: 1 })
      .lean(),
    issue.assignedTaskId
      ? TaskUpdate.find({ taskId: issue.assignedTaskId._id })
          .populate("staffId", "name profileImage")
          .sort({ createdAt: -1 })
          .lean()
      : Promise.resolve([]),
    Feedback.findOne({ issueId: issue._id })
      .populate("citizenId", "name")
      .lean(),
  ]);

  return {
    ...issue,
    history,
    taskUpdates,
    feedback,
  };
};

const updateMyIssue = async (actor, issueId, payload) => {
  const existing = await Issue.findById(issueId);
  if (!existing) {
    throw new ApiError(404, "Issue not found.");
  }

  if (String(existing.reporterId) !== String(actor._id)) {
    throw new ApiError(403, "You can only edit your own submitted issues.");
  }

  if (existing.status !== "submitted") {
    throw new ApiError(
      400,
      "Issues can only be edited while in 'submitted' status before review begins."
    );
  }

  const updateFields = {};
  if (payload.title !== undefined) updateFields.title = payload.title;
  if (payload.description !== undefined) {
    updateFields.description = payload.description;
  }
  if (payload.category !== undefined) {
    updateFields.category = payload.category;
    const dept = await findSuggestedDepartment(payload.category);
    if (dept) updateFields.departmentId = dept._id;
  }
  if (payload.location !== undefined) {
    updateFields.location = {
      type: "Point",
      coordinates: payload.location.coordinates,
      address: payload.location.address,
      area: payload.location.area || "",
    };
  }

  let removedPublicIds = [];
  if (payload.images !== undefined) {
    const nextIds = new Set(payload.images.map((img) => img.publicId));
    removedPublicIds = existing.images
      .filter((img) => !nextIds.has(img.publicId))
      .map((img) => img.publicId);
    updateFields.images = payload.images;
  }

  const updated = await Issue.findOneAndUpdate(
    { _id: issueId, reporterId: actor._id, status: "submitted" },
    { $set: updateFields },
    { returnDocument: 'after', runValidators: true }
  )
    .populate("departmentId", "name slug")
    .lean();

  if (!updated) {
    throw new ApiError(
      409,
      "Issue state changed before your update could be applied."
    );
  }

  await IssueHistory.create({
    issueId: updated._id,
    action: "ISSUE_UPDATED",
    previousStatus: "submitted",
    newStatus: "submitted",
    changedBy: actor._id,
    note: "Citizen updated issue details before review.",
  });

  if (removedPublicIds.length > 0) {
    await Promise.allSettled(
      removedPublicIds.map((publicId) => deleteFromCloudinary(publicId))
    );
  }

  return updated;
};

const cancelMyIssue = async (actor, issueId) => {
  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const existing = await Issue.findById(issueId, null, opts);
    if (!existing) throw new ApiError(404, "Issue not found.");
    if (String(existing.reporterId) !== String(actor._id)) {
      throw new ApiError(403, "You can only cancel your own reported issues.");
    }
    if (!["submitted", "under_review"].includes(existing.status)) {
      throw new ApiError(
        400,
        "Only submitted or under-review issues can be cancelled."
      );
    }

    const updated = await Issue.findOneAndUpdate(
      {
        _id: issueId,
        reporterId: actor._id,
        status: { $in: ["submitted", "under_review"] },
      },
      { $set: { status: "cancelled" } },
      { returnDocument: 'after', ...opts }
    ).lean();

    if (!updated) {
      throw new ApiError(409, "Issue status changed concurrently.");
    }

    await IssueHistory.create(
      [
        {
          issueId: updated._id,
          action: "ISSUE_CANCELLED",
          previousStatus: existing.status,
          newStatus: "cancelled",
          changedBy: actor._id,
          note: "Cancelled by reporting citizen.",
        },
      ],
      opts
    );

    return updated;
  });
};

const reviewIssue = async (actor, issueId, payload) => {
  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const issue = await Issue.findById(issueId, null, opts);
    if (!issue) throw new ApiError(404, "Issue not found.");

    if (
      actor.role === "department_manager" &&
      String(issue.departmentId) !== String(actor.departmentId)
    ) {
      throw new ApiError(403, "You can only review issues in your department.");
    }

    const previousStatus = issue.status;
    let nextStatus = previousStatus;
    let historyAction = "ISSUE_REVIEWED";
    let note = payload.reason || "";
    const updateSet = {};

    if (payload.action === "verify") {
      if (!["submitted", "under_review"].includes(previousStatus)) {
        throw new ApiError(
          400,
          `Cannot verify issue from status '${previousStatus}'.`
        );
      }
      nextStatus = "under_review";
      historyAction = "ISSUE_VERIFIED";
      updateSet.status = "under_review";
      updateSet.verifiedBy = actor._id;
      updateSet.verifiedAt = new Date();
      if (payload.priority) updateSet.priority = payload.priority;
      if (!note) note = "Issue verified by department review.";
    } else if (payload.action === "reject") {
      if (!["submitted", "under_review", "assigned"].includes(previousStatus)) {
        throw new ApiError(
          400,
          `Cannot reject issue from status '${previousStatus}'.`
        );
      }
      if (!payload.reason || payload.reason.trim().length < 5) {
        throw new ApiError(
          400,
          "A clear rejection reason (at least 5 characters) is required."
        );
      }
      nextStatus = "rejected";
      historyAction = "ISSUE_REJECTED";
      updateSet.status = "rejected";
      updateSet.rejectionReason = payload.reason.trim();
      note = payload.reason.trim();
    } else if (payload.action === "duplicate") {
      if (!["submitted", "under_review"].includes(previousStatus)) {
        throw new ApiError(
          400,
          `Cannot mark duplicate from status '${previousStatus}'.`
        );
      }
      if (
        payload.duplicateOfIssueId &&
        String(payload.duplicateOfIssueId) === String(issue._id)
      ) {
        throw new ApiError(400, "An issue cannot be marked duplicate of itself.");
      }
      nextStatus = "duplicate";
      historyAction = "ISSUE_MARKED_DUPLICATE";
      updateSet.status = "duplicate";
      updateSet.duplicateOfIssueId = payload.duplicateOfIssueId || null;
      note =
        payload.reason?.trim() ||
        "Flagged as duplicate of an existing infrastructure report.";
    } else if (payload.action === "set_priority") {
      if (!payload.priority) {
        throw new ApiError(400, "Priority level is required.");
      }
      if (["resolved", "closed", "rejected", "cancelled"].includes(previousStatus)) {
        throw new ApiError(400, "Cannot change priority on a finalized issue.");
      }
      historyAction = "PRIORITY_UPDATED";
      updateSet.priority = payload.priority;
      note = payload.reason?.trim() || `Priority set to ${payload.priority}`;
    }

    const updated = await Issue.findOneAndUpdate(
      { _id: issue._id, status: previousStatus },
      { $set: updateSet },
      { returnDocument: 'after', ...opts }
    )
      .populate("departmentId", "name slug")
      .lean();

    if (!updated) {
      throw new ApiError(409, "Issue status changed concurrently. Please refresh.");
    }

    await IssueHistory.create(
      [
        {
          issueId: updated._id,
          action: historyAction,
          previousStatus,
          newStatus: nextStatus,
          changedBy: actor._id,
          note,
        },
      ],
      opts
    );

    const notifType =
      nextStatus === "rejected"
        ? "issue_rejected"
        : nextStatus === "duplicate"
          ? "issue_duplicate"
          : "issue_reviewed";

    await createNotification(
      {
        recipientId: issue.reporterId,
        title: `Update on ${issue.issueNumber}`,
        message:
          nextStatus === "rejected"
            ? `Report rejected: ${note}`
            : nextStatus === "duplicate"
              ? `Report marked as duplicate: ${note}`
              : `Your issue status is now '${nextStatus.replace("_", " ")}'.`,
        type: notifType,
        relatedIssueId: issue._id,
      },
      session
    );

    return updated;
  });
};

const reassignIssueDepartment = async (actor, issueId, payload) => {
  const newDept = await Department.findById(payload.departmentId);
  if (!newDept || !newDept.isActive) {
    throw new ApiError(404, "Target active department not found.");
  }

  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const issue = await Issue.findById(issueId, null, opts);
    if (!issue) throw new ApiError(404, "Issue not found.");

    if (["closed", "cancelled", "rejected"].includes(issue.status)) {
      throw new ApiError(
        400,
        `Cannot reassign an issue in '${issue.status}' status.`
      );
    }

    const previousStatus = issue.status;
    let nextStatus = issue.status;

    // If changing department while a task was active, cancel the orphaned task
    if (
      issue.assignedTaskId &&
      String(issue.departmentId) !== String(newDept._id)
    ) {
      await Task.updateOne(
        { _id: issue.assignedTaskId },
        {
          $set: {
            status: "cancelled",
            reviewNote: `Cancelled due to admin department reassignment: ${payload.reason}`,
          },
        },
        opts
      );
      issue.assignedTaskId = null;
      nextStatus = "under_review";
    }

    issue.departmentId = newDept._id;
    issue.status = nextStatus;
    if (payload.priority) issue.priority = payload.priority;
    await issue.save(opts);

    await IssueHistory.create(
      [
        {
          issueId: issue._id,
          action: "ADMIN_OVERRIDE_REASSIGN",
          previousStatus,
          newStatus: nextStatus,
          changedBy: actor._id,
          note: `Reassigned to ${newDept.name}. Reason: ${payload.reason}`,
        },
      ],
      opts
    );

    const notifs = [
      {
        recipientId: issue.reporterId,
        title: `Department Updated (${issue.issueNumber})`,
        message: `Your report has been assigned to ${newDept.name}.`,
        type: "issue_reassigned",
        relatedIssueId: issue._id,
      },
    ];
    if (newDept.managerId) {
      notifs.push({
        recipientId: newDept.managerId,
        title: `Reassigned Issue ${issue.issueNumber}`,
        message: `Admin routed ${issue.issueNumber} to ${newDept.name}: ${payload.reason}`,
        type: "issue_reassigned",
        relatedIssueId: issue._id,
      });
    }
    await createNotificationsBulk(notifs, session);

    return Issue.findById(issue._id)
      .populate("departmentId", "name slug")
      .session(session).lean();
  });
};

const closeIssue = async (actor, issueId, note = "") => {
  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const issue = await Issue.findById(issueId, null, opts);
    if (!issue) throw new ApiError(404, "Issue not found.");

    if (actor.role !== "admin" && String(issue.reporterId) !== String(actor._id)) {
      throw new ApiError(
        403,
        "Only the reporting citizen (or admin) can confirm and close this issue."
      );
    }

    if (issue.status !== "resolved") {
      throw new ApiError(
        400,
        "Only resolved issues can be confirmed and closed."
      );
    }

    const closedAt = new Date();
    const updated = await Issue.findOneAndUpdate(
      { _id: issue._id, status: "resolved" },
      { $set: { status: "closed", closedAt } },
      { returnDocument: 'after', ...opts }
    ).lean();

    if (!updated) {
      throw new ApiError(409, "Issue status changed concurrently.");
    }

    await IssueHistory.create(
      [
        {
          issueId: updated._id,
          action: "ISSUE_CLOSED",
          previousStatus: "resolved",
          newStatus: "closed",
          changedBy: actor._id,
          note: note?.trim() || "Resolution confirmed by citizen.",
        },
      ],
      opts
    );

    if (issue.departmentId) {
      const dept = await Department.findById(issue.departmentId, null, opts);
      if (dept?.managerId) {
        await createNotification(
          {
            recipientId: dept.managerId,
            title: `Issue ${issue.issueNumber} Closed`,
            message: "Citizen confirmed the resolution and closed the report.",
            type: "issue_closed",
            relatedIssueId: issue._id,
          },
          session
        );
      }
    }

    return updated;
  });
};

const findNearbyIssues = async ({ longitude, latitude, radiusMeters = 250, category }) => {
  const filter = {
    location: {
      $nearSphere: {
        $geometry: {
          type: "Point",
          coordinates: [longitude, latitude],
        },
        $maxDistance: radiusMeters,
      },
    },
    status: { $nin: ["rejected", "cancelled"] },
  };
  if (category) filter.category = category;

  return Issue.find(filter)
    .select("issueNumber title category status priority location createdAt")
    .limit(15)
    .lean();
};

const listAuditLogs = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};
  if (query.issueId) filter.issueId = query.issueId;

  const [items, totalItems] = await Promise.all([
    IssueHistory.find(filter)
      .populate("issueId", "issueNumber title status")
      .populate("changedBy", "name email role")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    IssueHistory.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, totalItems }),
  };
};

module.exports = {
  getPublicStats,
  createIssue,
  listIssues,
  getIssueById,
  updateMyIssue,
  cancelMyIssue,
  reviewIssue,
  reassignIssueDepartment,
  closeIssue,
  findNearbyIssues,
  listAuditLogs,
};
