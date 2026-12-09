'use strict';

const crypto = require('crypto');
const env = require('../config/env');
const translationModel = require('../models/translationModel');
const contentModel = require('../models/contentModel');
const ApiError = require('../utils/ApiError');
const { TRANSLATABLE_FIELDS } = require('../config/constants');

const SOURCE_FIELDS = TRANSLATABLE_FIELDS;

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

module.exports = {
  isConfigured,
  translateText,
  translateEntity,
  getEntityFields,
  resolveTargetLocales,
  getActiveLocaleCodes,
  hashText,
};
