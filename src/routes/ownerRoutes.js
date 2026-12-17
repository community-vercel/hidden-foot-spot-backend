'use strict';

const express = require('express');
const ownerRestaurantController = require('../controllers/ownerRestaurantController');
const menuController = require('../controllers/menuController');
const reservationController = require('../controllers/reservationController');
const eventController = require('../controllers/eventController');
const translationController = require('../controllers/translationController');
const restaurantValidation = require('../validations/restaurantValidation');
const menuValidation = require('../validations/menuValidation');
const reservationValidation = require('../validations/reservationValidation');
const eventValidation = require('../validations/eventValidation');
const translationValidation = require('../validations/translationValidation');
const tastingMenuController = require('../controllers/tastingMenuController');
const tastingMenuValidation = require('../validations/tastingMenuValidation');
const validate = require('../middlewares/validate');
const { authenticate, authorize } = require('../middlewares/auth');
const { ROLES, TRANSLATABLE_FIELDS } = require('../config/constants');
const { uuidParam, param } = require('../validations/common');

const router = express.Router();

router.use(authenticate, authorize(ROLES.OWNER));

// ---------------------------------------------------------------------------
// Restaurant profile
// ---------------------------------------------------------------------------
router.get('/restaurants', ownerRestaurantController.listOwned);
router.post(
  '/restaurants',
  restaurantValidation.create,
  validate,
  ownerRestaurantController.create,
);
router.get(
  '/restaurants/:id',
  uuidParam('id'),
  validate,
  ownerRestaurantController.getOne,
);
router.patch(
  '/restaurants/:id',
  uuidParam('id'),
  restaurantValidation.update,
  validate,
  ownerRestaurantController.update,
);
router.post(
  '/restaurants/:id/submit',
  uuidParam('id'),
  validate,
  ownerRestaurantController.submitForReview,
);
router.put(
  '/restaurants/:id/cuisines',
  uuidParam('id'),
  restaurantValidation.updateCuisines,
  validate,
  ownerRestaurantController.updateCuisines,
);
router.get('/restaurants/:id/hours', uuidParam('id'), validate, ownerRestaurantController.getHours);
router.put(
  '/restaurants/:id/hours',
  uuidParam('id'),
  restaurantValidation.openingHours,
  validate,
  ownerRestaurantController.setHours,
);
router.get(
  '/restaurants/:id/reservation-settings',
  uuidParam('id'),
  validate,
  ownerRestaurantController.getReservationSettings,
);
router.put(
  '/restaurants/:id/reservation-settings',
  uuidParam('id'),
  restaurantValidation.reservationSettings,
  validate,
  ownerRestaurantController.updateReservationSettings,
);
router.get(
  '/restaurants/:id/availability',
  uuidParam('id'),
  restaurantValidation.availability,
  validate,
  ownerRestaurantController.availability,
);
router.get(
  '/restaurants/:id/dashboard',
  uuidParam('id'),
  validate,
  ownerRestaurantController.dashboard,
);
router.get(
  '/restaurants/:id/preview',
  uuidParam('id'),
  validate,
  ownerRestaurantController.publicPreview,
);

// ---------------------------------------------------------------------------
// Gallery
// ---------------------------------------------------------------------------
router.get('/restaurants/:id/photos', uuidParam('id'), validate, ownerRestaurantController.listPhotos);
router.post(
  '/restaurants/:id/photos',
  uuidParam('id'),
  restaurantValidation.photo,
  validate,
  ownerRestaurantController.addPhoto,
);
router.patch(
  '/restaurants/:id/photos/reorder',
  uuidParam('id'),
  restaurantValidation.reorderPhotos,
  validate,
  ownerRestaurantController.reorderPhotos,
);
router.patch(
  '/restaurants/:id/photos/:photoId',
  uuidParam('id'),
  uuidParam('photoId'),
  restaurantValidation.photoUpdate,
  validate,
  ownerRestaurantController.updatePhoto,
);
router.delete(
  '/restaurants/:id/photos/:photoId',
  uuidParam('id'),
  uuidParam('photoId'),
  validate,
  ownerRestaurantController.deletePhoto,
);

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------
router.get('/restaurants/:id/menu', uuidParam('id'), validate, menuController.listMenu);
router.post(
  '/restaurants/:id/menu/categories',
  uuidParam('id'),
  menuValidation.createCategory,
  validate,
  menuController.createCategory,
);
router.patch(
  '/menu/categories/:categoryId',
  uuidParam('categoryId'),
  menuValidation.updateCategory,
  validate,
  menuController.updateCategory,
);
router.delete(
  '/menu/categories/:categoryId',
  uuidParam('categoryId'),
  validate,
  menuController.deleteCategory,
);
router.post(
  '/restaurants/:id/menu/items',
  uuidParam('id'),
  menuValidation.createItem,
  validate,
  menuController.createItem,
);
router.patch(
  '/menu/items/:itemId',
  uuidParam('itemId'),
  menuValidation.updateItem,
  validate,
  menuController.updateItem,
);
router.delete(
  '/menu/items/:itemId',
  uuidParam('itemId'),
  validate,
  menuController.deleteItem,
);

// ---------------------------------------------------------------------------
// Tasting / fixed menus
// ---------------------------------------------------------------------------
router.get(
  '/restaurants/:id/tasting-menus',
  uuidParam('id'),
  validate,
  tastingMenuController.list,
);
router.post(
  '/restaurants/:id/tasting-menus',
  uuidParam('id'),
  tastingMenuValidation.create,
  validate,
  tastingMenuController.create,
);
router.get(
  '/tasting-menus/:menuId',
  uuidParam('menuId'),
  validate,
  tastingMenuController.getOne,
);
router.patch(
  '/tasting-menus/:menuId',
  uuidParam('menuId'),
  tastingMenuValidation.update,
  validate,
  tastingMenuController.update,
);
router.delete(
  '/tasting-menus/:menuId',
  uuidParam('menuId'),
  validate,
  tastingMenuController.remove,
);

// ---------------------------------------------------------------------------
// Reservations
// ---------------------------------------------------------------------------
router.get(
  '/restaurants/:restaurantId/reservations',
  uuidParam('restaurantId'),
  reservationValidation.listOwner,
  validate,
  reservationController.listOwnerReservations,
);
router.patch(
  '/reservations/:id',
  uuidParam('id'),
  reservationValidation.updateByOwner,
  validate,
  reservationController.updateByOwner,
);

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------
router.get(
  '/restaurants/:restaurantId/events',
  uuidParam('restaurantId'),
  eventValidation.listOwnerEvents,
  validate,
  eventController.listOwnerEvents,
);
router.post(
  '/restaurants/:restaurantId/events',
  uuidParam('restaurantId'),
  eventValidation.create,
  validate,
  eventController.createEvent,
);
router.get('/events/:id', uuidParam('id'), validate, eventController.getOwnerEvent);
router.patch(
  '/events/:id',
  uuidParam('id'),
  eventValidation.update,
  validate,
  eventController.updateEvent,
);
router.delete('/events/:id', uuidParam('id'), validate, eventController.deleteEvent);
router.post('/events/:id/publish', uuidParam('id'), validate, eventController.publishEvent);
router.post('/events/:id/cancel', uuidParam('id'), validate, eventController.cancelEvent);
router.get('/events/:id/tickets', uuidParam('id'), validate, eventController.listTickets);
router.post(
  '/events/:id/tickets',
  uuidParam('id'),
  eventValidation.createTicket,
  validate,
  eventController.createTicket,
);
router.patch(
  '/tickets/:ticketId',
  uuidParam('ticketId'),
  eventValidation.updateTicket,
  validate,
  eventController.updateTicket,
);
router.delete(
  '/tickets/:ticketId',
  uuidParam('ticketId'),
  validate,
  eventController.deleteTicket,
);
router.get(
  '/events/:id/bookings',
  uuidParam('id'),
  eventValidation.listBookings,
  validate,
  eventController.listEventBookings,
);
router.patch(
  '/bookings/:id/status',
  uuidParam('id'),
  eventValidation.bookingStatus,
  validate,
  eventController.updateBookingStatusByOwner,
);

// ---------------------------------------------------------------------------
// Content translation (owner's own restaurant, menu and events)
// ---------------------------------------------------------------------------
router.post(
  '/translations/translate',
  translationValidation.translateEntity,
  validate,
  translationController.translateOwnedEntity,
);
router.get(
  '/translations/:entityType/:entityId',
  param('entityType').isIn(['restaurant', 'menu_category', 'menu_item', 'event']),
  uuidParam('entityId'),
  validate,
  translationController.getOwnedTranslations,
);

module.exports = router;
