'use strict';

const { query } = require('../config/database');
const { buildUpdate } = require('../utils/queryBuilder');

const list = async ({ includeInactive = false } = {}) => {
  const { rows } = await query(
    `SELECT * FROM cuisines
     ${includeInactive ? '' : 'WHERE is_active = TRUE'}
     ORDER BY sort_order ASC, name ASC`,
  );
  return rows;
};

const findById = async (id) => {
  const { rows } = await query('SELECT * FROM cuisines WHERE id = $1', [id]);
  return rows[0] || null;
};

const findBySlug = async (slug) => {
  const { rows } = await query('SELECT * FROM cuisines WHERE slug = $1', [slug]);
  return rows[0] || null;
};

const findByIds = async (ids = []) => {
  if (!ids.length) return [];
  const { rows } = await query(
    'SELECT * FROM cuisines WHERE id = ANY($1::uuid[])',
    [ids],
  );
  return rows;
};

const create = async ({ name, slug, description = null, iconUrl = null, sortOrder = 0 }) => {
  const { rows } = await query(
    `INSERT INTO cuisines (name, slug, description, icon_url, sort_order)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [name, slug, description, iconUrl, sortOrder],
  );
  return rows[0];
};

const update = async (id, data) => {
  const updateQuery = buildUpdate('cuisines', id, data, [
    'name',
    'slug',
    'description',
    'icon_url',
    'is_active',
    'sort_order',
  ]);
  if (!updateQuery) return findById(id);
  const { rows } = await query(updateQuery.text, updateQuery.values);
  return rows[0];
};

const remove = async (id) => {
  const { rowCount } = await query('DELETE FROM cuisines WHERE id = $1', [id]);
  return rowCount > 0;
};

const countRestaurants = async (id) => {
  const { rows } = await query(
    'SELECT COUNT(*)::int AS total FROM restaurant_cuisines WHERE cuisine_id = $1',
    [id],
  );
  return rows[0].total;
};

module.exports = { list, findById, findBySlug, findByIds, create, update, remove, countRestaurants };
