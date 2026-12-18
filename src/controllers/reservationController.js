'use strict';

const restaurantModel = require('../models/restaurantModel');
const reservationModel = require('../models/reservationModel');
const restaurantService = require('../services/restaurantService');
const notificationService = require('../services/notificationService');
const asyncHandler = require('../utils/asyncHandler');
const { success, created, paginated } = require('../utils/response');
const { getPagination, buildPagination } = require('../utils/pagination');
const ApiError = require('../utils/ApiError');
const { ROLES, RESERVATION_STATUS } = require('../config/constants');
const { normalizeTime, hoursUntil } = require('../utils/dateTime');

const ALLOWED_TRANSITIONS = {
  pending: ['confirmed', 'declined', 'cancelled'],
  confirmed: ['completed', 'cancelled'],
  declined: [],
  cancelled: [],
  completed: [],
};

const create = asyncHandler(async (req, res) => {
  const restaurant = await restaurantModel.findById(req.body.restaurantId);
  if (!restaurant) throw ApiError.notFound('Restaurant not found');

  const tablesCount = req.body.tablesCount ?? 1;
  const { settings } = await restaurantService.assertReservationAllowed({
    restaurant,
    date: req.body.reservationDate,
    time: req.body.reservationTime,
    partySize: req.body.partySize,
    tablesCount,
  });

  // Booking cut-off: reject requests inside the restaurant's lead-time buffer.
  if (hoursUntil(req.body.reservationDate, req.body.reservationTime) < settings.min_notice_hours) {
    throw ApiError.badRequest(
      `Reservations require at least ${settings.min_notice_hours} hour(s) notice`,
    );
  }

  const reservation = await reservationModel.create({
    customerId: req.user.id,
    restaurantId: restaurant.id,
    reservationDate: req.body.reservationDate,
    reservationTime: normalizeTime(req.body.reservationTime),
    partySize: req.body.partySize,
    tablesCount,
    specialRequest: req.body.specialRequest || null,
    maxGuests: settings.max_guests_per_slot,
    maxTables: settings.max_tables_per_slot ?? 10,
    pendingBlocksCapacity: settings.pending_blocks_capacity !== false,
    autoConfirm: settings.auto_confirm,
  });

  const detail = await reservationModel.findById(reservation.id);
  void notificationService.sendToUser(req.user.id, {
    title: 'Booking submitted',
    body: `Your table request at ${restaurant.name} is ${detail.status}.`,
    data: { type: 'reservation', id: detail.id, status: detail.status },
  });
  if (restaurant.owner_id) {
    void notificationService.sendToUser(restaurant.owner_id, {
      title: 'New booking request',
      body: `${detail.customer_name || 'A customer'} requested a table at ${restaurant.name}.`,
      data: { type: 'reservation', id: detail.id, status: detail.status },
    });
  }
  void notificationService.sendToRole('admin', {
    title: 'New booking request',
    body: `${detail.customer_name || 'A customer'} requested a table at ${restaurant.name}.`,
    data: { type: 'reservation', id: detail.id, status: detail.status },
  });
  return created(res, detail, 'Reservation request submitted successfully');
});

const listMine = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const { reservations, total } = await reservationModel.listForCustomer(req.user.id, {
    status: req.query.status || null,
    limit,
    offset,
  });
  return paginated(res, reservations, buildPagination({ page, limit, total }));
});

const getOne = asyncHandler(async (req, res) => {
  const reservation = await reservationModel.findById(req.params.id);
  if (!reservation) throw ApiError.notFound('Reservation not found');

  if (req.user.role === ROLES.CUSTOMER && reservation.customer_id !== req.user.id) {
    throw ApiError.forbidden('You can only view your own reservations');
  }

  if (req.user.role === ROLES.OWNER) {
    await restaurantService.getOwnedRestaurant(req.user.id, reservation.restaurant_id);
  }

  return success(res, reservation);
});

const cancelMine = asyncHandler(async (req, res) => {
  const reservation = await reservationModel.findById(req.params.id);
  if (!reservation) throw ApiError.notFound('Reservation not found');
  if (reservation.customer_id !== req.user.id) {
    throw ApiError.forbidden('You can only cancel your own reservations');
  }
  if (!['pending', 'confirmed'].includes(reservation.status)) {
    throw ApiError.badRequest(`A ${reservation.status} reservation cannot be cancelled`);
  }

  await reservationModel.cancelByCustomer(reservation.id, req.user.id);
  return success(res, await reservationModel.findById(reservation.id), 'Reservation cancelled');
});

const listOwnerReservations = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(
    req.user.id,
    req.params.restaurantId,
  );
  const { page, limit, offset } = getPagination(req.query);
  const { reservations, total } = await reservationModel.listForRestaurant(restaurant.id, {
    status: req.query.status || null,
    dateFrom: req.query.dateFrom || null,
    dateTo: req.query.dateTo || null,
    limit,
    offset,
  });
  return paginated(res, reservations, buildPagination({ page, limit, total }));
});

const updateByOwner = asyncHandler(async (req, res) => {
  const reservation = await reservationModel.findById(req.params.id);
  if (!reservation) throw ApiError.notFound('Reservation not found');
  await restaurantService.getOwnedRestaurant(req.user.id, reservation.restaurant_id);

  const { status, ownerNote, reservationDate, reservationTime, partySize, tablesCount } =
    req.body;

  if (status && status !== reservation.status) {
    const allowed = ALLOWED_TRANSITIONS[reservation.status] || [];
    if (!allowed.includes(status)) {
      throw ApiError.badRequest(
        `Cannot change a ${reservation.status} reservation to ${status}`,
      );
    }
  }

  const nextDate = reservationDate || reservation.reservation_date;
  const nextTime = normalizeTime(reservationTime || reservation.reservation_time);
  const nextPartySize = partySize || reservation.party_size;
  const rescheduled =
    nextDate !== reservation.reservation_date ||
    nextTime !== normalizeTime(reservation.reservation_time) ||
    Number(nextPartySize) !== Number(reservation.party_size);

  if (rescheduled) {
    if (!['pending', 'confirmed'].includes(reservation.status)) {
      throw ApiError.badRequest('Only active reservations can be rescheduled');
    }

    const restaurant = await restaurantModel.findById(reservation.restaurant_id);
    const { settings } = await restaurantService.assertReservationAllowed({
      restaurant,
      date: nextDate,
      time: nextTime,
      partySize: Number(nextPartySize),
    });

    const usage = await reservationModel.countSlotUsage(
      reservation.restaurant_id,
      nextDate,
      nextTime,
      {
        excludeId: reservation.id,
        pendingBlocksCapacity: settings.pending_blocks_capacity !== false,
      },
    );
    if (
      usage.booked_seats + Number(nextPartySize) > settings.max_guests_per_slot ||
      usage.booked_tables + Number(tablesCount || reservation.tables_count || 1) >
        (settings.max_tables_per_slot ?? 10)
    ) {
      throw ApiError.conflict('The selected slot does not have enough remaining capacity');
    }
  }

  const updated = await reservationModel.updateByOwner(
    reservation.id,
    {
      status,
      owner_note: ownerNote,
      reservation_date: rescheduled ? nextDate : undefined,
      reservation_time: rescheduled ? nextTime : undefined,
      party_size: rescheduled ? Number(nextPartySize) : undefined,
      tables_count: tablesCount ? Number(tablesCount) : undefined,
    },
    req.user.id,
  );

  if (status && status !== reservation.status) {
    void notificationService.sendToUser(reservation.customer_id, {
      title: 'Booking updated',
      body: `Your booking at ${reservation.restaurant_name} is now ${status}.`,
      data: { type: 'reservation', id: reservation.id, status },
    });
  }
  return success(res, updated, 'Reservation updated successfully');
});

const listAll = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const { reservations, total } = await reservationModel.listAll({
    status: req.query.status || null,
    search: req.query.search || null,
    restaurantId: req.query.restaurantId || null,
    dateFrom: req.query.dateFrom || null,
    dateTo: req.query.dateTo || null,
    limit,
    offset,
  });
  return paginated(res, reservations, buildPagination({ page, limit, total }));
});

const adminUpdate = asyncHandler(async (req, res) => {
  const reservation = await reservationModel.findById(req.params.id);
  if (!reservation) throw ApiError.notFound('Reservation not found');

  const updated = await reservationModel.updateByOwner(
    reservation.id,
    { status: req.body.status, owner_note: req.body.ownerNote },
    req.user.id,
  );
  if (req.body.status && req.body.status !== reservation.status) {
    void notificationService.sendToUser(reservation.customer_id, {
      title: 'Booking updated',
      body: `Your booking at ${reservation.restaurant_name} is now ${req.body.status}.`,
      data: { type: 'reservation', id: reservation.id, status: req.body.status },
    });
  }
  return success(res, updated, 'Reservation updated successfully');
});

module.exports = {
  create,
  listMine,
  getOne,
  cancelMine,
  listOwnerReservations,
  updateByOwner,
  listAll,
  adminUpdate,
};
