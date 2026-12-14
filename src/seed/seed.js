const crypto = require("node:crypto");
const mongoose = require("mongoose");
const env = require("../config/env");
const { connectDB } = require("../config/db");
const { User } = require("../modules/users/user.model");
const { Department } = require("../modules/departments/department.model");
const { Issue } = require("../modules/issues/issue.model");
const { Task } = require("../modules/tasks/task.model");
const { TaskUpdate } = require("../modules/tasks/taskUpdate.model");
const { IssueHistory } = require("../modules/issueHistory/issueHistory.model");
const { Notification } = require("../modules/notifications/notification.model");
const { Feedback } = require("../modules/feedbacks/feedback.model");
const { SystemSettings } = require("../modules/settings/systemSettings.model");

const DEFAULT_DEV_PASSWORD = "CivicPulse@2026";

/**
 * Matches Better Auth's `@better-auth/utils/password` scrypt format
 * so seeded development accounts work directly with Better Auth email/password login.
 */
const hashBetterAuthPassword = (password) =>
  new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(
      password.normalize("NFKC"),
      salt,
      64,
      { N: 16384, r: 16, p: 1, maxmem: 128 * 16384 * 16 * 2 },
      (err, derivedKey) => {
        if (err) return reject(err);
        return resolve(`${salt}:${derivedKey.toString("hex")}`);
      }
    );
  });

const ensureBetterAuthIdentity = async (db, { name, email, passwordHash }) => {
  const userCol = db.collection("user");
  const accountCol = db.collection("account");
  const now = new Date();

  let baUser = await userCol.findOne({ email });
  if (!baUser) {
    const insertRes = await userCol.insertOne({
      name,
      email,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    });
    baUser = { _id: insertRes.insertedId, name, email };
  }

  const baAccount = await accountCol.findOne({
    userId: baUser._id,
    providerId: "credential",
  });

  if (!baAccount) {
    await accountCol.insertOne({
      accountId: baUser._id.toString(),
      providerId: "credential",
      userId: baUser._id,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });
  }

  return baUser._id.toString();
};

const DEPARTMENTS_SEED = [
  {
    name: "Roads & Highways",
    slug: "roads-highways",
    description: "Potholes, asphalt resurfacing, lane markings, and roadway safety.",
    categories: ["road_damage", "public_infrastructure"],
  },
  {
    name: "Electrical & Lighting",
    slug: "electrical-lighting",
    description: "Streetlights, power poles, traffic signal illumination, and dark corridors.",
    categories: ["streetlight"],
  },
  {
    name: "Water & Drainage",
    slug: "water-drainage",
    description: "Stormwater drains, clogged culverts, and urban flood mitigation.",
    categories: ["drainage"],
  },
  {
    name: "Pedestrian & Sidewalks",
    slug: "pedestrian-sidewalks",
    description: "Footpaths, curb ramps, paving tiles, and pedestrian crossings.",
    categories: ["footpath"],
  },
  {
    name: "Sanitation & Waste",
    slug: "sanitation-waste",
    description: "Public waste bins, illegal dumping cleanup, and street sanitation.",
    categories: ["waste_management"],
  },
];

// 30 distinct realistic municipal locations ([longitude, latitude])
const SAMPLE_LOCATIONS = [
  { coordinates: [90.4125, 23.8103], address: "Gulshan 2 Circle, Road 71", area: "Gulshan" },
  { coordinates: [90.4043, 23.7937], address: "Banani Road 11, Block F", area: "Banani" },
  { coordinates: [90.3742, 23.7461], address: "Dhanmondi 27, Satmasjid Road", area: "Dhanmondi" },
  { coordinates: [90.3995, 23.8759], address: "Uttara Sector 7, Lake Drive", area: "Uttara" },
  { coordinates: [90.3654, 23.8069], address: "Mirpur 10 Roundabout", area: "Mirpur" },
  { coordinates: [90.4267, 23.7619], address: "Rampura Bridge South End", area: "Rampura" },
  { coordinates: [90.4152, 23.7338], address: "Motijheel Commercial Ave", area: "Motijheel" },
  { coordinates: [90.3912, 23.7389], address: "Shahbagh Intersection", area: "Shahbagh" },
  { coordinates: [90.3886, 23.7511], address: "Panthapath Signal", area: "Kalabagan" },
  { coordinates: [90.3819, 23.7574], address: "Farmgate Overpass West", area: "Tejgaon" },
  { coordinates: [90.4088, 23.7776], address: "Mohakhali Flyover Approach", area: "Mohakhali" },
  { coordinates: [90.4221, 23.8004], address: "Baridhara Diplomatic Zone Gate", area: "Baridhara" },
  { coordinates: [90.4319, 23.8145], address: "Bashundhara R/A Block C", area: "Bashundhara" },
  { coordinates: [90.3563, 23.7634], address: "Mohammadpur Town Hall Market", area: "Mohammadpur" },
  { coordinates: [90.3698, 23.7265], address: "Lalbagh Fort North Road", area: "Old Dhaka" },
  { coordinates: [90.4071, 23.7104], address: "Sadarghat Terminal Road", area: "Old Dhaka" },
  { coordinates: [90.4215, 23.7468], address: "Khilgaon Flyover East Ramp", area: "Khilgaon" },
  { coordinates: [90.4351, 23.7792], address: "Badda Link Road", area: "Badda" },
  { coordinates: [90.3728, 23.8224], address: "Pallabi Sector 12 Avenue", area: "Mirpur" },
  { coordinates: [90.3911, 23.8617], address: "Uttara Sector 3, Jasimuddin Ave", area: "Uttara" },
  { coordinates: [90.4018, 23.7495], address: "Moghbazar Wireless Gate", area: "Moghbazar" },
  { coordinates: [90.4084, 23.7412], address: "Kakrail Mosque Crossing", area: "Ramna" },
  { coordinates: [90.3964, 23.7288], address: "TSC Road, University Area", area: "Shahbagh" },
  { coordinates: [90.3792, 23.7398], address: "New Market Footbridge", area: "Azimpur" },
  { coordinates: [90.3612, 23.7815], address: "Adabor Ring Road", area: "Adabor" },
  { coordinates: [90.3518, 23.7988], address: "Mirpur 1 Mazar Road", area: "Mirpur" },
  { coordinates: [90.4184, 23.7865], address: "Niketon Gate 3, Road 6", area: "Niketon" },
  { coordinates: [90.4021, 23.8342], address: "Khilkhet Airport Road", area: "Khilkhet" },
  { coordinates: [90.4294, 23.7385], address: "Basabo Sabujbagh Main Rd", area: "Basabo" },
  { coordinates: [90.4112, 23.7644], address: "Hatirjheel Police Plaza", area: "Hatirjheel" },
];

const ISSUE_TEMPLATES = [
  { category: "road_damage", title: "Deep pothole obstructing primary traffic lane", desc: "Severe asphalt subsidence creating vehicle hazard during peak commute." },
  { category: "streetlight", title: "Three consecutive LED streetlights out", desc: "Entire sidewalk corridor remains unlit after sunset, creating pedestrian risk." },
  { category: "drainage", title: "Blocked storm drain causing standing water", desc: "Debris buildup in roadside catch basin causes waterlogging after light rain." },
  { category: "footpath", title: "Broken concrete footpath slabs and exposed rebar", desc: "Pedestrians forced onto busy roadway due to collapsed sidewalk tiles." },
  { category: "waste_management", title: "Overflowing municipal waste container", desc: "Public collection bin has not been cleared in 48 hours near transit stop." },
  { category: "public_infrastructure", title: "Damaged pedestrian guard rail and signage", desc: "Bent safety barrier and fallen directional sign at busy intersection." },
];

const seed = async () => {
  if (env.nodeEnv === "production" && !process.argv.includes("--force-dev")) {
    console.error("❌ Refusing to run dev seed script in production.");
    process.exit(1);
  }

  await connectDB();
  const db = mongoose.connection.db;
  const passwordHash = await hashBetterAuthPassword(DEFAULT_DEV_PASSWORD);

  console.log("🌱 Seeding CivicPulse development dataset...");

  // 1. Admin (1)
  const adminEmail = "admin@civicpulse.gov";
  const adminAuthId = await ensureBetterAuthIdentity(db, {
    name: "Elena Vance (Admin)",
    email: adminEmail,
    passwordHash,
  });
  const adminUser = await User.findOneAndUpdate(
    { email: adminEmail },
    {
      $setOnInsert: {
        authUserId: adminAuthId,
        name: "Elena Vance (Admin)",
        email: adminEmail,
        role: "admin",
        phone: "+8801700000001",
        isActive: true,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  // 2. Departments (5) + Department Managers (5) + Maintenance Staff (20)
  const departments = [];
  const managers = [];
  const staffByDept = new Map();

  for (let i = 0; i < DEPARTMENTS_SEED.length; i += 1) {
    const deptDef = DEPARTMENTS_SEED[i];
    const mgrEmail = `manager.${deptDef.slug}@civicpulse.gov`;
    const mgrName = `Manager ${deptDef.name.split(" ")[0]}`;
    const mgrAuthId = await ensureBetterAuthIdentity(db, {
      name: mgrName,
      email: mgrEmail,
      passwordHash,
    });

    let dept = await Department.findOne({ slug: deptDef.slug });
    if (!dept) {
      dept = await Department.create({
        ...deptDef,
        isActive: true,
      });
    }

    const mgr = await User.findOneAndUpdate(
      { email: mgrEmail },
      {
        $set: {
          authUserId: mgrAuthId,
          name: mgrName,
          email: mgrEmail,
          role: "department_manager",
          departmentId: dept._id,
          phone: `+88017000001${String(i + 1).padStart(2, "0")}`,
          isActive: true,
        },
      },
      { upsert: true, returnDocument: 'after' }
    );

    const deptStaff = [];
    for (let s = 1; s <= 4; s += 1) {
      const staffNum = i * 4 + s;
      const staffEmail = `staff${staffNum}@civicpulse.gov`;
      const staffName = `Field Tech ${staffNum} (${deptDef.slug.split("-")[0]})`;
      const staffAuthId = await ensureBetterAuthIdentity(db, {
        name: staffName,
        email: staffEmail,
        passwordHash,
      });

      const staffDoc = await User.findOneAndUpdate(
        { email: staffEmail },
        {
          $set: {
            authUserId: staffAuthId,
            name: staffName,
            email: staffEmail,
            role: "maintenance_staff",
            departmentId: dept._id,
            phone: `+8801800000${String(staffNum).padStart(3, "0")}`,
            isActive: true,
          },
        },
        { upsert: true, returnDocument: 'after' }
      );
      deptStaff.push(staffDoc);
    }

    dept.managerId = mgr._id;
    dept.staffIds = deptStaff.map((x) => x._id);
    await dept.save();

    departments.push(dept);
    managers.push(mgr);
    staffByDept.set(String(dept._id), deptStaff);
  }

  // 3. Citizens (30)
  const citizens = [];
  for (let c = 1; c <= 30; c += 1) {
    const email = `citizen${c}@civicpulse.org`;
    const name = `Citizen Reporter ${c}`;
    const authId = await ensureBetterAuthIdentity(db, {
      name,
      email,
      passwordHash,
    });
    const citizen = await User.findOneAndUpdate(
      { email },
      {
        $setOnInsert: {
          authUserId: authId,
          name,
          email,
          role: "citizen",
          phone: `+8801900000${String(c).padStart(3, "0")}`,
          isActive: true,
        },
      },
      { upsert: true, returnDocument: 'after' }
    );
    citizens.push(citizen);
  }

  // 4. System Settings
  await SystemSettings.findOneAndUpdate(
    { key: "global" },
    {
      $setOnInsert: {
        key: "global",
        platformName: "CivicPulse",
        cityName: "Dhaka Metro",
        defaultMapCenter: [90.4125, 23.8103],
        duplicateRadiusMeters: 150,
        maxImagesPerIssue: 5,
        autoSuggestDepartment: true,
        allowCitizenRegistration: true,
        updatedBy: adminUser._id,
      },
    },
    { upsert: true }
  );

  // 5. Issues (100 across 30 sample locations + workflow artifacts)
  const existingSeededCount = await Issue.countDocuments({
    issueNumber: { $regex: /^CP-2026-S/ },
  });

  if (existingSeededCount >= 100) {
    console.log(
      `ℹ️ ${existingSeededCount} seeded issues already present. Skipping duplicate issue generation.`
    );
  } else {
    const STATUS_DISTRIBUTION = [
      "submitted",
      "submitted",
      "under_review",
      "under_review",
      "assigned",
      "in_progress",
      "in_progress",
      "resolved",
      "closed",
      "closed",
      "rejected",
    ];
    const PRIORITIES = ["low", "medium", "medium", "high", "critical"];

    for (let idx = 1; idx <= 100; idx += 1) {
      const issueNumber = `CP-2026-S${String(idx).padStart(3, "0")}`;
      const already = await Issue.findOne({ issueNumber });
      if (already) continue;

      const template = ISSUE_TEMPLATES[idx % ISSUE_TEMPLATES.length];
      const dept =
        departments.find((d) => d.categories.includes(template.category)) ||
        departments[0];
      const mgr = managers[departments.indexOf(dept)];
      const deptStaff = staffByDept.get(String(dept._id)) || [];
      const assignedStaff = deptStaff[idx % deptStaff.length];
      const citizen = citizens[idx % citizens.length];
      const loc = SAMPLE_LOCATIONS[idx % SAMPLE_LOCATIONS.length];

      // Slight coordinate jitter within ~60m so markers don't stack identically
      const jitterLon = ((idx % 7) - 3) * 0.0004;
      const jitterLat = ((idx % 5) - 2) * 0.0004;

      const status = STATUS_DISTRIBUTION[idx % STATUS_DISTRIBUTION.length];
      const priority = PRIORITIES[idx % PRIORITIES.length];

      const daysAgo = (idx % 150) + 1;
      const createdAt = new Date(Date.now() - daysAgo * 86400_000);
      const verifiedAt =
        status !== "submitted" ? new Date(createdAt.getTime() + 4 * 3600_000) : null;
      const resolvedAt =
        status === "resolved" || status === "closed"
          ? new Date(createdAt.getTime() + 36 * 3600_000)
          : null;
      const closedAt =
        status === "closed"
          ? new Date(createdAt.getTime() + 48 * 3600_000)
          : null;

      const issue = await Issue.create({
        issueNumber,
        title: `${template.title} (#${idx})`,
        description: `${template.desc} Located near ${loc.address} in ${loc.area}.`,
        category: template.category,
        images: [],
        reporterId: citizen._id,
        departmentId: dept._id,
        priority,
        status,
        rejectionReason:
          status === "rejected"
            ? "Location lies inside a private residential compound outside municipal easement."
            : "",
        location: {
          type: "Point",
          coordinates: [
            Number((loc.coordinates[0] + jitterLon).toFixed(6)),
            Number((loc.coordinates[1] + jitterLat).toFixed(6)),
          ],
          address: loc.address,
          area: loc.area,
        },
        verifiedBy: verifiedAt ? mgr._id : null,
        verifiedAt,
        resolvedAt,
        closedAt,
        createdAt,
        updatedAt: closedAt || resolvedAt || verifiedAt || createdAt,
      });

      const historyDocs = [
        {
          issueId: issue._id,
          action: "ISSUE_SUBMITTED",
          previousStatus: null,
          newStatus: "submitted",
          changedBy: citizen._id,
          note: `Submitted and routed to ${dept.name}`,
          createdAt,
        },
      ];

      if (verifiedAt) {
        historyDocs.push({
          issueId: issue._id,
          action: status === "rejected" ? "ISSUE_REJECTED" : "ISSUE_VERIFIED",
          previousStatus: "submitted",
          newStatus: status === "rejected" ? "rejected" : "under_review",
          changedBy: mgr._id,
          note:
            status === "rejected"
              ? issue.rejectionReason
              : `Verified by ${mgr.name}`,
          createdAt: verifiedAt,
        });
      }

      if (
        ["assigned", "in_progress", "resolved", "closed"].includes(status) &&
        assignedStaff
      ) {
        const taskStatus =
          status === "assigned"
            ? "assigned"
            : status === "in_progress"
              ? idx % 2 === 0
                ? "in_progress"
                : "completed"
              : "reviewed";

        const taskNumber = `TSK-2026-S${String(idx).padStart(3, "0")}`;
        const task = await Task.create({
          taskNumber,
          issueId: issue._id,
          departmentId: dept._id,
          assignedTo: assignedStaff._id,
          assignedBy: mgr._id,
          status: taskStatus,
          instructions: "Inspect site, isolate safety hazard, and perform repair.",
          assignedAt: new Date(createdAt.getTime() + 6 * 3600_000),
          startedAt:
            taskStatus !== "assigned"
              ? new Date(createdAt.getTime() + 10 * 3600_000)
              : null,
          completedAt:
            taskStatus === "completed" || taskStatus === "reviewed"
              ? new Date(createdAt.getTime() + 30 * 3600_000)
              : null,
          reviewedBy: taskStatus === "reviewed" ? mgr._id : null,
          reviewedAt: resolvedAt,
          reviewNote:
            taskStatus === "reviewed" ? "Repair verified and approved." : "",
          completionNotes:
            taskStatus === "completed" || taskStatus === "reviewed"
              ? "Completed field repair and cleared site debris."
              : "",
        });

        issue.assignedTaskId = task._id;
        await issue.save();

        historyDocs.push({
          issueId: issue._id,
          action: "TASK_ASSIGNED",
          previousStatus: "under_review",
          newStatus: "assigned",
          changedBy: mgr._id,
          note: `Task ${taskNumber} assigned to ${assignedStaff.name}.`,
          createdAt: task.assignedAt,
        });

        if (taskStatus !== "assigned") {
          await TaskUpdate.create({
            taskId: task._id,
            staffId: assignedStaff._id,
            message: "Arrived on site, barricaded work area, and began repair.",
            createdAt: task.startedAt,
          });
          historyDocs.push({
            issueId: issue._id,
            action: "TASK_STARTED",
            previousStatus: "assigned",
            newStatus: "in_progress",
            changedBy: assignedStaff._id,
            note: `Work started by ${assignedStaff.name}.`,
            createdAt: task.startedAt,
          });
        }

        if (taskStatus === "reviewed") {
          historyDocs.push({
            issueId: issue._id,
            action: "TASK_APPROVED_ISSUE_RESOLVED",
            previousStatus: "in_progress",
            newStatus: "resolved",
            changedBy: mgr._id,
            note: "Completion approved by department manager.",
            createdAt: resolvedAt,
          });
        }

        if (status === "closed") {
          historyDocs.push({
            issueId: issue._id,
            action: "ISSUE_CLOSED",
            previousStatus: "resolved",
            newStatus: "closed",
            changedBy: citizen._id,
            note: "Resolution confirmed by citizen.",
            createdAt: closedAt,
          });

          await Feedback.create({
            issueId: issue._id,
            citizenId: citizen._id,
            rating: (idx % 2) + 4, // 4 or 5 stars
            comment: "Resolved cleanly and promptly by the city team.",
            createdAt: closedAt,
          });
        }
      }

      await IssueHistory.insertMany(historyDocs);

      if (idx <= 15) {
        await Notification.create({
          recipientId: citizen._id,
          title: `Update on ${issueNumber}`,
          message: `Current status: ${status.replace("_", " ")}`,
          type: status === "closed" ? "issue_closed" : "issue_submitted",
          relatedIssueId: issue._id,
          isRead: idx % 3 === 0,
        });
      }
    }
  }

  console.log("✅ Seed completed successfully!");
  console.log("   - 1 Admin:", adminEmail);
  console.log("   - 5 Department Managers: manager.<slug>@civicpulse.gov");
  console.log("   - 20 Maintenance Staff: staff1..staff20@civicpulse.gov");
  console.log("   - 30 Citizens: citizen1..citizen30@civicpulse.org");
  console.log("   - 5 Departments, 30 Locations, 100 Issues");
  process.exit(0);
};

seed().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
