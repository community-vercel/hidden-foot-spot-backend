'use strict';

const { body, query } = require('express-validator');
const { paginationRules } = require('./common');

const listUsers = [
  ...paginationRules,
  query('role').optional({ values: 'falsy' }).isIn(['customer', 'owner', 'admin']),
  query('status').optional({ values: 'falsy' }).isIn(['active', 'suspended']),
  query('search').optional({ values: 'falsy' }).isLength({ max: 150 }),
];

const updateUserStatus = [
  body('status').isIn(['active', 'suspended']).withMessage('Invalid user status'),
];

const updateUserRole = [
  body('role').isIn(['customer', 'owner', 'admin']).withMessage('Invalid role'),
];

const createCuisine = [
  body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Cuisine name is required'),
  body('slug').optional({ values: 'falsy' }).matches(/^[a-z0-9-]+$/).isLength({ max: 140 }),
  body('description').optional({ values: 'falsy' }).isLength({ max: 2000 }),
  body('iconUrl').optional({ values: 'falsy' }).isString().isLength({ max: 500 }),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
  body('isActive').optional().isBoolean({ strict: true }).toBoolean(),
];

const updateCuisine = [
  body('name').optional().trim().isLength({ min: 2, max: 120 }),
  body('slug').optional().matches(/^[a-z0-9-]+$/).isLength({ max: 140 }),
  body('description').optional({ nullable: true }).isLength({ max: 2000 }),
  body('iconUrl').optional({ nullable: true }).isString().isLength({ max: 500 }),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
  body('isActive').optional().isBoolean({ strict: true }).toBoolean(),
];

const upsertContent = [
  body('key').trim().matches(/^[a-z0-9_]+$/).isLength({ min: 2, max: 100 }),
  body('title').optional({ values: 'falsy' }).isLength({ max: 200 }),
  body('content').optional({ values: 'falsy' }).isLength({ max: 10000 }),
  body('imageUrl').optional({ values: 'falsy' }).isString().isLength({ max: 500 }),
  body('isActive').optional().isBoolean({ strict: true }).toBoolean(),
];

const updateContent = [
  body('key').optional().trim().matches(/^[a-z0-9_]+$/).isLength({ min: 2, max: 100 }),
  body('title').optional({ nullable: true }).isLength({ max: 200 }),
  body('content').optional({ nullable: true }).isLength({ max: 10000 }),
  body('imageUrl').optional({ nullable: true }).isString().isLength({ max: 500 }),
  body('isActive').optional().isBoolean({ strict: true }).toBoolean(),
];

const createLanguage = [
  body('code').trim().isLength({ min: 2, max: 10 }).matches(/^[a-z]{2}(-[A-Za-z]{2,4})?$/),
  body('name').trim().isLength({ min: 2, max: 80 }),
  body('nativeName').trim().isLength({ min: 1, max: 80 }),
  body('isActive').optional().isBoolean({ strict: true }).toBoolean(),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
];

const updateLanguage = [
  body('name').optional().trim().isLength({ min: 2, max: 80 }),
  body('nativeName').optional().trim().isLength({ min: 1, max: 80 }),
  body('isActive').optional().isBoolean({ strict: true }).toBoolean(),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
];

const setLanguageCountries = [
  body('countries')
    .isArray({ max: 300 })
    .withMessage('countries must be an array of 2-letter country codes'),
  body('countries.*')
    .isString()
    .trim()
    .matches(/^[A-Za-z]{2}$/)
    .withMessage('Each country must be a 2-letter ISO code such as PT'),
];

const updateReport = [
  body('status').isIn(['open', 'resolved', 'dismissed']).withMessage('Invalid report status'),
  body('adminNote').optional({ nullable: true }).isLength({ max: 2000 }),
];

const eventStatus = [
  body('status')
    .isIn(['draft', 'published', 'cancelled', 'completed'])
    .withMessage('Invalid event status'),
];

const listPhotos = [
  ...paginationRules,
  query('status')
    .optional({ values: 'falsy' })
    .isIn(['pending', 'approved', 'rejected']),
  query('source').optional({ values: 'falsy' }).isIn(['owner', 'guest']),
];

const moderatePhoto = [
  body('status')
    .isIn(['approved', 'rejected'])
    .withMessage('status must be approved or rejected'),
  body('note').optional({ nullable: true }).isLength({ max: 1000 }),
];

const createBroadcast = [
  body('title').trim().isLength({ min: 2, max: 150 }).withMessage('Title is required'),
  body('body').trim().isLength({ min: 2, max: 1000 }).withMessage('Message is required'),
  body('imageUrl').optional({ values: 'falsy' }).isString().isLength({ max: 500 }),
  body('audience').optional().isIn(['all', 'customer', 'owner']).withMessage('Invalid audience'),
];

const updateBroadcast = [
  body('title').optional().trim().isLength({ min: 2, max: 150 }),
  body('body').optional().trim().isLength({ min: 2, max: 1000 }),
  body('imageUrl').optional({ nullable: true }).isString().isLength({ max: 500 }),
  body('audience').optional().isIn(['all', 'customer', 'owner']).withMessage('Invalid audience'),
];

module.exports = {
  createBroadcast,
  updateBroadcast,
  listUsers,
  updateUserStatus,
  updateUserRole,
  createCuisine,
  updateCuisine,
  upsertContent,
  updateContent,
  createLanguage,
  updateLanguage,
  setLanguageCountries,
  updateReport,
  eventStatus,
  listPhotos,
  moderatePhoto,
};
