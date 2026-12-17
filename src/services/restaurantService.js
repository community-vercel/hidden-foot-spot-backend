'use strict';

const env = require('../config/env');
const restaurantModel = require('../models/restaurantModel');
const reservationModel = require('../models/reservationModel');
const ApiError = require('../utils/ApiError');
const {
  buildSlots,
  dayOfWeek,
  normalizeTime,
  toMinutes,
  hoursUntil,
} = require('../utils/dateTime');

const getOwnedRestaurant = async (userId, restaurantId = null) => {
  if (restaurantId) {
    const restaurant = await restaurantModel.findById(restaurantId);
    if (!restaurant) throw ApiError.notFound('Restaurant not found');
    if (restaurant.owner_id !== userId) {
      throw ApiError.forbidden('You do not own this restaurant');
    }
    return restaurant;
  }

  const restaurants = await restaurantModel.findByOwnerId(userId);
  if (!restaurants.length) {
    throw ApiError.notFound('Create a restaurant profile first');
  }
  return restaurants[0];
};

const getProfileCompletion = async (restaurant) => {
  const [cuisines, photos, hours, menuCounts] = await Promise.all([
    restaurantModel.getCuisines(restaurant.id),
    restaurantModel.getPhotos(restaurant.id, { approvedOnly: true }),
    restaurantModel.getOpeningHours(restaurant.id),
    restaurantModel.getMenu(restaurant.id, { includeUnavailable: true }),
  ]);

  const menuItems = menuCounts.flatMap((category) => category.items);
  const checks = [
    { key: 'name', complete: Boolean(restaurant.name) },
    { key: 'description', complete: Boolean(restaurant.description && restaurant.description.length >= 30) },
    { key: 'cuisines', complete: cuisines.length > 0 },
    { key: 'country_of_origin', complete: Boolean(restaurant.country_of_origin) },
    { key: 'address', complete: Boolean(restaurant.address_line) },
    { key: 'city', complete: Boolean(restaurant.city) },
    { key: 'country', complete: Boolean(restaurant.country) },
    { key: 'google_maps_url', complete: Boolean(restaurant.google_maps_url) },
    {
      key: 'contact',
      complete: Boolean(
        restaurant.phone || restaurant.email || restaurant.whatsapp_number || restaurant.zalo_number,
      ),
    },
    { key: 'cover_image', complete: Boolean(restaurant.cover_image_url) },
    { key: 'gallery', complete: photos.length >= 3 },
    { key: 'opening_hours', complete: hours.length > 0 },
    { key: 'menu', complete: menuItems.length > 0 },
  ];

  const completed = checks.filter((check) => check.complete).length;
  const missing = checks.filter((check) => !check.complete).map((check) => check.key);

  return {
    percentage: Math.round((completed / checks.length) * 100),
    completed,
    total: checks.length,
    missing,
    is_complete: missing.length === 0,
  };
};

const ensureProfileComplete = async (restaurant) => {
  const completion = await getProfileCompletion(restaurant);
  if (!completion.is_complete) {
    throw ApiError.badRequest('Restaurant profile is incomplete', {
      missing: completion.missing,
      completion,
    });
  }
  return completion;
};

/**
 * Build bookable slots for a date with seat occupancy.
 * Date/time values are treated as the restaurant's local wall-clock time.
 */
const getAvailability = async (restaurant, date) => {
  const initialSettings = await restaurantModel.getReservationSettings(restaurant.id);
  const [openingHours, occupancy] = await Promise.all([
    restaurantModel.getOpeningHours(restaurant.id),
    reservationModel.getSlotOccupancy(restaurant.id, date, {
      pendingBlocksCapacity: initialSettings.pending_blocks_capacity !== false,
    }),
  ]);
  const settings = initialSettings;

  const day = dayOfWeek(date);
  const dayHours = openingHours.find((row) => Number(row.day_of_week) === day);
  const isOpen = Boolean(dayHours && !dayHours.is_closed);
  const enabled =
    restaurant.status === 'approved' && restaurant.reservation_enabled && settings.is_enabled;

  if (!isOpen || !enabled) {
    return {
      date,
      day_of_week: day,
      is_open: isOpen,
      reservations_enabled: enabled,
      settings,
      slots: [],
      reason: !isOpen
        ? 'The restaurant is closed on this date'
        : 'Reservations are not available for this restaurant',
    };
  }

  const occupancyMap = occupancy.reduce((acc, row) => {
    acc[row.time] = {
      seats: Number(row.booked_seats ?? row.booked ?? 0),
      tables: Number(row.booked_tables ?? 0),
    };
    return acc;
  }, {});

  const maxGuests = settings.max_guests_per_slot;
  const maxTables = settings.max_tables_per_slot ?? 10;
  const capacityBasis = settings.capacity_basis || 'seats';
  const pendingBlocksCapacity = settings.pending_blocks_capacity !== false;
  const minNoticeHours = settings.min_notice_hours;
  const advanceDays = settings.advance_booking_days;
  const now = new Date();
  const targetDate = new Date(`${date}T12:00:00Z`);
  const daysAhead = Math.floor((targetDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  const withinAdvanceWindow = daysAhead <= advanceDays;

  const times = buildSlots({
    openTime: dayHours.open_time,
    closeTime: dayHours.close_time,
    slotDuration: settings.slot_duration_minutes,
  });

  const slots = times.map((time) => {
    const used = occupancyMap[time] || { seats: 0, tables: 0 };
    const remainingSeats = Math.max(maxGuests - used.seats, 0);
    const remainingTables = Math.max(maxTables - used.tables, 0);
    const remaining = capacityBasis === 'tables' ? remainingTables : remainingSeats;
    const noticeOk = hoursUntil(date, time) >= minNoticeHours;
    const hasRoom = remainingSeats > 0 && remainingTables > 0;
    return {
      time,
      booked: capacityBasis === 'tables' ? used.tables : used.seats,
      booked_seats: used.seats,
      booked_tables: used.tables,
      remaining,
      remaining_seats: remainingSeats,
      remaining_tables: remainingTables,
      is_available: hasRoom && noticeOk && withinAdvanceWindow,
      reason: !noticeOk
        ? `Reservations require at least ${minNoticeHours} hour(s) notice`
        : !withinAdvanceWindow
          ? 'Outside the booking window'
          : !hasRoom
            ? 'Fully booked'
            : null,
    };
  });

  return {
    date,
    day_of_week: day,
    is_open: true,
    reservations_enabled: true,
    opening_time: normalizeTime(dayHours.open_time),
    closing_time: normalizeTime(dayHours.close_time),
    settings: {
      ...settings,
      max_party_size: settings.max_party_size,
      capacity_basis: capacityBasis,
      max_tables_per_slot: maxTables,
      pending_blocks_capacity: pendingBlocksCapacity,
    },
    slots,
  };
};

const assertReservationAllowed = async ({
  restaurant,
  date,
  time,
  partySize,
  tablesCount = 1,
}) => {
  if (restaurant.status !== 'approved') {
    throw ApiError.badRequest('This restaurant is not currently accepting reservations');
  }

  const settings = await restaurantModel.getReservationSettings(restaurant.id);
  if (!restaurant.reservation_enabled || !settings.is_enabled) {
    throw ApiError.badRequest('This restaurant is not currently accepting reservations');
  }
  if (partySize > settings.max_party_size) {
    throw ApiError.badRequest(
      `This restaurant accepts up to ${settings.max_party_size} guests per reservation`,
    );
  }

  const availability = await getAvailability(restaurant, date);
  if (!availability.is_open) {
    throw ApiError.badRequest(availability.reason || 'The restaurant is closed on this date');
  }

  const requested = normalizeTime(time);
  const slot = availability.slots.find((entry) => entry.time === requested);
  if (!slot) {
    throw ApiError.badRequest('The selected time is not a valid reservation slot');
  }
  if (!slot.is_available) {
    throw ApiError.conflict(slot.reason || 'The selected time is not available');
  }
  if (slot.remaining_seats < partySize) {
    throw ApiError.conflict(
      `Only ${slot.remaining_seats} seat(s) remain at ${requested}. Please choose another time.`,
    );
  }
  if (slot.remaining_tables < tablesCount) {
    throw ApiError.conflict(
      `Only ${slot.remaining_tables} table(s) remain at ${requested}. Please choose another time.`,
    );
  }

  // Guard against malformed times that still fall inside operating hours.
  const minutes = toMinutes(requested);
  if (minutes < toMinutes(availability.opening_time) || minutes >= toMinutes(availability.closing_time)) {
    throw ApiError.badRequest('The selected time is outside opening hours');
  }

  return { availability, slot, settings };
};

const getPublicBaseUrl = () => env.publicBaseUrl;

module.exports = {
  getOwnedRestaurant,
  getProfileCompletion,
  ensureProfileComplete,
  getAvailability,
  assertReservationAllowed,
  getPublicBaseUrl,
};
