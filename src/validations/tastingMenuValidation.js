'use strict';

const { body } = require('express-validator');
const { TASTING_COURSE_TYPES } = require('../config/constants');

const courseRules = (prefix = 'courses.*.') => [
  body(`${prefix}name`).trim().isLength({ min: 1, max: 200 }).withMessage('Course name is required'),
  body(`${prefix}description`).optional({ values: 'falsy' }).isLength({ max: 2000 }),
  body(`${prefix}courseType`).optional().isIn(TASTING_COURSE_TYPES),
  body(`${prefix}sortOrder`).optional().isInt({ min: 0 }).toInt(),
  body(`${prefix}isOptional`).optional().isBoolean({ strict: true }).toBoolean(),
  body(`${prefix}dietaryNotes`).optional({ values: 'falsy' }).isLength({ max: 2000 }),
];

const create = [
  body('name').trim().isLength({ min: 2, max: 200 }).withMessage('Menu name is required'),
  body('description').optional({ values: 'falsy' }).isLength({ max: 5000 }),
  body('priceVnd').isFloat({ min: 0 }).withMessage('priceVnd must be zero or greater').toFloat(),
  body('welcomeDrinkIncluded').optional().isBoolean({ strict: true }).toBoolean(),
  body('welcomeDrinkDescription').optional({ values: 'falsy' }).isLength({ max: 1000 }),
  body('isActive').optional().isBoolean({ strict: true }).toBoolean(),
  body('availableDays').optional().isArray(),
  body('availableDays.*').isInt({ min: 0, max: 6 }),
  body('availableFrom').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/),
  body('availableUntil').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/),
  body('minGuests').optional().isInt({ min: 1, max: 200 }).toInt(),
  body('maxGuests').optional().isInt({ min: 1, max: 500 }).toInt(),
  body('dietaryNotes').optional({ values: 'falsy' }).isLength({ max: 2000 }),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
  body('courses').optional().isArray(),
  ...courseRules(),
];

const update = [
  body('name').optional().trim().isLength({ min: 2, max: 200 }),
  body('description').optional({ nullable: true }).isLength({ max: 5000 }),
  body('priceVnd').optional().isFloat({ min: 0 }).toFloat(),
  body('welcomeDrinkIncluded').optional().isBoolean({ strict: true }).toBoolean(),
  body('welcomeDrinkDescription').optional({ nullable: true }).isLength({ max: 1000 }),
  body('isActive').optional().isBoolean({ strict: true }).toBoolean(),
  body('availableDays').optional().isArray(),
  body('availableDays.*').isInt({ min: 0, max: 6 }),
  body('availableFrom').optional({ nullable: true }).matches(/^\d{4}-\d{2}-\d{2}$/),
  body('availableUntil').optional({ nullable: true }).matches(/^\d{4}-\d{2}-\d{2}$/),
  body('minGuests').optional().isInt({ min: 1, max: 200 }).toInt(),
  body('maxGuests').optional().isInt({ min: 1, max: 500 }).toInt(),
  body('dietaryNotes').optional({ nullable: true }).isLength({ max: 2000 }),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
  body('courses').optional().isArray(),
  ...courseRules(),
];

module.exports = { create, update };
