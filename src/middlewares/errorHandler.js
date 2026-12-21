'use strict';

const multer = require('multer');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const PG_ERRORS = {
  '23505': { status: 409, message: 'A record with these details already exists' },
  '23503': { status: 400, message: 'A referenced record does not exist or is still in use' },
  '23514': { status: 400, message: 'A value violates a database constraint' },
  '22P02': { status: 400, message: 'One of the identifiers is not valid' },
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (error, req, res, next) => {
  let statusCode = error.statusCode || 500;
  let message = error.message || 'Internal server error';
  let details = error.details || null;

  if (error instanceof multer.MulterError) {
    statusCode = 400;
    message =
      error.code === 'LIMIT_FILE_SIZE'
        ? `File is too large. Maximum size is ${env.uploads.maxMb}MB`
        : error.message;
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body contains invalid JSON';
  } else if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
    statusCode = 401;
    message =
      error.name === 'TokenExpiredError'
        ? 'Session has expired. Please sign in again'
        : 'Invalid authentication token';
  } else if (error.code && PG_ERRORS[error.code]) {
    statusCode = PG_ERRORS[error.code].status;
    message = PG_ERRORS[error.code].message;
    if (error.detail) details = error.detail;
  } else if (error.code === 'ECONNREFUSED') {
    statusCode = 503;
    message = 'Database connection is unavailable';
  }

  if (statusCode >= 500) {
    console.error('[error]', error);
  }

  const payload = {
    success: false,
    message: env.isProduction && statusCode >= 500 ? 'Internal server error' : message,
  };
  if (error.appCode) payload.code = error.appCode;
  if (details) payload.errors = details;
  if (!env.isProduction && statusCode >= 500) payload.stack = error.stack;

  return res.status(statusCode).json(payload);
};

module.exports = errorHandler;
