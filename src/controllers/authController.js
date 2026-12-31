'use strict';

const authService = require('../services/authService');
const userModel = require('../models/userModel');
const asyncHandler = require('../utils/asyncHandler');
const { success, created } = require('../utils/response');
const ApiError = require('../utils/ApiError');

const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body);
  return created(
    res,
    result,
    'Account created. Enter the 6-digit code we sent to your email.',
  );
});

const verifyEmail = asyncHandler(async (req, res) => {
  const result = await authService.verifyEmail(req.body, {
    userAgent: req.headers['user-agent'] || null,
    ipAddress: req.ip,
  });
  return success(res, result, 'Email verified. You are now signed in.');
});

const resendVerification = asyncHandler(async (req, res) => {
  const result = await authService.resendVerification(req.body);
  return success(res, result, 'A new verification code has been sent.');
});

const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.forgotPassword(req.body);
  return success(
    res,
    result,
    'If this email is registered, we sent a 6-digit code to reset the password.',
  );
});

const resetPassword = asyncHandler(async (req, res) => {
  const result = await authService.resetPassword(req.body);
  return success(
    res,
    result,
    'Password reset. Sign in with your new password.',
  );
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body, {
    userAgent: req.headers['user-agent'] || null,
    ipAddress: req.ip,
  });
  return success(res, result, 'Signed in successfully');
});

const googleConfig = asyncHandler(async (req, res) => {
  const { webClientId, androidClientId, iosClientId } = require('../config/env').googleSignIn;
  return success(res, {
    enabled: Boolean(webClientId || androidClientId || iosClientId),
    webClientId,
    androidClientId,
    iosClientId,
  });
});

const googleLogin = asyncHandler(async (req, res) => {
  const result = await authService.googleLogin(req.body, {
    userAgent: req.headers['user-agent'] || null,
    ipAddress: req.ip,
  });
  const message = result.requiresSignup
    ? 'Choose your phone number and role to finish signup.'
    : 'Signed in with Google';
  return success(res, result, message);
});

const googleComplete = asyncHandler(async (req, res) => {
  const result = await authService.googleComplete(req.body, {
    userAgent: req.headers['user-agent'] || null,
    ipAddress: req.ip,
  });
  return success(res, result, 'Account created. You are now signed in.');
});

const refresh = asyncHandler(async (req, res) => {
  const result = await authService.refresh(req.body.refreshToken, {
    userAgent: req.headers['user-agent'] || null,
    ipAddress: req.ip,
  });
  return success(res, result, 'Session refreshed');
});

const logout = asyncHandler(async (req, res) => {
  const userId = req.user ? req.user.id : null;
  await authService.logout(req.body?.refreshToken, userId);
  return success(res, null, 'Signed out successfully');
});

const me = asyncHandler(async (req, res) => {
  const [preferences, cuisines] = await Promise.all([
    userModel.getCuisinePreferences(req.user.id),
    require('../models/cuisineModel').findByIds(
      await userModel.getCuisinePreferences(req.user.id),
    ),
  ]);
  return success(res, { user: req.user, cuisine_preferences: preferences, cuisines });
});

const updateMe = asyncHandler(async (req, res) => {
  const allowed = {
    full_name: req.body.fullName,
    phone: req.body.phone,
    avatar_url: req.body.avatarUrl,
    preferred_language: req.body.preferredLanguage,
  };
  const user = await userModel.updateProfile(req.user.id, allowed);
  return success(res, { user }, 'Profile updated successfully');
});

const changePassword = asyncHandler(async (req, res) => {
  await authService.changePassword(req.user.id, req.body);
  return success(
    res,
    null,
    'Password changed successfully. Please sign in again on all devices.',
  );
});

const deleteMe = asyncHandler(async (req, res) => {
  const restaurantModel = require('../models/restaurantModel');
  const owned = await restaurantModel.findByOwnerId(req.user.id);
  if (owned.length > 0) {
    throw ApiError.conflict(
      'Transfer or remove your restaurant listings before deleting your account',
    );
  }
  await authService.logout(null, req.user.id);
  await userModel.remove(req.user.id);
  return success(res, null, 'Account deleted successfully');
});

module.exports = {
  register,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  login,
  googleConfig,
  googleLogin,
  googleComplete,
  refresh,
  logout,
  me,
  updateMe,
  changePassword,
  deleteMe,
};
