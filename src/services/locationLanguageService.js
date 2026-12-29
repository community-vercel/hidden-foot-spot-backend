'use strict';

const env = require('../config/env');
const contentModel = require('../models/contentModel');

const GEOCODE_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
const CACHE_LIMIT = 500;
const countryCache = new Map();

const isConfigured = () => Boolean(env.googleMapsApiKey);

const readCache = (key) => {
  if (!countryCache.has(key)) return undefined;
  const value = countryCache.get(key);
  // Refresh recency for simple LRU behaviour.
  countryCache.delete(key);
  countryCache.set(key, value);
  return value;
};

const writeCache = (key, value) => {
  if (countryCache.size >= CACHE_LIMIT) {
    const oldest = countryCache.keys().next().value;
    if (oldest !== undefined) countryCache.delete(oldest);
  }
  countryCache.set(key, value);
};

/**
 * Resolve a latitude/longitude to an ISO 3166-1 alpha-2 country code with the
 * Google Geocoding API. Returns null when the key is missing or the lookup
 * fails; callers then keep the device/browser language.
 */
const lookupCountry = async (lat, lng) => {
  if (!isConfigured()) return null;
  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = readCache(cacheKey);
  if (cached !== undefined) return cached;

  const url = new URL(GEOCODE_URL);
  url.searchParams.set('latlng', `${lat},${lng}`);
  url.searchParams.set('result_type', 'country');
  url.searchParams.set('key', env.googleMapsApiKey);

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || data.status !== 'OK' || !Array.isArray(data.results)) {
      console.warn(
        `[location-language] Geocoding failed: ${data?.status || response.status} ${data?.error_message || ''}`.trim(),
      );
      return null;
    }
    let country = null;
    for (const result of data.results) {
      const component = (result.address_components || []).find(
        (part) => Array.isArray(part.types) && part.types.includes('country'),
      );
      if (component?.short_name) {
        country = component.short_name.toUpperCase();
        break;
      }
    }
    writeCache(cacheKey, country);
    return country;
  } catch (error) {
    console.warn(`[location-language] Geocoding error: ${error.message}`);
    return null;
  }
};

/**
 * Pick the app language from a location. A country code can be sent directly;
 * otherwise latitude/longitude are reverse-geocoded with Google Maps.
 * Returns `{ country, language }` where `language` is null when the country
 * has no active mapped language.
 */
const detect = async ({ lat, lng, country: givenCountry } = {}) => {
  let country = null;
  if (typeof givenCountry === 'string' && /^[A-Z]{2}$/.test(givenCountry)) {
    country = givenCountry;
  } else if (Number.isFinite(lat) && Number.isFinite(lng)) {
    country = await lookupCountry(lat, lng);
  }
  if (!country) return { country: null, language: null };

  const language = await contentModel.findActiveLanguageByCountry(country);
  return { country, language: language || null };
};

module.exports = {
  isConfigured,
  lookupCountry,
  detect,
};
