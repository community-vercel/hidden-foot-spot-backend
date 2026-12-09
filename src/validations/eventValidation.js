'use strict';

const { body, query } = require('express-validator');
const { dateField, timeField, paginationRules, queryDate, booleanQuery } = require('./common');

const create = [
  body('title').trim().isLength({ min: 3, max: 200 }).withMessage('Event title is required'),
  body('description').optional({ values: 'falsy' }).isLength({ max: 5000 }),
  body('coverImageUrl').optional({ values: 'falsy' }).isString().isLength({ max: 500 }),
  dateField('eventDate'),
  timeField('startTime'),
  timeField('endTime', { optional: true }),
  body('status').optional().isIn(['draft', 'published']),
  body('endTime').optional({ values: 'falsy' }).custom((value, { req }) => {
    if (value && req.body.startTime && value <= req.body.startTime) {
      throw new Error('endTime must be after startTime');
    }
    return true;
  }),
];

const update = [
  body('title').optional().trim().isLength({ min: 3, max: 200 }),
  body('description').optional({ nullable: true }).isLength({ max: 5000 }),
  body('coverImageUrl').optional({ nullable: true }).isString().isLength({ max: 500 }),
  body('eventDate').optional({ values: 'falsy' }).isString().matches(/^\d{4}-\d{2}-\d{2}$/),
  body('startTime').optional({ values: 'falsy' }).isString().matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('endTime').optional({ nullable: true }).isString().matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('status').optional().isIn(['draft', 'published', 'cancelled', 'completed']),
];

const list = [
  ...paginationRules,
  query('search').optional({ values: 'falsy' }).isLength({ max: 150 }),
  query('city').optional({ values: 'falsy' }).isLength({ max: 120 }),
  query('cuisine').optional({ values: 'falsy' }).isLength({ max: 150 }),
  query('restaurantId').optional({ values: 'falsy' }).isUUID(),
  queryDate('dateFrom'),
  queryDate('dateTo'),
  booleanQuery('includePast'),
  query('sort').optional({ values: 'falsy' }).isIn(['date', 'newest', 'price']),
  query('lang').optional({ values: 'falsy' }).isLength({ max: 10 }),
];

const createTicket = [
  body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Ticket name is required'),
  body('description').optional({ values: 'falsy' }).isLength({ max: 2000 }),
  body('price').isFloat({ min: 0 }).withMessage('Price must be zero or greater').toFloat(),
  body('currency').optional().isLength({ min: 3, max: 3 }).isUppercase(),
  body('quantityTotal').isInt({ min: 0 }).withMessage('quantityTotal is required').toInt(),
  body('isActive').optional().isBoolean({ strict: true }).toBoolean(),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
];

const updateTicket = [
  body('name').optional().trim().isLength({ min: 2, max: 120 }),
  body('description').optional({ nullable: true }).isLength({ max: 2000 }),
  body('price').optional().isFloat({ min: 0 }).toFloat(),
  body('currency').optional().isLength({ min: 3, max: 3 }).isUppercase(),
  body('quantityTotal').optional().isInt({ min: 0 }).toInt(),
  body('isActive').optional().isBoolean({ strict: true }).toBoolean(),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
];

const createBooking = [
  body('items').isArray({ min: 1 }).withMessage('At least one ticket is required'),
  body('items.*.ticketTypeId').isUUID().withMessage('Each item needs a valid ticketTypeId'),
  body('items.*.quantity').isInt({ min: 1, max: 50 }).withMessage('Quantity must be 1-50').toInt(),
  body('attendees').optional().isArray({ max: 200 }),
  body('specialRequest').optional({ values: 'falsy' }).isLength({ max: 1000 }),
];

const bookingStatus = [
  body('status').isIn(['pending', 'confirmed', 'cancelled']).withMessage('Invalid booking status'),
  body('ownerNote').optional({ nullable: true }).isLength({ max: 1000 }),
];

const listBookings = [
  ...paginationRules,
  query('status').optional({ values: 'falsy' }).isIn(['pending', 'confirmed', 'cancelled']),
];

const listOwnerEvents = [
  ...paginationRules,
  query('status').optional({ values: 'falsy' }).isIn(['draft', 'published', 'cancelled', 'completed']),
  query('search').optional({ values: 'falsy' }).isLength({ max: 150 }),
];

const listAdminEvents = [
  ...paginationRules,
  query('status').optional({ values: 'falsy' }).isIn(['draft', 'published', 'cancelled', 'completed']),
  query('search').optional({ values: 'falsy' }).isLength({ max: 150 }),
  query('restaurantId').optional({ values: 'falsy' }).isUUID(),
  booleanQuery('includePast'),
];

module.exports = {
  create,
  update,
  list,
  createTicket,
  updateTicket,
  createBooking,
  bookingStatus,
  listBookings,
  listOwnerEvents,
  listAdminEvents,
};
