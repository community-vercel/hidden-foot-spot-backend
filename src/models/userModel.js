'use strict';

const { query } = require('../config/database');
const { buildUpdate } = require('../utils/queryBuilder');

const PUBLIC_FIELDS = `
  id, email, full_name, phone, role, status, preferred_language,
  avatar_url, email_verified_at, last_login_at, created_at, updated_at
`;

const create = async ({
  email,
  passwordHash,
  fullName,
  phone = null,
  role = 'customer',
  preferredLanguage = 'en',
  googleId = null,
  avatarUrl = null,
  emailVerified = false,
}) => {
  const { rows } = await query(
    `INSERT INTO users
       (email, password_hash, full_name, phone, role, preferred_language,
        google_id, avatar_url, email_verified_at)
     VALUES (LOWER($1), $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING ${PUBLIC_FIELDS}`,
    [
      email,
      passwordHash,
      fullName,
      phone,
      role,
      preferredLanguage,
      googleId,
      avatarUrl,
      emailVerified ? new Date() : null,
    ],
  );
  return rows[0];
};

const findByGoogleId = async (googleId) => {
  const { rows } = await query(
    `SELECT ${PUBLIC_FIELDS} FROM users WHERE google_id = $1 LIMIT 1`,
    [googleId],
  );
  return rows[0] || null;
};

const linkGoogleAccount = async (id, { googleId, avatarUrl = null }) => {
  const { rows } = await query(
    `UPDATE users
     SET google_id = COALESCE(google_id, $2),
         avatar_url = COALESCE(avatar_url, $3),
         email_verified_at = COALESCE(email_verified_at, NOW())
     WHERE id = $1
     RETURNING ${PUBLIC_FIELDS}`,
    [id, googleId, avatarUrl],
  );
  return rows[0] || null;
};

const findByEmail = async (email, { includePassword = false } = {}) => {
  const { rows } = await query(
    `SELECT ${PUBLIC_FIELDS} ${includePassword ? ', password_hash' : ''}
     FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
    [email],
  );
  return rows[0] || null;
};

const findById = async (id) => {
  const { rows } = await query(`SELECT ${PUBLIC_FIELDS} FROM users WHERE id = $1`, [id]);
  return rows[0] || null;
};

const findByIdWithPassword = async (id) => {
  const { rows } = await query(
    `SELECT ${PUBLIC_FIELDS}, password_hash FROM users WHERE id = $1`,
    [id],
  );
  return rows[0] || null;
};

const updateProfile = async (id, data) => {
  const update = buildUpdate('users', id, data, [
    'full_name',
    'phone',
    'avatar_url',
    'preferred_language',
  ]);
  if (!update) return findById(id);
  const { rows } = await query(update.text, update.values);
  return rows[0];
};

const updatePassword = async (id, passwordHash) => {
  await query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, id]);
};

const updateLastLogin = async (id) => {
  await query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [id]);
};

const markEmailVerified = async (id) => {
  const { rows } = await query(
    `UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW())
     WHERE id = $1
     RETURNING ${PUBLIC_FIELDS}`,
    [id],
  );
  return rows[0] || null;
};

const updateStatus = async (id, status) => {
  const { rows } = await query(
    `UPDATE users SET status = $1 WHERE id = $2
     RETURNING ${PUBLIC_FIELDS}`,
    [status, id],
  );
  return rows[0] || null;
};

const updateRole = async (id, role) => {
  const { rows } = await query(
    `UPDATE users SET role = $1 WHERE id = $2 RETURNING ${PUBLIC_FIELDS}`,
    [role, id],
  );
  return rows[0] || null;
};

const remove = async (id) => {
  const { rowCount } = await query('DELETE FROM users WHERE id = $1', [id]);
  return rowCount > 0;
};

const list = async ({ role, status, search, limit, offset }) => {
  const values = [];
  const conditions = ['1 = 1'];

  if (role) {
    values.push(role);
    conditions.push(`u.role = $${values.length}`);
  }
  if (status) {
    values.push(status);
    conditions.push(`u.status = $${values.length}`);
  }
  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(u.full_name ILIKE $${values.length} OR u.email ILIKE $${values.length})`);
  }

  const where = conditions.join(' AND ');
  const countResult = await query(`SELECT COUNT(*)::int AS total FROM users u WHERE ${where}`, values);

  values.push(limit, offset);
  const { rows } = await query(
    `SELECT ${PUBLIC_FIELDS.replace(/\n/g, ' ')}
     FROM users
     WHERE id IN (
       SELECT u.id FROM users u WHERE ${where} ORDER BY u.created_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}
     )
     ORDER BY created_at DESC`,
    values,
  );

  return { users: rows, total: countResult.rows[0].total };
};

const getCuisinePreferences = async (userId) => {
  const { rows } = await query(
    `SELECT cuisine_id FROM user_cuisine_preferences WHERE user_id = $1`,
    [userId],
  );
  return rows.map((row) => row.cuisine_id);
};

/** Replace the customer's preferred cuisines inside the supplied transaction. */
const setCuisinePreferences = async (client, userId, cuisineIds = []) => {
  await client.query('DELETE FROM user_cuisine_preferences WHERE user_id = $1', [userId]);
  if (!cuisineIds.length) return;
  await client.query(
    `INSERT INTO user_cuisine_preferences (user_id, cuisine_id)
     SELECT $1, UNNEST($2::uuid[])`,
    [userId, cuisineIds],
  );
};

const countByRole = async (role) => {
  const { rows } = await query(
    'SELECT COUNT(*)::int AS total FROM users WHERE role = $1',
    [role],
  );
  return rows[0].total;
};

module.exports = {
  PUBLIC_FIELDS,
  create,
  findByEmail,
  findByGoogleId,
  linkGoogleAccount,
  findById,
  findByIdWithPassword,
  updateProfile,
  updatePassword,
  updateLastLogin,
  markEmailVerified,
  updateStatus,
  updateRole,
  remove,
  list,
  getCuisinePreferences,
  setCuisinePreferences,
  countByRole,
};
