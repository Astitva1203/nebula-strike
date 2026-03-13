const AppError = require("../utils/appError");
const logger = require("../utils/logger");

const notFound = (req, _res, next) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
};

const errorHandler = (error, req, res, _next) => {
  const statusCode = error.statusCode || 500;
  const message = error.message || "Server error.";
  const errorId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  logger.error("Request failed", {
    errorId,
    path: req.originalUrl,
    method: req.method,
    statusCode,
    message,
    stack: error.stack
  });
  res.status(statusCode).json({
    message,
    errorId,
    details: error.details || undefined
  });
};

module.exports = {
  notFound,
  errorHandler
};
