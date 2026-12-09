'use strict';

const userModel = require('../models/userModel');
const cuisineModel = require('../models/cuisineModel');
const restaurantModel = require('../models/restaurantModel');
const { withTransaction } = require('../config/database');
const asyncHandler = require('../utils/asyncHandler');
const { success, paginated } = require('../utils/response');
const { getPagination, buildPagination } = require('../utils/pagination');
const ApiError = require('../utils/ApiError');

const getPreferences = asyncHandler(async (req, res) => {
  const cuisineIds = await userModel.getCuisinePreferences(req.user.id);
  const cuisines = await cuisineModel.findByIds(cuisineIds);
  return success(res, { cuisine_ids: cuisineIds, cuisines });
});

const setPreferences = asyncHandler(async (req, res) => {
  const cuisineIds = [...new Set(req.body.cuisineIds)];
  if (cuisineIds.length) {
    const found = await cuisineModel.findByIds(cuisineIds);
    if (found.length !== cuisineIds.length) {
      throw ApiError.badRequest('One or more cuisine IDs do not exist');
    }
  }

  await withTransaction((client) =>
    userModel.setCuisinePreferences(client, req.user.id, cuisineIds),
  );

  const cuisines = await cuisineModel.findByIds(cuisineIds);
  return success(
    res,
    { cuisine_ids: cuisineIds, cuisines },
    'Cuisine preferences updated successfully',
  );
});

const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const { users, total } = await userModel.list({
    role: req.query.role || null,
    status: req.query.status || null,
    search: req.query.search || null,
    limit,
    offset,
  });
  return paginated(res, users, buildPagination({ page, limit, total }));
});

const getUser = asyncHandler(async (req, res) => {
  const user = await userModel.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found');
  const restaurants =
    user.role === 'owner' ? await restaurantModel.findByOwnerId(user.id) : [];
  return success(res, { user, restaurants });
});

const updateUserStatus = asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) {
    throw ApiError.badRequest('You cannot change the status of your own account');
  }
  const user = await userModel.updateStatus(req.params.id, req.body.status);
  if (!user) throw ApiError.notFound('User not found');
  return success(res, { user }, 'User status updated successfully');
});

const updateUserRole = asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) {
    throw ApiError.badRequest('You cannot change your own role');
  }
  const user = await userModel.updateRole(req.params.id, req.body.role);
  if (!user) throw ApiError.notFound('User not found');
  return success(res, { user }, 'User role updated successfully');
});

const deleteUser = asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) {
    throw ApiError.badRequest('You cannot delete your own account here');
  }
  const user = await userModel.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found');

  if (user.role === 'owner') {
    const restaurants = await restaurantModel.findByOwnerId(user.id);
    if (restaurants.length) {
      throw ApiError.conflict(
        'This owner still has restaurant listings. Reassign or remove them first.',
      );
    }
  }

  await userModel.remove(req.params.id);
  return success(res, null, 'User deleted successfully');
});

module.exports = {
  getPreferences,
  setPreferences,
  listUsers,
  getUser,
  updateUserStatus,
  updateUserRole,
  deleteUser,
};
