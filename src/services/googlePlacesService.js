'use strict';

const env = require('../config/env');
const restaurantModel = require('../models/restaurantModel');
const ApiError = require('../utils/ApiError');

const isConfigured = () => Boolean(env.googleMapsApiKey);

const PLACES_NEW_BASE = 'https://places.googleapis.com/v1';

const PLACE_DETAILS_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'rating',
  'userRatingCount',
  'reviews',
  'location',
  'websiteUri',
  'nationalPhoneNumber',
  'priceLevel',
  'googleMapsUri',
].join(',');

const PRICE_LEVELS = {
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
};

const getPlaceDetails = async (placeId) => {
  if (!isConfigured()) {
    throw ApiError.serviceUnavailable(
      'Google Places is not configured. Set GOOGLE_MAPS_API_KEY on the server.',
    );
  }
  if (!placeId) throw ApiError.badRequest('A Google place ID is required');

  const response = await fetch(`${PLACES_NEW_BASE}/places/${encodeURIComponent(placeId)}`, {
    headers: {
      'X-Goog-Api-Key': env.googleMapsApiKey,
      'X-Goog-FieldMask': PLACE_DETAILS_FIELDS,
    },
  });
  const place = await response.json().catch(() => null);

  if (!response.ok || !place) {
    const message = place?.error?.message || `Places request failed (${response.status})`;
    throw ApiError.serviceUnavailable(`Google Places error: ${message}`);
  }

  return {
    place_id: place.id,
    name: place.displayName?.text ?? null,
    formatted_address: place.formattedAddress ?? null,
    rating: place.rating ?? null,
    review_count: place.userRatingCount ?? 0,
    website: place.websiteUri ?? null,
    phone: place.nationalPhoneNumber ?? null,
    price_level: PRICE_LEVELS[place.priceLevel] ?? null,
    google_url: place.googleMapsUri ?? null,
    location: {
      latitude: place.location?.latitude ?? null,
      longitude: place.location?.longitude ?? null,
    },
    // Google's terms require attribution when reviews are displayed.
    reviews: (place.reviews || []).map((review) => ({
      author_name: review.authorAttribution?.displayName,
      profile_photo_url: review.authorAttribution?.photoUri,
      rating: review.rating,
      relative_time_description: review.relativePublishTimeDescription,
      text: review.text?.text,
      time: review.publishTime ? Math.floor(new Date(review.publishTime).getTime() / 1000) : null,
      author_url: review.authorAttribution?.uri,
      language: review.text?.languageCode,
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

module.exports = { isConfigured, PLACES_NEW_BASE, getPlaceDetails, getRestaurantGoogleData };
