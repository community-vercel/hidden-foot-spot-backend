'use strict';

const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');
const { getMessaging } = require('firebase-admin/messaging');
const deviceTokenModel = require('../models/deviceTokenModel');

let initialized = false;
let initAttempted = false;
let notConfiguredWarned = false;

const warnNotConfigured = (message) => {
  if (notConfiguredWarned) return;
  notConfiguredWarned = true;
  // eslint-disable-next-line no-console
  console.warn(message);
};

const init = () => {
  if (initAttempted) return initialized;
  initAttempted = true;

  if (admin.apps && admin.apps.length > 0) {
    initialized = true;
    return initialized;
  }

  try {
    const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    const filePath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;

    if (json) {
      admin.initializeApp({ credential: admin.cert(JSON.parse(json)) });
      initialized = true;
    } else if (filePath) {
      const resolved = path.isAbsolute(filePath)
        ? filePath
        : path.resolve(process.cwd(), filePath);
      const serviceAccount = JSON.parse(fs.readFileSync(resolved, 'utf8'));
      admin.initializeApp({ credential: admin.cert(serviceAccount) });
      initialized = true;
    } else {
      warnNotConfigured(
        'Firebase push notifications are not configured: set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON',
      );
    }
  } catch (error) {
    warnNotConfigured('Firebase push notifications are not configured: ' + error.message);
    initialized = false;
  }
  return initialized;
};

const isConfigured = () => init();

const sendTokens = async (tokens, payload) => {
  if (!isConfigured()) return;
  if (!tokens || tokens.length === 0) return;

  const message = {
    tokens,
    notification: {
      title: payload.title,
      body: payload.body,
    },
    data: payload.data || {},
  };
  try {
    const response = await getMessaging().sendEachForMulticast(message);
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
  try {
    let rows = [];
    try {
      rows = await deviceTokenModel.listForUser(userId);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('Push token lookup failed:', error.message);
      return;
    }
    await sendTokens(rows.map((row) => row.token), payload);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('Push send failed:', error.message);
  }
};

const sendToRole = async (role, payload) => {
  try {
    let tokens = [];
    try {
      tokens = await deviceTokenModel.listTokensByRole(role);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('Push token lookup failed:', error.message);
      return;
    }
    await sendTokens(tokens, payload);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('Push send failed:', error.message);
  }
};

const sendToUsers = async (userIds, payload) => {
  try {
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
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn('Push send failed:', error.message);
  }
};

module.exports = { isConfigured, sendToUser, sendToUsers, sendToRole };