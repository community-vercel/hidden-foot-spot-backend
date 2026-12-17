'use strict';

const { query } = require('../config/database');

const upsert = async ({
  entityType,
  entityId,
  field,
  locale,
  text,
  sourceHash = null,
  provider = 'manual',
}) => {
  const { rows } = await query(
    `INSERT INTO translations (
       entity_type, entity_id, field, locale, text, source_hash, provider
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (entity_type, entity_id, field, locale)
     DO UPDATE SET text = EXCLUDED.text,
                   source_hash = EXCLUDED.source_hash,
                   provider = EXCLUDED.provider
     RETURNING *`,
    [entityType, entityId, field, locale, text, sourceHash, provider],
  );
  return rows[0];
};

const findOne = async (entityType, entityId, field, locale) => {
  const { rows } = await query(
    `SELECT * FROM translations
     WHERE entity_type = $1 AND entity_id = $2 AND field = $3 AND locale = $4`,
    [entityType, entityId, field, locale],
  );
  return rows[0] || null;
};

/**
 * Fetch all cached translations for a page of entities.
 * Returns { [entityId]: { [field]: text } }.
 */
const getMap = async (entityType, entityIds, locale) => {
  if (!entityIds.length || !locale) return {};

  const { rows } = await query(
    `SELECT entity_id, field, text FROM translations
     WHERE entity_type = $1 AND entity_id = ANY($2::uuid[]) AND locale = $3`,
    [entityType, entityIds, locale],
  );

  return rows.reduce((acc, row) => {
    if (!acc[row.entity_id]) acc[row.entity_id] = {};
    acc[row.entity_id][row.field] = row.text;
    return acc;
  }, {});
};

/**
 * Fetch cached translation rows with source hashes for a page of entities.
 * Used to find missing or stale translations that must be refreshed.
 */
const getRecords = async (entityType, entityIds, locale) => {
  if (!entityIds.length || !locale) return [];

  const { rows } = await query(
    `SELECT entity_id, field, text, source_hash FROM translations
     WHERE entity_type = $1 AND entity_id = ANY($2::uuid[]) AND locale = $3`,
    [entityType, entityIds, locale],
  );
  return rows;
};

const listForEntity = async (entityType, entityId) => {
  const { rows } = await query(
    `SELECT * FROM translations WHERE entity_type = $1 AND entity_id = $2
     ORDER BY locale, field`,
    [entityType, entityId],
  );
  return rows;
};

const list = async ({ entityType, locale, limit, offset }) => {
  const values = [];
  const conditions = ['1 = 1'];
  if (entityType) {
    values.push(entityType);
    conditions.push(`entity_type = $${values.length}`);
  }
  if (locale) {
    values.push(locale);
    conditions.push(`locale = $${values.length}`);
  }
  const where = conditions.join(' AND ');

  const countResult = await query(`SELECT COUNT(*)::int AS total FROM translations WHERE ${where}`, values);
  values.push(limit, offset);
  const { rows } = await query(
    `SELECT * FROM translations WHERE ${where}
     ORDER BY updated_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );

  return { translations: rows, total: countResult.rows[0].total };
};

const remove = async (id) => {
  const { rowCount } = await query('DELETE FROM translations WHERE id = $1', [id]);
  return rowCount > 0;
};

const removeForEntity = async (entityType, entityId) => {
  const { rowCount } = await query(
    'DELETE FROM translations WHERE entity_type = $1 AND entity_id = $2',
    [entityType, entityId],
  );
  return rowCount;
};

module.exports = { upsert, findOne, getMap, getRecords, listForEntity, list, remove, removeForEntity };
