'use strict';

const { body } = require('express-validator');

const register = [
  body('email').isEmail().withMessage('A valid email is required').normalizeEmail(),
  body('password')
    .isString()
    .isLength({ min: 8, max: 72 })
    .withMessage('Password must be 8-72 characters'),
  body('fullName').trim().isLength({ min: 2, max: 150 }).withMessage('Full name is required'),
  body('phone').optional({ values: 'falsy' }).isLength({ max: 40 }),
  body('role')
    .optional()
    .isIn(['customer', 'owner'])
    .withMessage('Role must be customer or owner'),
  body('preferredLanguage').optional().isLength({ min: 2, max: 10 }),
];

const login = [
  body('email').isEmail().withMessage('A valid email is required').normalizeEmail(),
  body('password').isString().notEmpty().withMessage('Password is required'),
];

const googleLogin = [
  body('idToken').isString().notEmpty().withMessage('idToken is required'),
  body('preferredLanguage').optional().isLength({ min: 2, max: 10 }),
];

const googleComplete = [
  body('idToken').isString().notEmpty().withMessage('idToken is required'),
  body('phone').isString().trim().isLength({ min: 5, max: 40 }).withMessage('Phone number is required'),
  body('role')
    .isIn(['customer', 'owner'])
    .withMessage('Role must be customer or owner'),
  body('preferredLanguage').optional().isLength({ min: 2, max: 10 }),
];

const refresh = [
  body('refreshToken').isString().notEmpty().withMessage('refreshToken is required'),
];

const verifyEmail = [
  body('email').isEmail().withMessage('A valid email is required').normalizeEmail(),
  body('code')
    .isString()
    .trim()
    .matches(/^\d{6}$/)
    .withMessage('Enter the 6-digit code'),
];

const resendVerification = [
  body('email').isEmail().withMessage('A valid email is required').normalizeEmail(),
];

const forgotPassword = [
  body('email').isEmail().withMessage('A valid email is required').normalizeEmail(),
];

const resetPassword = [
  body('email').isEmail().withMessage('A valid email is required').normalizeEmail(),
  body('code')
    .isString()
    .trim()
    .matches(/^\d{6}$/)
    .withMessage('Enter the 6-digit code'),
  body('newPassword')
    .isString()
    .isLength({ min: 8, max: 72 })
    .withMessage('New password must be 8-72 characters'),
];

const updateProfile = [
  body('fullName').optional().trim().isLength({ min: 2, max: 150 }),
  body('phone').optional({ values: 'falsy' }).isLength({ max: 40 }),
  body('avatarUrl').optional({ values: 'falsy' }).isString().isLength({ max: 500 }),
  body('preferredLanguage').optional().isLength({ min: 2, max: 10 }),
];

const changePassword = [
  body('currentPassword').isString().notEmpty().withMessage('Current password is required'),
  body('newPassword')
    .isString()
    .isLength({ min: 8, max: 72 })
    .withMessage('New password must be 8-72 characters'),
];

const cuisinePreferences = [
  body('cuisineIds').isArray().withMessage('cuisineIds must be an array'),
  body('cuisineIds.*').isUUID().withMessage('Each cuisine ID must be a UUID'),
];

module.exports = {
  register,
  login,
  googleLogin,
  googleComplete,
  refresh,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  updateProfile,
  changePassword,
  cuisinePreferences,
};
