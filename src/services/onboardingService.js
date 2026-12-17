'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const onboardingModel = require('../models/onboardingModel');
const emailService = require('./emailService');
const ApiError = require('../utils/ApiError');

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

/** Constant-time comparison that does not leak the code length. */
const safeEqual = (a, b) => {
  const left = crypto.createHash('sha256').update(String(a)).digest();
  const right = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(left, right);
};

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const buildResumeUrl = (token) => {
  const separator = env.onboarding.formUrl.includes('?') ? '&' : '?';
  return `${env.onboarding.formUrl}${separator}token=${encodeURIComponent(token)}`;
};

const serialize = (submission) => ({
  id: submission.id,
  email: submission.email,
  data: submission.data || {},
  status: submission.status,
  last_emailed_at: submission.last_emailed_at,
  created_at: submission.created_at,
  updated_at: submission.updated_at,
});

const verifyAccessCode = async (code) => {
  if (!env.onboarding.accessCode) {
    throw ApiError.serviceUnavailable(
      'Onboarding access is not configured. Ask an administrator to set ONBOARDING_ACCESS_CODE.',
    );
  }

  if (!code || !safeEqual(code, env.onboarding.accessCode)) {
    throw ApiError.unauthorized('Incorrect access code');
  }

  const accessToken = jwt.sign(
    { type: 'onboarding_access', nonce: crypto.randomUUID() },
    env.jwt.accessSecret,
    { expiresIn: env.onboarding.sessionExpiresIn },
  );

  return {
    accessToken,
    expiresIn: env.onboarding.sessionExpiresIn,
  };
};

const sendResumeEmail = async ({ to, token }) => {
  const resumeUrl = buildResumeUrl(token);
  const subject = 'Save your Hidden Food Spots onboarding form';
  const text = [
    'Hello,',
    '',
    'Your Hidden Food Spots onboarding form was saved.',
    '',
    'Open this private link to continue or edit your form:',
    resumeUrl,
    '',
    'Keep this link private. Anyone with the link can view and edit your form.',
    '',
    'Hidden Food Spots',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #1c1917;">
      <p>Hello,</p>
      <p>Your Hidden Food Spots onboarding form was saved.</p>
      <p>Open this private link to continue or edit your form:</p>
      <p><a href="${resumeUrl}" style="color: #0f766e; font-weight: bold;">${resumeUrl}</a></p>
      <p>Keep this link private. Anyone with the link can view and edit your form.</p>
      <p>Hidden Food Spots</p>
    </div>
  `.trim();

  const result = await emailService.sendEmail({ to, subject, text, html });
  return { resumeUrl, ...result };
};

const createDraft = async ({ email, data = {} }) => {
  const normalizedEmail = normalizeEmail(email);
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(token);

  const submission = await onboardingModel.create({
    email: normalizedEmail,
    tokenHash,
    data,
  });

  let emailResult = { delivered: false, preview: false, resumeUrl: buildResumeUrl(token) };
  try {
    emailResult = await sendResumeEmail({ to: normalizedEmail, token });
    if (emailResult.delivered) await onboardingModel.markEmailed(submission.id);
  } catch (error) {
    console.error('[onboarding] could not send resume email:', error.message);
  }

  return {
    ...serialize(submission),
    resumeToken: token,
    resumeUrl: emailResult.resumeUrl,
    emailSent: Boolean(emailResult.delivered),
    // Only expose in local development when SMTP is not configured.
    previewUrl: !env.isProduction && emailResult.preview ? emailResult.resumeUrl : null,
  };
};

const getDraftByToken = async (token) => {
  const submission = await onboardingModel.findByTokenHash(sha256(token));
  if (!submission) {
    throw ApiError.notFound('This link is invalid or the form no longer exists');
  }
  return serialize(submission);
};

const updateDraftByToken = async (token, { email, data } = {}) => {
  const submission = await onboardingModel.findByTokenHash(sha256(token));
  if (!submission) {
    throw ApiError.notFound('This link is invalid or the form no longer exists');
  }
  if (email === undefined && data === undefined) {
    throw ApiError.badRequest('Nothing to save');
  }

  const updated = await onboardingModel.update(submission.id, {
    email: email === undefined ? undefined : normalizeEmail(email),
    data,
  });
  return serialize(updated);
};

const resendLink = async (token) => {
  const submission = await onboardingModel.findByTokenHash(sha256(token));
  if (!submission) {
    throw ApiError.notFound('This link is invalid or the form no longer exists');
  }

  const result = await sendResumeEmail({ to: submission.email, token });
  if (result.delivered) await onboardingModel.markEmailed(submission.id);

  if (!result.delivered && !result.preview) {
    throw ApiError.serviceUnavailable('Could not send the email. Please try again later.');
  }

  return {
    emailSent: Boolean(result.delivered),
    previewUrl: !env.isProduction && result.preview ? result.resumeUrl : null,
  };
};

module.exports = {
  verifyAccessCode,
  createDraft,
  getDraftByToken,
  updateDraftByToken,
  resendLink,
  buildResumeUrl,
};
