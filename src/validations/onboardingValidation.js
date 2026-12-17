'use strict';

const { body, param } = require('express-validator');

const TOKEN_REGEX = /^[a-f0-9]{64}$/i;
const MAX_DATA_BYTES = 200 * 1024;

const plainObjectRule = (field, { optional = false } = {}) => {
  let chain = body(field);
  if (optional) chain = chain.optional();
  return chain
    .custom((value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`${field} must be a JSON object`);
      }
      if (Buffer.byteLength(JSON.stringify(value), 'utf8') > MAX_DATA_BYTES) {
        throw new Error(`${field} is too large`);
      }
      return true;
    })
    .withMessage(`${field} must be a valid JSON object`);
};

const tokenParam = [
  param('token')
    .isString()
    .matches(TOKEN_REGEX)
    .withMessage('Invalid resume token'),
];

const verifyCode = [
  body('code').isString().trim().isLength({ min: 1, max: 200 }).withMessage('Access code is required'),
];

const createDraft = [
  body('email').isEmail().withMessage('A valid email address is required').normalizeEmail(),
  plainObjectRule('data'),
];

const updateDraft = [
  ...tokenParam,
  body('email').optional().isEmail().withMessage('A valid email address is required').normalizeEmail(),
  plainObjectRule('data', { optional: true }),
  body().custom((_, { req }) => {
    if (req.body.email === undefined && req.body.data === undefined) {
      throw new Error('Provide data to save');
    }
    return true;
  }),
];

module.exports = {
  tokenParam,
  verifyCode,
  createDraft,
  updateDraft,
};
