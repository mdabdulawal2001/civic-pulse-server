const express = require("express");
const { authenticate } = require("../../middlewares/authenticate");
const authorize = require("../../middlewares/authorize");
const validateRequest = require("../../middlewares/validateRequest");
const departmentController = require("./department.controller");
const {
  listDepartmentsSchema,
  createDepartmentSchema,
  updateDepartmentSchema,
  assignStaffSchema,
  removeStaffSchema,
} = require("./department.validation");

const router = express.Router();

router.use(authenticate);

router.get(
  "/",
  validateRequest(listDepartmentsSchema),
  departmentController.listDepartments
);

router.get(
  "/my/staff",
  authorize("department_manager"),
  departmentController.getMyDepartmentStaff
);

router.get(
  "/:id",
  authorize("admin", "department_manager"),
  departmentController.getDepartmentById
);

router.post(
  "/",
  authorize("admin"),
  validateRequest(createDepartmentSchema),
  departmentController.createDepartment
);

router.patch(
  "/:id",
  authorize("admin"),
  validateRequest(updateDepartmentSchema),
  departmentController.updateDepartment
);

router.post(
  "/:id/staff",
  authorize("admin"),
  validateRequest(assignStaffSchema),
  departmentController.assignStaff
);

router.delete(
  "/:id/staff/:staffId",
  authorize("admin"),
  validateRequest(removeStaffSchema),
  departmentController.removeStaff
);

module.exports = router;
