'use strict';

const express = require('express');
const restaurantController = require('../controllers/restaurantController');
const restaurantValidation = require('../validations/restaurantValidation');
const menuValidation = require('../validations/menuValidation');
const validate = require('../middlewares/validate');
const { optionalAuth } = require('../middlewares/auth');

const router = express.Router();

router.use(optionalAuth);

router.get('/', restaurantValidation.list, validate, restaurantController.list);
router.get('/featured', restaurantController.featured);
router.get('/dishes/search', menuValidation.dishSearch, validate, restaurantController.searchDishes);
router.get(
  '/:identifier/availability',
  restaurantValidation.availability,
  validate,
  restaurantController.availability,
);
router.get('/:identifier/google-reviews', restaurantController.googleReviews);
router.get('/:identifier/menu', restaurantController.menu);
router.get('/:identifier', restaurantController.detail);

module.exports = router;
