'use strict';

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const userModel = require('../models/userModel');

const extractToken = (req) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
};

const verifyAccessToken = (token) => jwt.verify(token, env.jwt.accessSecret);

/** Require a valid, active account. */
const authenticate = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token) throw ApiError.unauthorized('Authentication token is required');

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (error) {
      throw ApiError.unauthorized(
        error.name === 'TokenExpiredError'
          ? 'Session has expired. Please sign in again'
          : 'Invalid authentication token',
      );
    }

    const user = await userModel.findById(payload.sub);
    if (!user) throw ApiError.unauthorized('Account no longer exists');
    if (user.status !== 'active') {
      throw ApiError.forbidden('This account has been suspended. Contact support');
    }

    req.user = user;
    req.token = token;
    return next();
  } catch (error) {
    return next(error);
  }
};

/** Attach req.user when a valid token is supplied, but never block guests. */
const optionalAuth = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token) return next();

    const payload = verifyAccessToken(token);
    const user = await userModel.findById(payload.sub);
    if (user && user.status === 'active') req.user = user;
    return next();
  } catch (error) {
    // Guest access continues; authorization checks handle protected routes.
    return next();
  }
};

/** Role based access control. Use after authenticate. */
const authorize = (...roles) => (req, res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!roles.includes(req.user.role)) {
    return next(ApiError.forbidden('Your role does not allow this action'));
  }
  return next();
};

module.exports = { authenticate, optionalAuth, authorize, verifyAccessToken };
