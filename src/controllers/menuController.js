'use strict';

const menuModel = require('../models/menuModel');
const restaurantModel = require('../models/restaurantModel');
const restaurantService = require('../services/restaurantService');
const asyncHandler = require('../utils/asyncHandler');
const { success, created } = require('../utils/response');
const ApiError = require('../utils/ApiError');

const listMenu = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(
    req.user.id,
    req.params.id,
  );
  const categories = await restaurantModel.getMenu(restaurant.id, {
    includeUnavailable: req.query.includeUnavailable === 'true',
  });
  return success(res, categories);
});

const createCategory = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(
    req.user.id,
    req.params.id,
  );
  const category = await menuModel.createCategory({
    restaurantId: restaurant.id,
    name: req.body.name,
    description: req.body.description,
    sortOrder: req.body.sortOrder,
  });
  return created(res, category, 'Menu category created successfully');
});

const updateCategory = asyncHandler(async (req, res) => {
  const category = await menuModel.findCategory(req.params.categoryId);
  if (!category) throw ApiError.notFound('Menu category not found');
  await restaurantService.getOwnedRestaurant(req.user.id, category.restaurant_id);

  const updated = await menuModel.updateCategory(category.id, {
    name: req.body.name,
    description: req.body.description,
    sort_order: req.body.sortOrder,
    is_active: req.body.isActive,
  });
  return success(res, updated, 'Menu category updated successfully');
});

const deleteCategory = asyncHandler(async (req, res) => {
  const category = await menuModel.findCategory(req.params.categoryId);
  if (!category) throw ApiError.notFound('Menu category not found');
  await restaurantService.getOwnedRestaurant(req.user.id, category.restaurant_id);

  await menuModel.deleteCategory(category.id);
  return success(res, null, 'Menu category and its dishes deleted successfully');
});

const createItem = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(
    req.user.id,
    req.params.id,
  );
  const category = await menuModel.findCategory(req.body.categoryId);
  if (!category || category.restaurant_id !== restaurant.id) {
    throw ApiError.badRequest('Category does not belong to this restaurant');
  }

  const item = await menuModel.createItem({
    restaurantId: restaurant.id,
    categoryId: category.id,
    name: req.body.name,
    description: req.body.description,
    price: req.body.price,
    currency: req.body.currency,
    imageUrl: req.body.imageUrl,
    isAvailable: req.body.isAvailable,
    isFeatured: req.body.isFeatured,
    sortOrder: req.body.sortOrder,
  });
  return created(res, item, 'Dish created successfully');
});

const updateItem = asyncHandler(async (req, res) => {
  const item = await menuModel.findItem(req.params.itemId);
  if (!item) throw ApiError.notFound('Menu item not found');
  await restaurantService.getOwnedRestaurant(req.user.id, item.restaurant_id);

  if (req.body.categoryId) {
    const category = await menuModel.findCategory(req.body.categoryId);
    if (!category || category.restaurant_id !== item.restaurant_id) {
      throw ApiError.badRequest('Category does not belong to this restaurant');
    }
  }

  const updated = await menuModel.updateItem(item.id, {
    category_id: req.body.categoryId,
    name: req.body.name,
    description: req.body.description,
    price: req.body.price,
    currency: req.body.currency,
    image_url: req.body.imageUrl,
    is_available: req.body.isAvailable,
    is_featured: req.body.isFeatured,
    sort_order: req.body.sortOrder,
  });
  return success(res, updated, 'Dish updated successfully');
});

const deleteItem = asyncHandler(async (req, res) => {
  const item = await menuModel.findItem(req.params.itemId);
  if (!item) throw ApiError.notFound('Menu item not found');
  await restaurantService.getOwnedRestaurant(req.user.id, item.restaurant_id);

  await menuModel.deleteItem(item.id);
  return success(res, null, 'Dish deleted successfully');
});

module.exports = {
  listMenu,
  createCategory,
  updateCategory,
  deleteCategory,
  createItem,
  updateItem,
  deleteItem,
};
