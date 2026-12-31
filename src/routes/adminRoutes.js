'use strict';

const express = require('express');
const adminController = require('../controllers/adminController');
const userController = require('../controllers/userController');
const cuisineController = require('../controllers/cuisineController');
const eventController = require('../controllers/eventController');
const autoScoutController = require('../controllers/autoScoutController');
const reservationController = require('../controllers/reservationController');
const translationController = require('../controllers/translationController');
const broadcastController = require('../controllers/broadcastController');
const adminValidation = require('../validations/adminValidation');
const restaurantValidation = require('../validations/restaurantValidation');
const eventValidation = require('../validations/eventValidation');
const reservationValidation = require('../validations/reservationValidation');
const translationValidation = require('../validations/translationValidation');
const validate = require('../middlewares/validate');
const { authenticate, authorize } = require('../middlewares/auth');
const { ROLES } = require('../config/constants');
const { uuidParam, paginationRules, param } = require('../validations/common');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMIN));

// ---------------------------------------------------------------------------
// Overview & audit
// ---------------------------------------------------------------------------
router.get('/stats', adminController.stats);
router.get('/analytics', adminController.analytics);
router.get('/audit-logs', paginationRules, validate, adminController.auditLogs);

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
router.get('/users', adminValidation.listUsers, validate, userController.listUsers);
router.get('/users/:id', uuidParam('id'), validate, userController.getUser);
router.patch(
  '/users/:id/status',
  uuidParam('id'),
  adminValidation.updateUserStatus,
  validate,
  userController.updateUserStatus,
);
router.patch(
  '/users/:id/role',
  uuidParam('id'),
  adminValidation.updateUserRole,
  validate,
  userController.updateUserRole,
);
router.delete('/users/:id', uuidParam('id'), validate, userController.deleteUser);

// ---------------------------------------------------------------------------
// Restaurants
// ---------------------------------------------------------------------------
router.get(
  '/restaurants',
  restaurantValidation.adminRestaurantList,
  validate,
  adminController.listRestaurants,
);
router.get('/restaurants/:id', uuidParam('id'), validate, adminController.getRestaurant);
router.patch(
  '/restaurants/:id/status',
  uuidParam('id'),
  restaurantValidation.adminStatus,
  validate,
  adminController.updateRestaurantStatus,
);
router.patch(
  '/restaurants/:id/feature',
  uuidParam('id'),
  restaurantValidation.featureRestaurant,
  validate,
  adminController.featureRestaurant,
);
router.patch(
  '/restaurants/:id',
  uuidParam('id'),
  restaurantValidation.adminUpdate,
  validate,
  adminController.updateRestaurant,
);
router.delete('/restaurants/:id', uuidParam('id'), validate, adminController.deleteRestaurant);
router.post(
  '/restaurants/:id/sync-google',
  uuidParam('id'),
  validate,
  adminController.syncGoogle,
);

// ---------------------------------------------------------------------------
// Guest photo moderation
// ---------------------------------------------------------------------------
router.get('/photos', adminValidation.listPhotos, validate, adminController.listPhotos);
router.patch(
  '/photos/:photoId/moderate',
  uuidParam('photoId'),
  adminValidation.moderatePhoto,
  validate,
  adminController.moderatePhoto,
);

// ---------------------------------------------------------------------------
// Cuisines
// ---------------------------------------------------------------------------
router.get('/cuisines', cuisineController.adminList);
router.post('/cuisines', adminValidation.createCuisine, validate, cuisineController.create);
router.patch(
  '/cuisines/:id',
  uuidParam('id'),
  adminValidation.updateCuisine,
  validate,
  cuisineController.update,
);
router.delete('/cuisines/:id', uuidParam('id'), validate, cuisineController.remove);

// ---------------------------------------------------------------------------
// Reservations
// ---------------------------------------------------------------------------
router.get('/reservations', reservationValidation.listAdmin, validate, reservationController.listAll);
router.patch(
  '/reservations/:id',
  uuidParam('id'),
  reservationValidation.updateByOwner,
  validate,
  reservationController.adminUpdate,
);

// ---------------------------------------------------------------------------
// Events & ticket bookings
// ---------------------------------------------------------------------------
router.get('/events', eventValidation.listAdminEvents, validate, eventController.listAllEvents);
router.get('/events/:id', uuidParam('id'), validate, eventController.adminGetEvent);
router.patch(
  '/events/:id/status',
  uuidParam('id'),
  adminValidation.eventStatus,
  validate,
  eventController.adminUpdateEventStatus,
);
router.get(
  '/event-bookings',
  eventValidation.listBookings,
  validate,
  eventController.adminListBookings,
);
router.patch(
  '/event-bookings/:id/status',
  uuidParam('id'),
  eventValidation.bookingStatus,
  validate,
  eventController.adminUpdateBookingStatus,
);

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------
router.get('/reports', paginationRules, validate, adminController.listReports);
router.get('/reports/:id', uuidParam('id'), validate, adminController.getReport);
router.patch(
  '/reports/:id',
  uuidParam('id'),
  adminValidation.updateReport,
  validate,
  adminController.updateReport,
);

// ---------------------------------------------------------------------------
// Homepage content
// ---------------------------------------------------------------------------
router.get('/content', adminController.listContent);
router.post('/content', adminValidation.upsertContent, validate, adminController.upsertContent);
router.patch(
  '/content/:id',
  uuidParam('id'),
  adminValidation.updateContent,
  validate,
  adminController.updateContent,
);
router.delete('/content/:id', uuidParam('id'), validate, adminController.deleteContent);

// ---------------------------------------------------------------------------
// Broadcast campaigns (push notification to app users)
// ---------------------------------------------------------------------------
router.get('/broadcasts', paginationRules, validate, broadcastController.list);
router.post('/broadcasts', adminValidation.createBroadcast, validate, broadcastController.create);
router.patch(
  '/broadcasts/:id',
  uuidParam('id'),
  adminValidation.updateBroadcast,
  validate,
  broadcastController.update,
);
router.delete('/broadcasts/:id', uuidParam('id'), validate, broadcastController.remove);
router.post('/broadcasts/:id/send', uuidParam('id'), validate, broadcastController.send);

// ---------------------------------------------------------------------------
// Languages
// ---------------------------------------------------------------------------
router.get('/languages', adminController.listLanguages);
router.post('/languages', adminValidation.createLanguage, validate, adminController.createLanguage);
router.put(
  '/languages/:code/countries',
  param('code').isLength({ min: 2, max: 10 }),
  adminValidation.setLanguageCountries,
  validate,
  adminController.setLanguageCountries,
);
router.patch(
  '/languages/:code/default',
  param('code').isLength({ min: 2, max: 10 }),
  validate,
  adminController.setDefaultLanguage,
);
router.patch(
  '/languages/:code',
  param('code').isLength({ min: 2, max: 10 }),
  adminValidation.updateLanguage,
  validate,
  adminController.updateLanguage,
);
router.delete(
  '/languages/:code',
  param('code').isLength({ min: 2, max: 10 }),
  validate,
  adminController.deleteLanguage,
);

// ---------------------------------------------------------------------------
// Translation management
// ---------------------------------------------------------------------------
router.get('/translation-status', translationController.getTranslationStatus);
router.get('/translations', translationValidation.listTranslations, validate, translationController.listTranslations);
router.get(
  '/translations/entity/:entityType/:entityId',
  param('entityType').isIn(['restaurant', 'cuisine', 'menu_category', 'menu_item', 'event', 'content_block']),
  uuidParam('entityId'),
  validate,
  translationController.getEntityTranslations,
);
router.get(
  '/translations/entities/:entityType',
  param('entityType').isIn(['restaurant', 'cuisine', 'menu_category', 'menu_item', 'event', 'content_block']),
  validate,
  translationController.listTranslatableEntities,
);
router.post(
  '/translations/translate-all',
  translationValidation.translateAll,
  validate,
  translationController.adminTranslateAll,
);
router.post(
  '/translations/translate',
  translationValidation.translateEntity,
  validate,
  translationController.adminTranslate,
);
router.put(
  '/translations/manual',
  translationValidation.manualTranslation,
  validate,
  translationController.setManualTranslation,
);
router.delete(
  '/translations/:id',
  uuidParam('id'),
  validate,
  translationController.deleteTranslation,
);

// ---------------------------------------------------------------------------
// Auto-Scout / Restaurant Discovery
// ---------------------------------------------------------------------------
router.get('/scout/countries', autoScoutController.listCountries);
router.get('/scout/provinces/:countryId', autoScoutController.listProvinces);
router.get('/scout/cities/:provinceId', autoScoutController.listCities);
router.get('/scout/neighborhoods/:cityId', autoScoutController.listNeighborhoods);
router.post('/scout/neighborhoods/suggest', autoScoutController.suggestNeighborhood);
router.post('/scout/jobs', autoScoutController.startScout);
router.get('/scout/jobs', autoScoutController.listJobs);
router.get('/scout/jobs/:id', autoScoutController.getJobStatus);
router.get('/scout/candidates', autoScoutController.listCandidates);
router.get('/scout/candidates/:id', autoScoutController.getCandidate);
router.patch('/scout/candidates/:id', autoScoutController.updateCandidate);
router.post('/scout/candidates/:id/archive', autoScoutController.archiveCandidate);
router.post('/scout/candidates/:id/restore', autoScoutController.restoreCandidate);
router.post('/scout/candidates/import', autoScoutController.importCandidates);

module.exports = router;
