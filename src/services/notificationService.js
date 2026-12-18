'use strict';

const admin = require('firebase-admin');
const deviceTokenModel = require('../models/deviceTokenModel');

let initialized = false;
let initAttempted = false;

const init = () => {
  if (initAttempted) return initialized;
  initAttempted = true;
  try {
    const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    const filePath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    if (json) {
      admin.initializeApp({ credential: admin.cert(JSON.parse(json)) });
      initialized = true;
    } else if (filePath) {
      // eslint-disable-next-line global-require, import/no-dynamic-require
      const serviceAccount = require(filePath);
      admin.initializeApp({ credential: admin.cert(serviceAccount) });
      initialized = true;
    } else {
      // eslint-disable-next-line no-console
      console.warn('Firebase push notifications are not configured: set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON');
    }
  } catch (error) {
    // Keep the API working when Firebase is not configured.
    // eslint-disable-next-line no-console
    console.warn('Firebase push notifications are not configured:', error.message);
    initialized = false;
  }
  return initialized;
};

const isConfigured = () => init();

const sendTokens = async (tokens, payload) => {
  if (!isConfigured()) {
    // eslint-disable-next-line no-console
    console.warn('Push send skipped: Firebase not configured');
    return;
  }
  if (!tokens || tokens.length === 0) {
    // eslint-disable-next-line no-console
    console.warn('Push send skipped: no device tokens');
    return;
  }
  const message = {
    tokens,
    notification: {
      title: payload.title,
      body: payload.body,
    },
    data: payload.data || {},
  };
  try {
    const response = await admin.messaging().sendEachForMulticast(message);
    const invalid = [];
    response.responses.forEach((result, index) => {
      if (!result.success) {
        const code = result.error?.code || '';
        if (
          code.includes('registration-token-not-registered') ||
          code.includes('invalid-registration-token') ||
          code.includes('invalid-argument')
        ) {
          invalid.push(tokens[index]);
        }
      }
    });
    if (invalid.length > 0) {
      try {
        await deviceTokenModel.removeMany(invalid);
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn('Push token cleanup failed:', error.message);
      }
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('Push send failed:', error.message);
  }
};

const sendToUser = async (userId, payload) => {
  let rows = [];
  try {
    rows = await deviceTokenModel.listForUser(userId);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('Push token lookup failed:', error.message);
    return;
  }
  await sendTokens(rows.map((row) => row.token), payload);
};

const sendToRole = async (role, payload) => {
  let tokens = [];
  try {
    tokens = await deviceTokenModel.listTokensByRole(role);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('Push token lookup failed:', error.message);
    return;
  }
  await sendTokens(tokens, payload);
};

const sendToUsers = async (userIds, payload) => {
  let rows = [];
  try {
    rows = await deviceTokenModel.listForUsers(userIds);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('Push token lookup failed:', error.message);
    return;
  }
  const tokens = rows.map((row) => row.token);
  await sendTokens(tokens, payload);
};

module.exports = { isConfigured, sendToUser, sendToUsers, sendToRole };