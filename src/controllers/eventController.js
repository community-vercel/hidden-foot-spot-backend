'use strict';

const env = require('../config/env');
const eventModel = require('../models/eventModel');
const restaurantModel = require('../models/restaurantModel');
const restaurantService = require('../services/restaurantService');
const localizationService = require('../services/localizationService');
const notificationService = require('../services/notificationService');
const asyncHandler = require('../utils/asyncHandler');
const { success, created, paginated } = require('../utils/response');
const { getPagination, buildPagination } = require('../utils/pagination');
const ApiError = require('../utils/ApiError');
const { slugify } = require('../utils/slugify');
const { ROLES, EVENT_STATUS } = require('../config/constants');

const langOf = (req) => req.query.lang || env.defaultLanguage;

const canSeeUnpublished = (req, event) =>
  req.user &&
  (req.user.role === ROLES.ADMIN ||
    (req.user.role === ROLES.OWNER && event.restaurant_owner_id === req.user.id));

const findOwnerEvent = async (userId, eventId) => {
  const event = await eventModel.findById(eventId);
  if (!event) throw ApiError.notFound('Event not found');
  await restaurantService.getOwnedRestaurant(userId, event.restaurant_id);
  return event;
};

const findUniqueSlug = async (title) => {
  const base = slugify(title) || 'event';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = `${base}-${Math.random().toString(36).slice(2, 8)}`;
    const existing = await require('../config/database').query(
      'SELECT 1 FROM events WHERE slug = $1',
      [candidate],
    );
    if (existing.rowCount === 0) return candidate;
  }
  throw ApiError.conflict('Could not generate a unique event URL');
};

// ---------------------------------------------------------------------------
// Public
// ---------------------------------------------------------------------------
const list = asyncHandler(async (req, res) => {
  const { page, limit } = getPagination(req.query);
  const { events, total } = await eventModel.list({
    page,
    limit,
    search: req.query.search || null,
    city: req.query.city || null,
    cuisine: req.query.cuisine || null,
    restaurantId: req.query.restaurantId || null,
    dateFrom: req.query.dateFrom || null,
    dateTo: req.query.dateTo || null,
    includePast: req.query.includePast === 'true',
    sort: req.query.sort || 'date',
    status: EVENT_STATUS.PUBLISHED,
  });

  await localizationService.localizeEvents(events, langOf(req));
  return paginated(res, events, buildPagination({ page, limit, total }));
});

const detail = asyncHandler(async (req, res) => {
  const event = await eventModel.getDetail(req.params.identifier);
  if (!event) throw ApiError.notFound('Event not found');

  if (event.status !== EVENT_STATUS.PUBLISHED) {
    const restaurant = await restaurantModel.findById(event.restaurant_id);
    const privileged =
      req.user &&
      (req.user.role === ROLES.ADMIN ||
        (req.user.role === ROLES.OWNER && restaurant && restaurant.owner_id === req.user.id));
    if (!privileged) throw ApiError.notFound('Event not found');
  }

  await localizationService.localizeEvents([event], langOf(req));
  return success(res, event);
});

// ---------------------------------------------------------------------------
// Customer event bookings
// ---------------------------------------------------------------------------
const bookTickets = asyncHandler(async (req, res) => {
  const event = await eventModel.findById(req.params.id);
  if (!event) throw ApiError.notFound('Event not found');
  if (event.status !== EVENT_STATUS.PUBLISHED) {
    throw ApiError.badRequest('This event is not open for booking');
  }

  const booking = await eventModel.createBooking({
    eventId: event.id,
    customerId: req.user.id,
    items: req.body.items,
    attendees: req.body.attendees || [],
    specialRequest: req.body.specialRequest || null,
  });

  void notificationService.sendToUser(req.user.id, {
    title: 'Ticket booking submitted',
    body: `Your ticket request for ${event.title} is ${booking.status}.`,
    data: { type: 'event_booking', id: booking.id, status: booking.status },
  });
  const restaurant = await restaurantModel.findById(event.restaurant_id);
  if (restaurant && restaurant.owner_id) {
    void notificationService.sendToUser(restaurant.owner_id, {
      title: 'New ticket booking',
      body: `${booking.customer_name || 'A customer'} booked tickets for ${event.title}.`,
      data: { type: 'event_booking', id: booking.id, status: booking.status },
    });
  }
  void notificationService.sendToRole('admin', {
    title: 'New ticket booking',
    body: `${booking.customer_name || 'A customer'} booked tickets for ${event.title}.`,
    data: { type: 'event_booking', id: booking.id, status: booking.status },
  });

  return created(res, booking, 'Ticket reservation submitted successfully');
});

const listMyBookings = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const { bookings, total } = await eventModel.listBookingsForCustomer(req.user.id, {
    status: req.query.status || null,
    limit,
    offset,
  });
  return paginated(res, bookings, buildPagination({ page, limit, total }));
});

const getBooking = asyncHandler(async (req, res) => {
  const booking = await eventModel.findBookingById(req.params.id);
  if (!booking) throw ApiError.notFound('Booking not found');

  if (req.user.role === ROLES.CUSTOMER && booking.customer_id !== req.user.id) {
    throw ApiError.forbidden('You can only view your own bookings');
  }
  if (req.user.role === ROLES.OWNER) {
    await restaurantService.getOwnedRestaurant(req.user.id, booking.restaurant_id);
  }

  return success(res, booking);
});

const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await eventModel.findBookingById(req.params.id);
  if (!booking) throw ApiError.notFound('Booking not found');
  if (booking.customer_id !== req.user.id) {
    throw ApiError.forbidden('You can only cancel your own bookings');
  }
  if (booking.status === 'cancelled') {
    throw ApiError.badRequest('This booking is already cancelled');
  }

  const updated = await eventModel.updateBookingStatus(booking.id, 'cancelled');
  return success(res, updated, 'Ticket reservation cancelled');
});

// ---------------------------------------------------------------------------
// Owner
// ---------------------------------------------------------------------------
const listOwnerEvents = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(
    req.user.id,
    req.params.restaurantId,
  );
  const { page, limit, offset } = getPagination(req.query);
  const { events, total } = await eventModel.listForRestaurant(restaurant.id, {
    status: req.query.status || null,
    search: req.query.search || null,
    limit,
    offset,
  });
  return paginated(res, events, buildPagination({ page, limit, total }));
});

const createEvent = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnedRestaurant(
    req.user.id,
    req.params.restaurantId,
  );

  const event = await eventModel.create({
    restaurantId: restaurant.id,
    title: req.body.title,
    slug: await findUniqueSlug(req.body.title),
    description: req.body.description,
    coverImageUrl: req.body.coverImageUrl,
    eventDate: req.body.eventDate,
    startTime: req.body.startTime,
    endTime: req.body.endTime || null,
    status: req.body.status || EVENT_STATUS.DRAFT,
  });

  return created(res, await eventModel.getDetail(event.id), 'Event created successfully');
});

const getOwnerEvent = asyncHandler(async (req, res) => {
  await findOwnerEvent(req.user.id, req.params.id);
  return success(res, await eventModel.getDetail(req.params.id));
});

const updateEvent = asyncHandler(async (req, res) => {
  const event = await findOwnerEvent(req.user.id, req.params.id);

  const nextStatus = req.body.status || event.status;
  const updateData = {
    title: req.body.title,
    description: req.body.description,
    cover_image_url: req.body.coverImageUrl,
    event_date: req.body.eventDate,
    start_time: req.body.startTime,
    end_time: req.body.endTime,
    status: req.body.status,
    published_at:
      req.body.status === EVENT_STATUS.PUBLISHED && !event.published_at ? new Date() : undefined,
  };

  const nextDate = req.body.eventDate || event.event_date;
  const nextStart = req.body.startTime || event.start_time;
  const nextEnd = req.body.endTime !== undefined ? req.body.endTime : event.end_time;
  if (nextEnd && nextEnd <= nextStart) {
    throw ApiError.badRequest('Event end time must be after the start time');
  }

  const updated = await eventModel.update(event.id, updateData);
  return success(res, updated, `Event ${nextStatus === event.status ? 'updated' : `marked ${nextStatus}`}`);
});

const publishEvent = asyncHandler(async (req, res) => {
  const event = await findOwnerEvent(req.user.id, req.params.id);
  if (event.event_date < new Date().toISOString().slice(0, 10)) {
    throw ApiError.badRequest('Cannot publish an event in the past');
  }

  const updated = await eventModel.update(event.id, {
    status: EVENT_STATUS.PUBLISHED,
    published_at: new Date(),
  });
  return success(res, updated, 'Event published successfully');
});

const cancelEvent = asyncHandler(async (req, res) => {
  const event = await findOwnerEvent(req.user.id, req.params.id);
  const updated = await eventModel.update(event.id, { status: EVENT_STATUS.CANCELLED });
  return success(res, updated, 'Event cancelled');
});

const deleteEvent = asyncHandler(async (req, res) => {
  const event = await findOwnerEvent(req.user.id, req.params.id);
  const detail = await eventModel.getDetail(event.id);
  if (detail.booking_count > 0) {
    throw ApiError.conflict(
      'This event has ticket reservations. Cancel it instead of deleting it.',
    );
  }

  await eventModel.remove(event.id);
  return success(res, null, 'Event deleted successfully');
});

// ---------------------------------------------------------------------------
// Owner ticket types
// ---------------------------------------------------------------------------
const listTickets = asyncHandler(async (req, res) => {
  await findOwnerEvent(req.user.id, req.params.id);
  return success(res, await eventModel.getTicketTypes(req.params.id, { includeInactive: true }));
});

const createTicket = asyncHandler(async (req, res) => {
  await findOwnerEvent(req.user.id, req.params.id);
  const ticket = await eventModel.createTicketType({
    eventId: req.params.id,
    name: req.body.name,
    description: req.body.description,
    price: req.body.price,
    currency: req.body.currency,
    quantityTotal: req.body.quantityTotal,
    isActive: req.body.isActive,
    sortOrder: req.body.sortOrder,
  });
  return created(res, ticket, 'Ticket type created successfully');
});

const updateTicket = asyncHandler(async (req, res) => {
  const ticket = await eventModel.findTicketType(req.params.ticketId);
  if (!ticket) throw ApiError.notFound('Ticket type not found');
  await findOwnerEvent(req.user.id, ticket.event_id);

  if (
    req.body.quantityTotal !== undefined &&
    req.body.quantityTotal < ticket.quantity_sold
  ) {
    throw ApiError.badRequest(
      `Quantity cannot be lower than the ${ticket.quantity_sold} ticket(s) already sold`,
    );
  }

  const updated = await eventModel.updateTicketType(ticket.id, {
    name: req.body.name,
    description: req.body.description,
    price: req.body.price,
    currency: req.body.currency,
    quantity_total: req.body.quantityTotal,
    is_active: req.body.isActive,
    sort_order: req.body.sortOrder,
  });
  return success(res, updated, 'Ticket type updated successfully');
});

const deleteTicket = asyncHandler(async (req, res) => {
  const ticket = await eventModel.findTicketType(req.params.ticketId);
  if (!ticket) throw ApiError.notFound('Ticket type not found');
  await findOwnerEvent(req.user.id, ticket.event_id);

  if (ticket.quantity_sold > 0) {
    throw ApiError.conflict('Cannot delete a ticket type that already has reservations');
  }

  await eventModel.deleteTicketType(ticket.id);
  return success(res, null, 'Ticket type deleted successfully');
});

// ---------------------------------------------------------------------------
// Owner bookings
// ---------------------------------------------------------------------------
const listEventBookings = asyncHandler(async (req, res) => {
  await findOwnerEvent(req.user.id, req.params.id);
  const { page, limit, offset } = getPagination(req.query);
  const { bookings, total } = await eventModel.listBookingsForEvent(req.params.id, {
    status: req.query.status || null,
    limit,
    offset,
  });
  return paginated(res, bookings, buildPagination({ page, limit, total }));
});

const updateBookingStatusByOwner = asyncHandler(async (req, res) => {
  const booking = await eventModel.findBookingById(req.params.id);
  if (!booking) throw ApiError.notFound('Booking not found');
  await restaurantService.getOwnedRestaurant(req.user.id, booking.restaurant_id);

  const updated = await eventModel.updateBookingStatus(booking.id, req.body.status, {
    handledBy: req.user.id,
    ownerNote: req.body.ownerNote || null,
  });
  if (req.body.status && req.body.status !== booking.status) {
    void notificationService.sendToUser(booking.customer_id, {
      title: 'Ticket booking updated',
      body: `Your ticket booking for ${booking.event_title} is now ${req.body.status}.`,
      data: { type: 'event_booking', id: booking.id, status: req.body.status },
    });
  }
  return success(res, updated, 'Booking updated successfully');
});

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
const listAllEvents = asyncHandler(async (req, res) => {
  const { page, limit } = getPagination(req.query);
  const { events, total } = await eventModel.list({
    page,
    limit,
    search: req.query.search || null,
    restaurantId: req.query.restaurantId || null,
    status: req.query.status || null,
    includeAllStatuses: true,
    includePast: req.query.includePast === 'true',
    sort: 'newest',
  });
  return paginated(res, events, buildPagination({ page, limit, total }));
});

const adminGetEvent = asyncHandler(async (req, res) => {
  const event = await eventModel.getDetail(req.params.id);
  if (!event) throw ApiError.notFound('Event not found');
  return success(res, event);
});

const adminUpdateEventStatus = asyncHandler(async (req, res) => {
  const event = await eventModel.findById(req.params.id);
  if (!event) throw ApiError.notFound('Event not found');

  const updated = await eventModel.update(event.id, {
    status: req.body.status,
    published_at:
      req.body.status === EVENT_STATUS.PUBLISHED && !event.published_at ? new Date() : undefined,
  });
  return success(res, updated, 'Event status updated successfully');
});

const adminListBookings = asyncHandler(async (req, res) => {
  const { page, limit, offset } = getPagination(req.query);
  const { bookings, total } = await eventModel.listAllBookings({
    status: req.query.status || null,
    search: req.query.search || null,
    limit,
    offset,
  });
  return paginated(res, bookings, buildPagination({ page, limit, total }));
});

const adminUpdateBookingStatus = asyncHandler(async (req, res) => {
  const booking = await eventModel.findBookingById(req.params.id);
  if (!booking) throw ApiError.notFound('Booking not found');

  const updated = await eventModel.updateBookingStatus(booking.id, req.body.status, {
    handledBy: req.user.id,
    ownerNote: req.body.ownerNote || null,
  });
  if (req.body.status && req.body.status !== booking.status) {
    void notificationService.sendToUser(booking.customer_id, {
      title: 'Ticket booking updated',
      body: `Your ticket booking for ${booking.event_title} is now ${req.body.status}.`,
      data: { type: 'event_booking', id: booking.id, status: req.body.status },
    });
  }
  return success(res, updated, 'Booking updated successfully');
});

module.exports = {
  list,
  detail,
  bookTickets,
  listMyBookings,
  getBooking,
  cancelBooking,
  listOwnerEvents,
  createEvent,
  getOwnerEvent,
  updateEvent,
  publishEvent,
  cancelEvent,
  deleteEvent,
  listTickets,
  createTicket,
  updateTicket,
  deleteTicket,
  listEventBookings,
  updateBookingStatusByOwner,
  listAllEvents,
  adminGetEvent,
  adminUpdateEventStatus,
  adminListBookings,
  adminUpdateBookingStatus,
};
