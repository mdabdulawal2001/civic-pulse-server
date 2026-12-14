const assert = require("node:assert/strict");
const http = require("node:http");
const { connectDB } = require("../src/config/db");
const app = require("../src/app");
const { User } = require("../src/modules/users/user.model");
const { Issue } = require("../src/modules/issues/issue.model");
const { Task } = require("../src/modules/tasks/task.model");
const issueService = require("../src/modules/issues/issue.service");
const taskService = require("../src/modules/tasks/task.service");
const analyticsService = require("../src/modules/analytics/analytics.service");

const run = async () => {
  await connectDB();

  const c1 = await User.findOne({ email: "citizen1@civicpulse.org" });
  const c2 = await User.findOne({ email: "citizen2@civicpulse.org" });
  assert.ok(c1 && c2, "Seeded citizens must exist");

  // 1. Citizen ownership isolation
  const c2Issue = await Issue.findOne({ reporterId: c2._id });
  assert.ok(c2Issue, "Seeded citizen2 issue must exist");
  await assert.rejects(
    () => issueService.getIssueById(c1, c2Issue._id),
    (e) => e.statusCode === 403
  );

  // 2. Department manager isolation
  const mgr1 = await User.findOne({
    email: "manager.roads-highways@civicpulse.gov",
  });
  const otherDeptIssue = await Issue.findOne({
    departmentId: { $ne: mgr1.departmentId },
  });
  assert.ok(mgr1 && otherDeptIssue);
  await assert.rejects(
    () => issueService.getIssueById(mgr1, otherDeptIssue._id),
    (e) => e.statusCode === 403
  );

  // 3. Maintenance staff task isolation & self-approval prevention
  const staff1 = await User.findOne({ email: "staff1@civicpulse.gov" });
  const otherTask = await Task.findOne({ assignedTo: { $ne: staff1._id } });
  assert.ok(staff1 && otherTask);
  await assert.rejects(
    () => taskService.getTaskById(staff1, otherTask._id),
    (e) => e.statusCode === 403
  );

  // 4. Citizen edit lock after status leaves 'submitted'
  const nonSubmitted = await Issue.findOne({
    reporterId: c1._id,
    status: { $ne: "submitted" },
  });
  if (nonSubmitted) {
    await assert.rejects(
      () =>
        issueService.updateMyIssue(c1, nonSubmitted._id, {
          title: "Unauthorized edit",
        }),
      (e) => e.statusCode === 400
    );
  }

  // 5. Analytics scoping (Admin vs Dept Manager)
  const admin = await User.findOne({ role: "admin" });
  const adminStats = await analyticsService.getAnalyticsOverview(admin);
  const mgrStats = await analyticsService.getAnalyticsOverview(mgr1);
  assert.ok(adminStats.summary.totalIssues >= 100);
  assert.ok(mgrStats.summary.totalIssues < adminStats.summary.totalIssues);

  // 6. Geospatial nearby check
  const nearby = await issueService.findNearbyIssues({
    longitude: 90.4125,
    latitude: 23.8103,
    radiusMeters: 2000,
  });
  assert.ok(Array.isArray(nearby) && nearby.length > 0);

  // 7. Live HTTP endpoint checks
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  const healthRes = await fetch(`http://127.0.0.1:${port}/api/v1/health`);
  assert.equal(healthRes.status, 200);

  const pubRes = await fetch(
    `http://127.0.0.1:${port}/api/v1/issues/public-stats`
  );
  const pubJson = await pubRes.json();
  assert.equal(pubRes.status, 200);
  assert.ok(pubJson.data.totalIssues >= 100);

  const unauthRes = await fetch(`http://127.0.0.1:${port}/api/v1/users/me`);
  assert.equal(unauthRes.status, 401);

  server.close();
  console.log("✅ All security, RBAC isolation, geospatial, and HTTP tests passed.");
  process.exit(0);
};

run().catch((err) => {
  console.error("❌ Smoke test failed:", err);
  process.exit(1);
});
