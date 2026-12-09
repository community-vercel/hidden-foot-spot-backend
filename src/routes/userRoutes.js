'use strict';

const express = require('express');
const userController = require('../controllers/userController');
const authValidation = require('../validations/authValidation');
const validate = require('../middlewares/validate');
const { authenticate } = require('../middlewares/auth');

const router = express.Router();

router.use(authenticate);

router.get('/me/preferences', userController.getPreferences);
router.put(
  '/me/preferences',
  authValidation.cuisinePreferences,
  validate,
  userController.setPreferences,
);

module.exports = router;
