'use strict';

const { body, query } = require('express-validator');
const { dateField, timeField, paginationRules, queryDate } = require('./common');

const create = [
  body('restaurantId').isUUID().withMessage('A valid restaurantId is required'),
  dateField('reservationDate'),
  timeField('reservationTime'),
  body('partySize').isInt({ min: 1, max: 50 }).withMessage('partySize must be 1-50').toInt(),
  body('tablesCount').optional().isInt({ min: 1, max: 50 }).withMessage('tablesCount must be 1-50').toInt(),
  body('specialRequest').optional({ values: 'falsy' }).isLength({ max: 1000 }),
];

const updateByOwner = [
  body('status')
    .optional()
    .isIn(['pending', 'confirmed', 'declined', 'cancelled', 'completed'])
    .withMessage('Invalid reservation status'),
  body('ownerNote').optional({ nullable: true }).isLength({ max: 1000 }),
  body('reservationDate').optional({ values: 'falsy' }).isString().matches(/^\d{4}-\d{2}-\d{2}$/),
  body('reservationTime').optional({ values: 'falsy' }).isString().matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('partySize').optional().isInt({ min: 1, max: 50 }).toInt(),
  body('tablesCount').optional().isInt({ min: 1, max: 50 }).toInt(),
];

const listMine = [
  ...paginationRules,
  query('status')
    .optional({ values: 'falsy' })
    .isIn(['pending', 'confirmed', 'declined', 'cancelled', 'completed']),
];

const listOwner = [
  ...paginationRules,
  query('status')
    .optional({ values: 'falsy' })
    .isIn(['pending', 'confirmed', 'declined', 'cancelled', 'completed']),
  queryDate('dateFrom'),
  queryDate('dateTo'),
];

const listAdmin = [
  ...paginationRules,
  query('status')
    .optional({ values: 'falsy' })
    .isIn(['pending', 'confirmed', 'declined', 'cancelled', 'completed']),
  query('search').optional({ values: 'falsy' }).isLength({ max: 150 }),
  query('restaurantId').optional({ values: 'falsy' }).isUUID(),
  queryDate('dateFrom'),
  queryDate('dateTo'),
];

module.exports = { create, updateByOwner, listMine, listOwner, listAdmin };
