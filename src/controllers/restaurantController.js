'use strict';

const env = require('../config/env');
const restaurantModel = require('../models/restaurantModel');
const menuModel = require('../models/menuModel');
const favoriteModel = require('../models/favoriteModel');
const contentModel = require('../models/contentModel');
const eventModel = require('../models/eventModel');
const restaurantService = require('../services/restaurantService');
const localizationService = require('../services/localizationService');
const googlePlacesService = require('../services/googlePlacesService');
const asyncHandler = require('../utils/asyncHandler');
const { success, paginated, created } = require('../utils/response');
const { getPagination, buildPagination } = require('../utils/pagination');
const ApiError = require('../utils/ApiError');
const {
  ROLES,
  RESTAURANT_STATUS,
  X_FACTOR_CATEGORIES,
  PHOTO_SOURCES,
  PHOTO_MODERATION_STATUS,
} = require('../config/constants');

const langOf = (req) => req.query.lang || env.defaultLanguage;

const canSeeUnpublished = (req, restaurant) =>
  req.user &&
  (req.user.role === ROLES.ADMIN ||
    (req.user.role === ROLES.OWNER && restaurant.owner_id === req.user.id));

const list = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const filters = {
    page,
    limit,
    search: req.query.search || null,
    cuisine: req.query.cuisine || null,
    dish: req.query.dish || null,
    country: req.query.country || null,
    city: req.query.city || null,
    priceRange: req.query.priceRange || null,
    featured: req.query.featured === 'true',
    minRating: req.query.minRating || null,
    lat: req.query.lat,
    lng: req.query.lng,
    radiusKm: req.query.radiusKm || null,
    sort: req.query.sort || 'featured',
    customerId: req.user ? req.user.id : null,
  };

  const { restaurants, total } = await restaurantModel.list(filters);
  await localizationService.localizeRestaurants(restaurants, langOf(req));

  return paginated(res, restaurants, buildPagination({ page, limit, total }));
});

const featured = asyncHandler(async (req, res) => {
  const { page, limit } = getPagination({ ...req.query, limit: req.query.limit || 8 });
  const { restaurants } = await restaurantModel.list({
    page,
    limit,
    featured: true,
    sort: 'featured',
    customerId: req.user ? req.user.id : null,
  });
  await localizationService.localizeRestaurants(restaurants, langOf(req));
  return success(res, restaurants);
});

const detail = asyncHandler(async (req, res) => {
  const restaurant = await restaurantModel.getDetail(req.params.identifier);
  if (!restaurant) throw ApiError.notFound('Restaurant not found');

  if (restaurant.status !== RESTAURANT_STATUS.APPROVED && !canSeeUnpublished(req, restaurant)) {
    throw ApiError.notFound('Restaurant not found');
  }

  await localizationService.localizeRestaurantDetail(restaurant, langOf(req));

  if (req.user) {
    restaurant.is_favorite = await favoriteModel.isFavorite(req.user.id, restaurant.id);
  }

  return success(res, restaurant);
});

const menu = asyncHandler(async (req, res) => {
  const restaurant = await restaurantModel.findByIdentifier(req.params.identifier);
  if (!restaurant) throw ApiError.notFound('Restaurant not found');
  if (restaurant.status !== RESTAURANT_STATUS.APPROVED && !canSeeUnpublished(req, restaurant)) {
    throw ApiError.notFound('Restaurant not found');
  }

  const categories = await restaurantModel.getMenu(restaurant.id);
  const items = categories.flatMap((category) => category.items || []);
  await localizationService.localizeMenuItems(items, langOf(req));

  const locale = langOf(req);
  if (locale !== env.defaultLanguage) {
    const categoryMap = await require('../models/translationModel').getMap(
      'menu_category',
      categories.map((category) => category.id),
      locale,
    );
    categories.forEach((category) => {
      if (categoryMap[category.id]?.name) category.name = categoryMap[category.id].name;
      if (categoryMap[category.id]?.description) {
        category.description = categoryMap[category.id].description;
      }
    });
  }

  return success(res, { restaurant_id: restaurant.id, categories });
});

const availability = asyncHandler(async (req, res) => {
  const restaurant = await restaurantModel.findByIdentifier(req.params.identifier);
  if (!restaurant) throw ApiError.notFound('Restaurant not found');
  if (restaurant.status !== RESTAURANT_STATUS.APPROVED) {
    throw ApiError.notFound('Restaurant not found');
  }

  const result = await restaurantService.getAvailability(restaurant, req.query.date);
  return success(res, result);
});

const googleReviews = asyncHandler(async (req, res) => {
  const restaurant = await restaurantModel.findByIdentifier(req.params.identifier);
  if (!restaurant || restaurant.status !== RESTAURANT_STATUS.APPROVED) {
    throw ApiError.notFound('Restaurant not found');
  }
  const place = await googlePlacesService.getRestaurantGoogleData(restaurant.id);
  return success(res, place);
});

const searchDishes = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const { items, total } = await menuModel.searchDishes({
    search: req.query.search,
    city: req.query.city || null,
    cuisine: req.query.cuisine || null,
    limit,
    offset,
  });
  await localizationService.localizeMenuItems(items, langOf(req));
  return paginated(res, items, buildPagination({ page, limit, total }));
});

const home = asyncHandler(async (req, res) => {
  const locale = langOf(req);

  const [contentBlocks, cuisines, featuredResult, eventsResult] = await Promise.all([
    contentModel.listContent({ activeOnly: true }),
    require('../models/cuisineModel').list({ includeInactive: false }),
    restaurantModel.list({ page: 1, limit: 8, featured: true, sort: 'featured' }),
    eventModel.list({
      page: 1,
      limit: 6,
      sort: 'date',
      status: 'published',
      includePast: false,
    }),
  ]);

  await Promise.all([
    localizationService.localizeContentBlocks(contentBlocks, locale),
    localizationService.localizeCuisines(cuisines, locale),
    localizationService.localizeRestaurants(featuredResult.restaurants, locale),
    localizationService.localizeEvents(eventsResult.events, locale),
  ]);

  return success(res, {
    content: contentBlocks.reduce((acc, block) => {
      acc[block.key] = block;
      return acc;
    }, {}),
    featured_restaurants: featuredResult.restaurants,
    upcoming_events: eventsResult.events,
    cuisines,
  });
});

const submitGuestPhoto = asyncHandler(async (req, res) => {
  const restaurant = await restaurantModel.findByIdentifier(req.params.identifier);
  if (!restaurant || restaurant.status !== RESTAURANT_STATUS.APPROVED) {
    throw ApiError.notFound('Restaurant not found');
  }

  const photo = await restaurantModel.addPhoto({
    restaurantId: restaurant.id,
    url: req.body.url,
    caption: req.body.caption || null,
    category: 'guest',
    source: PHOTO_SOURCES.GUEST,
    moderationStatus: PHOTO_MODERATION_STATUS.PENDING,
    submittedBy: req.user.id,
  });

  return created(
    res,
    photo,
    'Guest photo submitted. It will be visible after an administrator approves it.',
  );
});

const listXFactors = asyncHandler(async (req, res) => {
  return success(res, X_FACTOR_CATEGORIES);
});

const createReport = asyncHandler(async (req, res) => {
  const report = await contentModel.createReport({
    reportedBy: req.user.id,
    entityType: req.body.entityType,
    entityId: req.body.entityId || null,
    reason: req.body.reason,
    description: req.body.description,
  });
  return created(res, report, 'Report submitted. Our team will review it.');
});

module.exports = {
  list,
  featured,
  detail,
  menu,
  availability,
  googleReviews,
  searchDishes,
  home,
  submitGuestPhoto,
  listXFactors,
  createReport,
};
