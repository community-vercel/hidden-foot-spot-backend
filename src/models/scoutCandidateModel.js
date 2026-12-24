'use strict';

const { query } = require('../config/database');

const create = async (data) => {
  const { rows } = await query(
    `INSERT INTO scout_candidates (
       scouting_job_id, google_place_id, restaurant_name, address, postal_code,
       country_id, province_id, city_id, neighborhood_id,
       cuisine_type, meal_times, opening_hours, google_rating,
       phone_reservation, public_email, official_website, youtube_video_link,
       google_maps_link, wow_factor_categories, hero_dish_signature,
       onboarding_status, score, missing_fields, latitude, longitude,
       admin_email, seating_capacity, meal_times_detail, nearby_landmark_distance,
       accessibility_comfort, vibe_group_type, payment_methods,
       dietary_allergy_options, alcohol_drink_policy, peak_best_photo_hours,
       reservation_group_policy, ai_evaluation, ai_evidence
     ) VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
       $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35, $36, $37
     ) RETURNING *`,
    [
      data.scoutingJobId || null,
      data.googlePlaceId || null,
      data.restaurantName,
      data.address || null,
      data.postalCode || null,
      data.countryId || null,
      data.provinceId || null,
      data.cityId || null,
      data.neighborhoodId || null,
      data.cuisineType || null,
      data.mealTimes || null,
      data.openingHours ? JSON.stringify(data.openingHours) : null,
      data.googleRating ?? null,
      data.phoneReservation || null,
      data.publicEmail || null,
      data.officialWebsite || null,
      data.youtubeVideoLink || null,
      data.googleMapsLink || null,
      data.wowFactorCategories || null,
      data.heroDishSignature || null,
      data.onboardingStatus || 'new',
      data.score ?? 0,
      data.missingFields || null,
      data.latitude ?? null,
      data.longitude ?? null,
      data.adminEmail || null,
      data.seatingCapacity ?? null,
      data.mealTimesDetail || null,
      data.nearbyLandmarkDistance || null,
      data.accessibilityComfort || null,
      data.vibeGroupType || null,
      data.paymentMethods || null,
      data.dietaryAllergyOptions || null,
      data.alcoholDrinkPolicy || null,
      data.peakBestPhotoHours || null,
      data.reservationGroupPolicy || null,
      data.aiEvaluation || null,
      data.aiEvidence ? JSON.stringify(data.aiEvidence) : null,
    ],
  );
  return rows[0];
};

const findById = async (id) => {
  const { rows } = await query('SELECT * FROM scout_candidates WHERE id = $1', [id]);
  return rows[0] || null;
};

const findByPlaceId = async (placeId) => {
  const { rows } = await query('SELECT * FROM scout_candidates WHERE google_place_id = $1', [placeId]);
  return rows[0] || null;
};

const findDuplicate = async ({ googlePlaceId, normalizedName, normalizedAddress }) => {
  // Primary check: google_place_id
  if (googlePlaceId) {
    const { rows } = await query(
      'SELECT id, onboarding_status FROM scout_candidates WHERE google_place_id = $1',
      [googlePlaceId],
    );
    if (rows.length > 0) return { found: true, source: 'scout_candidates', record: rows[0] };
    const { rows: restRows } = await query(
      'SELECT id FROM restaurants WHERE google_place_id = $1',
      [googlePlaceId],
    );
    if (restRows.length > 0) return { found: true, source: 'restaurants', record: restRows[0] };
  }
  // Fallback: normalized name + address
  if (normalizedName && normalizedAddress) {
    const { rows } = await query(
      `SELECT id, onboarding_status FROM scout_candidates
       WHERE LOWER(restaurant_name) = LOWER($1) AND LOWER(address) = LOWER($2)`,
      [normalizedName, normalizedAddress],
    );
    if (rows.length > 0) return { found: true, source: 'scout_candidates', record: rows[0] };
    const { rows: restRows } = await query(
      `SELECT id FROM restaurants WHERE LOWER(name) = LOWER($1) AND LOWER(address_line) = LOWER($2)`,
      [normalizedName, normalizedAddress],
    );
    if (restRows.length > 0) return { found: true, source: 'restaurants', record: restRows[0] };
  }
  return { found: false };
};

const listByStatus = async ({ status, page = 1, limit = 20 } = {}) => {
  const offset = (page - 1) * limit;
  let where = '';
  const values = [];
  if (status) {
    values.push(status);
    where = `WHERE onboarding_status = $${values.length}`;
  }
  const countRes = await query(`SELECT COUNT(*)::int AS total FROM scout_candidates ${where}`, values);
  values.push(limit, offset);
  const { rows } = await query(
    `SELECT * FROM scout_candidates ${where} ORDER BY created_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
  return { candidates: rows, total: countRes.rows[0].total };
};

const update = async (id, data) => {
  const fields = [];
  const values = [];
  let idx = 1;
  const mapping = {
    scoutingJobId: 'scouting_job_id',
    googlePlaceId: 'google_place_id',
    restaurantName: 'restaurant_name',
    address: 'address',
    postalCode: 'postal_code',
    countryId: 'country_id',
    provinceId: 'province_id',
    cityId: 'city_id',
    neighborhoodId: 'neighborhood_id',
    cuisineType: 'cuisine_type',
    mealTimes: 'meal_times',
    openingHours: 'opening_hours',
    googleRating: 'google_rating',
    phoneReservation: 'phone_reservation',
    publicEmail: 'public_email',
    officialWebsite: 'official_website',
    youtubeVideoLink: 'youtube_video_link',
    googleMapsLink: 'google_maps_link',
    wowFactorCategories: 'wow_factor_categories',
    heroDishSignature: 'hero_dish_signature',
    onboardingStatus: 'onboarding_status',
    score: 'score',
    archiveReason: 'archive_reason',
    adminNotes: 'admin_notes',
    missingFields: 'missing_fields',
    latitude: 'latitude',
    longitude: 'longitude',
    adminEmail: 'admin_email',
    seatingCapacity: 'seating_capacity',
    mealTimesDetail: 'meal_times_detail',
    nearbyLandmarkDistance: 'nearby_landmark_distance',
    accessibilityComfort: 'accessibility_comfort',
    vibeGroupType: 'vibe_group_type',
    paymentMethods: 'payment_methods',
    dietaryAllergyOptions: 'dietary_allergy_options',
    alcoholDrinkPolicy: 'alcohol_drink_policy',
    peakBestPhotoHours: 'peak_best_photo_hours',
    reservationGroupPolicy: 'reservation_group_policy',
    aiEvaluation: 'ai_evaluation',
    aiEvidence: 'ai_evidence',
    isDuplicate: 'is_duplicate',
    duplicateOfRestaurantId: 'duplicate_of_restaurant_id',
    importedRestaurantId: 'imported_restaurant_id',
    importedAt: 'imported_at',
  };
  for (const [key, col] of Object.entries(mapping)) {
    if (data[key] !== undefined) {
      fields.push(`${col} = $${idx++}`);
      if (key === 'openingHours' || key === 'aiEvidence') {
        values.push(data[key] ? JSON.stringify(data[key]) : null);
      } else {
        values.push(data[key]);
      }
    }
  }
  if (fields.length === 0) return findById(id);
  values.push(id);
  const { rows } = await query(
    `UPDATE scout_candidates SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values,
  );
  return rows[0] || null;
};

const remove = async (id) => {
  const { rowCount } = await query('DELETE FROM scout_candidates WHERE id = $1', [id]);
  return rowCount > 0;
};

const suggestNeighborhood = async (data) => {
  const { query: q } = require('../config/database');
  const { rows } = await q(
    `INSERT INTO locations_neighborhoods (city_id, name_official, name_search_en, status)
     VALUES ($1, $2, $3, 'pending') RETURNING *`,
    [data.cityId, data.nameOfficial, data.nameSearchEn || data.nameOfficial],
  );
  return rows[0];
};

module.exports = {
  create,
  findById,
  findByPlaceId,
  findDuplicate,
  listByStatus,
  update,
  remove,
  suggestNeighborhood,
};
