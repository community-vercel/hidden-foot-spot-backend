'use strict';

const { query } = require('../config/database');

const DEFAULT_PURPOSE = 'email_verification';

/** Invalidate old codes for this purpose and store a new one for the user. */
const create = async ({
  userId,
  codeHash,
  expiresAt,
  purpose = DEFAULT_PURPOSE,
}) => {
  await query(
    `UPDATE email_verification_codes
     SET consumed_at = NOW()
     WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL`,
    [userId, purpose],
  );
  const { rows } = await query(
    `INSERT INTO email_verification_codes (user_id, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, purpose, code_hash, expires_at, attempts, consumed_at, created_at`,
    [userId, purpose, codeHash, expiresAt],
  );
  return rows[0];
};

/** Latest code for this purpose that has not been used or consumed yet. */
const findLatestActive = async (userId, purpose = DEFAULT_PURPOSE) => {
  const { rows } = await query(
    `SELECT id, user_id, purpose, code_hash, expires_at, attempts, consumed_at, created_at
     FROM email_verification_codes
     WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId, purpose],
  );
  return rows[0] || null;
};

/** When the most recent code for this purpose (used or not) was created. */
const latestCreatedAt = async (userId, purpose = DEFAULT_PURPOSE) => {
  const { rows } = await query(
    `SELECT created_at FROM email_verification_codes
     WHERE user_id = $1 AND purpose = $2
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId, purpose],
  );
  return rows[0]?.created_at || null;
};

const incrementAttempts = async (id) => {
  const { rows } = await query(
    `UPDATE email_verification_codes
     SET attempts = attempts + 1
     WHERE id = $1
     RETURNING attempts`,
    [id],
  );
  return rows[0]?.attempts ?? 0;
};

const consume = async (id) => {
  await query(
    `UPDATE email_verification_codes
     SET consumed_at = NOW()
     WHERE id = $1 AND consumed_at IS NULL`,
    [id],
  );
};

module.exports = {
  create,
  findLatestActive,
  latestCreatedAt,
  incrementAttempts,
  consume,
};
