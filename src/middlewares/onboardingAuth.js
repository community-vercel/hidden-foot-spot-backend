'use strict';

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

/** Require a valid onboarding access session (issued after the access code check). */
const requireOnboardingAccess = (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return next(ApiError.unauthorized('Onboarding access code is required'));
  }

  try {
    const payload = jwt.verify(token, env.jwt.accessSecret);
    if (payload.type !== 'onboarding_access') {
      return next(ApiError.unauthorized('Invalid onboarding access token'));
    }
    req.onboardingAccess = payload;
    return next();
  } catch (error) {
    return next(
      ApiError.unauthorized(
        error.name === 'TokenExpiredError'
          ? 'Onboarding access has expired. Enter the access code again.'
          : 'Invalid onboarding access token',
      ),
    );
  }
};

module.exports = { requireOnboardingAccess };
