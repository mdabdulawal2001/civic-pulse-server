const express = require("express");
const { authenticate } = require("../../middlewares/authenticate");
const authorize = require("../../middlewares/authorize");
const validateRequest = require("../../middlewares/validateRequest");
const taskController = require("./task.controller");
const {
  createTaskSchema,
  listTasksSchema,
  taskIdParamSchema,
  reassignTaskSchema,
  progressUpdateSchema,
  completeTaskSchema,
  reviewTaskSchema,
} = require("./task.validation");

const router = express.Router();

router.use(authenticate);

router.get(
  "/",
  authorize("admin", "department_manager", "maintenance_staff"),
  validateRequest(listTasksSchema),
  taskController.listTasks
);

router.post(
  "/",
  authorize("admin", "department_manager"),
  validateRequest(createTaskSchema),
  taskController.createTask
);

router.get(
  "/:id",
  authorize("admin", "department_manager", "maintenance_staff"),
  validateRequest(taskIdParamSchema),
  taskController.getTaskById
);

router.patch(
  "/:id/reassign",
  authorize("admin", "department_manager"),
  validateRequest(reassignTaskSchema),
  taskController.reassignTask
);

router.patch(
  "/:id/start",
  authorize("maintenance_staff"),
  validateRequest(taskIdParamSchema),
  taskController.startTask
);

router.post(
  "/:id/progress",
  authorize("maintenance_staff"),
  validateRequest(progressUpdateSchema),
  taskController.addProgress
);

router.post(
  "/:id/complete",
  authorize("maintenance_staff"),
  validateRequest(completeTaskSchema),
  taskController.completeTask
);

router.patch(
  "/:id/review",
  authorize("admin", "department_manager"),
  validateRequest(reviewTaskSchema),
  taskController.reviewTask
);

module.exports = router;
