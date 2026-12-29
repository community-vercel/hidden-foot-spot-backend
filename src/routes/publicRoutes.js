'use strict';

const express = require('express');
const restaurantController = require('../controllers/restaurantController');
const cuisineController = require('../controllers/cuisineController');
const favoriteController = require('../controllers/favoriteController');
const uploadController = require('../controllers/uploadController');
const translationController = require('../controllers/translationController');
const restaurantValidation = require('../validations/restaurantValidation');
const validate = require('../middlewares/validate');
const { authenticate, authorize, optionalAuth } = require('../middlewares/auth');
const { upload } = require('../middlewares/upload');
const { ROLES } = require('../config/constants');
const { uuidParam, paginationRules } = require('../validations/common');
const { getPagination, buildPagination } = require('../utils/pagination');
const asyncHandler = require('../utils/asyncHandler');
const { paginated } = require('../utils/response');
const favoriteModel = require('../models/favoriteModel');
const localizationService = require('../services/localizationService');
const env = require('../config/env');

const router = express.Router();

router.get('/health', (req, res) =>
  res.json({ success: true, message: 'Hidden Food Spots API is running' }),
);

router.get('/content/home', restaurantController.home);
router.get('/x-factors', restaurantController.listXFactors);
router.get('/cuisines', optionalAuth, cuisineController.list);
router.get('/languages', translationController.getLanguages);
router.get('/languages/detect', translationController.detectLanguage);
router.get('/translations/ui/:locale', translationController.getUiMessages);
router.get('/translations/status', translationController.getTranslationStatus);

router.post(
  '/reports',
  authenticate,
  restaurantValidation.report,
  validate,
  restaurantController.createReport,
);

router.post(
  '/uploads',
  authenticate,
  authorize(ROLES.CUSTOMER, ROLES.OWNER, ROLES.ADMIN),
  upload.array('images', 10),
  uploadController.uploadImages,
);

router.post(
  '/restaurants/:identifier/guest-photos',
  authenticate,
  authorize(ROLES.CUSTOMER),
  restaurantValidation.guestPhoto,
  validate,
  restaurantController.submitGuestPhoto,
);

router.get(
  '/favorites',
  authenticate,
  authorize(ROLES.CUSTOMER),
  paginationRules,
  validate,
  favoriteController.list,
);
router.post(
  '/favorites/:restaurantId',
  authenticate,
  authorize(ROLES.CUSTOMER),
  uuidParam('restaurantId'),
  validate,
  favoriteController.add,
);
router.delete(
  '/favorites/:restaurantId',
  authenticate,
  authorize(ROLES.CUSTOMER),
  uuidParam('restaurantId'),
  validate,
  favoriteController.remove,
);

module.exports = router;
