'use strict';

const express = require('express');
const onboardingController = require('../controllers/onboardingController');
const uploadController = require('../controllers/uploadController');
const onboardingValidation = require('../validations/onboardingValidation');
const validate = require('../middlewares/validate');
const { requireOnboardingAccess } = require('../middlewares/onboardingAuth');
const { onboardingCodeLimiter, onboardingLimiter } = require('../middlewares/rateLimiters');
const { upload } = require('../middlewares/upload');

const router = express.Router();

router.post(
  '/verify-code',
  onboardingCodeLimiter,
  onboardingValidation.verifyCode,
  validate,
  onboardingController.verifyCode,
);

router.post(
  '/drafts',
  onboardingLimiter,
  requireOnboardingAccess,
  onboardingValidation.createDraft,
  validate,
  onboardingController.createDraft,
);

router.post(
  '/uploads',
  onboardingLimiter,
  requireOnboardingAccess,
  upload.array('images', 10),
  uploadController.uploadImages,
);

router.post(
  '/drafts/:token/uploads',
  onboardingLimiter,
  onboardingValidation.tokenParam,
  validate,
  upload.array('images', 10),
  onboardingController.uploadDraftImage,
);

router.get(
  '/drafts/:token',
  onboardingLimiter,
  onboardingValidation.tokenParam,
  validate,
  onboardingController.getDraft,
);

router.patch(
  '/drafts/:token',
  onboardingLimiter,
  onboardingValidation.updateDraft,
  validate,
  onboardingController.updateDraft,
);

router.post(
  '/drafts/:token/send-link',
  onboardingCodeLimiter,
  onboardingValidation.tokenParam,
  validate,
  onboardingController.resendLink,
);

module.exports = router;
