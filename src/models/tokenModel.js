'use strict';

const crypto = require('crypto');
const { query } = require('../config/database');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const create = async ({ userId, token, expiresAt, userAgent = null, ipAddress = null }) => {
  const { rows } = await query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, user_agent, ip_address)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, expires_at`,
    [userId, hashToken(token), expiresAt, userAgent, ipAddress],
  );
  return rows[0];
};

const findActive = async (token) => {
  const { rows } = await query(
    `SELECT rt.*, u.role, u.status, u.full_name, u.email
     FROM refresh_tokens rt
     JOIN users u ON u.id = rt.user_id
     WHERE rt.token_hash = $1
       AND rt.revoked_at IS NULL
       AND rt.expires_at > NOW()
     LIMIT 1`,
    [hashToken(token)],
  );
  return rows[0] || null;
};

const revoke = async (token) => {
  await query(
    'UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL',
    [hashToken(token)],
  );
};

const revokeAllForUser = async (userId) => {
  await query(
    'UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
    [userId],
  );
};

const deleteExpired = async () => {
  const { rowCount } = await query(
    "DELETE FROM refresh_tokens WHERE expires_at < NOW() - INTERVAL '7 days'",
  );
  return rowCount;
};

module.exports = { create, findActive, revoke, revokeAllForUser, deleteExpired, hashToken };
