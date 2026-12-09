'use strict';

/**
 * Express does not catch rejected promises from async handlers.
 * Wrapping every controller keeps the global error middleware authoritative.
 */
const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

module.exports = asyncHandler;
