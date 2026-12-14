const ApiError = require("../utils/ApiError");

/**
 * Validates request body, query, and params against Zod schemas and
 * stores sanitized parsed data on `req.validated` (and `req.body`).
 */
const validateRequest = (schemas = {}) => {
  return (req, res, next) => {
    try {
      req.validated = req.validated || {};

      if (schemas.params) {
        const result = schemas.params.safeParse(req.params);
        if (!result.success) {
          return next(
            new ApiError(400, "Invalid route parameters", result.error.issues)
          );
        }
        req.validated.params = result.data;
      }

      if (schemas.query) {
        const result = schemas.query.safeParse(req.query);
        if (!result.success) {
          return next(
            new ApiError(400, "Invalid query parameters", result.error.issues)
          );
        }
        req.validated.query = result.data;
      }

      if (schemas.body) {
        const result = schemas.body.safeParse(req.body);
        if (!result.success) {
          return next(
            new ApiError(400, "Validation failed", result.error.issues)
          );
        }
        req.validated.body = result.data;
        req.body = result.data;
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
};

module.exports = validateRequest;
