'use strict';

const { body, query } = require('express-validator');
const { paginationRules } = require('./common');

const createCategory = [
  body('name').trim().isLength({ min: 2, max: 150 }).withMessage('Category name is required'),
  body('description').optional({ values: 'falsy' }).isLength({ max: 2000 }),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
];

const updateCategory = [
  body('name').optional().trim().isLength({ min: 2, max: 150 }),
  body('description').optional({ nullable: true }).isLength({ max: 2000 }),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
  body('isActive').optional().isBoolean({ strict: true }).toBoolean(),
];

const createItem = [
  body('categoryId').isUUID().withMessage('A valid categoryId is required'),
  body('name').trim().isLength({ min: 2, max: 200 }).withMessage('Dish name is required'),
  body('description').optional({ values: 'falsy' }).isLength({ max: 3000 }),
  body('price').isFloat({ min: 0 }).withMessage('Price must be zero or greater').toFloat(),
  body('currency').optional().isLength({ min: 3, max: 3 }).isUppercase(),
  body('imageUrl').optional({ values: 'falsy' }).isString().isLength({ max: 500 }),
  body('isAvailable').optional().isBoolean({ strict: true }).toBoolean(),
  body('isFeatured').optional().isBoolean({ strict: true }).toBoolean(),
  body('isSignature').optional().isBoolean({ strict: true }).toBoolean(),
  body('isVegetarian').optional().isBoolean({ strict: true }).toBoolean(),
  body('isVegan').optional().isBoolean({ strict: true }).toBoolean(),
  body('isGlutenFree').optional().isBoolean({ strict: true }).toBoolean(),
  body('isNutFree').optional().isBoolean({ strict: true }).toBoolean(),
  body('dietaryNotes').optional({ values: 'falsy' }).isLength({ max: 2000 }),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
];

const updateItem = [
  body('categoryId').optional().isUUID(),
  body('name').optional().trim().isLength({ min: 2, max: 200 }),
  body('description').optional({ nullable: true }).isLength({ max: 3000 }),
  body('price').optional().isFloat({ min: 0 }).toFloat(),
  body('currency').optional().isLength({ min: 3, max: 3 }).isUppercase(),
  body('imageUrl').optional({ nullable: true }).isString().isLength({ max: 500 }),
  body('isAvailable').optional().isBoolean({ strict: true }).toBoolean(),
  body('isFeatured').optional().isBoolean({ strict: true }).toBoolean(),
  body('isSignature').optional().isBoolean({ strict: true }).toBoolean(),
  body('isVegetarian').optional().isBoolean({ strict: true }).toBoolean(),
  body('isVegan').optional().isBoolean({ strict: true }).toBoolean(),
  body('isGlutenFree').optional().isBoolean({ strict: true }).toBoolean(),
  body('isNutFree').optional().isBoolean({ strict: true }).toBoolean(),
  body('dietaryNotes').optional({ nullable: true }).isLength({ max: 2000 }),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
];

const dishSearch = [
  ...paginationRules,
  query('search').trim().isLength({ min: 1, max: 150 }).withMessage('Search term is required'),
  query('city').optional({ values: 'falsy' }).isLength({ max: 120 }),
  query('cuisine').optional({ values: 'falsy' }).isLength({ max: 150 }),
  query('lang').optional({ values: 'falsy' }).isLength({ max: 10 }),
];

module.exports = { createCategory, updateCategory, createItem, updateItem, dishSearch };
