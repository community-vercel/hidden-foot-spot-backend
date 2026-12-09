'use strict';

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toBool = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  return ['true', '1', 'yes', 'on'].includes(String(value).toLowerCase());
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: toInt(process.env.PORT, 5000),
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || 'http://localhost:5000').replace(/\/$/, ''),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),

  db: {
    url: process.env.DATABASE_URL || null,
    host: process.env.DB_HOST || 'localhost',
    port: toInt(process.env.DB_PORT, 5432),
    name: process.env.DB_NAME || 'hidden_food_spots',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    ssl: toBool(process.env.DB_SSL, false),
    poolMax: toInt(process.env.DB_POOL_MAX, 20),
  },

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-me',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-me',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  bcryptSaltRounds: toInt(process.env.BCRYPT_SALT_ROUNDS, 10),
  defaultLanguage: process.env.DEFAULT_LANGUAGE || 'en',
  translation: {
    apiKey: process.env.GOOGLE_TRANSLATE_API_KEY || '',
    targetLocales: (process.env.TRANSLATION_TARGET_LOCALES || '')
      .split(',')
      .map((locale) => locale.trim())
      .filter(Boolean),
  },
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',

  uploads: {
    dir: process.env.UPLOAD_DIR || 'uploads',
    maxMb: toInt(process.env.MAX_UPLOAD_MB, 5),
  },

  admin: {
    name: process.env.ADMIN_NAME || 'Platform Administrator',
    email: (process.env.ADMIN_EMAIL || 'admin@hiddenfoodspots.com').toLowerCase(),
    password: process.env.ADMIN_PASSWORD || 'Admin@12345',
  },
};

if (env.isProduction) {
  const weakSecrets = [
    'dev-access-secret-change-me',
    'dev-refresh-secret-change-me',
    'replace-with-a-long-random-access-secret',
  ];
  if (weakSecrets.includes(env.jwt.accessSecret) || weakSecrets.includes(env.jwt.refreshSecret)) {
    // Fail fast instead of running production with default signing keys.
    throw new Error('Set strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET in production.');
  }
}

module.exports = env;
