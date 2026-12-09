'use strict';

const express = require('express');
const reservationController = require('../controllers/reservationController');
const reservationValidation = require('../validations/reservationValidation');
const validate = require('../middlewares/validate');
const { authenticate } = require('../middlewares/auth');
const { uuidParam } = require('../validations/common');

const router = express.Router();

router.use(authenticate);

router.post('/', reservationValidation.create, validate, reservationController.create);
router.get('/', reservationValidation.listMine, validate, reservationController.listMine);
router.get('/:id', uuidParam('id'), validate, reservationController.getOne);
router.patch('/:id/cancel', uuidParam('id'), validate, reservationController.cancelMine);

module.exports = router;
