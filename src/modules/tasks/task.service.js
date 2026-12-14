const { Task } = require("./task.model");
const { TaskUpdate } = require("./taskUpdate.model");
const { Issue } = require("../issues/issue.model");
const { User } = require("../users/user.model");
const { Department } = require("../departments/department.model");
const { IssueHistory } = require("../issueHistory/issueHistory.model");
const ApiError = require("../../utils/ApiError");
const { parsePagination, buildPaginationMeta } = require("../../utils/pagination");
const { generateTaskNumber } = require("../../utils/sequenceGenerator");
const { runInTransaction } = require("../../utils/transactions");
const {
  createNotification,
  createNotificationsBulk,
} = require("../notifications/notification.service");

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const assertTaskAccess = (actor, task) => {
  if (actor.role === "admin") return;

  if (actor.role === "department_manager") {
    if (
      !actor.departmentId ||
      String(task.departmentId?._id || task.departmentId) !==
        String(actor.departmentId)
    ) {
      throw new ApiError(403, "You can only access tasks in your department.");
    }
    return;
  }

  if (actor.role === "maintenance_staff") {
    if (String(task.assignedTo?._id || task.assignedTo) !== String(actor._id)) {
      throw new ApiError(403, "You can only access tasks assigned to you.");
    }
    return;
  }

  throw new ApiError(403, "Insufficient permissions to view this task.");
};

const createTask = async (actor, payload) => {
  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const issue = await Issue.findById(payload.issueId, null, opts);
    if (!issue) throw new ApiError(404, "Issue not found.");

    if (!issue.departmentId) {
      throw new ApiError(
        400,
        "Issue must belong to a department before assigning a task."
      );
    }

    if (
      actor.role === "department_manager" &&
      String(issue.departmentId) !== String(actor.departmentId)
    ) {
      throw new ApiError(
        403,
        "You can only assign tasks for issues in your own department."
      );
    }

    if (!["submitted", "under_review"].includes(issue.status)) {
      throw new ApiError(
        400,
        `Cannot assign a new task while issue is in '${issue.status}' status.`
      );
    }

    const staff = await User.findById(payload.assignedTo, null, opts);
    if (!staff || !staff.isActive) {
      throw new ApiError(400, "Assigned staff member must be an active user.");
    }
    if (staff.role !== "maintenance_staff") {
      throw new ApiError(400, "Tasks can only be assigned to maintenance staff.");
    }
    if (String(staff.departmentId) !== String(issue.departmentId)) {
      throw new ApiError(
        400,
        "Staff member must belong to the same department as the issue."
      );
    }

    const taskNumber = await generateTaskNumber(session);

    const [task] = await Task.create(
      [
        {
          taskNumber,
          issueId: issue._id,
          departmentId: issue.departmentId,
          assignedTo: staff._id,
          assignedBy: actor._id,
          status: "assigned",
          instructions: payload.instructions || "",
          assignedAt: new Date(),
        },
      ],
      opts
    );

    const previousStatus = issue.status;
    const issueUpdate = {
      status: "assigned",
      assignedTaskId: task._id,
      ...(payload.priority ? { priority: payload.priority } : {}),
      ...(!issue.verifiedBy
        ? { verifiedBy: actor._id, verifiedAt: new Date() }
        : {}),
    };

    const updatedIssue = await Issue.findOneAndUpdate(
      { _id: issue._id, status: previousStatus },
      { $set: issueUpdate },
      { returnDocument: 'after', ...opts }
    );

    if (!updatedIssue) {
      throw new ApiError(409, "Issue status changed concurrently.");
    }

    await IssueHistory.create(
      [
        {
          issueId: issue._id,
          action: "TASK_ASSIGNED",
          previousStatus,
          newStatus: "assigned",
          changedBy: actor._id,
          note: `Task ${taskNumber} assigned to ${staff.name}.`,
        },
      ],
      opts
    );

    await createNotificationsBulk(
      [
        {
          recipientId: staff._id,
          title: `New Task ${taskNumber}`,
          message: `You have been assigned issue ${issue.issueNumber}: ${issue.title}.`,
          type: "task_assigned",
          relatedIssueId: issue._id,
          relatedTaskId: task._id,
        },
        {
          recipientId: issue.reporterId,
          title: `Crew Assigned (${issue.issueNumber})`,
          message: `A maintenance specialist has been assigned to your report.`,
          type: "task_assigned",
          relatedIssueId: issue._id,
          relatedTaskId: task._id,
        },
      ],
      session
    );

    return Task.findById(task._id)
      .populate("issueId", "issueNumber title category priority status location")
      .populate("assignedTo", "name email phone")
      .populate("departmentId", "name slug")
      .session(session).lean();
  });
};

const listTasks = async (actor, query = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (actor.role === "maintenance_staff") {
    filter.assignedTo = actor._id;
  } else if (actor.role === "department_manager") {
    if (!actor.departmentId) {
      return { items: [], meta: buildPaginationMeta({ page, limit, totalItems: 0 }) };
    }
    filter.departmentId = actor.departmentId;
    if (query.assignedTo) filter.assignedTo = query.assignedTo;
  } else if (actor.role === "admin") {
    if (query.departmentId) filter.departmentId = query.departmentId;
    if (query.assignedTo) filter.assignedTo = query.assignedTo;
  } else {
    throw new ApiError(403, "Citizens cannot access internal task queues.");
  }

  if (query.status) filter.status = query.status;

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    const matchingIssues = await Issue.find({
      $or: [{ issueNumber: regex }, { title: regex }, { "location.address": regex }],
    })
      .select("_id")
      .lean();
    filter.$or = [
      { taskNumber: regex },
      { issueId: { $in: matchingIssues.map((i) => i._id) } },
    ];
  }

  const sortField = query.sortBy || "createdAt";
  const sortOrder = query.sortOrder === "asc" ? 1 : -1;

  const [items, totalItems] = await Promise.all([
    Task.find(filter)
      .populate("issueId", "issueNumber title category priority status location images")
      .populate("departmentId", "name slug")
      .populate("assignedTo", "name email phone profileImage")
      .populate("assignedBy", "name email")
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    Task.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, totalItems }),
  };
};

const getTaskById = async (actor, taskId) => {
  const task = await Task.findById(taskId)
    .populate("issueId")
    .populate("departmentId", "name slug")
    .populate("assignedTo", "name email phone profileImage")
    .populate("assignedBy", "name email")
    .populate("reviewedBy", "name email")
    .lean();

  if (!task) {
    throw new ApiError(404, "Task not found.");
  }

  assertTaskAccess(actor, task);

  const updates = await TaskUpdate.find({ taskId: task._id })
    .populate("staffId", "name email profileImage")
    .sort({ createdAt: -1 })
    .lean();

  return {
    ...task,
    updates,
  };
};

const reassignTask = async (actor, taskId, { assignedTo, reason }) => {
  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const task = await Task.findById(taskId, null, opts);
    if (!task) throw new ApiError(404, "Task not found.");

    if (
      actor.role === "department_manager" &&
      String(task.departmentId) !== String(actor.departmentId)
    ) {
      throw new ApiError(403, "You can only reassign tasks in your department.");
    }

    if (!["assigned", "in_progress", "rework_requested"].includes(task.status)) {
      throw new ApiError(
        400,
        `Cannot reassign task in '${task.status}' status.`
      );
    }

    const newStaff = await User.findById(assignedTo, null, opts);
    if (!newStaff || !newStaff.isActive || newStaff.role !== "maintenance_staff") {
      throw new ApiError(400, "Target assignee must be an active maintenance staff member.");
    }
    if (String(newStaff.departmentId) !== String(task.departmentId)) {
      throw new ApiError(400, "Target staff must belong to the task's department.");
    }

    const previousAssignee = task.assignedTo;
    task.assignedTo = newStaff._id;
    await task.save(opts);

    const issue = await Issue.findById(task.issueId, null, opts);

    await IssueHistory.create(
      [
        {
          issueId: task.issueId,
          action: "TASK_REASSIGNED",
          previousStatus: issue?.status || "assigned",
          newStatus: issue?.status || "assigned",
          changedBy: actor._id,
          note: `Task ${task.taskNumber} reassigned to ${newStaff.name}.${
            reason ? ` Reason: ${reason}` : ""
          }`,
        },
      ],
      opts
    );

    const notifications = [
      {
        recipientId: newStaff._id,
        title: `Task Assigned: ${task.taskNumber}`,
        message: `You were assigned maintenance task ${task.taskNumber}.`,
        type: "task_assigned",
        relatedIssueId: task.issueId,
        relatedTaskId: task._id,
      },
    ];
    if (String(previousAssignee) !== String(newStaff._id)) {
      notifications.push({
        recipientId: previousAssignee,
        title: `Task Reassigned: ${task.taskNumber}`,
        message: `Task ${task.taskNumber} has been reassigned to another specialist.`,
        type: "task_assigned",
        relatedIssueId: task.issueId,
        relatedTaskId: task._id,
      });
    }
    await createNotificationsBulk(notifications, session);

    return Task.findById(task._id)
      .populate("assignedTo", "name email phone")
      .populate("issueId", "issueNumber title status")
      .session(session).lean();
  });
};

const startTask = async (actor, taskId) => {
  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const task = await Task.findById(taskId, null, opts);
    if (!task) throw new ApiError(404, "Task not found.");

    if (String(task.assignedTo) !== String(actor._id)) {
      throw new ApiError(403, "Only the assigned staff member can start this task.");
    }

    if (!["assigned", "rework_requested"].includes(task.status)) {
      throw new ApiError(
        400,
        `Task cannot be started from '${task.status}' status.`
      );
    }

    const updatedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        assignedTo: actor._id,
        status: { $in: ["assigned", "rework_requested"] },
      },
      {
        $set: {
          status: "in_progress",
          startedAt: task.startedAt || new Date(),
        },
      },
      { returnDocument: 'after', ...opts }
    ).lean();

    if (!updatedTask) {
      throw new ApiError(409, "Task status changed concurrently.");
    }

    const issue = await Issue.findById(task.issueId, null, opts);
    const prevIssueStatus = issue?.status || "assigned";

    if (issue && issue.status !== "in_progress") {
      issue.status = "in_progress";
      await issue.save(opts);
    }

    await IssueHistory.create(
      [
        {
          issueId: task.issueId,
          action: "TASK_STARTED",
          previousStatus: prevIssueStatus,
          newStatus: "in_progress",
          changedBy: actor._id,
          note: `Work started on ${task.taskNumber} by ${actor.name}.`,
        },
      ],
      opts
    );

    const dept = await Department.findById(task.departmentId, null, opts);
    await createNotificationsBulk(
      [
        issue
          ? {
              recipientId: issue.reporterId,
              title: `Work In Progress (${issue.issueNumber})`,
              message: `Maintenance work has started on your reported issue.`,
              type: "task_started",
              relatedIssueId: issue._id,
              relatedTaskId: task._id,
            }
          : null,
        dept?.managerId
          ? {
              recipientId: dept.managerId,
              title: `Task Started: ${task.taskNumber}`,
              message: `${actor.name} started work on ${task.taskNumber}.`,
              type: "task_started",
              relatedIssueId: task.issueId,
              relatedTaskId: task._id,
            }
          : null,
      ],
      session
    );

    return updatedTask;
  });
};

const addProgressUpdate = async (actor, taskId, payload) => {
  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const task = await Task.findById(taskId, null, opts);
    if (!task) throw new ApiError(404, "Task not found.");

    if (String(task.assignedTo) !== String(actor._id)) {
      throw new ApiError(403, "You can only post progress updates to your assigned tasks.");
    }

    if (task.status !== "in_progress") {
      throw new ApiError(
        400,
        "Progress updates can only be submitted while the task is 'in_progress'."
      );
    }

    const [update] = await TaskUpdate.create(
      [
        {
          taskId: task._id,
          staffId: actor._id,
          message: payload.message,
          images: payload.images || [],
        },
      ],
      opts
    );

    await IssueHistory.create(
      [
        {
          issueId: task.issueId,
          action: "TASK_PROGRESS_UPDATED",
          previousStatus: "in_progress",
          newStatus: "in_progress",
          changedBy: actor._id,
          note: payload.message,
        },
      ],
      opts
    );

    const dept = await Department.findById(task.departmentId, null, opts);
    if (dept?.managerId) {
      await createNotification(
        {
          recipientId: dept.managerId,
          title: `Progress on ${task.taskNumber}`,
          message: `${actor.name} posted a field progress update.`,
          type: "task_progress",
          relatedIssueId: task.issueId,
          relatedTaskId: task._id,
        },
        session
      );
    }

    return TaskUpdate.findById(update._id)
      .populate("staffId", "name email profileImage")
      .session(session).lean();
  });
};

const completeTask = async (actor, taskId, payload) => {
  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const task = await Task.findById(taskId, null, opts);
    if (!task) throw new ApiError(404, "Task not found.");

    if (String(task.assignedTo) !== String(actor._id)) {
      throw new ApiError(403, "Only the assigned staff member can submit completion.");
    }

    if (task.status !== "in_progress") {
      throw new ApiError(
        400,
        "Task must be 'in_progress' before submitting completion."
      );
    }

    const updatedTask = await Task.findOneAndUpdate(
      { _id: task._id, assignedTo: actor._id, status: "in_progress" },
      {
        $set: {
          status: "completed",
          completedAt: new Date(),
          completionNotes: payload.completionNotes,
          completionImages: payload.completionImages || [],
        },
      },
      { returnDocument: 'after', ...opts }
    ).lean();

    if (!updatedTask) {
      throw new ApiError(409, "Task status changed concurrently.");
    }

    // Issue stays `in_progress` until manager approves completion
    await IssueHistory.create(
      [
        {
          issueId: task.issueId,
          action: "TASK_COMPLETION_SUBMITTED",
          previousStatus: "in_progress",
          newStatus: "in_progress",
          changedBy: actor._id,
          note: `Completion report submitted by ${actor.name}: ${payload.completionNotes}`,
        },
      ],
      opts
    );

    const dept = await Department.findById(task.departmentId, null, opts);
    if (dept?.managerId) {
      await createNotification(
        {
          recipientId: dept.managerId,
          title: `Completion Review Needed (${task.taskNumber})`,
          message: `${actor.name} marked ${task.taskNumber} completed and awaiting review.`,
          type: "task_completed",
          relatedIssueId: task.issueId,
          relatedTaskId: task._id,
        },
        session
      );
    }

    return updatedTask;
  });
};

const reviewTask = async (actor, taskId, { decision, reviewNote = "" }) => {
  return runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const task = await Task.findById(taskId, null, opts);
    if (!task) throw new ApiError(404, "Task not found.");

    if (
      actor.role === "department_manager" &&
      String(task.departmentId) !== String(actor.departmentId)
    ) {
      throw new ApiError(403, "You can only review tasks in your department.");
    }

    if (String(task.assignedTo) === String(actor._id)) {
      throw new ApiError(403, "Staff cannot approve or review their own task.");
    }

    if (task.status !== "completed") {
      throw new ApiError(
        400,
        "Only completed tasks awaiting review can be approved or sent for rework."
      );
    }

    if (decision === "rework" && reviewNote.trim().length < 5) {
      throw new ApiError(
        400,
        "Please provide a rework reason (at least 5 characters)."
      );
    }

    const nextTaskStatus = decision === "approve" ? "reviewed" : "rework_requested";
    const updatedTask = await Task.findOneAndUpdate(
      { _id: task._id, status: "completed" },
      {
        $set: {
          status: nextTaskStatus,
          reviewedBy: actor._id,
          reviewedAt: new Date(),
          reviewNote: reviewNote.trim(),
        },
      },
      { returnDocument: 'after', ...opts }
    ).lean();

    if (!updatedTask) {
      throw new ApiError(409, "Task status changed concurrently.");
    }

    const issue = await Issue.findById(task.issueId, null, opts);

    if (decision === "approve") {
      const prevStatus = issue?.status || "in_progress";
      if (issue) {
        issue.status = "resolved";
        issue.resolvedAt = new Date();
        await issue.save(opts);
      }

      await IssueHistory.create(
        [
          {
            issueId: task.issueId,
            action: "TASK_APPROVED_ISSUE_RESOLVED",
            previousStatus: prevStatus,
            newStatus: "resolved",
            changedBy: actor._id,
            note:
              reviewNote.trim() ||
              `Completion approved for ${task.taskNumber}. Issue marked resolved.`,
          },
        ],
        opts
      );

      await createNotificationsBulk(
        [
          issue
            ? {
                recipientId: issue.reporterId,
                title: `Issue Resolved (${issue.issueNumber})`,
                message: `Your reported issue has been resolved. Please review and confirm closure.`,
                type: "issue_resolved",
                relatedIssueId: issue._id,
                relatedTaskId: task._id,
              }
            : null,
          {
            recipientId: task.assignedTo,
            title: `Completion Approved (${task.taskNumber})`,
            message: `Your work on ${task.taskNumber} was approved.`,
            type: "issue_resolved",
            relatedIssueId: task.issueId,
            relatedTaskId: task._id,
          },
        ],
        session
      );
    } else {
      await IssueHistory.create(
        [
          {
            issueId: task.issueId,
            action: "TASK_REWORK_REQUESTED",
            previousStatus: issue?.status || "in_progress",
            newStatus: issue?.status || "in_progress",
            changedBy: actor._id,
            note: `Rework requested on ${task.taskNumber}: ${reviewNote.trim()}`,
          },
        ],
        opts
      );

      await createNotification(
        {
          recipientId: task.assignedTo,
          title: `Rework Requested (${task.taskNumber})`,
          message: `Manager requested rework: ${reviewNote.trim()}`,
          type: "rework_requested",
          relatedIssueId: task.issueId,
          relatedTaskId: task._id,
        },
        session
      );
    }

    return updatedTask;
  });
};

module.exports = {
  createTask,
  listTasks,
  getTaskById,
  reassignTask,
  startTask,
  addProgressUpdate,
  completeTask,
  reviewTask,
};
