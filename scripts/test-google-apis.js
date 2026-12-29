'use strict';

// Quick check for the Google API keys used by Auto-Scout.
// Run from backend/: node scripts/test-google-apis.js
require('dotenv').config();
const env = require('../src/config/env');

const line = (name, ok, detail) => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} | ${name} | ${detail}`);
};

const testPlaces = async () => {
  if (!env.googleMapsApiKey) return line('Places', false, 'GOOGLE_MAPS_API_KEY is empty');
  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.googleMapsApiKey,
        'X-Goog-FieldMask': 'places.id,places.displayName',
      },
      body: JSON.stringify({ textQuery: 'restaurant, Paris, France', includedType: 'restaurant' }),
    });
    const body = await res.json().catch(() => null);
    const ok = res.ok && Array.isArray(body?.places);
    line('Places', ok, ok ? `results: ${body.places.length}` : (body?.error?.message || `HTTP ${res.status}`));
  } catch (e) {
    line('Places', false, e.message);
  }
};

const testGemini = async () => {
  if (!env.geminiApiKey) return line('Gemini', false, 'GOOGLE_GEMINI_API_KEY is empty');
  const models = [env.geminiModel, 'gemini-2.5-flash', 'gemini-3.8-flash'];
  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.geminiApiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: 'Return JSON: {"ok":true}' }] }] }),
        },
      );
      const body = await res.json().catch(() => null);
      const ok = res.ok && Boolean(body?.candidates?.[0]?.content?.parts?.[0]?.text);
      const detail = ok ? 'responded' : (body?.error?.message || `HTTP ${res.status}`);
      line(`Gemini ${model}`, ok, detail);
    } catch (e) {
      line(`Gemini ${model}`, false, e.message);
    }
  }
};

const testYouTube = async () => {
  if (!env.youtubeDataApiKey) return line('YouTube', false, 'YOUTUBE_DATA_API_KEY is empty (optional)');
  try {
    const params = new URLSearchParams({ q: 'restaurant', part: 'snippet', type: 'video', maxResults: '1', key: env.youtubeDataApiKey });
    const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
    const body = await res.json().catch(() => null);
    const ok = res.ok && Array.isArray(body?.items);
    line('YouTube', ok, ok ? `items: ${body.items.length}` : (body?.error?.message || `HTTP ${res.status}`));
  } catch (e) {
    line('YouTube', false, e.message);
  }
};

(async () => {
  await testPlaces();
  await testGemini();
  await testYouTube();
})();
