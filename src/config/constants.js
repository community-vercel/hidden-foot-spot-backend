'use strict';

const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  OWNER: 'owner',
  ADMIN: 'admin',
});

const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
});

const RESTAURANT_STATUS = Object.freeze({
  DRAFT: 'draft',
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SUSPENDED: 'suspended',
});

const RESERVATION_STATUS = Object.freeze({
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  DECLINED: 'declined',
  CANCELLED: 'cancelled',
  COMPLETED: 'completed',
});

const EVENT_STATUS = Object.freeze({
  DRAFT: 'draft',
  PUBLISHED: 'published',
  CANCELLED: 'cancelled',
  COMPLETED: 'completed',
});

const EVENT_BOOKING_STATUS = Object.freeze({
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  CANCELLED: 'cancelled',
});

const REPORT_STATUS = Object.freeze({
  OPEN: 'open',
  RESOLVED: 'resolved',
  DISMISSED: 'dismissed',
});

// Gallery categories. The last three legacy values remain valid for old rows.
const PHOTO_CATEGORIES = Object.freeze([
  'cover',
  'atmosphere',
  'dishes',
  'tasting_dishes',
  'interior',
  'menu_photos',
  'x_factor',
  'guest',
  'gallery',
  'food',
  'event',
]);

const PHOTO_MODERATION_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
});

const PHOTO_SOURCES = Object.freeze({
  OWNER: 'owner',
  GUEST: 'guest',
});

const X_FACTOR_CATEGORIES = Object.freeze([
  { code: 'courtyard_garden_rooftop', label: 'Unique Courtyard Garden or Rooftop Terrace' },
  { code: 'hidden_backyard_patio', label: 'Hidden Backyard or Patio' },
  { code: 'spectacular_view', label: 'Spectacular View / Height' },
  { code: 'unique_interior', label: 'Unique Artwork or Striking Interior' },
  { code: 'secret_location_entrance', label: 'Unique Location or Secret Entrance' },
  { code: 'remarkable_story', label: 'Remarkable History or Story' },
  { code: 'historical_heritage', label: 'Historical Heritage & Legacy' },
  { code: 'hotel_restaurant', label: 'Exclusive Hotel Restaurant' },
  { code: 'live_culture_entertainment', label: 'Live Culture & Entertainment' },
  { code: 'wine_cellar', label: 'Extensive or Exclusive Wine Cellar' },
  { code: 'craft_beverage_pairing', label: 'Craft Beverage or Cocktail Pairing' },
  { code: 'tableside_cooking', label: 'Table-side Cooking & Show' },
  { code: 'chefs_table', label: 'Chef’s Table Experience' },
  { code: 'traditional_feast', label: 'Traditional Feast or Shared Dining' },
  { code: 'creator_table', label: 'Content Creator / Instagram Table' },
  { code: 'special_tasting_menu', label: 'Special Tasting / Fixed Menu' },
  { code: 'secret_mystery', label: 'Secret Mystery Option' },
]);

const X_FACTOR_CODES = Object.freeze(X_FACTOR_CATEGORIES.map((item) => item.code));

const CAPACITY_BASES = Object.freeze(['seats', 'tables']);

const TASTING_COURSE_TYPES = Object.freeze([
  'welcome',
  'amuse',
  'starter',
  'main',
  'dessert',
  'drink',
  'course',
  'other',
]);

const PAYMENT_MODES = Object.freeze({
  PAY_ON_SITE: 'pay_on_site',
});

const TRANSLATABLE_FIELDS = Object.freeze({
  restaurant: ['name', 'description'],
  menu_category: ['name', 'description'],
  menu_item: ['name', 'description'],
  event: ['title', 'description'],
  cuisine: ['name'],
  content_block: ['title', 'content'],
});

const LANGUAGE_CODES = Object.freeze([
  'en', 'vi', 'th', 'km', 'lo', 'zh', 'es', 'nl', 'de', 'pt', 'fr',
]);

const SORT_OPTIONS = Object.freeze({
  newest: 'r.created_at DESC',
  rating: 'r.google_rating DESC NULLS LAST, r.created_at DESC',
  name: 'r.name ASC',
  featured: 'r.is_featured DESC, r.created_at DESC',
});

module.exports = {
  ROLES,
  USER_STATUS,
  RESTAURANT_STATUS,
  RESERVATION_STATUS,
  EVENT_STATUS,
  EVENT_BOOKING_STATUS,
  REPORT_STATUS,
  PHOTO_CATEGORIES,
  PHOTO_MODERATION_STATUS,
  PHOTO_SOURCES,
  X_FACTOR_CATEGORIES,
  X_FACTOR_CODES,
  CAPACITY_BASES,
  TASTING_COURSE_TYPES,
  PAYMENT_MODES,
  TRANSLATABLE_FIELDS,
  LANGUAGE_CODES,
  SORT_OPTIONS,
};
