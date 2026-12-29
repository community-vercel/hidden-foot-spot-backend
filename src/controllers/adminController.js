'use strict';

const restaurantModel = require('../models/restaurantModel');
const restaurantService = require('../services/restaurantService');
const userModel = require('../models/userModel');
const contentModel = require('../models/contentModel');
const asyncHandler = require('../utils/asyncHandler');
const { success, created, paginated } = require('../utils/response');
const { getPagination, buildPagination } = require('../utils/pagination');
const ApiError = require('../utils/ApiError');
const { slugify } = require('../utils/slugify');
const { RESTAURANT_STATUS } = require('../config/constants');

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------
const stats = asyncHandler(async (req, res) => {
  const data = await contentModel.getPlatformStats();
  return success(res, data);
});

const analytics = asyncHandler(async (req, res) => {
  const data = await contentModel.getDashboardAnalytics();
  return success(res, data);
});

const auditLogs = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const { logs, total } = await contentModel.listAuditLogs({ limit, offset });
  return paginated(res, logs, buildPagination({ page, limit, total }));
});

// ---------------------------------------------------------------------------
// Restaurant moderation
// ---------------------------------------------------------------------------
const listRestaurants = asyncHandler(async (req, res) => {
  const { page, limit } = getPagination(req.query);
  const { restaurants, total } = await restaurantModel.list({
    page,
    limit,
    includeAllStatuses: true,
    status: req.query.status || null,
    search: req.query.search || null,
    featured: req.query.featured === 'true',
    sort: 'newest',
  });
  return paginated(res, restaurants, buildPagination({ page, limit, total }));
});

const getRestaurant = asyncHandler(async (req, res) => {
  const detail = await restaurantModel.getDetail(req.params.id, { includeAllPhotos: true });
  if (!detail) throw ApiError.notFound('Restaurant not found');

  const [owner, completion] = await Promise.all([
    userModel.findById(detail.owner_id),
    restaurantService.getProfileCompletion(detail),
  ]);

  return success(res, { ...detail, owner, completion });
});

const updateRestaurantStatus = asyncHandler(async (req, res) => {
  const restaurant = await restaurantModel.findById(req.params.id);
  if (!restaurant) throw ApiError.notFound('Restaurant not found');

  const { status, rejectionReason } = req.body;

  if (status === RESTAURANT_STATUS.APPROVED) {
    await restaurantService.ensureProfileComplete(restaurant);
  }

  if (status === RESTAURANT_STATUS.REJECTED && !rejectionReason) {
    throw ApiError.badRequest('A rejection reason is required');
  }

  const updated = await restaurantModel.update(restaurant.id, {
    status,
    rejection_reason: status === RESTAURANT_STATUS.REJECTED ? rejectionReason : null,
    published_at:
      status === RESTAURANT_STATUS.APPROVED && !restaurant.published_at
        ? new Date()
        : restaurant.published_at,
  });

  await contentModel.logAdminAction({
    actorId: req.user.id,
    action: `restaurant.${status}`,
    entityType: 'restaurant',
    entityId: restaurant.id,
    metadata: { rejectionReason: rejectionReason || null },
  });

  return success(res, updated, `Restaurant ${status}`);
});

const featureRestaurant = asyncHandler(async (req, res) => {
  const restaurant = await restaurantModel.findById(req.params.id);
  if (!restaurant) throw ApiError.notFound('Restaurant not found');

  const updated = await restaurantModel.update(restaurant.id, {
    is_featured: req.body.isFeatured,
  });

  await contentModel.logAdminAction({
    actorId: req.user.id,
    action: req.body.isFeatured ? 'restaurant.featured' : 'restaurant.unfeatured',
    entityType: 'restaurant',
    entityId: restaurant.id,
  });

  return success(res, updated, 'Restaurant feature status updated');
});

const updateRestaurant = asyncHandler(async (req, res) => {
  const restaurant = await restaurantModel.findById(req.params.id);
  if (!restaurant) throw ApiError.notFound('Restaurant not found');

  if (req.body.signatureDishId) {
    const id = req.body.signatureDishId;
    const dish = await require('../models/menuModel').findItem(id);
    if (!dish || dish.restaurant_id !== restaurant.id) {
      throw ApiError.badRequest('Signature photo dish must be a menu item of this restaurant');
    }
  }

  const updated = await restaurantModel.update(restaurant.id, {
    name: req.body.name,
    description: req.body.description,
    country_of_origin: req.body.countryOfOrigin,
    address_line: req.body.addressLine,
    city: req.body.city,
    state: req.body.state,
    country: req.body.country,
    postal_code: req.body.postalCode,
    latitude: req.body.latitude,
    longitude: req.body.longitude,
    google_maps_url: req.body.googleMapsUrl,
    google_place_id: req.body.googlePlaceId,
    phone: req.body.phone,
    email: req.body.email,
    website: req.body.website,
    price_range: req.body.priceRange,
    cover_image_url: req.body.coverImageUrl,
    reservation_enabled: req.body.reservationEnabled,
    is_featured: req.body.isFeatured,
    status: req.body.status,
    rejection_reason: req.body.rejectionReason,
    social_facebook_url: req.body.socialFacebookUrl,
    social_instagram_url: req.body.socialInstagramUrl,
    social_tiktok_url: req.body.socialTikTokUrl,
    viral_video_urls:
      req.body.viralVideoUrls === undefined
        ? undefined
        : JSON.stringify(Array.isArray(req.body.viralVideoUrls) ? req.body.viralVideoUrls : []),
    influencer_review_urls:
      req.body.influencerReviewUrls === undefined
        ? undefined
        : JSON.stringify(
            Array.isArray(req.body.influencerReviewUrls) ? req.body.influencerReviewUrls : [],
          ),
    best_photo_spot: req.body.bestPhotoSpot,
    signature_dish_id:
      req.body.signatureDishId === undefined ? undefined : req.body.signatureDishId || null,
    creator_table_available: req.body.creatorTableAvailable,
    creator_table_conditions: req.body.creatorTableConditions,
    x_factors: req.body.xFactors,
    whatsapp_number: req.body.whatsappNumber,
    zalo_number: req.body.zaloNumber,
  });

  await contentModel.logAdminAction({
    actorId: req.user.id,
    action: 'restaurant.updated',
    entityType: 'restaurant',
    entityId: restaurant.id,
    metadata: { fields: Object.keys(req.body) },
  });

  return success(res, updated, 'Restaurant updated successfully');
});

const deleteRestaurant = asyncHandler(async (req, res) => {
  const restaurant = await restaurantModel.findById(req.params.id);
  if (!restaurant) throw ApiError.notFound('Restaurant not found');

  await restaurantModel.remove(restaurant.id);
  await contentModel.logAdminAction({
    actorId: req.user.id,
    action: 'restaurant.deleted',
    entityType: 'restaurant',
    entityId: restaurant.id,
    metadata: { name: restaurant.name },
  });

  return success(res, null, 'Restaurant deleted successfully');
});

const syncGoogle = asyncHandler(async (req, res) => {
  const restaurant = await restaurantModel.findById(req.params.id);
  if (!restaurant) throw ApiError.notFound('Restaurant not found');

  const place = await require('../services/googlePlacesService').getRestaurantGoogleData(restaurant.id);

  await contentModel.logAdminAction({
    actorId: req.user.id,
    action: 'restaurant.google_sync',
    entityType: 'restaurant',
    entityId: restaurant.id,
    metadata: { placeId: restaurant.google_place_id },
  });

  return success(res, place, 'Google rating and reviews synced');
});

// ---------------------------------------------------------------------------
// Guest photo moderation
// ---------------------------------------------------------------------------
const listPhotos = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const { photos, total } = await restaurantModel.listPhotosForModeration({
    status: req.query.status || 'pending',
    source: req.query.source || null,
    limit,
    offset,
  });
  return paginated(res, photos, buildPagination({ page, limit, total }));
});

const moderatePhoto = asyncHandler(async (req, res) => {
  const photo = await restaurantModel.findPhoto(req.params.photoId);
  if (!photo) throw ApiError.notFound('Photo not found');

  const updated = await restaurantModel.moderatePhoto(photo.id, {
    status: req.body.status,
    note: req.body.note || null,
    reviewedBy: req.user.id,
  });

  await contentModel.logAdminAction({
    actorId: req.user.id,
    action: `photo.${req.body.status}`,
    entityType: 'restaurant_photo',
    entityId: photo.id,
    metadata: { restaurantId: photo.restaurant_id, note: req.body.note || null },
  });

  return success(
    res,
    updated,
    req.body.status === 'approved' ? 'Photo approved and published' : 'Photo rejected',
  );
});

// ---------------------------------------------------------------------------
// Homepage / platform content
// ---------------------------------------------------------------------------
const listContent = asyncHandler(async (req, res) => {
  const content = await contentModel.listContent({
    activeOnly: req.query.activeOnly === 'true',
  });
  return success(res, content);
});

const upsertContent = asyncHandler(async (req, res) => {
  const content = await contentModel.upsertContent({
    key: req.body.key,
    title: req.body.title,
    content: req.body.content,
    imageUrl: req.body.imageUrl,
    isActive: req.body.isActive,
    updatedBy: req.user.id,
  });
  return created(res, content, 'Content saved successfully');
});

const updateContent = asyncHandler(async (req, res) => {
  const content = await contentModel.updateContent(
    req.params.id,
    {
      key: req.body.key,
      title: req.body.title,
      content: req.body.content,
      image_url: req.body.imageUrl,
      is_active: req.body.isActive,
    },
    req.user.id,
  );
  if (!content) throw ApiError.notFound('Content block not found');
  return success(res, content, 'Content updated successfully');
});

const deleteContent = asyncHandler(async (req, res) => {
  const deleted = await contentModel.deleteContent(req.params.id);
  if (!deleted) throw ApiError.notFound('Content block not found');
  return success(res, null, 'Content block deleted successfully');
});

// ---------------------------------------------------------------------------
// Languages
// ---------------------------------------------------------------------------
const listLanguages = asyncHandler(async (req, res) => {
  const languages = await contentModel.listLanguages({ includeInactive: true });
  return success(res, languages);
});

const createLanguage = asyncHandler(async (req, res) => {
  const existing = await contentModel.findLanguage(req.body.code);
  if (existing) throw ApiError.conflict('This language already exists');

  const language = await contentModel.createLanguage({
    code: req.body.code.toLowerCase(),
    name: req.body.name,
    nativeName: req.body.nativeName,
    isActive: req.body.isActive,
    sortOrder: req.body.sortOrder,
  });

  await contentModel.logAdminAction({
    actorId: req.user.id,
    action: 'language.created',
    entityType: 'language',
    entityId: null,
    metadata: { code: language.code },
  });
  return created(res, language, 'Language added successfully');
});

const updateLanguage = asyncHandler(async (req, res) => {
  const language = await contentModel.updateLanguage(req.params.code.toLowerCase(), {
    name: req.body.name,
    nativeName: req.body.nativeName,
    isActive: req.body.isActive,
    sortOrder: req.body.sortOrder,
  });
  if (!language) throw ApiError.notFound('Language not found');
  return success(res, language, 'Language updated successfully');
});

const setLanguageCountries = asyncHandler(async (req, res) => {
  const language = await contentModel.findLanguage(req.params.code.toLowerCase());
  if (!language) throw ApiError.notFound('Language not found');

  const countries = Array.isArray(req.body.countries)
    ? [...new Set(req.body.countries.map((code) => String(code).trim().toUpperCase()))].filter(
        (code) => /^[A-Z]{2}$/.test(code),
      )
    : [];

  const saved = await contentModel.setLanguageCountries(language.code, countries);

  await contentModel.logAdminAction({
    actorId: req.user.id,
    action: 'language.countries.updated',
    entityType: 'language',
    entityId: null,
    metadata: { code: language.code, countries: saved },
  });
  return success(res, { ...language, countries: saved }, 'Country mapping updated');
});

const setDefaultLanguage = asyncHandler(async (req, res) => {
  const language = await contentModel.findLanguage(req.params.code.toLowerCase());
  if (!language) throw ApiError.notFound('Language not found');

  const updated = await contentModel.setDefaultLanguage(language.code);
  return success(res, updated, 'Default language updated');
});

const deleteLanguage = asyncHandler(async (req, res) => {
  const language = await contentModel.findLanguage(req.params.code.toLowerCase());
  if (!language) throw ApiError.notFound('Language not found');
  if (language.is_default) throw ApiError.badRequest('The default language cannot be removed');

  try {
    await contentModel.removeLanguage(language.code);
  } catch (error) {
    if (error.code === '23503') {
      throw ApiError.conflict('This language is still in use by customer accounts');
    }
    throw error;
  }

  return success(res, null, 'Language removed');
});

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------
const listReports = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const { reports, total } = await contentModel.listReports({
    status: req.query.status || null,
    limit,
    offset,
  });
  return paginated(res, reports, buildPagination({ page, limit, total }));
});

const getReport = asyncHandler(async (req, res) => {
  const report = await contentModel.findReport(req.params.id);
  if (!report) throw ApiError.notFound('Report not found');
  return success(res, report);
});

const updateReport = asyncHandler(async (req, res) => {
  const report = await contentModel.updateReport(req.params.id, {
    status: req.body.status,
    adminNote: req.body.adminNote,
    resolvedBy: req.user.id,
  });
  if (!report) throw ApiError.notFound('Report not found');
  return success(res, report, 'Report updated successfully');
});

// ---------------------------------------------------------------------------
// Cuisine helpers exposed for admin routes
// ---------------------------------------------------------------------------
const createCuisineSlug = async (name, provided) => provided || slugify(name);

module.exports = {
  stats,
  analytics,
  auditLogs,
  listRestaurants,
  getRestaurant,
  updateRestaurantStatus,
  featureRestaurant,
  updateRestaurant,
  deleteRestaurant,
  syncGoogle,
  listPhotos,
  moderatePhoto,
  listContent,
  upsertContent,
  updateContent,
  deleteContent,
  listLanguages,
  createLanguage,
  updateLanguage,
  setLanguageCountries,
  setDefaultLanguage,
  deleteLanguage,
  listReports,
  getReport,
  updateReport,
};
