'use strict';

const env = require('../config/env');
const googlePlacesService = require('./googlePlacesService');
const geminiService = require('./geminiService');
const youtubeService = require('./youtubeService');
const scoutCandidateModel = require('../models/scoutCandidateModel');
const locationModel = require('../models/locationModel');
const restaurantModel = require('../models/restaurantModel');
const ApiError = require('../utils/ApiError');

const GOOGLE_PLACES_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
const PLACES_SEARCH_FIELDS = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.rating',
  'places.userRatingCount',
].join(',');

const activeJobs = new Map();

const searchPlaces = async (queryText) => {
  if (!env.googleMapsApiKey) {
    throw ApiError.serviceUnavailable('Google Places is not configured. Set GOOGLE_MAPS_API_KEY on the server.');
  }
  const response = await fetch(GOOGLE_PLACES_SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': env.googleMapsApiKey,
      'X-Goog-FieldMask': PLACES_SEARCH_FIELDS,
    },
    body: JSON.stringify({ textQuery: `${queryText} restaurant`, includedType: 'restaurant' }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    const message = payload?.error?.message || `Places request failed (${response.status})`;
    throw ApiError.serviceUnavailable(`Google Places error: ${message}`);
  }
  return (payload.places || []).map((place) => ({
    place_id: place.id,
    name: place.displayName?.text,
    formatted_address: place.formattedAddress,
    geometry: {
      location: {
        lat: place.location?.latitude,
        lng: place.location?.longitude,
      },
    },
    rating: place.rating ?? null,
    user_ratings_total: place.userRatingCount ?? 0,
  }));
};

const processCandidate = async (place, { countryId, provinceId, cityId, cityName }) => {
  let placeDetails = null;
  try {
    placeDetails = await googlePlacesService.getPlaceDetails(place.place_id);
  } catch (e) {
    console.warn(`[scout] Places details failed for ${place.place_id}: ${e.message}`);
  }

  const restaurantName = place.name || placeDetails?.name || 'Unknown';
  const address = place.formatted_address || placeDetails?.formatted_address || '';
  const latitude = place.geometry?.location?.lat ?? placeDetails?.location?.latitude ?? null;
  const longitude = place.geometry?.location?.lng ?? placeDetails?.location?.longitude ?? null;
  const googleRating = place.rating ?? placeDetails?.rating ?? null;
  const googleMapsLink = placeDetails?.google_url || `https://www.google.com/maps/place/?q=place_id:${place.place_id}`;

  const dupCheck = await scoutCandidateModel.findDuplicate({
    googlePlaceId: place.place_id,
    normalizedName: restaurantName,
    normalizedAddress: address,
  });
  if (dupCheck.found) {
    return { skipped: true, reason: 'duplicate', placeId: place.place_id };
  }

  let aiResult = {};
  if (geminiService.isConfigured()) {
    try {
      aiResult = await geminiService.evaluateRestaurant({
        restaurantName,
        address,
        placeDetails: {
          rating: googleRating,
          review_count: placeDetails?.review_count ?? place.user_ratings_total ?? 0,
          ...placeDetails,
        },
      });
    } catch (e) {
      console.warn(`[scout] Gemini failed for ${restaurantName}: ${e.message}`);
      aiResult = { missingFields: ['ai_evaluation'], aiEvaluation: 'AI evaluation unavailable' };
    }
  }

  let youtubeVideoLink = null;
  if (youtubeService.isConfigured()) {
    try {
      const videos = await youtubeService.searchRestaurantVideos(restaurantName, cityName);
      if (videos.length > 0) {
        youtubeVideoLink = videos[0].url;
      }
    } catch (e) {
      console.warn(`[scout] YouTube failed for ${restaurantName}: ${e.message}`);
    }
  }

  const missingFields = aiResult.missingFields || [];
  if (!placeDetails?.phone) missingFields.push('phone_reservation');
  if (!placeDetails?.website) missingFields.push('official_website');
  if (!youtubeVideoLink) missingFields.push('youtube_video_link');

  const candidate = await scoutCandidateModel.create({
    googlePlaceId: place.place_id,
    restaurantName,
    address,
    countryId,
    provinceId,
    cityId,
    cuisineType: aiResult.cuisineType || null,
    mealTimes: aiResult.mealTimes || null,
    googleRating,
    phoneReservation: placeDetails?.phone || null,
    officialWebsite: placeDetails?.website || null,
    youtubeVideoLink,
    googleMapsLink,
    wowFactorCategories: aiResult.wowFactorCategories || [],
    heroDishSignature: aiResult.heroDishSignature || null,
    onboardingStatus: 'new',
    score: aiResult.score ?? 0,
    missingFields,
    latitude,
    longitude,
    aiEvaluation: aiResult.aiEvaluation || null,
    aiEvidence: aiResult,
  });

  return { candidate, skipped: false };
};

const updateJobStatus = async (jobId, status, data = {}) => {
  const { query } = require('../config/database');
  const fields = ['status = $1'];
  const values = [status];
  let idx = 2;
  const mapping = {
    startedAt: 'started_at',
    completedAt: 'completed_at',
    restaurantsDiscovered: 'restaurants_discovered',
    successfullyProcessed: 'successfully_processed',
    duplicatesSkipped: 'duplicates_skipped',
    failedRecords: 'failed_records',
    errorMessage: 'error_message',
    totalRequested: 'total_requested',
  };
  for (const [key, col] of Object.entries(mapping)) {
    if (data[key] !== undefined) {
      fields.push(`${col} = $${idx++}`);
      values.push(data[key]);
    }
  }
  values.push(jobId);
  const { rows } = await query(
    `UPDATE scouting_jobs SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values,
  );
  return rows[0] || null;
};

const createJob = async (data) => {
  const { query } = require('../config/database');
  const { rows } = await query(
    `INSERT INTO scouting_jobs (created_by, country_id, province_id, city_id, requested_count, status, total_requested)
     VALUES ($1, $2, $3, $4, $5, 'pending', $5) RETURNING *`,
    [data.createdBy, data.countryId || null, data.provinceId || null, data.cityId || null, data.requestedCount],
  );
  return rows[0];
};

const findJobById = async (id) => {
  const { query } = require('../config/database');
  const { rows } = await query('SELECT * FROM scouting_jobs WHERE id = $1', [id]);
  return rows[0] || null;
};

const listJobs = async ({ page = 1, limit = 20 } = {}) => {
  const { query } = require('../config/database');
  const offset = (page - 1) * limit;
  const countRes = await query('SELECT COUNT(*)::int AS total FROM scouting_jobs');
  const { rows } = await query(
    'SELECT * FROM scouting_jobs ORDER BY created_at DESC LIMIT $1 OFFSET $2',
    [limit, offset],
  );
  return { jobs: rows, total: countRes.rows[0].total };
};

const runScoutingJob = async (jobId, { countryId, provinceId, cityId, requestedCount, searchQuery }) => {
  console.log(`[scout] Job ${jobId} started. Query: "${searchQuery}", requested: ${requestedCount}`);
  console.log(`[scout] Keys configured: Places=${Boolean(env.googleMapsApiKey)}, Gemini=${geminiService.isConfigured()}, YouTube=${youtubeService.isConfigured()}`);
  await updateJobStatus(jobId, 'processing', { startedAt: new Date() });
  let discovered = 0;
  let processed = 0;
  let duplicates = 0;
  let failed = 0;

  try {
    const places = await searchPlaces(searchQuery);
    discovered = places.length;
    console.log(`[scout] Job ${jobId}: Places returned ${discovered} results`);

    const limit = Math.min(requestedCount, env.scout.maxVenues, places.length);
    const toProcess = places.slice(0, limit);

    let cityName = '';
    if (cityId) {
      const city = await locationModel.findCityById(cityId);
      cityName = city?.name_official || city?.name_search_en || '';
    } else if (provinceId) {
      const province = await locationModel.findProvinceById(provinceId);
      cityName = province?.name_official || province?.name_search_en || '';
    }

    for (const place of toProcess) {
      try {
        const result = await processCandidate(place, { countryId, provinceId, cityId, cityName });
        if (result.skipped) {
          duplicates += 1;
        } else {
          processed += 1;
        }
      } catch (e) {
        console.error(`[scout] Job ${jobId}: failed place ${place.place_id} (${place.name || 'unknown'}): ${e.message}`);
        failed += 1;
      }
      await updateJobStatus(jobId, 'processing', {
        restaurantsDiscovered: discovered,
        successfullyProcessed: processed,
        duplicatesSkipped: duplicates,
        failedRecords: failed,
      });
    }

    const finalStatus = failed > 0 && processed === 0 ? 'failed' : (failed > 0 ? 'partially_completed' : 'completed');
    await updateJobStatus(jobId, finalStatus, {
      restaurantsDiscovered: discovered,
      successfullyProcessed: processed,
      duplicatesSkipped: duplicates,
      failedRecords: failed,
      completedAt: new Date(),
    });
    console.log(`[scout] Job ${jobId} finished: ${finalStatus} (discovered=${discovered}, saved=${processed}, duplicates=${duplicates}, failed=${failed})`);
  } catch (e) {
    console.error(`[scout] Job ${jobId} failed: ${e.message}`);
    await updateJobStatus(jobId, 'failed', {
      errorMessage: e.message,
      completedAt: new Date(),
    });
  } finally {
    activeJobs.delete(jobId);
  }
};

const startScouting = async ({ createdBy, countryId, provinceId, cityId, requestedCount }) => {
  let searchQuery = '';
  if (cityId) {
    const city = await locationModel.findCityById(cityId);
    const province = provinceId ? await locationModel.findProvinceById(provinceId) : null;
    const country = countryId ? await locationModel.findCountryById(countryId) : null;
    searchQuery = [city?.name_official || city?.name_search_en, province?.name_official || province?.name_search_en, country?.name_official || country?.name_search_en]
      .filter(Boolean).join(', ');
  } else if (provinceId) {
    const province = await locationModel.findProvinceById(provinceId);
    const country = countryId ? await locationModel.findCountryById(countryId) : null;
    searchQuery = [province?.name_official || province?.name_search_en, country?.name_official || country?.name_search_en]
      .filter(Boolean).join(', ');
  } else if (countryId) {
    const country = await locationModel.findCountryById(countryId);
    searchQuery = country?.name_official || country?.name_search_en || '';
  }
  if (!searchQuery) throw ApiError.badRequest('A valid location is required');

  const job = await createJob({ createdBy, countryId, provinceId, cityId, requestedCount });

  setImmediate(() => {
    runScoutingJob(job.id, { countryId, provinceId, cityId, requestedCount, searchQuery }).catch((e) => {
      console.error('Scouting job failed:', e);
    });
  });

  activeJobs.set(job.id, true);
  return job;
};

const importCandidates = async (candidateIds) => {
  const imported = [];
  for (const candidateId of candidateIds) {
    const candidate = await scoutCandidateModel.findById(candidateId);
    if (!candidate) continue;
    if (candidate.onboardingStatus !== 'interesting') continue;
    const slug = candidate.restaurant_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const { query } = require('../config/database');
    const adminRes = await query('SELECT id FROM users WHERE role = $1 LIMIT 1', ['admin']);
    const ownerId = adminRes.rows[0]?.id;
    if (!ownerId) continue;
    const restaurant = await restaurantModel.create({
      ownerId,
      name: candidate.restaurant_name,
      slug: `${slug}-${Date.now()}`,
      description: candidate.aiEvaluation || null,
      addressLine: candidate.address || null,
      city: null,
      state: null,
      country: null,
      postalCode: candidate.postal_code || null,
      latitude: candidate.latitude,
      longitude: candidate.longitude,
      googleMapsUrl: candidate.google_maps_link || null,
      googlePlaceId: candidate.google_place_id || null,
      phone: candidate.phone_reservation || null,
      email: candidate.public_email || null,
      website: candidate.official_website || null,
      status: 'pending',
      googleRating: candidate.google_rating,
      googleReviewCount: 0,
      xFactors: candidate.wow_factor_categories || [],
    });
    await scoutCandidateModel.update(candidateId, {
      onboardingStatus: 'imported',
      importedRestaurantId: restaurant.id,
      importedAt: new Date(),
    });
    imported.push({ candidateId, restaurantId: restaurant.id });
  }
  return imported;
};

module.exports = {
  startScouting,
  findJobById,
  listJobs,
  importCandidates,
  activeJobs,
};
