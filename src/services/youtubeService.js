'use strict';

const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const isConfigured = () => Boolean(env.youtubeDataApiKey);

const searchRestaurantVideos = async (restaurantName, city) => {
  if (!isConfigured()) return [];
  const query = `${restaurantName} ${city || ''} restaurant`.trim();
  const params = new URLSearchParams({
    q: query,
    part: 'snippet',
    type: 'video',
    maxResults: '5',
    key: env.youtubeDataApiKey,
  });
  const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`);
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    const message = payload?.error?.message || `YouTube request failed (${response.status})`;
    throw ApiError.serviceUnavailable(`YouTube error: ${message}`);
  }
  const items = payload.items || [];
  return items.map((item) => ({
    videoId: item.id?.videoId,
    title: item.snippet?.title,
    channelTitle: item.snippet?.channelTitle,
    thumbnailUrl: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url,
    publishedAt: item.snippet?.publishedAt,
    url: item.id?.videoId ? `https://www.youtube.com/watch?v=${item.id.videoId}` : null,
  })).filter((v) => v.url);
};

module.exports = { isConfigured, searchRestaurantVideos };
