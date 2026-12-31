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
  googleSignIn: {
    // OAuth client IDs for Google sign-in. All keys live here so the web
    // and mobile apps only ask the backend for their public client IDs.
    webClientId: process.env.GOOGLE_CLIENT_ID_WEB || '',
    androidClientId: process.env.GOOGLE_CLIENT_ID_ANDROID || '',
    iosClientId: process.env.GOOGLE_CLIENT_ID_IOS || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  },
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
  geminiApiKey: process.env.GOOGLE_GEMINI_API_KEY || '',
  geminiModel: process.env.GOOGLE_GEMINI_MODEL || 'gemini-2.5-flash',
  youtubeDataApiKey: process.env.YOUTUBE_DATA_API_KEY || '',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  scout: {
    maxVenues: toInt(process.env.SCOUT_MAX_VENUES, 50),
    defaultReviewLanguage: process.env.SCOUT_DEFAULT_REVIEW_LANGUAGE || 'en',
  },

  uploads: {
    dir: process.env.UPLOAD_DIR || 'uploads',
    maxMb: toInt(process.env.MAX_UPLOAD_MB, 5),
  },

  onboarding: {
    // Shared access code that protects the public onboarding form. In
    // production it must be set explicitly; local development gets a default
    // so the form can be tested without extra setup.
    accessCode:
      process.env.ONBOARDING_ACCESS_CODE ||
      (process.env.NODE_ENV === 'production' ? '' : 'hfs-onboarding-dev'),
    formUrl: (process.env.ONBOARDING_FORM_URL || 'http://localhost:3000/onboarding').replace(
      /\/$/,
      '',
    ),
    sessionExpiresIn: process.env.ONBOARDING_SESSION_EXPIRES_IN || '12h',
  },

  email: {
    host: process.env.SMTP_HOST || '',
    port: toInt(process.env.SMTP_PORT, 587),
    secure: toBool(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: (() => {
      const value = (process.env.SMTP_FROM || process.env.EMAIL_FROM || '').trim();
      if (!value) return 'Hidden Food Spots <no-reply@hiddenfoodspots.com>';
      return value.includes('<') ? value : `Hidden Food Spots <${value}>`;
    })(),
    // 4 = IPv4 only, 6 = IPv6 only, 0 = let the system choose. Some servers
    // have an IPv6 address that cannot reach the internet, so connections
    // time out when the SMTP host resolves to IPv6 first.
    family: toInt(process.env.SMTP_FAMILY, 4),
    connectionTimeoutMs: toInt(process.env.SMTP_CONNECTION_TIMEOUT_MS, 15000),
    greetingTimeoutMs: toInt(process.env.SMTP_GREETING_TIMEOUT_MS, 10000),
    socketTimeoutMs: toInt(process.env.SMTP_SOCKET_TIMEOUT_MS, 20000),
    rejectUnauthorized: toBool(process.env.SMTP_TLS_REJECT_UNAUTHORIZED, true),
    debug: toBool(process.env.SMTP_DEBUG, false),
    otpExpiresMinutes: toInt(process.env.EMAIL_OTP_EXPIRES_MINUTES, 10),
    otpResendSeconds: toInt(process.env.EMAIL_OTP_RESEND_SECONDS, 60),
    otpMaxAttempts: toInt(process.env.EMAIL_OTP_MAX_ATTEMPTS, 5),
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
