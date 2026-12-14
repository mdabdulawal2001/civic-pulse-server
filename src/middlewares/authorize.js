const ApiError = require("../utils/ApiError");

/**
 * Enforces role-based access control on Express routes using the
 * database-verified `req.user.role` (never client-supplied headers/body).
 */
const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "Authentication required."));
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          "You do not have permission to perform this action."
        )
      );
    }

    return next();
  };
};

module.exports = authorize;
