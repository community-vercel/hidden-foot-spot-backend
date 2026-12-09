'use strict';

const express = require('express');
const eventController = require('../controllers/eventController');
const eventValidation = require('../validations/eventValidation');
const validate = require('../middlewares/validate');
const { optionalAuth, authenticate, authorize } = require('../middlewares/auth');
const { ROLES } = require('../config/constants');
const { uuidParam } = require('../validations/common');

const router = express.Router();

router.get('/', eventValidation.list, validate, eventController.list);
router.get('/:identifier', optionalAuth, eventController.detail);
router.post(
  '/:id/bookings',
  authenticate,
  authorize(ROLES.CUSTOMER),
  uuidParam('id'),
  eventValidation.createBooking,
  validate,
  eventController.bookTickets,
);

module.exports = router;
