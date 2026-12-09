'use strict';

const express = require('express');
const eventController = require('../controllers/eventController');
const eventValidation = require('../validations/eventValidation');
const validate = require('../middlewares/validate');
const { authenticate, authorize } = require('../middlewares/auth');
const { ROLES } = require('../config/constants');
const { uuidParam } = require('../validations/common');

const router = express.Router();

router.use(authenticate, authorize(ROLES.CUSTOMER));

router.get('/', eventValidation.listBookings, validate, eventController.listMyBookings);
router.get('/:id', uuidParam('id'), validate, eventController.getBooking);
router.patch('/:id/cancel', uuidParam('id'), validate, eventController.cancelBooking);

module.exports = router;
