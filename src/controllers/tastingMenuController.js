'use strict';

const tastingMenuModel = require('../models/tastingMenuModel');
const restaurantService = require('../services/restaurantService');
const asyncHandler = require('../utils/asyncHandler');
const { success, created } = require('../utils/response');
const ApiError = require('../utils/ApiError');

const mapMenuBody = (body) => ({
  name: body.name,
  description: body.description,
  priceVnd: body.priceVnd,
  welcomeDrinkIncluded: body.welcomeDrinkIncluded,
  welcomeDrinkDescription: body.welcomeDrinkDescription,
  isActive: body.isActive,
  availableDays: body.availableDays,
  availableFrom: body.availableFrom || undefined,
  availableUntil: body.availableUntil || undefined,
  minGuests: body.minGuests,
  maxGuests: body.maxGuests,
  dietaryNotes: body.dietaryNotes,
  sortOrder: body.sortOrder,
});

const assertGuestRange = (minGuests, maxGuests) => {
  if (
    minGuests !== undefined &&
    maxGuests !== undefined &&
    Number(maxGuests) < Number(minGuests)
  ) {
    throw ApiError.badRequest('maxGuests must be greater than or equal to minGuests');
  }
};

const list = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  const menus = await tastingMenuModel.listByRestaurant(restaurant.id, {
    includeInactive: req.query.includeInactive === 'true',
  });
  return success(res, menus);
});

const create = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  assertGuestRange(req.body.minGuests, req.body.maxGuests);
  const menu = await tastingMenuModel.create({
    restaurantId: restaurant.id,
    data: mapMenuBody(req.body),
    courses: Array.isArray(req.body.courses) ? req.body.courses : [],
  });
  return created(res, menu, 'Tasting menu created successfully');
});

const getOne = asyncHandler(async (req, res) => {
  const menu = await tastingMenuModel.findById(req.params.menuId);
  if (!menu) throw ApiError.notFound('Tasting menu not found');
  await restaurantService.getOwnedRestaurant(req.user.id, menu.restaurant_id);
  return success(res, menu);
});

const update = asyncHandler(async (req, res) => {
  const existing = await tastingMenuModel.findById(req.params.menuId);
  if (!existing) throw ApiError.notFound('Tasting menu not found');
  await restaurantService.getOwnedRestaurant(req.user.id, existing.restaurant_id);

  const nextMin = req.body.minGuests ?? existing.min_guests;
  const nextMax = req.body.maxGuests ?? existing.max_guests;
  assertGuestRange(nextMin, nextMax);

  const updated = await tastingMenuModel.update(
    existing.id,
    mapMenuBody(req.body),
    Array.isArray(req.body.courses) ? req.body.courses : undefined,
  );
  return success(res, updated, 'Tasting menu updated successfully');
});

const remove = asyncHandler(async (req, res) => {
  const existing = await tastingMenuModel.findById(req.params.menuId);
  if (!existing) throw ApiError.notFound('Tasting menu not found');
  await restaurantService.getOwnedRestaurant(req.user.id, existing.restaurant_id);
  await tastingMenuModel.remove(existing.id);
  return success(res, null, 'Tasting menu deleted successfully');
});

module.exports = { list, create, getOne, update, remove };
