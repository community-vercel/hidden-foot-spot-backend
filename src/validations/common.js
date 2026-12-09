'use strict';

const { body, param, query } = require('express-validator');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const uuidParam = (name = 'id') =>
  param(name).isUUID().withMessage(`${name} must be a valid UUID`);

const paginationRules = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be a positive integer').toInt(),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100')
    .toInt(),
];

const isRealDate = (value) => {
  if (!DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const dateField = (field, { optional = false } = {}) => {
  let chain = body(field);
  if (optional) chain = chain.optional({ values: 'falsy' });
  return chain
    .isString()
    .matches(DATE_REGEX)
    .withMessage(`${field} must be in YYYY-MM-DD format`)
    .custom((value) => {
      if (!isRealDate(value)) throw new Error(`${field} is not a valid calendar date`);
      return true;
    });
};

const timeField = (field, { optional = false } = {}) => {
  let chain = body(field);
  if (optional) chain = chain.optional({ values: 'falsy' });
  return chain
    .isString()
    .matches(TIME_REGEX)
    .withMessage(`${field} must be in HH:mm format`);
};

const queryDate = (field) =>
  query(field)
    .optional({ values: 'falsy' })
    .isString()
    .matches(DATE_REGEX)
    .withMessage(`${field} must be in YYYY-MM-DD format`);

const booleanBody = (field, { optional = true } = {}) => {
  let chain = body(field);
  if (optional) chain = chain.optional();
  return chain.isBoolean({ strict: true }).withMessage(`${field} must be a boolean`).toBoolean();
};

const booleanQuery = (field) =>
  query(field).optional({ values: 'falsy' }).isIn(['true', 'false']).withMessage(`${field} must be true or false`);

module.exports = {
  param,
  UUID_REGEX,
  TIME_REGEX,
  DATE_REGEX,
  isRealDate,
  uuidParam,
  paginationRules,
  dateField,
  timeField,
  queryDate,
  booleanBody,
  booleanQuery,
};
