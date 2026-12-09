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

const PHOTO_CATEGORIES = Object.freeze(['cover', 'gallery', 'food', 'interior', 'event']);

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
  TRANSLATABLE_FIELDS,
  LANGUAGE_CODES,
  SORT_OPTIONS,
};
