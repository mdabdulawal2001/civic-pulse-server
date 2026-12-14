const asyncHandler = require("../../utils/asyncHandler");
const ApiResponse = require("../../utils/ApiResponse");
const departmentService = require("./department.service");

const listDepartments = asyncHandler(async (req, res) => {
  const { items, meta } = await departmentService.listDepartments(
    req.user,
    req.validated.query
  );
  return res
    .status(200)
    .json(
      new ApiResponse(200, items, "Departments retrieved successfully", meta)
    );
});

const getMyDepartmentStaff = asyncHandler(async (req, res) => {
  const staff = await departmentService.getMyDepartmentStaff(req.user);
  return res
    .status(200)
    .json(
      new ApiResponse(200, staff, "Department staff retrieved successfully")
    );
});

const getDepartmentById = asyncHandler(async (req, res) => {
  const department = await departmentService.getDepartmentById(
    req.user,
    req.params.id
  );
  return res
    .status(200)
    .json(new ApiResponse(200, department, "Department retrieved successfully"));
});

const createDepartment = asyncHandler(async (req, res) => {
  const department = await departmentService.createDepartment(req.body);
  return res
    .status(201)
    .json(new ApiResponse(201, department, "Department created successfully"));
});

const updateDepartment = asyncHandler(async (req, res) => {
  const department = await departmentService.updateDepartment(
    req.validated.params.id,
    req.body
  );
  return res
    .status(200)
    .json(new ApiResponse(200, department, "Department updated successfully"));
});

const assignStaff = asyncHandler(async (req, res) => {
  const department = await departmentService.assignStaffToDepartment(
    req.validated.params.id,
    req.body.staffId
  );
  return res
    .status(200)
    .json(
      new ApiResponse(200, department, "Staff member assigned to department")
    );
});

const removeStaff = asyncHandler(async (req, res) => {
  const department = await departmentService.removeStaffFromDepartment(
    req.validated.params.id,
    req.validated.params.staffId
  );
  return res
    .status(200)
    .json(
      new ApiResponse(200, department, "Staff member removed from department")
    );
});

module.exports = {
  listDepartments,
  getMyDepartmentStaff,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  assignStaff,
  removeStaff,
};
