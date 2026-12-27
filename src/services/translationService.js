'use strict';

const crypto = require('crypto');
const env = require('../config/env');
const translationModel = require('../models/translationModel');
const contentModel = require('../models/contentModel');
const ApiError = require('../utils/ApiError');
const { TRANSLATABLE_FIELDS } = require('../config/constants');

const SOURCE_FIELDS = TRANSLATABLE_FIELDS;

// Table that stores each translatable content type, plus the column used as a
// human-readable label in the admin UI.
const ENTITY_SOURCES = Object.freeze({
  restaurant: { table: 'restaurants', labelField: 'name' },
  cuisine: { table: 'cuisines', labelField: 'name' },
  menu_category: { table: 'menu_categories', labelField: 'name' },
  menu_item: { table: 'menu_items', labelField: 'name' },
  event: { table: 'events', labelField: 'title' },
  content_block: { table: 'content_blocks', labelField: 'title' },
});

const isConfigured = () => Boolean(env.translation.apiKey);

const hashText = (text) => crypto.createHash('sha256').update(String(text)).digest('hex');

const decodeHtmlEntities = (value = '') =>
  String(value)
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');

/**
 * Translate plain text using the Google Cloud Translation API (v2 REST).
 * The key stays server-side; mobile clients never call Google directly.
 */
const translateText = async (text, targetLocale, sourceLocale = null) => {
  if (!isConfigured()) {
    throw ApiError.serviceUnavailable(
      'Google Cloud Translation is not configured. Set GOOGLE_TRANSLATE_API_KEY on the server.',
    );
  }
  if (!text || !String(text).trim()) return '';

  const body = {
    q: String(text),
    target: targetLocale,
    format: 'text',
  };
  if (sourceLocale) body.source = sourceLocale;

  const response = await fetch(
    `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(env.translation.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message = payload?.error?.message || `Translation request failed (${response.status})`;
    throw ApiError.serviceUnavailable(`Google Cloud Translation error: ${message}`);
  }

  const translated = payload?.data?.translations?.[0]?.translatedText;
  if (!translated) throw ApiError.serviceUnavailable('Translation provider returned no text');

  return decodeHtmlEntities(translated);
};

/**
 * Translate many plain texts in one Google Cloud Translation request.
 * Falls back to single requests when the API rejects a batch.
 */
const translateTexts = async (texts, targetLocale) => {
  if (!isConfigured()) {
    throw ApiError.serviceUnavailable(
      'Google Cloud Translation is not configured. Set GOOGLE_TRANSLATE_API_KEY on the server.',
    );
  }
  const inputs = texts.map((text) => (text === null || text === undefined ? '' : String(text)));
  if (!inputs.length) return [];
  if (inputs.length === 1) return [await translateText(inputs[0], targetLocale)];

  const response = await fetch(
    `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(env.translation.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: inputs, target: targetLocale, format: 'text' }),
    },
  );

  const payload = await response.json().catch(() => null);
  const translations = payload?.data?.translations;
  if (!response.ok || !Array.isArray(translations) || translations.length !== inputs.length) {
    const message = payload?.error?.message || `Translation request failed (${response.status})`;
    throw ApiError.serviceUnavailable(`Google Cloud Translation error: ${message}`);
  }

  return translations.map((item) => decodeHtmlEntities(item.translatedText || ''));
};

let warnedNotConfigured = false;

/**
 * Make sure the requested locale has fresh cached translations for a set of
 * entities. Missing or outdated texts are translated with Google Translate
 * and stored in the `translations` table. Failures never block the response;
 * the caller falls back to the source text.
 */
const ensureEntityTranslations = async ({ entityType, entities, fields, locale }) => {
  if (!locale || locale === env.defaultLanguage) return;
  if (!SOURCE_FIELDS[entityType]) return;

  const list = (entities || []).filter((entity) => entity && entity.id);
  if (!list.length) return;

  if (!isConfigured()) {
    if (!warnedNotConfigured) {
      warnedNotConfigured = true;
      console.warn('[translation] auto-translation skipped: GOOGLE_TRANSLATE_API_KEY is not set');
    }
    return;
  }

  const allowedFields = SOURCE_FIELDS[entityType];
  const targetFields = (fields && fields.length ? fields : allowedFields).filter((field) =>
    allowedFields.includes(field),
  );
  if (!targetFields.length) return;

  const ids = [...new Set(list.map((entity) => entity.id))];
  const existingRows = await translationModel.getRecords(entityType, ids, locale);
  const existing = new Map(
    existingRows.map((row) => [`${row.entity_id}:${row.field}`, row.source_hash]),
  );

  const pending = new Map();
  for (const entity of list) {
    for (const field of targetFields) {
      const raw = entity[field];
      const text = raw === null || raw === undefined ? '' : String(raw).trim();
      if (!text) continue;
      const sourceHash = hashText(text);
      const key = `${entity.id}:${field}`;
      if (existing.get(key) === sourceHash) continue;
      pending.set(key, { entityId: entity.id, field, text, sourceHash });
    }
  }

  if (!pending.size) return;

  const tasks = [...pending.values()];
  const batches = [];
  for (let index = 0; index < tasks.length; index += 100) {
    batches.push(tasks.slice(index, index + 100));
  }

  for (const batch of batches) {
    try {
      const outputs = await translateTexts(
        batch.map((task) => task.text),
        locale,
      );
      for (let index = 0; index < batch.length; index += 1) {
        const task = batch[index];
        const output = outputs[index];
        if (!output) continue;
        await translationModel.upsert({
          entityType,
          entityId: task.entityId,
          field: task.field,
          locale,
          text: output,
          sourceHash: task.sourceHash,
          provider: 'google_cloud_translation',
        });
      }
    } catch (error) {
      console.warn(
        `[translation] auto-translate failed for ${entityType} (${locale}): ${error.message}`,
      );
    }
  }
};

const getActiveLocaleCodes = async () => {
  const languages = await contentModel.listLanguages();
  return languages.map((language) => language.code);
};

const resolveTargetLocales = async (requested, { skipDefault = true } = {}) => {
  const active = await getActiveLocaleCodes();
  const fallback = env.translation.targetLocales.length
    ? env.translation.targetLocales.filter((code) => active.includes(code))
    : active;

  const requestedList = Array.isArray(requested) && requested.length ? requested : fallback;
  const invalid = requestedList.filter((code) => !active.includes(code));
  if (invalid.length) {
    throw ApiError.badRequest(`Unsupported locale(s): ${invalid.join(', ')}`);
  }

  const locales = [...new Set(requestedList)];
  return skipDefault ? locales.filter((code) => code !== env.defaultLanguage) : locales;
};

/**
 * Translate the supplied fields of a content entity into the target locales and
 * cache the results. Existing rows with an unchanged source are skipped.
 */
const translateEntity = async ({
  entityType,
  entityId,
  fields,
  targetLocales = null,
  force = false,
}) => {
  if (!SOURCE_FIELDS[entityType]) {
    throw ApiError.badRequest(`Entity type "${entityType}" does not support translation`);
  }
  if (!isConfigured()) {
    throw ApiError.serviceUnavailable(
      'Google Cloud Translation is not configured. Set GOOGLE_TRANSLATE_API_KEY on the server.',
    );
  }

  const locales = await resolveTargetLocales(targetLocales);
  const results = [];
  const errors = [];
  let translated = 0;
  let cached = 0;

  for (const locale of locales) {
    for (const [field, rawText] of Object.entries(fields)) {
      if (!SOURCE_FIELDS[entityType].includes(field)) continue;
      const text = rawText === null || rawText === undefined ? '' : String(rawText).trim();
      if (!text) continue;

      const sourceHash = hashText(text);
      const existing = force
        ? null
        : await translationModel.findOne(entityType, entityId, field, locale);

      if (existing && existing.source_hash === sourceHash) {
        cached += 1;
        results.push(existing);
        continue;
      }

      try {
        const output = await translateText(text, locale);
        const saved = await translationModel.upsert({
          entityType,
          entityId,
          field,
          locale,
          text: output,
          sourceHash,
          provider: 'google_cloud_translation',
        });
        translated += 1;
        results.push(saved);
      } catch (error) {
        errors.push({ locale, field, message: error.message });
      }
    }
  }

  if (!results.length && errors.length) {
    throw ApiError.serviceUnavailable(
      `Translation failed: ${errors[0].message}`,
      errors,
    );
  }

  return {
    entity_type: entityType,
    entity_id: entityId,
    requested_locales: locales,
    translated,
    cached,
    failed: errors.length,
    errors,
    translations: results,
  };
};

/** Fetch the content fields that should be sent to the translation provider. */
const getEntityFields = async ({ entityType, entityId }) => {
  // Lazy imports avoid circular dependencies with feature models.
  const { query } = require('../config/database');

  if (entityType === 'restaurant') {
    const { rows } = await query('SELECT name, description FROM restaurants WHERE id = $1', [
      entityId,
    ]);
    return rows[0] || null;
  }
  if (entityType === 'cuisine') {
    const { rows } = await query('SELECT name, description FROM cuisines WHERE id = $1', [
      entityId,
    ]);
    return rows[0] || null;
  }
  if (entityType === 'menu_item') {
    const { rows } = await query(
      'SELECT name, description FROM menu_items WHERE id = $1',
      [entityId],
    );
    return rows[0] || null;
  }
  if (entityType === 'menu_category') {
    const { rows } = await query(
      'SELECT name, description FROM menu_categories WHERE id = $1',
      [entityId],
    );
    return rows[0] || null;
  }
  if (entityType === 'event') {
    const { rows } = await query('SELECT title, description FROM events WHERE id = $1', [
      entityId,
    ]);
    return rows[0] || null;
  }
  if (entityType === 'content_block') {
    const { rows } = await query('SELECT title, content FROM content_blocks WHERE id = $1', [
      entityId,
    ]);
    return rows[0] || null;
  }
  return null;
};

/** List translatable content items for the admin picker (id + readable label). */
const listEntities = async (entityType, { limit = 500 } = {}) => {
  const source = ENTITY_SOURCES[entityType];
  if (!source) throw ApiError.badRequest(`Entity type "${entityType}" is not translatable`);
  const { query } = require('../config/database');
  const { rows } = await query(
    `SELECT id, ${source.labelField} AS label FROM ${source.table}
     ORDER BY ${source.labelField} ASC NULLS LAST
     LIMIT $1`,
    [limit],
  );
  return rows.map((row) => ({ id: row.id, label: row.label || '' }));
};

/** Resolve readable labels for translation rows: Map('type:id' -> label). */
const getEntityLabels = async (items) => {
  const grouped = new Map();
  for (const item of items || []) {
    if (!item || !item.entity_id || !ENTITY_SOURCES[item.entity_type]) continue;
    if (!grouped.has(item.entity_type)) grouped.set(item.entity_type, new Set());
    grouped.get(item.entity_type).add(item.entity_id);
  }
  const labels = new Map();
  if (!grouped.size) return labels;
  const { query } = require('../config/database');
  for (const [type, idSet] of grouped) {
    const source = ENTITY_SOURCES[type];
    const { rows } = await query(
      `SELECT id, ${source.labelField} AS label FROM ${source.table} WHERE id = ANY($1::uuid[])`,
      [[...idSet]],
    );
    for (const row of rows) labels.set(`${type}:${row.id}`, row.label || null);
  }
  return labels;
};

/**
 * Translate every content item of one type (or all types) into the target
 * locales. Existing fresh translations are reused unless `force` is true.
 * No entity ID is needed; the server loads the source content itself.
 */
const translateAll = async ({ entityType = null, targetLocales = null, force = false, limit = 500 } = {}) => {
  const types = entityType && entityType !== 'all' ? [entityType] : Object.keys(SOURCE_FIELDS);
  for (const type of types) {
    if (!SOURCE_FIELDS[type] || !ENTITY_SOURCES[type]) {
      throw ApiError.badRequest(`Entity type "${type}" does not support translation`);
    }
  }
  if (!isConfigured()) {
    throw ApiError.serviceUnavailable(
      'Google Cloud Translation is not configured. Set GOOGLE_TRANSLATE_API_KEY on the server.',
    );
  }

  const locales = await resolveTargetLocales(targetLocales);
  const summary = {
    entity_types: types,
    requested_locales: locales,
    entities: 0,
    translated: 0,
    cached: 0,
    failed: 0,
    errors: [],
  };
  if (!locales.length) return summary;

  const { query } = require('../config/database');

  for (const type of types) {
    const source = ENTITY_SOURCES[type];
    const fields = SOURCE_FIELDS[type];
    const columns = [...new Set(['id', source.labelField, ...fields])];
    const { rows } = await query(
      `SELECT ${columns.join(', ')} FROM ${source.table}
       ORDER BY updated_at DESC NULLS LAST
       LIMIT $1`,
      [limit],
    );
    if (!rows.length) continue;
    summary.entities += rows.length;

    const ids = rows.map((row) => row.id);
    for (const locale of locales) {
      const existingRows = force ? [] : await translationModel.getRecords(type, ids, locale);
      const existing = new Map(
        existingRows.map((row) => [`${row.entity_id}:${row.field}`, row.source_hash]),
      );

      const tasks = [];
      for (const row of rows) {
        for (const field of fields) {
          const raw = row[field];
          const text = raw === null || raw === undefined ? '' : String(raw).trim();
          if (!text) continue;
          const sourceHash = hashText(text);
          if (!force && existing.get(`${row.id}:${field}`) === sourceHash) {
            summary.cached += 1;
            continue;
          }
          tasks.push({ entityId: row.id, field, text, sourceHash });
        }
      }

      for (let index = 0; index < tasks.length; index += 100) {
        const batch = tasks.slice(index, index + 100);
        try {
          const outputs = await translateTexts(batch.map((task) => task.text), locale);
          for (let i = 0; i < batch.length; i += 1) {
            const task = batch[i];
            const output = outputs[i];
            if (!output) continue;
            await translationModel.upsert({
              entityType: type,
              entityId: task.entityId,
              field: task.field,
              locale,
              text: output,
              sourceHash: task.sourceHash,
              provider: 'google_cloud_translation',
            });
            summary.translated += 1;
          }
        } catch (error) {
          summary.failed += batch.length;
          if (summary.errors.length < 5) {
            summary.errors.push({ entity_type: type, locale, message: error.message });
          }
        }
      }
    }
  }

  return summary;
};

module.exports = {
  isConfigured,
  translateText,
  translateTexts,
  translateEntity,
  translateAll,
  ensureEntityTranslations,
  getEntityFields,
  listEntities,
  getEntityLabels,
  resolveTargetLocales,
  getActiveLocaleCodes,
  hashText,
};
