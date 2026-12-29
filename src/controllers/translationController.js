'use strict';

const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const contentModel = require('../models/contentModel');
const translationModel = require('../models/translationModel');
const menuModel = require('../models/menuModel');
const eventModel = require('../models/eventModel');
const restaurantService = require('../services/restaurantService');
const translationService = require('../services/translationService');
const locationLanguageService = require('../services/locationLanguageService');
const asyncHandler = require('../utils/asyncHandler');
const { success, created } = require('../utils/response');
const { getPagination, buildPagination } = require('../utils/pagination');
const ApiError = require('../utils/ApiError');
const { TRANSLATABLE_FIELDS } = require('../config/constants');

const LOCALES_DIR = path.join(__dirname, '..', 'locales');
const localeCache = new Map();

// Reload a locale file whenever its mtime changes, so keys added to
// src/locales/*.json are served immediately without restarting the server.
const readLocaleFile = (locale) => {
  const file = path.join(LOCALES_DIR, `${locale}.json`);
  if (!fs.existsSync(file)) return null;
  const { mtimeMs } = fs.statSync(file);
  const hit = localeCache.get(locale);
  if (hit && hit.mtimeMs === mtimeMs) return hit.messages;
  const messages = JSON.parse(fs.readFileSync(file, 'utf8'));
  localeCache.set(locale, { mtimeMs, messages });
  return messages;
};

const getLanguages = asyncHandler(async (req, res) => {
  const languages = await contentModel.listLanguages();
  return success(res, languages);
});

const detectLanguage = asyncHandler(async (req, res) => {
  const lat = Number.parseFloat(req.query.lat);
  const lng = Number.parseFloat(req.query.lng);
  const country = String(req.query.country || '').trim().toUpperCase();
  const validCoords =
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180;
  const validCountry = /^[A-Z]{2}$/.test(country);
  if (!validCoords && !validCountry) {
    throw ApiError.badRequest('Provide lat and lng, or a 2-letter country code');
  }
  const result = await locationLanguageService.detect({
    lat: validCoords ? lat : undefined,
    lng: validCoords ? lng : undefined,
    country: validCountry ? country : undefined,
  });
  res.set('Cache-Control', 'no-store');
  return success(res, result);
});

const getUiMessages = asyncHandler(async (req, res) => {
  const locale = (req.params.locale || env.defaultLanguage).toLowerCase();
  const language = await contentModel.findLanguage(locale);
  if (!language) throw ApiError.notFound(`Locale "${locale}" is not supported`);

  const fallback = readLocaleFile(env.defaultLanguage) || {};
  const messages = readLocaleFile(locale) || {};
  res.set('Cache-Control', 'no-store');
  return success(res, {
    locale,
    direction: ['ar', 'he', 'fa', 'ur'].includes(locale) ? 'rtl' : 'ltr',
    messages: { ...fallback, ...messages },
  });
});

const assertOwnerEntity = async (userId, entityType, entityId) => {
  if (entityType === 'restaurant') {
    return restaurantService.getOwnedRestaurant(userId, entityId);
  }
  if (entityType === 'menu_category') {
    const category = await menuModel.findCategory(entityId);
    if (!category) throw ApiError.notFound('Menu category not found');
    await restaurantService.getOwnedRestaurant(userId, category.restaurant_id);
    return category;
  }
  if (entityType === 'menu_item') {
    const item = await menuModel.findItem(entityId);
    if (!item) throw ApiError.notFound('Menu item not found');
    await restaurantService.getOwnedRestaurant(userId, item.restaurant_id);
    return item;
  }
  if (entityType === 'event') {
    const event = await eventModel.findById(entityId);
    if (!event) throw ApiError.notFound('Event not found');
    await restaurantService.getOwnedRestaurant(userId, event.restaurant_id);
    return event;
  }
  throw ApiError.forbidden('You cannot translate this content type');
};

const translateOwnedEntity = asyncHandler(async (req, res) => {
  const { entityType, entityId, locales, force } = req.body;
  await assertOwnerEntity(req.user.id, entityType, entityId);

  const fields = await translationService.getEntityFields({ entityType, entityId });
  if (!fields) throw ApiError.notFound('Content not found');

  const result = await translationService.translateEntity({
    entityType,
    entityId,
    fields,
    targetLocales: locales,
    force,
  });

  return success(res, result, 'Translation completed');
});

const getOwnedTranslations = asyncHandler(async (req, res) => {
  await assertOwnerEntity(req.user.id, req.params.entityType, req.params.entityId);
  const translations = await translationModel.listForEntity(
    req.params.entityType,
    req.params.entityId,
  );
  return success(res, translations);
});

const adminTranslate = asyncHandler(async (req, res) => {
  const { entityType, entityId, locales, force } = req.body;
  const fields = await translationService.getEntityFields({ entityType, entityId });
  if (!fields) throw ApiError.notFound('Content not found');

  const result = await translationService.translateEntity({
    entityType,
    entityId,
    fields,
    targetLocales: locales,
    force,
  });

  return success(res, result, 'Translation completed');
});

const listTranslatableEntities = asyncHandler(async (req, res) => {
  const entities = await translationService.listEntities(req.params.entityType);
  return success(res, entities);
});

const adminTranslateAll = asyncHandler(async (req, res) => {
  const { entityType, locales, force } = req.body;
  const result = await translationService.translateAll({
    entityType: entityType && entityType !== 'all' ? entityType : null,
    targetLocales: locales,
    force,
  });
  return success(res, result, 'Translation completed');
});

const setManualTranslation = asyncHandler(async (req, res) => {
  const { entityType, entityId, field, locale, text } = req.body;

  const allowedFields = TRANSLATABLE_FIELDS[entityType] || [];
  if (!allowedFields.includes(field)) {
    throw ApiError.badRequest(`Field "${field}" cannot be translated for ${entityType}`);
  }

  const language = await contentModel.findLanguage(locale);
  if (!language) throw ApiError.badRequest(`Locale "${locale}" is not supported`);

  const fields = await translationService.getEntityFields({ entityType, entityId });
  if (!fields) throw ApiError.notFound('Content not found');

  const translation = await translationModel.upsert({
    entityType,
    entityId,
    field,
    locale,
    text,
    sourceHash: translationService.hashText(fields[field] || ''),
    provider: 'manual',
  });

  return created(res, translation, 'Translation saved');
});

const listTranslations = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const { translations, total } = await translationModel.list({
    entityType: req.query.entityType || null,
    locale: req.query.locale || null,
    limit,
    offset,
  });
  const labels = await translationService.getEntityLabels(translations);
  const rows = translations.map((row) => ({
    ...row,
    entity_label: labels.get(`${row.entity_type}:${row.entity_id}`) || null,
  }));
  return success(res, rows, 'OK', 200, {
    pagination: buildPagination({ page, limit, total }),
  });
});

const getEntityTranslations = asyncHandler(async (req, res) => {
  const translations = await translationModel.listForEntity(
    req.params.entityType,
    req.params.entityId,
  );
  return success(res, translations);
});

const deleteTranslation = asyncHandler(async (req, res) => {
  const deleted = await translationModel.remove(req.params.id);
  if (!deleted) throw ApiError.notFound('Translation not found');
  return success(res, null, 'Translation deleted');
});

const getTranslationStatus = asyncHandler(async (req, res) => {
  return success(res, {
    provider: 'google_cloud_translation',
    configured: translationService.isConfigured(),
    default_language: env.defaultLanguage,
    target_locales: translationService.isConfigured()
      ? await translationService.getActiveLocaleCodes()
      : [],
  });
});

module.exports = {
  getLanguages,
  detectLanguage,
  getUiMessages,
  translateOwnedEntity,
  getOwnedTranslations,
  adminTranslate,
  adminTranslateAll,
  listTranslatableEntities,
  setManualTranslation,
  listTranslations,
  getEntityTranslations,
  deleteTranslation,
  getTranslationStatus,
};
