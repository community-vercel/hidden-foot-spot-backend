'use strict';

const onboardingService = require('../services/onboardingService');
const uploadController = require('./uploadController');
const asyncHandler = require('../utils/asyncHandler');
const { success, created } = require('../utils/response');

const verifyCode = asyncHandler(async (req, res) => {
  const result = await onboardingService.verifyAccessCode(req.body.code);
  return success(res, result, 'Access granted');
});

const createDraft = asyncHandler(async (req, res) => {
  const result = await onboardingService.createDraft({
    email: req.body.email,
    data: req.body.data,
  });
  const message = result.emailSent
    ? 'Saved. Check your email for a private link to reopen this form.'
    : result.previewUrl
      ? 'Saved. We could not send the email right now. Use the link shown to keep working, or try again later.'
      : 'Saved, but we could not send the email right now. Use the link in this browser tab or contact support.';
  return created(res, result, message);
});

const getDraft = asyncHandler(async (req, res) => {
  const draft = await onboardingService.getDraftByToken(req.params.token);
  return success(res, draft);
});

const updateDraft = asyncHandler(async (req, res) => {
  const draft = await onboardingService.updateDraftByToken(req.params.token, {
    email: req.body.email,
    data: req.body.data,
  });
  return success(res, draft, 'Changes saved');
});

const resendLink = asyncHandler(async (req, res) => {
  const result = await onboardingService.resendLink(req.params.token);
  const message = result.emailSent
    ? 'A new link was sent to your email address.'
    : 'We could not send the email right now.';
  return success(res, result, message);
});

const uploadDraftImage = asyncHandler(async (req, res) => {
  await onboardingService.getDraftByToken(req.params.token);
  const files = uploadController.buildUploadedFiles(req);
  return created(res, { files }, 'Images uploaded successfully');
});

module.exports = { verifyCode, createDraft, getDraft, updateDraft, resendLink, uploadDraftImage };
