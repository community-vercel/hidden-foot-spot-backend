'use strict';

const env = require('../config/env');
const translationModel = require('../models/translationModel');
const translationService = require('../services/translationService');

const applyFields = (entity, translations = {}, fields = []) => {
  for (const field of fields) {
    if (translations[field]) entity[field] = translations[field];
  }
  return entity;
};

const uniqueById = (items = []) => {
  const seen = new Map();
  for (const item of items) {
    if (item && item.id && !seen.has(item.id)) seen.set(item.id, item);
  }
  return [...seen.values()];
};

const getMaps = async (entityType, ids, locale) => {
  if (!locale || locale === env.defaultLanguage || !ids.length) return {};
  return translationModel.getMap(entityType, [...new Set(ids)], locale);
};

const localizeRestaurants = async (restaurants, locale) => {
  if (!locale || locale === env.defaultLanguage || !restaurants.length) return restaurants;

  await translationService.ensureEntityTranslations({
    entityType: 'restaurant',
    entities: restaurants,
    fields: ['name', 'description'],
    locale,
  });

  const cuisines = uniqueById(
    restaurants.flatMap((restaurant) => restaurant.cuisines || []),
  );
  await translationService.ensureEntityTranslations({
    entityType: 'cuisine',
    entities: cuisines,
    fields: ['name'],
    locale,
  });

  const restaurantMap = await getMaps('restaurant', restaurants.map((row) => row.id), locale);
  restaurants.forEach((restaurant) => {
    applyFields(restaurant, restaurantMap[restaurant.id], ['name', 'description']);
  });

  const cuisineMap = await getMaps('cuisine', cuisines.map((cuisine) => cuisine.id), locale);
  restaurants.forEach((restaurant) => {
    (restaurant.cuisines || []).forEach((cuisine) => {
      applyFields(cuisine, cuisineMap[cuisine.id], ['name']);
    });
  });

  return restaurants;
};

const localizeCuisines = async (cuisines, locale) => {
  if (!locale || locale === env.defaultLanguage || !cuisines.length) return cuisines;

  await translationService.ensureEntityTranslations({
    entityType: 'cuisine',
    entities: cuisines,
    fields: ['name'],
    locale,
  });

  const map = await getMaps('cuisine', cuisines.map((row) => row.id), locale);
  cuisines.forEach((cuisine) => applyFields(cuisine, map[cuisine.id], ['name']));
  return cuisines;
};

const localizeMenuItems = async (items, locale) => {
  if (!locale || locale === env.defaultLanguage || !items.length) return items;

  await translationService.ensureEntityTranslations({
    entityType: 'menu_item',
    entities: items,
    fields: ['name', 'description'],
    locale,
  });

  const map = await getMaps('menu_item', items.map((row) => row.id), locale);
  items.forEach((item) => applyFields(item, map[item.id], ['name', 'description']));
  return items;
};

const localizeEvents = async (events, locale) => {
  if (!locale || locale === env.defaultLanguage || !events.length) return events;

  await translationService.ensureEntityTranslations({
    entityType: 'event',
    entities: events,
    fields: ['title', 'description'],
    locale,
  });

  const map = await getMaps('event', events.map((row) => row.id), locale);
  events.forEach((event) => applyFields(event, map[event.id], ['title', 'description']));
  return events;
};

const localizeRestaurantDetail = async (detail, locale) => {
  if (!detail || !locale || locale === env.defaultLanguage) return detail;

  await localizeRestaurants([detail], locale);

  const categories = detail.menu || [];
  const items = categories.flatMap((category) => category.items || []);
  if (categories.length) {
    await translationService.ensureEntityTranslations({
      entityType: 'menu_category',
      entities: categories,
      fields: ['name', 'description'],
      locale,
    });
    const categoryMap = await getMaps(
      'menu_category',
      categories.map((category) => category.id),
      locale,
    );
    categories.forEach((category) =>
      applyFields(category, categoryMap[category.id], ['name', 'description']),
    );
  }
  if (items.length) await localizeMenuItems(items, locale);
  if ((detail.upcoming_events || []).length) {
    await localizeEvents(detail.upcoming_events, locale);
  }

  return detail;
};

const localizeContentBlocks = async (blocks, locale) => {
  if (!locale || locale === env.defaultLanguage || !blocks.length) return blocks;

  await translationService.ensureEntityTranslations({
    entityType: 'content_block',
    entities: blocks,
    fields: ['title', 'content'],
    locale,
  });

  const map = await getMaps('content_block', blocks.map((row) => row.id), locale);
  blocks.forEach((block) => applyFields(block, map[block.id], ['title', 'content']));
  return blocks;
};

module.exports = {
  localizeRestaurants,
  localizeCuisines,
  localizeMenuItems,
  localizeEvents,
  localizeRestaurantDetail,
  localizeContentBlocks,
};
