'use strict';

const { query, withTransaction } = require('../config/database');
const { buildUpdate } = require('../utils/queryBuilder');
const { eventBookingCode } = require('../utils/codes');
const ApiError = require('../utils/ApiError');

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PUBLIC_EVENT_SELECT = `
  SELECT e.*,
         r.name AS restaurant_name,
         r.slug AS restaurant_slug,
         r.city AS restaurant_city,
         r.country AS restaurant_country,
         r.cover_image_url AS restaurant_cover_image_url,
         r.google_maps_url AS restaurant_google_maps_url,
         COALESCE(t.min_price, 0) AS min_price,
         COALESCE(t.max_price, 0) AS max_price,
         COALESCE(t.remaining, 0)::int AS tickets_remaining
  FROM events e
  JOIN restaurants r ON r.id = e.restaurant_id
  LEFT JOIN LATERAL (
    SELECT MIN(price) AS min_price,
           MAX(price) AS max_price,
           SUM(quantity_total - quantity_sold) AS remaining
    FROM event_ticket_types tt
    WHERE tt.event_id = e.id AND tt.is_active = TRUE
  ) t ON TRUE
`;

const create = async (data) => {
  const { rows } = await query(
    `INSERT INTO events (
       restaurant_id, title, slug, description, cover_image_url,
       event_date, start_time, end_time, status, published_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      data.restaurantId,
      data.title,
      data.slug,
      data.description || null,
      data.coverImageUrl || null,
      data.eventDate,
      data.startTime,
      data.endTime || null,
      data.status || 'draft',
      data.status === 'published' ? new Date() : null,
    ],
  );
  return rows[0];
};

const findById = async (id) => {
  const { rows } = await query('SELECT * FROM events WHERE id = $1', [id]);
  return rows[0] || null;
};

const findByIdentifier = async (identifier) => {
  const column = UUID_PATTERN.test(identifier) ? 'e.id' : 'e.slug';
  const { rows } = await query(
    `${PUBLIC_EVENT_SELECT} WHERE ${column} = $1`,
    [identifier],
  );
  return rows[0] || null;
};

const update = async (id, data) => {
  const updateQuery = buildUpdate('events', id, data, [
    'title',
    'description',
    'cover_image_url',
    'event_date',
    'start_time',
    'end_time',
    'status',
    'published_at',
  ]);
  if (!updateQuery) return findById(id);
  const { rows } = await query(updateQuery.text, updateQuery.values);
  return rows[0] || null;
};

const remove = async (id) => {
  const { rowCount } = await query('DELETE FROM events WHERE id = $1', [id]);
  return rowCount > 0;
};

const buildListQuery = ({
  search,
  city,
  cuisine,
  restaurantId,
  dateFrom,
  dateTo,
  includePast,
  status = 'published',
  includeAllStatuses = false,
}) => {
  const values = [];
  const conditions = [];

  if (!includeAllStatuses) {
    values.push(status || 'published');
    conditions.push(`e.status = $${values.length}`);
  } else if (status) {
    values.push(status);
    conditions.push(`e.status = $${values.length}`);
  }

  if (!includePast) {
    conditions.push('e.event_date >= CURRENT_DATE');
  }
  if (restaurantId) {
    values.push(restaurantId);
    conditions.push(`e.restaurant_id = $${values.length}`);
  }
  if (dateFrom) {
    values.push(dateFrom);
    conditions.push(`e.event_date >= $${values.length}`);
  }
  if (dateTo) {
    values.push(dateTo);
    conditions.push(`e.event_date <= $${values.length}`);
  }
  if (city) {
    values.push(`%${city}%`);
    conditions.push(`r.city ILIKE $${values.length}`);
  }
  if (search) {
    values.push(`%${search}%`);
    conditions.push(
      `(e.title ILIKE $${values.length} OR e.description ILIKE $${values.length} OR r.name ILIKE $${values.length})`,
    );
  }
  if (cuisine) {
    values.push(cuisine);
    conditions.push(`EXISTS (
      SELECT 1 FROM restaurant_cuisines rc
      JOIN cuisines c ON c.id = rc.cuisine_id
      WHERE rc.restaurant_id = r.id AND c.slug = $${values.length}
    )`);
  }

  return { where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', values };
};

const list = async (filters) => {
  const { limit, offset, sort } = filters;
  const built = buildListQuery(filters);

  const countResult = await query(
    `SELECT COUNT(*)::int AS total
     FROM events e JOIN restaurants r ON r.id = e.restaurant_id
     ${built.where}`,
    built.values,
  );

  const values = [...built.values, limit, offset];
  const orderBy =
    sort === 'price'
      ? 'min_price ASC, e.event_date ASC'
      : sort === 'newest'
        ? 'e.created_at DESC'
        : 'e.event_date ASC, e.start_time ASC';

  const { rows } = await query(
    `${PUBLIC_EVENT_SELECT}
     ${built.where}
     ORDER BY ${orderBy}
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );

  return { events: rows, total: countResult.rows[0].total };
};

const listForRestaurant = async (restaurantId, { status, search, limit, offset }) => {
  const values = [restaurantId];
  const conditions = ['e.restaurant_id = $1'];

  if (status) {
    values.push(status);
    conditions.push(`e.status = $${values.length}`);
  }
  if (search) {
    values.push(`%${search}%`);
    conditions.push(`e.title ILIKE $${values.length}`);
  }

  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM events e WHERE ${conditions.join(' AND ')}`,
    values,
  );

  values.push(limit, offset);
  const { rows } = await query(
    `SELECT e.*,
            COALESCE(t.remaining, 0)::int AS tickets_remaining,
            COALESCE(t.sold, 0)::int AS tickets_sold
     FROM events e
     LEFT JOIN LATERAL (
       SELECT SUM(quantity_total - quantity_sold) AS remaining,
              SUM(quantity_sold) AS sold
       FROM event_ticket_types tt WHERE tt.event_id = e.id
     ) t ON TRUE
     WHERE ${conditions.join(' AND ')}
     ORDER BY e.event_date DESC, e.start_time DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );

  return { events: rows, total: countResult.rows[0].total };
};

const getTicketTypes = async (eventId, { includeInactive = false } = {}) => {
  const { rows } = await query(
    `SELECT *,
            (quantity_total - quantity_sold)::int AS quantity_remaining
     FROM event_ticket_types
     WHERE event_id = $1 ${includeInactive ? '' : 'AND is_active = TRUE'}
     ORDER BY sort_order ASC, price ASC`,
    [eventId],
  );
  return rows;
};

const findTicketType = async (id) => {
  const { rows } = await query('SELECT * FROM event_ticket_types WHERE id = $1', [id]);
  return rows[0] || null;
};

const createTicketType = async (data) => {
  const { rows } = await query(
    `INSERT INTO event_ticket_types (
       event_id, name, description, price, currency, quantity_total, is_active, sort_order
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      data.eventId,
      data.name,
      data.description || null,
      data.price,
      data.currency || 'USD',
      data.quantityTotal,
      data.isActive ?? true,
      data.sortOrder ?? 0,
    ],
  );
  return rows[0];
};

const updateTicketType = async (id, data) => {
  const updateQuery = buildUpdate('event_ticket_types', id, data, [
    'name',
    'description',
    'price',
    'currency',
    'quantity_total',
    'is_active',
    'sort_order',
  ]);
  if (!updateQuery) return findTicketType(id);
  const { rows } = await query(updateQuery.text, updateQuery.values);
  return rows[0] || null;
};

const deleteTicketType = async (id) => {
  const { rowCount } = await query('DELETE FROM event_ticket_types WHERE id = $1', [id]);
  return rowCount > 0;
};

const getDetail = async (identifier) => {
  const event = await findByIdentifier(identifier);
  if (!event) return null;

  const [tickets, bookingCount] = await Promise.all([
    getTicketTypes(event.id),
    query(
      `SELECT COUNT(*)::int AS total FROM event_bookings
       WHERE event_id = $1 AND status <> 'cancelled'`,
      [event.id],
    ),
  ]);

  return {
    ...event,
    ticket_types: tickets,
    booking_count: bookingCount.rows[0].total,
  };
};

const BOOKING_SELECT = `
  SELECT eb.*,
         e.title AS event_title,
         e.slug AS event_slug,
         e.event_date,
         e.start_time,
         e.end_time,
         e.cover_image_url AS event_cover_image_url,
         r.id AS restaurant_id,
         r.name AS restaurant_name,
         r.slug AS restaurant_slug,
         r.address_line AS restaurant_address_line,
         r.city AS restaurant_city,
         r.country AS restaurant_country,
         u.full_name AS customer_name,
         u.email AS customer_email,
         u.phone AS customer_phone
  FROM event_bookings eb
  JOIN events e ON e.id = eb.event_id
  JOIN restaurants r ON r.id = e.restaurant_id
  JOIN users u ON u.id = eb.customer_id
`;

const findBookingById = async (id) => {
  const { rows } = await query(`${BOOKING_SELECT} WHERE eb.id = $1`, [id]);
  if (!rows[0]) return null;
  const { rows: items } = await query(
    'SELECT * FROM event_booking_items WHERE booking_id = $1 ORDER BY ticket_name',
    [id],
  );
  return { ...rows[0], items };
};

const createBooking = async ({
  eventId,
  customerId,
  items,
  attendees = [],
  specialRequest = null,
}) => {
  const bookingId = await withTransaction(async (client) => {
    const { rows: eventRows } = await client.query(
      'SELECT * FROM events WHERE id = $1 FOR UPDATE',
      [eventId],
    );
    const event = eventRows[0];
    if (!event) throw ApiError.notFound('Event not found');
    if (event.status !== 'published') {
      throw ApiError.badRequest('This event is not open for booking');
    }
    if (new Date(`${event.event_date}T${event.start_time}`) < new Date()) {
      throw ApiError.badRequest('This event has already taken place');
    }

    const ticketIds = items.map((item) => item.ticketTypeId);
    const { rows: tickets } = await client.query(
      `SELECT * FROM event_ticket_types
       WHERE id = ANY($1::uuid[]) AND event_id = $2
       FOR UPDATE`,
      [ticketIds, eventId],
    );

    if (tickets.length !== new Set(ticketIds).size) {
      throw ApiError.badRequest('One or more ticket types are invalid for this event');
    }

    let total = 0;
    let currency = null;

    for (const item of items) {
      const ticket = tickets.find((row) => row.id === item.ticketTypeId);
      if (!ticket.is_active) {
        throw ApiError.badRequest(`Ticket type "${ticket.name}" is not available`);
      }
      const remaining = ticket.quantity_total - ticket.quantity_sold;
      if (item.quantity > remaining) {
        throw ApiError.conflict(
          `Only ${remaining} ticket(s) remain for "${ticket.name}"`,
        );
      }
      if (currency && ticket.currency !== currency) {
        throw ApiError.badRequest('All selected tickets must use the same currency');
      }
      currency = ticket.currency;
      total += Number(ticket.price) * item.quantity;
    }

    const { rows: bookingRows } = await client.query(
      `INSERT INTO event_bookings (
         code, event_id, customer_id, status, total_amount, currency, attendees, special_request
       ) VALUES ($1, $2, $3, 'pending', $4, $5, $6::jsonb, $7)
       RETURNING *`,
      [
        eventBookingCode(),
        eventId,
        customerId,
        total.toFixed(2),
        currency || 'USD',
        JSON.stringify(attendees),
        specialRequest,
      ],
    );
    const booking = bookingRows[0];

    for (const item of items) {
      const ticket = tickets.find((row) => row.id === item.ticketTypeId);
      await client.query(
        `INSERT INTO event_booking_items (
           booking_id, ticket_type_id, ticket_name, quantity, unit_price
         ) VALUES ($1, $2, $3, $4, $5)`,
        [booking.id, ticket.id, ticket.name, item.quantity, ticket.price],
      );
      await client.query(
        `UPDATE event_ticket_types
         SET quantity_sold = quantity_sold + $1
         WHERE id = $2`,
        [item.quantity, ticket.id],
      );
    }

    return booking.id;
  });

  return findBookingById(bookingId);
};

const listBookingsForCustomer = async (customerId, { status, limit, offset }) => {
  const values = [customerId];
  const conditions = ['eb.customer_id = $1'];
  if (status) {
    values.push(status);
    conditions.push(`eb.status = $${values.length}`);
  }

  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM event_bookings eb WHERE ${conditions.join(' AND ')}`,
    values,
  );

  values.push(limit, offset);
  const { rows } = await query(
    `${BOOKING_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY e.event_date DESC, eb.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );

  return { bookings: rows, total: countResult.rows[0].total };
};

const listBookingsForEvent = async (eventId, { status, limit, offset }) => {
  const values = [eventId];
  const conditions = ['eb.event_id = $1'];
  if (status) {
    values.push(status);
    conditions.push(`eb.status = $${values.length}`);
  }

  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM event_bookings eb WHERE ${conditions.join(' AND ')}`,
    values,
  );

  values.push(limit, offset);
  const { rows } = await query(
    `${BOOKING_SELECT}
     WHERE ${conditions.join(' AND ')}
         ORDER BY eb.created_at DESC
    LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );

  // Attach the ticket lines so the owner can see what was booked.
  const ids = rows.map((row) => row.id);
  if (ids.length > 0) {
    const { rows: itemRows } = await query(
      'SELECT * FROM event_booking_items WHERE booking_id = ANY($1::uuid[]) ORDER BY ticket_name',
      [ids],
    );
    const byBooking = new Map();
    for (const item of itemRows) {
      if (!byBooking.has(item.booking_id)) byBooking.set(item.booking_id, []);
      byBooking.get(item.booking_id).push(item);
    }
    for (const row of rows) row.items = byBooking.get(row.id) || [];
  }

  return { bookings: rows, total: countResult.rows[0].total };
};

const listAllBookings = async ({ status, search, limit, offset }) => {
  const values = [];
  const conditions = ['1 = 1'];

  if (status) {
    values.push(status);
    conditions.push(`eb.status = $${values.length}`);
  }
  if (search) {
    values.push(`%${search}%`);
    conditions.push(
      `(eb.code ILIKE $${values.length} OR e.title ILIKE $${values.length} OR u.full_name ILIKE $${values.length} OR u.email ILIKE $${values.length})`,
    );
  }

  const countResult = await query(
    `SELECT COUNT(*)::int AS total
     FROM event_bookings eb
     JOIN events e ON e.id = eb.event_id
     JOIN users u ON u.id = eb.customer_id
     WHERE ${conditions.join(' AND ')}`,
    values,
  );

  values.push(limit, offset);
  const { rows } = await query(
    `${BOOKING_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY eb.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );

  return { bookings: rows, total: countResult.rows[0].total };
};

const updateBookingStatus = async (id, status, { handledBy = null, ownerNote = null } = {}) => {
  await withTransaction(async (client) => {
    const { rows: bookingRows } = await client.query(
      'SELECT * FROM event_bookings WHERE id = $1 FOR UPDATE',
      [id],
    );
    const booking = bookingRows[0];
    if (!booking) throw ApiError.notFound('Event booking not found');

    if (booking.status === status) return;

    if (status === 'cancelled' && booking.status !== 'cancelled') {
      const { rows: items } = await client.query(
        'SELECT * FROM event_booking_items WHERE booking_id = $1',
        [id],
      );
      for (const item of items) {
        if (item.ticket_type_id) {
          await client.query(
            `UPDATE event_ticket_types
             SET quantity_sold = GREATEST(0, quantity_sold - $1)
             WHERE id = $2`,
            [item.quantity, item.ticket_type_id],
          );
        }
      }
    }

    if (booking.status === 'cancelled' && status !== 'cancelled') {
      const { rows: items } = await client.query(
        'SELECT * FROM event_booking_items WHERE booking_id = $1',
        [id],
      );
      for (const item of items) {
        if (!item.ticket_type_id) continue;
        const { rows: ticketRows } = await client.query(
          'SELECT * FROM event_ticket_types WHERE id = $1 FOR UPDATE',
          [item.ticket_type_id],
        );
        const ticket = ticketRows[0];
        if (!ticket) throw ApiError.badRequest('A ticket type for this booking no longer exists');
        const remaining = ticket.quantity_total - ticket.quantity_sold;
        if (item.quantity > remaining) {
          throw ApiError.conflict(
            `Cannot reinstate booking: only ${remaining} ticket(s) remain for "${ticket.name}"`,
          );
        }
        await client.query(
          'UPDATE event_ticket_types SET quantity_sold = quantity_sold + $1 WHERE id = $2',
          [item.quantity, ticket.id],
        );
      }
    }

    await client.query(
      `UPDATE event_bookings
       SET status = $1,
           handled_by = COALESCE($2, handled_by),
           owner_note = COALESCE($3, owner_note)
       WHERE id = $4`,
      [status, handledBy, ownerNote, id],
    );
  });

  return findBookingById(id);
};

const getStatusCounts = async (eventId = null) => {
  const values = [];
  let where = '';
  if (eventId) {
    values.push(eventId);
    where = 'WHERE event_id = $1';
  }
  const { rows } = await query(
    `SELECT status, COUNT(*)::int AS total FROM event_bookings ${where} GROUP BY status`,
    values,
  );
  return rows.reduce((acc, row) => ({ ...acc, [row.status]: row.total }), {});
};

module.exports = {
  create,
  findById,
  findByIdentifier,
  update,
  remove,
  list,
  listForRestaurant,
  getTicketTypes,
  findTicketType,
  createTicketType,
  updateTicketType,
  deleteTicketType,
  getDetail,
  findBookingById,
  createBooking,
  listBookingsForCustomer,
  listBookingsForEvent,
  listAllBookings,
  updateBookingStatus,
  getStatusCounts,
};
