'use strict';

const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const isConfigured = () => Boolean(env.geminiApiKey);

const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${env.geminiModel}:generateContent`;

const generateJson = async (prompt) => {
  if (!isConfigured()) {
    throw ApiError.serviceUnavailable('Gemini API is not configured. Set GOOGLE_GEMINI_API_KEY on the server.');
  }
  const response = await fetch(`${GEMINI_API_URL}?key=${env.geminiApiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
    }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    const message = payload?.error?.message || `Gemini request failed (${response.status})`;
    throw ApiError.serviceUnavailable(`Gemini error: ${message}`);
  }
  const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw ApiError.serviceUnavailable('Gemini returned no content');
  try {
    return JSON.parse(text);
  } catch (e) {
    // Try to extract JSON from markdown code block
    const match = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (match) {
      try { return JSON.parse(match[1]); } catch (e2) { /* fall through */ }
    }
    throw ApiError.serviceUnavailable('Gemini returned invalid JSON');
  }
};

const evaluateRestaurant = async ({ restaurantName, address, placeDetails, additionalInfo }) => {
  const prompt = `You are evaluating a restaurant for "Hidden Foodspots", a curated platform that features WOW-Factor locations and Local Favorites.

Restaurant name: ${restaurantName}
Address: ${address || 'Unknown'}
Google rating: ${placeDetails?.rating ?? 'Unknown'}
Review count: ${placeDetails?.review_count ?? 'Unknown'}
Google Place details: ${JSON.stringify(placeDetails || {})}

Additional info: ${JSON.stringify(additionalInfo || {})}

Evaluate the restaurant and return a JSON object with these fields:
{
  "wowFactorCategories": ["array of matching wow-factor category codes from the list"],
  "isWowFactor": boolean,
  "isLocalFavorite": boolean,
  "score": number from -5 to 5,
  "aiEvaluation": "short evaluation text",
  "missingFields": ["array of field names that are missing"],
  "heroDishSignature": "signature dish if known or null",
  "cuisineType": "cuisine type or null",
  "mealTimes": "meal times if known or null"
}

WOW-Factor categories include: rooftop restaurants, spectacular views, unique architecture, hidden entrances/courtyards, historical heritage, live entertainment, interactive dining, unique cocktail experiences.
Local Favorites include: places frequented by locals, substantial local language reviews, authentic local dining, shared dining, traditional food experiences.

Only include categories based on evidence. Do not invent facts. Score from -5 (not suitable) to +5 (excellent match).`;

  return generateJson(prompt);
};

const structureRestaurantData = async ({ placeDetails, aiEvaluation }) => {
  const prompt = `Structure the following restaurant information into the Hidden Foodspots data format. Use null for any missing information. Do not invent facts.

Place details: ${JSON.stringify(placeDetails || {})}
AI evaluation: ${JSON.stringify(aiEvaluation || {})}

Return a JSON object with these fields:
{
  "restaurantName": string or null,
  "address": string or null,
  "postalCode": string or null,
  "cuisineType": string or null,
  "mealTimes": string or null,
  "openingHours": object or null,
  "googleRating": number or null,
  "phoneReservation": string or null,
  "publicEmail": string or null,
  "officialWebsite": string or null,
  "googleMapsLink": string or null,
  "wowFactorCategories": array of strings,
  "heroDishSignature": string or null,
  "latitude": number or null,
  "longitude": number or null,
  "missingFields": array of strings
}`;

  return generateJson(prompt);
};

module.exports = { isConfigured, generateJson, evaluateRestaurant, structureRestaurantData };
