'use strict';

const { query } = require('../config/database');

const PUBLIC_FIELDS = `
  id, email, data, status, last_emailed_at, created_at, updated_at
`;

const create = async ({ email, tokenHash, data = {} }) => {
  const { rows } = await query(
    `INSERT INTO onboarding_submissions (email, token_hash, data)
     VALUES (LOWER($1), $2, $3::jsonb)
     RETURNING ${PUBLIC_FIELDS}`,
    [email, tokenHash, JSON.stringify(data)],
  );
  return rows[0];
};

const findByTokenHash = async (tokenHash) => {
  const { rows } = await query(
    `SELECT ${PUBLIC_FIELDS}, token_hash
     FROM onboarding_submissions
     WHERE token_hash = $1
     LIMIT 1`,
    [tokenHash],
  );
  return rows[0] || null;
};

const update = async (id, { email, data } = {}) => {
  const sets = [];
  const values = [];

  if (email !== undefined) {
    values.push(email);
    sets.push(`email = LOWER($${values.length})`);
  }
  if (data !== undefined) {
    values.push(JSON.stringify(data));
    sets.push(`data = $${values.length}::jsonb`);
  }
  if (!sets.length) return findById(id);

  values.push(id);
  const { rows } = await query(
    `UPDATE onboarding_submissions
     SET ${sets.join(', ')}
     WHERE id = $${values.length}
     RETURNING ${PUBLIC_FIELDS}`,
    values,
  );
  return rows[0] || null;
};

const findById = async (id) => {
  const { rows } = await query(
    `SELECT ${PUBLIC_FIELDS} FROM onboarding_submissions WHERE id = $1`,
    [id],
  );
  return rows[0] || null;
};

const markEmailed = async (id) => {
  await query('UPDATE onboarding_submissions SET last_emailed_at = NOW() WHERE id = $1', [id]);
};

module.exports = {
  PUBLIC_FIELDS,
  create,
  findByTokenHash,
  findById,
  update,
  markEmailed,
};
