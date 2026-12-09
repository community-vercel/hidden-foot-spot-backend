'use strict';

const cuisineModel = require('../models/cuisineModel');
const localizationService = require('../services/localizationService');
const contentModel = require('../models/contentModel');
const asyncHandler = require('../utils/asyncHandler');
const { success, created } = require('../utils/response');
const ApiError = require('../utils/ApiError');
const { slugify } = require('../utils/slugify');
const env = require('../config/env');

const list = asyncHandler(async (req, res) => {
  const cuisineList = await cuisineModel.list({ includeInactive: false });
  const localized = await localizationService.localizeCuisines(
    cuisineList,
    req.query.lang || env.defaultLanguage,
  );
  return success(res, localized);
});

const adminList = asyncHandler(async (req, res) => {
  const cuisines = await cuisineModel.list({ includeInactive: true });
  return success(res, cuisines);
});

const create = asyncHandler(async (req, res) => {
  const slug = req.body.slug || slugify(req.body.name);
  if (!slug) throw ApiError.badRequest('Unable to derive a slug for this cuisine');
  if (await cuisineModel.findBySlug(slug)) {
    throw ApiError.conflict('A cuisine with this slug already exists');
  }

  const cuisine = await cuisineModel.create({
    name: req.body.name,
    slug,
    description: req.body.description,
    iconUrl: req.body.iconUrl,
    sortOrder: req.body.sortOrder,
  });

  return created(res, cuisine, 'Cuisine created successfully');
});

const update = asyncHandler(async (req, res) => {
  const existing = await cuisineModel.findById(req.params.id);
  if (!existing) throw ApiError.notFound('Cuisine not found');

  if (req.body.slug && req.body.slug !== existing.slug) {
    const conflict = await cuisineModel.findBySlug(req.body.slug);
    if (conflict) throw ApiError.conflict('A cuisine with this slug already exists');
  }

  const cuisine = await cuisineModel.update(req.params.id, {
    name: req.body.name,
    slug: req.body.slug,
    description: req.body.description,
    icon_url: req.body.iconUrl,
    sort_order: req.body.sortOrder,
    is_active: req.body.isActive,
  });

  return success(res, cuisine, 'Cuisine updated successfully');
});

const remove = asyncHandler(async (req, res) => {
  const cuisine = await cuisineModel.findById(req.params.id);
  if (!cuisine) throw ApiError.notFound('Cuisine not found');

  const usage = await cuisineModel.countRestaurants(cuisine.id);
  if (usage > 0) {
    throw ApiError.conflict(
      `This cuisine is linked to ${usage} restaurant(s). Deactivate it instead.`,
    );
  }

  await cuisineModel.remove(cuisine.id);
  return success(res, null, 'Cuisine deleted successfully');
});

const getAdminLanguages = asyncHandler(async (req, res) => {
  const languages = await contentModel.listLanguages({ includeInactive: true });
  return success(res, languages);
});

module.exports = { list, adminList, create, update, remove, getAdminLanguages };
