const mongoose = require("mongoose");
const { Issue } = require("../issues/issue.model");
const { Task } = require("../tasks/task.model");
const { User } = require("../users/user.model");
const { Department } = require("../departments/department.model");
const { Feedback } = require("../feedbacks/feedback.model");

const getAnalyticsOverview = async (actor) => {
  const isManager = actor.role === "department_manager";
  const deptObjectId =
    isManager && actor.departmentId
      ? new mongoose.Types.ObjectId(actor.departmentId)
      : null;

  if (isManager && !deptObjectId) {
    return {
      summary: {
        totalIssues: 0,
        pendingIssues: 0,
        inProgressIssues: 0,
        resolvedIssues: 0,
        closedIssues: 0,
        rejectedIssues: 0,
        activeTasks: 0,
        pendingReviewTasks: 0,
        completedTasks: 0,
        averageResolutionHours: 0,
      },
      categoryDistribution: [],
      statusDistribution: [],
      priorityDistribution: [],
      monthlyTrends: [],
      departmentPerformance: [],
      staffWorkload: [],
      areaDistribution: [],
      citizenSatisfaction: { averageRating: 0, totalResponses: 0 },
    };
  }

  const issueMatch = deptObjectId ? { departmentId: deptObjectId } : {};
  const taskMatch = deptObjectId ? { departmentId: deptObjectId } : {};

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 11);
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const [
    statusAgg,
    categoryAgg,
    priorityAgg,
    avgResolutionAgg,
    monthlyAgg,
    taskAgg,
    areaAgg,
    staffWorkloadAgg,
    deptPerfAgg,
    feedbackAgg,
    adminCounts,
  ] = await Promise.all([
    Issue.aggregate([
      { $match: { ...issueMatch, status: { $ne: null } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Issue.aggregate([
      { $match: { ...issueMatch, category: { $ne: null } } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Issue.aggregate([
      { $match: { ...issueMatch, priority: { $ne: null } } },
      { $group: { _id: "$priority", count: { $sum: 1 } } },
    ]),
    Issue.aggregate([
      {
        $match: {
          ...issueMatch,
          resolvedAt: { $ne: null },
        },
      },
      {
        $project: {
          hours: {
            $divide: [{ $subtract: ["$resolvedAt", "$createdAt"] }, 3600000],
          },
        },
      },
      {
        $group: {
          _id: null,
          avgHours: { $avg: "$hours" },
        },
      },
    ]),
    Issue.aggregate([
      { $match: { ...issueMatch, createdAt: { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: {
            year: { $year: "$createdAt" },
            month: { $month: "$createdAt" },
          },
          reported: { $sum: 1 },
          resolved: {
            $sum: {
              $cond: [{ $in: ["$status", ["resolved", "closed"]] }, 1, 0],
            },
          },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    Task.aggregate([
      { $match: taskMatch },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Issue.aggregate([
      {
        $match: {
          ...issueMatch,
          "location.area": { $exists: true, $ne: "" },
        },
      },
      { $group: { _id: "$location.area", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    Task.aggregate([
      { $match: taskMatch },
      {
        $group: {
          _id: "$assignedTo",
          activeTasks: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    ["assigned", "in_progress", "rework_requested"],
                  ],
                },
                1,
                0,
              ],
            },
          },
          completedTasks: {
            $sum: { $cond: [{ $eq: ["$status", "reviewed"] }, 1, 0] },
          },
          totalTasks: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: "user_profiles",
          localField: "_id",
          foreignField: "_id",
          as: "staff",
        },
      },
      { $unwind: { path: "$staff", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          staffId: "$_id",
          name: { $ifNull: ["$staff.name", "Unassigned"] },
          activeTasks: 1,
          completedTasks: 1,
          totalTasks: 1,
        },
      },
      { $sort: { activeTasks: -1, completedTasks: -1 } },
      { $limit: 10 },
    ]),
    Issue.aggregate([
      { $match: { ...issueMatch, departmentId: { $ne: null } } },
      {
        $group: {
          _id: "$departmentId",
          totalIssues: { $sum: 1 },
          resolvedIssues: {
            $sum: {
              $cond: [{ $in: ["$status", ["resolved", "closed"]] }, 1, 0],
            },
          },
          avgResolutionHours: {
            $avg: {
              $cond: [
                { $ne: ["$resolvedAt", null] },
                {
                  $divide: [
                    { $subtract: ["$resolvedAt", "$createdAt"] },
                    3600000,
                  ],
                },
                null,
              ],
            },
          },
        },
      },
      {
        $lookup: {
          from: "departments",
          localField: "_id",
          foreignField: "_id",
          as: "department",
        },
      },
      { $unwind: { path: "$department", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          departmentId: "$_id",
          name: { $ifNull: ["$department.name", "Department"] },
          totalIssues: 1,
          resolvedIssues: 1,
          resolutionRate: {
            $cond: [
              { $gt: ["$totalIssues", 0] },
              {
                $round: [
                  {
                    $multiply: [
                      { $divide: ["$resolvedIssues", "$totalIssues"] },
                      100,
                    ],
                  },
                  1,
                ],
              },
              0,
            ],
          },
          avgResolutionHours: {
            $round: [{ $ifNull: ["$avgResolutionHours", 0] }, 1],
          },
        },
      },
      { $sort: { totalIssues: -1 } },
    ]),
    Feedback.aggregate([
      {
        $lookup: {
          from: "issues",
          localField: "issueId",
          foreignField: "_id",
          as: "issue",
        },
      },
      { $unwind: "$issue" },
      ...(deptObjectId
        ? [{ $match: { "issue.departmentId": deptObjectId } }]
        : []),
      {
        $group: {
          _id: null,
          averageRating: { $avg: "$rating" },
          totalResponses: { $sum: 1 },
        },
      },
    ]),
    isManager
      ? Promise.resolve(null)
      : Promise.all([
          User.countDocuments({ role: "citizen", isActive: true }),
          User.countDocuments({ role: "maintenance_staff", isActive: true }),
          User.countDocuments({ role: "department_manager", isActive: true }),
          Department.countDocuments({ isActive: true }),
        ]),
  ]);

  const statusMap = Object.fromEntries(statusAgg.map((s) => [s._id, s.count]));
  const taskMap = Object.fromEntries(taskAgg.map((t) => [t._id, t.count]));

  const totalIssues = Object.values(statusMap).reduce((a, b) => a + b, 0);
  const pendingIssues =
    (statusMap.submitted || 0) + (statusMap.under_review || 0);
  const inProgressIssues =
    (statusMap.assigned || 0) + (statusMap.in_progress || 0);
  const resolvedIssues = (statusMap.resolved || 0) + (statusMap.closed || 0);

  const activeTasks =
    (taskMap.assigned || 0) +
    (taskMap.in_progress || 0) +
    (taskMap.rework_requested || 0);

  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  const monthlyTrends = monthlyAgg.map((m) => ({
    month: `${monthNames[m._id.month - 1]} ${String(m._id.year).slice(-2)}`,
    reported: m.reported,
    resolved: m.resolved,
  }));

  const satisfaction = feedbackAgg[0] || {
    averageRating: 0,
    totalResponses: 0,
  };

  return {
    summary: {
      totalIssues,
      pendingIssues,
      inProgressIssues,
      resolvedIssues,
      closedIssues: statusMap.closed || 0,
      rejectedIssues: statusMap.rejected || 0,
      activeTasks,
      pendingReviewTasks: taskMap.completed || 0,
      completedTasks: taskMap.reviewed || 0,
      averageResolutionHours: Math.round((avgResolutionAgg[0]?.avgHours || 0) * 10) / 10,
      ...(adminCounts
        ? {
            totalCitizens: adminCounts[0],
            totalStaff: adminCounts[1],
            totalManagers: adminCounts[2],
            activeDepartments: adminCounts[3],
          }
        : {}),
    },
    categoryDistribution: categoryAgg.map((c) => ({
      category: c._id,
      count: c.count,
    })),
    statusDistribution: statusAgg.map((s) => ({
      status: s._id,
      count: s.count,
    })),
    priorityDistribution: priorityAgg.map((p) => ({
      priority: p._id,
      count: p.count,
    })),
    monthlyTrends,
    departmentPerformance: deptPerfAgg,
    staffWorkload: staffWorkloadAgg,
    areaDistribution: areaAgg.map((a) => ({
      area: a._id,
      count: a.count,
    })),
    citizenSatisfaction: {
      averageRating: Math.round((satisfaction.averageRating || 0) * 10) / 10,
      totalResponses: satisfaction.totalResponses || 0,
    },
  };
};

const getMapIssues = async (actor, query = {}) => {
  const filter = {};
  if (actor.role === "department_manager") {
    if (!actor.departmentId) return [];
    filter.departmentId = actor.departmentId;
  } else if (actor.role === "citizen") {
    filter.reporterId = actor._id;
  } else if (actor.role === "admin" && query.departmentId) {
    filter.departmentId = query.departmentId;
  }

  if (query.category) filter.category = query.category;
  if (query.status) filter.status = query.status;
  if (query.priority) filter.priority = query.priority;
  if (query.area) {
    filter["location.area"] = new RegExp(
      query.area.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i"
    );
  }

  return Issue.find(filter)
    .populate("departmentId", "name slug")
    .select("issueNumber title category priority status location departmentId createdAt")
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();
};

module.exports = {
  getAnalyticsOverview,
  getMapIssues,
};
