'use strict';

const favoriteModel = require('../models/favoriteModel');
const restaurantModel = require('../models/restaurantModel');
const localizationService = require('../services/localizationService');
const asyncHandler = require('../utils/asyncHandler');
const { success, paginated } = require('../utils/response');
const { getPagination, buildPagination } = require('../utils/pagination');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');

const list = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const { favorites, total } = await favoriteModel.list(req.user.id, { limit, offset });
  const localized = await localizationService.localizeRestaurants(
    favorites,
    req.query.lang || env.defaultLanguage,
  );
  return paginated(res, localized, buildPagination({ page, limit, total }));
});

const add = asyncHandler(async (req, res) => {
  const restaurant = await restaurantModel.findById(req.params.restaurantId);
  if (!restaurant || restaurant.status !== 'approved') {
    throw ApiError.notFound('Restaurant not found');
  }

  await favoriteModel.add(req.user.id, restaurant.id);
  return success(res, { restaurant_id: restaurant.id }, 'Added to favorites');
});

const remove = asyncHandler(async (req, res) => {
  await favoriteModel.remove(req.user.id, req.params.restaurantId);
  return success(res, null, 'Removed from favorites');
});

module.exports = { list, add, remove };
