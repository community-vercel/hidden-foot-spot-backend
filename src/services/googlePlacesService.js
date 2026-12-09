'use strict';

const env = require('../config/env');
const restaurantModel = require('../models/restaurantModel');
const ApiError = require('../utils/ApiError');

const isConfigured = () => Boolean(env.googleMapsApiKey);

const getPlaceDetails = async (placeId) => {
  if (!isConfigured()) {
    throw ApiError.serviceUnavailable(
      'Google Places is not configured. Set GOOGLE_MAPS_API_KEY on the server.',
    );
  }
  if (!placeId) throw ApiError.badRequest('A Google place ID is required');

  const params = new URLSearchParams({
    place_id: placeId,
    fields:
      'place_id,name,formatted_address,rating,user_ratings_total,reviews,geometry,website,formatted_phone_number,price_level,url',
    key: env.googleMapsApiKey,
  });

  const response = await fetch(
    `https://maps.googleapis.com/maps/api/place/details/json?${params.toString()}`,
  );
  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload || payload.status !== 'OK') {
    const message =
      payload?.error_message || payload?.status || `Places request failed (${response.status})`;
    throw ApiError.serviceUnavailable(`Google Places error: ${message}`);
  }

  const place = payload.result;

  return {
    place_id: place.place_id,
    name: place.name,
    formatted_address: place.formatted_address,
    rating: place.rating ?? null,
    review_count: place.user_ratings_total ?? 0,
    website: place.website ?? null,
    phone: place.formatted_phone_number ?? null,
    price_level: place.price_level ?? null,
    google_url: place.url ?? null,
    location: {
      latitude: place.geometry?.location?.lat ?? null,
      longitude: place.geometry?.location?.lng ?? null,
    },
    // Google's terms require attribution when reviews are displayed.
    reviews: (place.reviews || []).map((review) => ({
      author_name: review.author_name,
      profile_photo_url: review.profile_photo_url,
      rating: review.rating,
      relative_time_description: review.relative_time_description,
      text: review.text,
      time: review.time,
      author_url: review.author_url,
      language: review.language,
    })),
    attribution: 'Powered by Google',
  };
};

const getRestaurantGoogleData = async (restaurantId) => {
  const restaurant = await restaurantModel.findById(restaurantId);
  if (!restaurant) throw ApiError.notFound('Restaurant not found');
  if (!restaurant.google_place_id) {
    throw ApiError.badRequest('This restaurant has no Google place ID configured');
  }

  const place = await getPlaceDetails(restaurant.google_place_id);

  await restaurantModel.update(restaurantId, {
    google_rating: place.rating,
    google_review_count: place.review_count,
    latitude: restaurant.latitude ?? place.location.latitude,
    longitude: restaurant.longitude ?? place.location.longitude,
  });

  return place;
};

module.exports = { isConfigured, getPlaceDetails, getRestaurantGoogleData };
