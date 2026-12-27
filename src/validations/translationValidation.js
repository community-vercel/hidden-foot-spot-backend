'use strict';

const { body, query } = require('express-validator');
const { TRANSLATABLE_FIELDS } = require('../config/constants');
const { paginationRules } = require('./common');

const entityTypes = Object.keys(TRANSLATABLE_FIELDS).concat(['content_block']);

const translateEntity = [
  body('entityType').isIn(entityTypes).withMessage('Unsupported entity type'),
  body('entityId').isUUID().withMessage('A valid entityId is required'),
  body('locales').optional().isArray({ max: 20 }),
  body('locales.*').isLength({ min: 2, max: 10 }),
  body('force').optional().isBoolean({ strict: true }).toBoolean(),
];

const translateAll = [
  body('entityType').optional({ values: 'falsy' }).isIn([...entityTypes, 'all']).withMessage('Unsupported entity type'),
  body('locales').optional().isArray({ max: 20 }),
  body('locales.*').isLength({ min: 2, max: 10 }),
  body('force').optional().isBoolean({ strict: true }).toBoolean(),
];

const manualTranslation = [
  body('entityType').isIn(entityTypes).withMessage('Unsupported entity type'),
  body('entityId').isUUID(),
  body('field').isString().isLength({ min: 1, max: 50 }),
  body('locale').isLength({ min: 2, max: 10 }),
  body('text').isString().isLength({ min: 1, max: 20000 }),
];

const listTranslations = [
  ...paginationRules,
  query('entityType').optional({ values: 'falsy' }).isIn(entityTypes),
  query('locale').optional({ values: 'falsy' }).isLength({ min: 2, max: 10 }),
];

module.exports = { translateEntity, translateAll, manualTranslation, listTranslations };
