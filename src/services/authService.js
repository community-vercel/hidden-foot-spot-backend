'use strict';

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const userModel = require('../models/userModel');
const tokenModel = require('../models/tokenModel');
const ApiError = require('../utils/ApiError');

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
    { sub: user.id, role: user.role, type: 'refresh', nonce: require('crypto').randomUUID() },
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

const register = async (payload, context = {}) => {
  const existing = await userModel.findByEmail(payload.email);
  if (existing) throw ApiError.conflict('An account with this email already exists');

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

  const tokens = await issueTokens(user, context);
  return { user: sanitizeUser(user), tokens };
};

const login = async ({ email, password }, context = {}) => {
  const user = await userModel.findByEmail(email, { includePassword: true });
  if (!user) throw ApiError.unauthorized('Invalid email or password');

  const passwordMatches = await bcrypt.compare(password, user.password_hash);
  if (!passwordMatches) throw ApiError.unauthorized('Invalid email or password');
  if (user.status !== 'active') {
    throw ApiError.forbidden('This account has been suspended. Please contact support');
  }

  await userModel.updateLastLogin(user.id);
  const tokens = await issueTokens(user, context);
  return { user: sanitizeUser(user), tokens };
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
  refresh,
  logout,
  changePassword,
  issueTokens,
  sanitizeUser,
};
