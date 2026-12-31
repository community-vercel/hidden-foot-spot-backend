'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const env = require('../config/env');
const userModel = require('../models/userModel');
const tokenModel = require('../models/tokenModel');
const verificationCodeModel = require('../models/emailVerificationCodeModel');
const emailService = require('./emailService');
const ApiError = require('../utils/ApiError');

const OTP_LENGTH = 6;
const PURPOSE_VERIFY = 'email_verification';
const PURPOSE_RESET = 'password_reset';

const OTP_MESSAGES = {
  [PURPOSE_VERIFY]: {
    invalidOrExpired: 'This code is invalid or has expired. Request a new code.',
    expired: 'This code has expired. Request a new code.',
    tooMany: 'Too many incorrect attempts. Request a new code.',
    incorrect: 'Incorrect code. Check the code and try again.',
  },
  [PURPOSE_RESET]: {
    invalidOrExpired: 'This reset code is invalid or has expired. Request a new code.',
    expired: 'This reset code has expired. Request a new code.',
    tooMany: 'Too many incorrect attempts. Request a new code.',
    incorrect: 'Incorrect code. Check the code and try again.',
  },
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const generateCode = () =>
  crypto.randomInt(0, 10 ** OTP_LENGTH).toString().padStart(OTP_LENGTH, '0');

const buildAccessToken = (user) =>
  jwt.sign(
    {
      sub: user.id,
      role: user.role,
      type: 'access',
    },
    env.jwt.accessSecret,
    { expiresIn: env.jwt.accessExpiresIn },
  );

const issueTokens = async (user, { userAgent = null, ipAddress = null } = {}) => {
  const accessToken = buildAccessToken(user);
  const refreshToken = jwt.sign(
    { sub: user.id, role: user.role, type: 'refresh', nonce: crypto.randomUUID() },
    env.jwt.refreshSecret,
    { expiresIn: env.jwt.refreshExpiresIn },
  );

  const decoded = jwt.decode(refreshToken);

  await tokenModel.create({
    userId: user.id,
    token: refreshToken,
    expiresAt: new Date(decoded.exp * 1000),
    userAgent,
    ipAddress,
  });

  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    accessTokenExpiresIn: env.jwt.accessExpiresIn,
    refreshTokenExpiresAt: new Date(decoded.exp * 1000).toISOString(),
  };
};

const sanitizeUser = (user) => {
  if (!user) return null;
  const { password_hash: _hash, ...safe } = user;
  return safe;
};

/**
 * Create a fresh 6-digit code for the user, store its hash and email it.
 * In local development without SMTP the email is written to the server log
 * and the code is also returned so the flow can be tested.
 */
const sendCodeEmail = async (user, purpose) => {
  const minutes = env.email.otpExpiresMinutes;
  const code = generateCode();
  const codeHash = await bcrypt.hash(code, env.bcryptSaltRounds);
  const expiresAt = new Date(Date.now() + minutes * 60 * 1000);

  await verificationCodeModel.create({ userId: user.id, codeHash, expiresAt, purpose });

  const copy =
    purpose === PURPOSE_RESET
      ? {
          subject: 'Reset your Hidden Food Spots password',
          heading: 'Reset your password',
          intro: 'Enter this 6-digit code in Hidden Food Spots to reset your password:',
          action: 'reset your password',
          ignore: 'If you did not ask to reset your password, ignore this email. Your password will not change.',
          failed: 'Could not send the password reset email. Please request a new code.',
          flag: 'requiresReset',
        }
      : {
          subject: 'Your Hidden Food Spots verification code',
          heading: 'Verify your email',
          intro: 'Enter this 6-digit code in Hidden Food Spots to verify your email and sign in:',
          action: 'verify your email and sign in',
          ignore: 'If you did not create an account, ignore this email.',
          failed: 'Could not send the verification email. Please request a new code.',
          flag: 'requiresVerification',
        };

  const text = [
    `Hi ${user.full_name || 'there'},`,
    '',
    `Your Hidden Food Spots code is: ${code}`,
    '',
    `Enter this code in the app to ${copy.action}. The code expires in ${minutes} minutes.`,
    '',
    copy.ignore,
  ].join('\n');

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #1f2937; max-width: 520px; margin: 0 auto; padding: 24px;">
      <h2 style="color: #1f2937; margin: 0 0 12px;">${copy.heading}</h2>
      <p style="line-height: 1.5;">Hi ${escapeHtml(user.full_name || 'there')},</p>
      <p style="line-height: 1.5;">${copy.intro}</p>
      <p style="font-size: 34px; font-weight: 800; letter-spacing: 10px; color: #e8664a; margin: 18px 0;">${code}</p>
      <p style="line-height: 1.5;">This code expires in ${minutes} minutes.</p>
      <p style="line-height: 1.5; color: #6b7280;">${copy.ignore}</p>
    </div>
  `;

  let result;
  try {
    result = await emailService.sendEmail({ to: user.email, subject: copy.subject, text, html });
  } catch (error) {
    console.error(`[auth] ${purpose} email failed code=${error.code || 'none'}:`, error.message);
    throw ApiError.serviceUnavailable(copy.failed);
  }

  const payload = {
    email: user.email,
    [copy.flag]: true,
    expiresInMinutes: minutes,
  };
  if (!env.isProduction && result?.preview) payload.devCode = code;
  return payload;
};

const sendVerificationCode = (user) => sendCodeEmail(user, PURPOSE_VERIFY);
const sendPasswordResetCode = (user) => sendCodeEmail(user, PURPOSE_RESET);

/** Throw while the user must wait before requesting another code for this purpose. */
const assertResendCooldown = async (userId, purpose) => {
  const latest = await verificationCodeModel.latestCreatedAt(userId, purpose);
  if (!latest) return;
  const elapsedSeconds = (Date.now() - new Date(latest).getTime()) / 1000;
  const waitSeconds = Math.ceil(env.email.otpResendSeconds - elapsedSeconds);
  if (waitSeconds > 0) {
    throw ApiError.tooMany(
      `Please wait ${waitSeconds} seconds before requesting a new code.`,
    );
  }
};

/** Check the latest active 6-digit code for this purpose and consume it on success. */
const verifyCodeOrThrow = async (userId, code, purpose) => {
  const messages = OTP_MESSAGES[purpose];
  const record = await verificationCodeModel.findLatestActive(userId, purpose);
  if (!record) throw ApiError.badRequest(messages.invalidOrExpired);
  if (new Date(record.expires_at).getTime() <= Date.now()) {
    await verificationCodeModel.consume(record.id);
    throw ApiError.badRequest(messages.expired);
  }
  if (record.attempts >= env.email.otpMaxAttempts) {
    await verificationCodeModel.consume(record.id);
    throw ApiError.badRequest(messages.tooMany);
  }

  const matches = await bcrypt.compare(code, record.code_hash);
  if (!matches) {
    const attempts = await verificationCodeModel.incrementAttempts(record.id);
    if (attempts >= env.email.otpMaxAttempts) {
      await verificationCodeModel.consume(record.id);
      throw ApiError.badRequest(messages.tooMany);
    }
    throw ApiError.badRequest(messages.incorrect);
  }

  await verificationCodeModel.consume(record.id);
};

const register = async (payload) => {
  const existing = await userModel.findByEmail(payload.email);
  if (existing) {
    if (!existing.email_verified_at) {
      throw ApiError.conflict(
        'An account with this email already exists. Sign in to verify your email',
      );
    }
    throw ApiError.conflict('An account with this email already exists');
  }

  const role = payload.role === 'owner' ? 'owner' : 'customer';
  const passwordHash = await bcrypt.hash(payload.password, env.bcryptSaltRounds);

  const user = await userModel.create({
    email: payload.email,
    passwordHash,
    fullName: payload.fullName,
    phone: payload.phone || null,
    role,
    preferredLanguage: payload.preferredLanguage || env.defaultLanguage,
  });

  // No tokens yet: the account signs in after the email code is verified.
  return sendVerificationCode(user);
};

const login = async ({ email, password }, context = {}) => {
  const user = await userModel.findByEmail(email, { includePassword: true });
  if (!user) throw ApiError.unauthorized('Invalid email or password');

  const passwordMatches = await bcrypt.compare(password, user.password_hash);
  if (!passwordMatches) throw ApiError.unauthorized('Invalid email or password');
  if (user.status !== 'active') {
    throw ApiError.forbidden('This account has been suspended. Please contact support');
  }
  if (!user.email_verified_at) {
    throw ApiError.forbidden(
      'Please verify your email first. Enter the 6-digit code we sent to your email.',
      'EMAIL_NOT_VERIFIED',
    );
  }

  await userModel.updateLastLogin(user.id);
  const tokens = await issueTokens(user, context);
  return { user: sanitizeUser(user), tokens };
};

const googleAudiences = () =>
  [
    env.googleSignIn.webClientId,
    env.googleSignIn.androidClientId,
    env.googleSignIn.iosClientId,
  ].filter(Boolean);

/** Verify a Google ID token and return its verified profile. */
const verifyGoogleIdToken = async (idToken) => {
  const audiences = googleAudiences();
  if (audiences.length === 0) {
    throw ApiError.serviceUnavailable('Google sign-in is not configured');
  }

  let profile;
  try {
    const ticket = await new OAuth2Client().verifyIdToken({
      idToken,
      audience: audiences,
    });
    profile = ticket.getPayload();
  } catch (error) {
    throw ApiError.unauthorized('Google sign-in failed. Please try again');
  }

  if (!profile || !profile.email) {
    throw ApiError.badRequest('Google account has no email address');
  }
  if (profile.email_verified === false) {
    throw ApiError.badRequest('This Google email is not verified');
  }

  const email = profile.email.toLowerCase();
  const fullName = String(profile.name || email.split('@')[0])
    .trim()
    .slice(0, 150);
  return {
    googleId: profile.sub,
    email,
    fullName,
    avatarUrl: profile.picture || null,
  };
};

/** Find an existing account for a Google profile, or link the Google ID to it. */
const findOrLinkGoogleUser = async (profile) => {
  let user = await userModel.findByGoogleId(profile.googleId);
  if (user) return user;

  const existing = await userModel.findByEmail(profile.email);
  if (!existing) return null;
  if (existing.status !== 'active') {
    throw ApiError.forbidden('This account has been suspended. Please contact support');
  }
  return userModel.linkGoogleAccount(existing.id, {
    googleId: profile.googleId,
    avatarUrl: profile.avatarUrl,
  });
};

/**
 * Sign in with a Google ID token sent by the web or mobile app.
 * The Google OAuth client IDs are read from the backend environment only.
 *
 * Existing accounts sign in directly. Unknown Google accounts are not created
 * here: the response sets `requiresSignup: true` with the Google name and
 * email, and the client finishes signup with `/auth/google/complete` (phone
 * number and role).
 */
const googleLogin = async (payload, context = {}) => {
  const profile = await verifyGoogleIdToken(payload.idToken);
  const user = await findOrLinkGoogleUser(profile);

  if (!user) {
    return {
      requiresSignup: true,
      profile: {
        fullName: profile.fullName,
        email: profile.email,
        avatarUrl: profile.avatarUrl,
      },
    };
  }

  if (user.status !== 'active') {
    throw ApiError.forbidden('This account has been suspended. Please contact support');
  }

  await userModel.updateLastLogin(user.id);
  const tokens = await issueTokens(user, context);
  return { user: sanitizeUser(user), tokens, isNewUser: false };
};

/**
 * Finish Google signup: create the account with a phone number and role chosen
 * by the user. The ID token is verified again, so the account cannot be
 * created with a different email than the Google account.
 */
const googleComplete = async (payload, context = {}) => {
  const profile = await verifyGoogleIdToken(payload.idToken);
  const phone = String(payload.phone || '').trim();
  if (phone.length < 5) {
    throw ApiError.badRequest('Enter your phone number to finish signup');
  }

  // If the account was created in the meantime (for example on another
  // device), sign in to it instead of creating a duplicate.
  let user = await findOrLinkGoogleUser(profile);
  let isNewUser = false;

  if (!user) {
    // Google accounts have no password; store a random one so the column
    // stays valid while password login stays impossible for this account.
    const passwordHash = await bcrypt.hash(crypto.randomUUID(), env.bcryptSaltRounds);
    user = await userModel.create({
      email: profile.email,
      passwordHash,
      fullName: profile.fullName,
      phone,
      role: payload.role === 'owner' ? 'owner' : 'customer',
      preferredLanguage: payload.preferredLanguage || env.defaultLanguage,
      googleId: profile.googleId,
      avatarUrl: profile.avatarUrl,
      emailVerified: true,
    });
    isNewUser = true;
  }

  if (user.status !== 'active') {
    throw ApiError.forbidden('This account has been suspended. Please contact support');
  }

  await userModel.updateLastLogin(user.id);
  const tokens = await issueTokens(user, context);
  return { user: sanitizeUser(user), tokens, isNewUser };
};

const resendVerification = async ({ email }) => {
  const user = await userModel.findByEmail(email);
  if (!user) {
    // Do not reveal whether an email is registered.
    return { email, requiresVerification: true, expiresInMinutes: env.email.otpExpiresMinutes };
  }
  if (user.email_verified_at) {
    throw ApiError.badRequest('This email is already verified. Please sign in.');
  }
  if (user.status !== 'active') {
    throw ApiError.forbidden('This account has been suspended. Please contact support');
  }

  await assertResendCooldown(user.id, PURPOSE_VERIFY);

  return sendVerificationCode(user);
};

const verifyEmail = async ({ email, code }, context = {}) => {
  const user = await userModel.findByEmail(email);
  if (!user) {
    throw ApiError.badRequest('This verification code is invalid or has expired. Request a new code.');
  }
  if (user.email_verified_at) {
    throw ApiError.badRequest('This email is already verified. Please sign in.');
  }
  if (user.status !== 'active') {
    throw ApiError.forbidden('This account has been suspended. Please contact support');
  }

  await verifyCodeOrThrow(user.id, code, PURPOSE_VERIFY);
  const verified = await userModel.markEmailVerified(user.id);
  await userModel.updateLastLogin(user.id);
  const tokens = await issueTokens(verified, context);
  return { user: sanitizeUser(verified), tokens };
};

/**
 * Send a 6-digit reset code when the email belongs to an active account.
 * Unknown or suspended emails get the same generic reply so the endpoint
 * does not reveal which emails are registered.
 */
const forgotPassword = async ({ email }) => {
  const generic = {
    email,
    requiresReset: true,
    expiresInMinutes: env.email.otpExpiresMinutes,
  };
  const user = await userModel.findByEmail(email);
  if (!user || user.status !== 'active') return generic;

  await assertResendCooldown(user.id, PURPOSE_RESET);
  return sendPasswordResetCode(user);
};

const resetPassword = async ({ email, code, newPassword }) => {
  const user = await userModel.findByEmail(email);
  if (!user) throw ApiError.badRequest(OTP_MESSAGES[PURPOSE_RESET].invalidOrExpired);
  if (user.status !== 'active') {
    throw ApiError.forbidden('This account has been suspended. Please contact support');
  }

  await verifyCodeOrThrow(user.id, code, PURPOSE_RESET);

  const passwordHash = await bcrypt.hash(newPassword, env.bcryptSaltRounds);
  await userModel.updatePassword(user.id, passwordHash);
  // Sign out every existing session after a password reset.
  await tokenModel.revokeAllForUser(user.id);
  return { email: user.email };
};

const refresh = async (refreshToken, context = {}) => {
  if (!refreshToken) throw ApiError.unauthorized('Refresh token is required');

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.jwt.refreshSecret);
  } catch (error) {
    throw ApiError.unauthorized(
      error.name === 'TokenExpiredError'
        ? 'Refresh token has expired. Please sign in again'
        : 'Invalid refresh token',
    );
  }

  if (decoded.type !== 'refresh') throw ApiError.unauthorized('Invalid refresh token type');

  const stored = await tokenModel.findActive(refreshToken);
  if (!stored) throw ApiError.unauthorized('Refresh token has been revoked or already used');
  if (stored.status !== 'active') throw ApiError.forbidden('This account is suspended');

  const user = await userModel.findById(decoded.sub);
  if (!user) throw ApiError.unauthorized('Account no longer exists');

  // Rotate: the presented token cannot be reused.
  await tokenModel.revoke(refreshToken);
  const tokens = await issueTokens(user, context);

  return { user: sanitizeUser(user), tokens };
};

const logout = async (refreshToken, userId) => {
  if (refreshToken) await tokenModel.revoke(refreshToken);
  if (userId) {
    // Signing out of the current session revokes every issued refresh token for the account.
    await tokenModel.revokeAllForUser(userId);
  }
};

const changePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await userModel.findByIdWithPassword(userId);
  if (!user) throw ApiError.notFound('Account not found');

  const matches = await bcrypt.compare(currentPassword, user.password_hash);
  if (!matches) throw ApiError.badRequest('Current password is incorrect');

  const passwordHash = await bcrypt.hash(newPassword, env.bcryptSaltRounds);
  await userModel.updatePassword(userId, passwordHash);
  await tokenModel.revokeAllForUser(userId);
};

module.exports = {
  register,
  login,
  googleLogin,
  googleComplete,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  refresh,
  logout,
  changePassword,
  issueTokens,
  sanitizeUser,
};
