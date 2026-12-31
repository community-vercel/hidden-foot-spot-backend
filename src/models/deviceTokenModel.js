'use strict';

const { query } = require('../config/database');

const upsert = async (userId, token, platform = 'mobile') => {
  await query(
    `INSERT INTO device_tokens (user_id, token, platform, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (token) DO UPDATE
       SET user_id = EXCLUDED.user_id,
           platform = EXCLUDED.platform,
           updated_at = NOW()`,
    [userId, token, platform],
  );
  return true;
};

const remove = async (token) => {
  const { rowCount } = await query('DELETE FROM device_tokens WHERE token = $1', [token]);
  return rowCount > 0;
};

const removeMany = async (tokens) => {
  if (!tokens || tokens.length === 0) return;
  await query('DELETE FROM device_tokens WHERE token = ANY($1::text[])', [tokens]);
};

const listForUser = async (userId) => {
  const { rows } = await query(
    'SELECT token, platform FROM device_tokens WHERE user_id = $1',
    [userId],
  );
  return rows;
};

const listTokensByRole = async (role) => {
  const { rows } = await query(
    `SELECT dt.token
     FROM device_tokens dt
     JOIN users u ON u.id = dt.user_id
     WHERE u.role = $1`,
    [role],
  );
  return rows.map((row) => row.token);
};

// Tokens for one role, or all tokens when role is null (broadcast to all).
const listTokens = async (role = null) => {
  const values = [];
  let where = '';
  if (role) {
    values.push(role);
    where = 'WHERE u.role = $1';
  }
  const { rows } = await query(
    `SELECT dt.token
     FROM device_tokens dt
     JOIN users u ON u.id = dt.user_id
     ${where}`,
    values,
  );
  return rows.map((row) => row.token);
};

const listForUsers = async (userIds) => {
  if (!userIds || userIds.length === 0) return [];
  const { rows } = await query(
    'SELECT user_id, token, platform FROM device_tokens WHERE user_id = ANY($1::uuid[])',
    [userIds],
  );
  return rows;
};

module.exports = { upsert, remove, removeMany, listForUser, listForUsers, listTokens, listTokensByRole };