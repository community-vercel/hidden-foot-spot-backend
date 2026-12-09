'use strict';

const restaurantModel = require('../models/restaurantModel');
const menuModel = require('../models/menuModel');
const cuisineModel = require('../models/cuisineModel');
const restaurantService = require('../services/restaurantService');
const localizationService = require('../services/localizationService');
const asyncHandler = require('../utils/asyncHandler');
const { success, created } = require('../utils/response');
const ApiError = require('../utils/ApiError');
const { slugify } = require('../utils/slugify');
const { RESTAURANT_STATUS } = require('../config/constants');

const mapRestaurantFields = (body) => ({
  name: body.name,
  description: body.description,
  country_of_origin: body.countryOfOrigin,
  address_line: body.addressLine,
  city: body.city,
  state: body.state,
  country: body.country,
  postal_code: body.postalCode,
  latitude: body.latitude,
  longitude: body.longitude,
  google_maps_url: body.googleMapsUrl,
  google_place_id: body.googlePlaceId,
  phone: body.phone,
  email: body.email,
  website: body.website,
  price_range: body.priceRange,
  cover_image_url: body.coverImageUrl,
  reservation_enabled: body.reservationEnabled,
});

const findUniqueSlug = async (name) => {
  const base = slugify(name) || 'restaurant';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = `${base}-${Math.random().toString(36).slice(2, 8)}`;
    if (!(await restaurantModel.findBySlug(candidate))) return candidate;
  }
  throw ApiError.conflict('Could not generate a unique restaurant URL. Try a different name.');
};

const listOwned = asyncHandler(async (req, res) => {
  const restaurants = await restaurantModel.findByOwnerId(req.user.id);
  return success(res, restaurants);
});

const create = asyncHandler(async (req, res) => {
  const slug = await findUniqueSlug(req.body.name);

  // restaurantModel.create expects camelCase keys; mapRestaurantFields produces
  // snake_case columns for the generic UPDATE builder, so translate back here.
  const fields = mapRestaurantFields(req.body);
  const restaurant = await restaurantModel.create({
    ownerId: req.user.id,
    slug,
    status: RESTAURANT_STATUS.PENDING,
    name: fields.name,
    description: fields.description,
    countryOfOrigin: fields.country_of_origin,
    addressLine: fields.address_line,
    city: fields.city,
    state: fields.state,
    country: fields.country,
    postalCode: fields.postal_code,
    latitude: fields.latitude,
    longitude: fields.longitude,
    googleMapsUrl: fields.google_maps_url,
    googlePlaceId: fields.google_place_id,
    phone: fields.phone,
    email: fields.email,
    website: fields.website,
    priceRange: fields.price_range,
    coverImageUrl: fields.cover_image_url,
  });

  if (Array.isArray(req.body.cuisineIds)) {
    const cuisines = await cuisineModel.findByIds(req.body.cuisineIds);
    if (cuisines.length !== new Set(req.body.cuisineIds).size) {
      throw ApiError.badRequest('One or more cuisine IDs do not exist');
    }
    await restaurantModel.setCuisines(restaurant.id, req.body.cuisineIds);
  }

  const detail = await restaurantModel.getDetail(restaurant.id);
  return created(res, detail, 'Restaurant profile created. Complete it and submit for review.');
});

const getOne = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  const [detail, completion] = await Promise.all([
    restaurantModel.getDetail(restaurant.id),
    restaurantService.getProfileCompletion(restaurant),
  ]);
  return success(res, { ...detail, completion });
});

const update = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  const updated = await restaurantModel.update(restaurant.id, mapRestaurantFields(req.body));
  return success(res, updated, 'Restaurant profile updated successfully');
});

const submitForReview = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);

  if (restaurant.status === RESTAURANT_STATUS.APPROVED) {
    throw ApiError.badRequest('This restaurant is already approved');
  }

  await restaurantService.ensureProfileComplete(restaurant);

  const updated = await restaurantModel.update(restaurant.id, {
    status: RESTAURANT_STATUS.PENDING,
    rejection_reason: null,
  });

  return success(res, updated, 'Restaurant submitted for administrative review');
});

const updateCuisines = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  const cuisineIds = [...new Set(req.body.cuisineIds)];
  const cuisines = await cuisineModel.findByIds(cuisineIds);
  if (cuisines.length !== cuisineIds.length) {
    throw ApiError.badRequest('One or more cuisine IDs do not exist');
  }

  await restaurantModel.setCuisines(restaurant.id, cuisineIds);
  return success(res, await restaurantModel.getCuisines(restaurant.id), 'Cuisines updated');
});

const getHours = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  return success(res, await restaurantModel.getOpeningHours(restaurant.id));
});

const setHours = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  await restaurantModel.replaceOpeningHours(restaurant.id, req.body.hours);
  return success(res, await restaurantModel.getOpeningHours(restaurant.id), 'Opening hours updated');
});

const getReservationSettings = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  return success(res, await restaurantModel.getReservationSettings(restaurant.id));
});

const updateReservationSettings = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  const settings = await restaurantModel.upsertReservationSettings(restaurant.id, req.body);
  return success(res, settings, 'Reservation settings updated');
});

const listPhotos = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  return success(res, await restaurantModel.getPhotos(restaurant.id));
});

const addPhoto = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  const photo = await restaurantModel.addPhoto({
    restaurantId: restaurant.id,
    url: req.body.url,
    caption: req.body.caption || null,
    category: req.body.category || 'gallery',
  });
  return created(res, photo, 'Photo added successfully');
});

const updatePhoto = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  const photo = await restaurantModel.findPhoto(req.params.photoId);
  if (!photo || photo.restaurant_id !== restaurant.id) {
    throw ApiError.notFound('Photo not found');
  }

  const updated = await restaurantModel.updatePhoto(photo.id, {
    url: req.body.url,
    caption: req.body.caption,
    category: req.body.category,
    sort_order: req.body.sortOrder,
  });
  return success(res, updated, 'Photo updated successfully');
});

const deletePhoto = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  const photo = await restaurantModel.findPhoto(req.params.photoId);
  if (!photo || photo.restaurant_id !== restaurant.id) {
    throw ApiError.notFound('Photo not found');
  }
  await restaurantModel.deletePhoto(photo);
  return success(res, null, 'Photo deleted successfully');
});

const reorderPhotos = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  await restaurantModel.reorderPhotos(restaurant.id, req.body.photoIds);
  return success(res, await restaurantModel.getPhotos(restaurant.id), 'Photos reordered');
});

const dashboard = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  const [stats, completion, menuCounts] = await Promise.all([
    restaurantModel.getOwnerDashboardStats(restaurant.id),
    restaurantService.getProfileCompletion(restaurant),
    menuModel.countItems(restaurant.id),
  ]);

  return success(res, {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      slug: restaurant.slug,
      status: restaurant.status,
      cover_image_url: restaurant.cover_image_url,
    },
    completion,
    menu: menuCounts,
    ...stats,
  });
});

const availability = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  const result = await restaurantService.getAvailability(restaurant, req.query.date);
  return success(res, result);
});

const publicPreview = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(req.user.id, req.params.id);
  const detail = await restaurantModel.getDetail(restaurant.id);
  await localizationService.localizeRestaurantDetail(detail, req.query.lang || 'en');
  return success(res, detail);
});

module.exports = {
  listOwned,
  create,
  getOne,
  update,
  submitForReview,
  updateCuisines,
  getHours,
  setHours,
  getReservationSettings,
  updateReservationSettings,
  listPhotos,
  addPhoto,
  updatePhoto,
  deletePhoto,
  reorderPhotos,
  dashboard,
  availability,
  publicPreview,
};
