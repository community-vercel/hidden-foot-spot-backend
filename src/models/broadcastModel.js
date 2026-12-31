'use strict';

const { query } = require('../config/database');
const { buildUpdate } = require('../utils/queryBuilder');

const SELECT_WITH_AUTHORS = `
  SELECT bc.*,
         creator.full_name AS created_by_name,
         sender.full_name AS sent_by_name
  FROM broadcast_campaigns bc
  LEFT JOIN users creator ON creator.id = bc.created_by
  LEFT JOIN users sender ON sender.id = bc.sent_by
`;

const list = async ({ status = null, limit = 50, offset = 0 } = {}) => {
  const values = [];
  const conditions = ['1 = 1'];
  if (status) {
    values.push(status);
    conditions.push(`bc.status = $${values.length}`);
  }
  const where = conditions.join(' AND ');
  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM broadcast_campaigns bc WHERE ${where}`,
    values,
  );
  values.push(limit, offset);
  const { rows } = await query(
    `${SELECT_WITH_AUTHORS}
     WHERE ${where}
     ORDER BY bc.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
  return { campaigns: rows, total: countResult.rows[0].total };
};

const findById = async (id) => {
  const { rows } = await query(`${SELECT_WITH_AUTHORS} WHERE bc.id = $1`, [id]);
  return rows[0] || null;
};

const create = async ({ title, body, imageUrl, audience, createdBy }) => {
  const { rows } = await query(
    `INSERT INTO broadcast_campaigns (title, body, image_url, audience, status, created_by)
     VALUES ($1, $2, $3, $4, 'draft', $5)
     RETURNING *`,
    [title, body, imageUrl || null, audience || 'all', createdBy || null],
  );
  return rows[0];
};

const update = async (id, data) => {
  const updateQuery = buildUpdate(
    'broadcast_campaigns',
    id,
    { ...data, updated_at: new Date() },
    ['title', 'body', 'image_url', 'audience', 'updated_at'],
  );
  if (!updateQuery) return findById(id);
  const { rows } = await query(updateQuery.text, updateQuery.values);
  return rows[0] || null;
};

const markSent = async (id, { sentCount, failedCount, sentBy }) => {
  const { rows } = await query(
    `UPDATE broadcast_campaigns
     SET status = 'sent',
         sent_count = $2,
         failed_count = $3,
         sent_at = NOW(),
         sent_by = $4,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [id, sentCount || 0, failedCount || 0, sentBy || null],
  );
  return rows[0] || null;
};

const remove = async (id) => {
  const { rowCount } = await query('DELETE FROM broadcast_campaigns WHERE id = $1', [id]);
  return rowCount > 0;
};

module.exports = { list, findById, create, update, markSent, remove };
