'use strict';

const express = require('express');
const { authenticate } = require('../middlewares/auth');
const asyncHandler = require('../utils/asyncHandler');
const deviceTokenModel = require('../models/deviceTokenModel');
const { success } = require('../utils/response');

const router = express.Router();
router.use(authenticate);

router.post('/device-token', asyncHandler(async (req, res) => {
  const { token, platform } = req.body || {};
  if (!token || typeof token !== 'string') {
    const ApiError = require('../utils/ApiError');
    throw ApiError.badRequest('A device token is required');
  }
  await deviceTokenModel.upsert(req.user.id, token, platform || 'mobile');
  return success(res, null, 'Device token registered');
}));

router.delete('/device-token', asyncHandler(async (req, res) => {
  const { token } = req.body || {};
  if (token) await deviceTokenModel.remove(token);
  return success(res, null, 'Device token removed');
}));

module.exports = router;