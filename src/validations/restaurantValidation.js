'use strict';

const { body, query } = require('express-validator');
const { uuidParam, paginationRules, booleanQuery, timeField } = require('./common');

const coreFields = [
  body('name').trim().isLength({ min: 2, max: 200 }).withMessage('Restaurant name is required'),
  body('description').optional({ values: 'falsy' }).isLength({ max: 5000 }),
  body('countryOfOrigin').optional({ values: 'falsy' }).isLength({ max: 100 }),
  body('addressLine').optional({ values: 'falsy' }).isLength({ max: 255 }),
  body('city').optional({ values: 'falsy' }).isLength({ max: 120 }),
  body('state').optional({ values: 'falsy' }).isLength({ max: 120 }),
  body('country').optional({ values: 'falsy' }).isLength({ max: 120 }),
  body('postalCode').optional({ values: 'falsy' }).isLength({ max: 30 }),
  body('latitude').optional({ nullable: true }).isFloat({ min: -90, max: 90 }).toFloat(),
  body('longitude').optional({ nullable: true }).isFloat({ min: -180, max: 180 }).toFloat(),
  body('googleMapsUrl').optional({ values: 'falsy' }).isURL().withMessage('Google Maps link must be a valid URL'),
  body('googlePlaceId').optional({ values: 'falsy' }).isLength({ max: 255 }),
  body('phone').optional({ values: 'falsy' }).isLength({ max: 40 }),
  body('email').optional({ values: 'falsy' }).isEmail(),
  body('website').optional({ values: 'falsy' }).isURL(),
  body('priceRange').optional({ values: 'falsy' }).isIn(['$', '$$', '$$$', '$$$$']),
  body('coverImageUrl').optional({ values: 'falsy' }).isString().isLength({ max: 500 }),
  body('cuisineIds').optional().isArray(),
  body('cuisineIds.*').isUUID(),
];

const create = [...coreFields];

const update = [
  body('name').optional().trim().isLength({ min: 2, max: 200 }),
  body('description').optional({ nullable: true }).isLength({ max: 5000 }),
  body('countryOfOrigin').optional({ nullable: true }).isLength({ max: 100 }),
  body('addressLine').optional({ nullable: true }).isLength({ max: 255 }),
  body('city').optional({ nullable: true }).isLength({ max: 120 }),
  body('state').optional({ nullable: true }).isLength({ max: 120 }),
  body('country').optional({ nullable: true }).isLength({ max: 120 }),
  body('postalCode').optional({ nullable: true }).isLength({ max: 30 }),
  body('latitude').optional({ nullable: true }).isFloat({ min: -90, max: 90 }).toFloat(),
  body('longitude').optional({ nullable: true }).isFloat({ min: -180, max: 180 }).toFloat(),
  body('googleMapsUrl').optional({ nullable: true }).isURL(),
  body('googlePlaceId').optional({ nullable: true }).isLength({ max: 255 }),
  body('phone').optional({ nullable: true }).isLength({ max: 40 }),
  body('email').optional({ nullable: true }).isEmail(),
  body('website').optional({ nullable: true }).isURL(),
  body('priceRange').optional({ nullable: true }).isIn(['$', '$$', '$$$', '$$$$']),
  body('coverImageUrl').optional({ nullable: true }).isString().isLength({ max: 500 }),
  body('reservationEnabled').optional().isBoolean({ strict: true }).toBoolean(),
];

const list = [
  ...paginationRules,
  query('search').optional({ values: 'falsy' }).trim().isLength({ max: 150 }),
  query('cuisine').optional({ values: 'falsy' }).isLength({ max: 150 }),
  query('dish').optional({ values: 'falsy' }).isLength({ max: 150 }),
  query('country').optional({ values: 'falsy' }).isLength({ max: 120 }),
  query('city').optional({ values: 'falsy' }).isLength({ max: 120 }),
  query('priceRange').optional({ values: 'falsy' }).isIn(['$', '$$', '$$$', '$$$$']),
  booleanQuery('featured'),
  query('minRating').optional({ values: 'falsy' }).isFloat({ min: 0, max: 5 }).toFloat(),
  query('lat').optional({ values: 'falsy' }).isFloat({ min: -90, max: 90 }).toFloat(),
  query('lng').optional({ values: 'falsy' }).isFloat({ min: -180, max: 180 }).toFloat(),
  query('radiusKm').optional({ values: 'falsy' }).isFloat({ min: 0.1, max: 500 }).toFloat(),
  query('sort')
    .optional({ values: 'falsy' })
    .isIn(['newest', 'rating', 'name', 'featured', 'distance'])
    .withMessage('Invalid sort option'),
  query('lang').optional({ values: 'falsy' }).isLength({ max: 10 }),
];

const updateCuisines = [
  body('cuisineIds').isArray().withMessage('cuisineIds must be an array'),
  body('cuisineIds.*').isUUID(),
];

const openingHours = [
  body('hours').isArray().withMessage('hours must be an array'),
  body('hours.*.dayOfWeek')
    .isInt({ min: 0, max: 6 })
    .withMessage('dayOfWeek must be between 0 (Sunday) and 6'),
  body('hours.*.isClosed').optional().isBoolean({ strict: true }).toBoolean(),
  body('hours.*.openTime').optional({ values: 'falsy' }).matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('hours.*.closeTime').optional({ values: 'falsy' }).matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('hours').custom((entries) => {
    const days = entries.map((entry) => entry.dayOfWeek);
    if (new Set(days).size !== days.length) throw new Error('Each day may only appear once');
    for (const entry of entries) {
      if (!entry.isClosed) {
        if (!entry.openTime || !entry.closeTime) {
          throw new Error('openTime and closeTime are required for open days');
        }
        if (entry.closeTime <= entry.openTime) {
          throw new Error('closeTime must be after openTime');
        }
      }
    }
    return true;
  }),
];

const reservationSettings = [
  body('isEnabled').optional().isBoolean({ strict: true }).toBoolean(),
  body('slotDurationMinutes').optional().isInt({ min: 15, max: 240 }).toInt(),
  body('maxGuestsPerSlot').optional().isInt({ min: 1, max: 500 }).toInt(),
  body('minNoticeHours').optional().isInt({ min: 0, max: 720 }).toInt(),
  body('advanceBookingDays').optional().isInt({ min: 1, max: 365 }).toInt(),
  body('maxPartySize').optional().isInt({ min: 1, max: 50 }).toInt(),
  body('autoConfirm').optional().isBoolean({ strict: true }).toBoolean(),
];

const photo = [
  body('url').isString().isLength({ max: 500 }).withMessage('Photo URL is required'),
  body('caption').optional({ values: 'falsy' }).isLength({ max: 255 }),
  body('category')
    .optional()
    .isIn(['cover', 'gallery', 'food', 'interior', 'event'])
    .withMessage('Invalid photo category'),
];

const photoUpdate = [
  body('url').optional().isString().isLength({ max: 500 }),
  body('caption').optional({ nullable: true }).isLength({ max: 255 }),
  body('category').optional().isIn(['cover', 'gallery', 'food', 'interior', 'event']),
  body('sortOrder').optional().isInt({ min: 0 }).toInt(),
];

const reorderPhotos = [
  body('photoIds').isArray().withMessage('photoIds must be an array'),
  body('photoIds.*').isUUID(),
];

const availability = [
  query('date')
    .isString()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('date must be in YYYY-MM-DD format'),
];

const adminRestaurantList = [
  ...paginationRules,
  query('status').optional({ values: 'falsy' }).isIn(['pending', 'approved', 'rejected', 'suspended']),
  query('search').optional({ values: 'falsy' }).isLength({ max: 150 }),
  booleanQuery('featured'),
];

const adminStatus = [
  body('status').isIn(['approved', 'rejected', 'suspended', 'pending']).withMessage('Invalid status'),
  body('rejectionReason').optional({ nullable: true }).isLength({ max: 1000 }),
];

const featureRestaurant = [body('isFeatured').isBoolean({ strict: true }).toBoolean()];

const adminUpdate = [
  ...update,
  body('isFeatured').optional().isBoolean({ strict: true }).toBoolean(),
  body('status').optional().isIn(['pending', 'approved', 'rejected', 'suspended']),
  body('rejectionReason').optional({ nullable: true }).isLength({ max: 1000 }),
];

const report = [
  body('entityType').isIn(['restaurant', 'event', 'menu_item', 'user', 'other']),
  body('entityId').optional({ values: 'falsy' }).isUUID(),
  body('reason').trim().isLength({ min: 3, max: 200 }),
  body('description').optional({ values: 'falsy' }).isLength({ max: 2000 }),
];

module.exports = {
  create,
  update,
  list,
  updateCuisines,
  openingHours,
  reservationSettings,
  photo,
  photoUpdate,
  reorderPhotos,
  availability,
  adminRestaurantList,
  adminStatus,
  featureRestaurant,
  adminUpdate,
  report,
  uuidParam,
  timeField,
};
