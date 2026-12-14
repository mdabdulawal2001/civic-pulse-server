const asyncHandler = require("../../utils/asyncHandler");
const ApiResponse = require("../../utils/ApiResponse");
const taskService = require("./task.service");

const createTask = asyncHandler(async (req, res) => {
  const task = await taskService.createTask(req.user, req.body);
  return res
    .status(201)
    .json(new ApiResponse(201, task, "Maintenance task assigned successfully"));
});

const listTasks = asyncHandler(async (req, res) => {
  const { items, meta } = await taskService.listTasks(
    req.user,
    req.validated.query
  );
  return res
    .status(200)
    .json(new ApiResponse(200, items, "Tasks retrieved successfully", meta));
});

const getTaskById = asyncHandler(async (req, res) => {
  const task = await taskService.getTaskById(req.user, req.validated.params.id);
  return res
    .status(200)
    .json(new ApiResponse(200, task, "Task details retrieved"));
});

const reassignTask = asyncHandler(async (req, res) => {
  const task = await taskService.reassignTask(
    req.user,
    req.validated.params.id,
    req.body
  );
  return res
    .status(200)
    .json(new ApiResponse(200, task, "Task reassigned successfully"));
});

const startTask = asyncHandler(async (req, res) => {
  const task = await taskService.startTask(req.user, req.validated.params.id);
  return res
    .status(200)
    .json(new ApiResponse(200, task, "Task started"));
});

const addProgress = asyncHandler(async (req, res) => {
  const update = await taskService.addProgressUpdate(
    req.user,
    req.validated.params.id,
    req.body
  );
  return res
    .status(201)
    .json(new ApiResponse(201, update, "Progress update added"));
});

const completeTask = asyncHandler(async (req, res) => {
  const task = await taskService.completeTask(
    req.user,
    req.validated.params.id,
    req.body
  );
  return res
    .status(200)
    .json(
      new ApiResponse(200, task, "Task completion submitted for manager review")
    );
});

const reviewTask = asyncHandler(async (req, res) => {
  const task = await taskService.reviewTask(
    req.user,
    req.validated.params.id,
    req.body
  );
  return res
    .status(200)
    .json(new ApiResponse(200, task, "Task review recorded"));
});

module.exports = {
  createTask,
  listTasks,
  getTaskById,
  reassignTask,
  startTask,
  addProgress,
  completeTask,
  reviewTask,
};
