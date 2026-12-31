"use strict";

const fs = require("fs");
const path = require("path");
const { getApps, initializeApp, cert } = require("firebase-admin/app");
const { getMessaging } = require("firebase-admin/messaging");
const deviceTokenModel = require("../models/deviceTokenModel");

let initialized = false;
let initAttempted = false;
let notConfiguredWarned = false;

const warnNotConfigured = (message) => {
  if (notConfiguredWarned) return;
  notConfiguredWarned = true;
  // eslint-disable-next-line no-console
  console.warn(message);
};

const readServiceAccount = () => {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (json) return JSON.parse(json);

  const filePath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (filePath) {
    const resolved = path.isAbsolute(filePath)
      ? filePath
      : path.resolve(process.cwd(), filePath);
    return JSON.parse(fs.readFileSync(resolved, "utf8"));
  }
  return null;
};

const init = () => {
  if (initAttempted) return initialized;
  initAttempted = true;

  if (getApps().length > 0) {
    initialized = true;
    return initialized;
  }

  try {
    const credentials = readServiceAccount();
    if (!credentials) {
      warnNotConfigured(
        "Firebase push notifications are not configured: set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON",
      );
      return false;
    }

    const privateKey = credentials.private_key || credentials.privateKey;
    const clientEmail = credentials.client_email || credentials.clientEmail;
    const projectId = credentials.project_id || credentials.projectId;
    if (!privateKey || !clientEmail) {
      throw new Error(
        "FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON must contain client_email and private_key",
      );
    }

    // cert() returns the credential type Firebase expects and requests the
    // right OAuth2 scopes. A bare google-auth-library JWT client returns
    // { token, res } instead of { access_token, expires_in }, and every send
    // fails with app/invalid-credential. firebase-admin v14 has no
    // admin.credential; use the modular firebase-admin/app exports.
    initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      ...(projectId ? { projectId } : {}),
    });
    initialized = true;
    return true;
  } catch (error) {
    warnNotConfigured(
      "Firebase push notifications are not configured: " + error.message,
    );
    initialized = false;
  }
  return initialized;
};

const isConfigured = () => init();

const sendTokens = async (tokens, payload) => {
  if (!isConfigured()) {
    return { configured: false, total: 0, sent: 0, failed: 0 };
  }
  if (!tokens || tokens.length === 0) {
    // eslint-disable-next-line no-console
    console.warn("Push skipped: no device tokens found");
    return { configured: true, total: 0, sent: 0, failed: 0 };
  }

  const message = {
    tokens,
    notification: {
      title: payload.title,
      body: payload.body,
      ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
    },
    data: payload.data || {},
    // High priority and the app's own high-importance channel make the
    // notification pop up at the top of the screen, like WhatsApp, also when
    // the app is minimized or closed.
    android: {
      priority: "high",
      notification: {
        channelId: "hfs_alerts",
        sound: "default",
        defaultSound: true,
      },
    },
    apns: {
      headers: { "apns-priority": "10" },
      payload: { aps: { sound: "default" } },
    },
  };
  try {
    const response = await getMessaging().sendEachForMulticast(message);
    const invalid = [];
    response.responses.forEach((result, index) => {
      if (!result.success) {
        const code = result.error?.code || "";
        // eslint-disable-next-line no-console
        console.warn("Push send failed for one token:", code, result.error?.message || "");
        if (
          code.includes("registration-token-not-registered") ||
          code.includes("invalid-registration-token") ||
          code.includes("invalid-argument")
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
        console.warn("Push token cleanup failed:", error.message);
      }
    }
    return {
      configured: true,
      total: tokens.length,
      sent: response.successCount || 0,
      failed: response.failureCount || 0,
    };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn("Push send failed:", error.message);
    return { configured: true, total: tokens.length, sent: 0, failed: tokens.length };
  }
};

const sendToUser = async (userId, payload) => {
  try {
    let rows = [];
    try {
      rows = await deviceTokenModel.listForUser(userId);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn("Push token lookup failed:", error.message);
      return { configured: isConfigured(), total: 0, sent: 0, failed: 0 };
    }
    return sendTokens(
      rows.map((row) => row.token),
      payload,
    );
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn("Push send failed:", error.message);
    return { configured: isConfigured(), total: 0, sent: 0, failed: 0 };
  }
};

const sendToRole = async (role, payload) => {
  try {
    let tokens = [];
    try {
      tokens = await deviceTokenModel.listTokensByRole(role);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn("Push token lookup failed:", error.message);
      return;
    }
    await sendTokens(tokens, payload);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn("Push send failed:", error.message);
  }
};

const sendToUsers = async (userIds, payload) => {
  try {
    let rows = [];
    try {
      rows = await deviceTokenModel.listForUsers(userIds);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn("Push token lookup failed:", error.message);
      return;
    }
    const tokens = rows.map((row) => row.token);
    await sendTokens(tokens, payload);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn("Push send failed:", error.message);
  }
};

// Sends to every registered device for one role, or to all users when role is
// null. Used by admin broadcast campaigns. Returns the send result so the
// caller can show how many devices received the message.
const sendToAudience = async (role, payload) => {
  try {
    let tokens = [];
    try {
      tokens = await deviceTokenModel.listTokens(role || null);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn("Push token lookup failed:", error.message);
      return { configured: isConfigured(), total: 0, sent: 0, failed: 0 };
    }
    return sendTokens(tokens, payload);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn("Push send failed:", error.message);
    return { configured: isConfigured(), total: 0, sent: 0, failed: 0 };
  }
};

module.exports = { isConfigured, sendToUser, sendToUsers, sendToRole, sendToAudience };
