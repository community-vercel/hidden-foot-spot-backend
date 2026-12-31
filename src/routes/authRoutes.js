'use strict';

const express = require('express');
const authController = require('../controllers/authController');
const authValidation = require('../validations/authValidation');
const validate = require('../middlewares/validate');
const { authenticate, optionalAuth } = require('../middlewares/auth');
const { authLimiter } = require('../middlewares/rateLimiters');

const router = express.Router();

router.post('/register', authLimiter, authValidation.register, validate, authController.register);
router.post('/login', authLimiter, authValidation.login, validate, authController.login);
router.get('/google/config', authLimiter, authController.googleConfig);
router.post(
  '/google',
  authLimiter,
  authValidation.googleLogin,
  validate,
  authController.googleLogin,
);
router.post(
  '/google/complete',
  authLimiter,
  authValidation.googleComplete,
  validate,
  authController.googleComplete,
);
router.post(
  '/verify-email',
  authLimiter,
  authValidation.verifyEmail,
  validate,
  authController.verifyEmail,
);
router.post(
  '/resend-verification',
  authLimiter,
  authValidation.resendVerification,
  validate,
  authController.resendVerification,
);
router.post(
  '/forgot-password',
  authLimiter,
  authValidation.forgotPassword,
  validate,
  authController.forgotPassword,
);
router.post(
  '/reset-password',
  authLimiter,
  authValidation.resetPassword,
  validate,
  authController.resetPassword,
);
router.post('/refresh', authLimiter, authValidation.refresh, validate, authController.refresh);
router.post('/logout', optionalAuth, authController.logout);

router.get('/me', authenticate, authController.me);
router.patch('/me', authenticate, authValidation.updateProfile, validate, authController.updateMe);
router.delete('/me', authenticate, authController.deleteMe);
router.post(
  '/change-password',
  authenticate,
  authValidation.changePassword,
  validate,
  authController.changePassword,
);

module.exports = router;
