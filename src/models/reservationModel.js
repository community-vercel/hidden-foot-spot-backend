'use strict';

const { query, withTransaction } = require('../config/database');
const { reservationCode } = require('../utils/codes');
const { buildUpdate } = require('../utils/queryBuilder');

const DETAIL_SELECT = `
  SELECT res.*,
         r.name AS restaurant_name,
         r.slug AS restaurant_slug,
         r.cover_image_url AS restaurant_cover_image_url,
         r.address_line AS restaurant_address_line,
         r.city AS restaurant_city,
         r.country AS restaurant_country,
         r.phone AS restaurant_phone,
         u.full_name AS customer_name,
         u.email AS customer_email,
         u.phone AS customer_phone
  FROM reservations res
  JOIN restaurants r ON r.id = res.restaurant_id
  JOIN users u ON u.id = res.customer_id
`;

const findById = async (id) => {
  const { rows } = await query(`${DETAIL_SELECT} WHERE res.id = $1`, [id]);
  return rows[0] || null;
};

const findByCode = async (code) => {
  const { rows } = await query(`${DETAIL_SELECT} WHERE res.code = $1`, [code]);
  return rows[0] || null;
};

const create = async ({
  customerId,
  restaurantId,
  reservationDate,
  reservationTime,
  partySize,
  tablesCount = 1,
  specialRequest = null,
  maxGuests,
  maxTables,
  pendingBlocksCapacity = true,
  autoConfirm = false,
}) =>
  withTransaction(async (client) => {
    // Serialize capacity checks for the same restaurant/date/time.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `${restaurantId}:${reservationDate}:${reservationTime}`,
    ]);

    const statuses = pendingBlocksCapacity ? ['pending', 'confirmed'] : ['confirmed'];
    const { rows: capacityRows } = await client.query(
      `SELECT COALESCE(SUM(party_size), 0)::int AS booked_seats,
              COALESCE(SUM(tables_count), 0)::int AS booked_tables
       FROM reservations
       WHERE restaurant_id = $1
         AND reservation_date = $2
         AND reservation_time = $3
         AND status = ANY($4::text[])`,
      [restaurantId, reservationDate, reservationTime, statuses],
    );

    const bookedSeats = capacityRows[0].booked_seats;
    const bookedTables = capacityRows[0].booked_tables;
    if (bookedSeats + partySize > maxGuests) {
      const error = new Error(
        'The selected time slot no longer has enough seats for this party size',
      );
      error.statusCode = 409;
      throw error;
    }
    if (bookedTables + tablesCount > maxTables) {
      const error = new Error(
        'The selected time slot no longer has enough tables for this booking',
      );
      error.statusCode = 409;
      throw error;
    }

    const { rows } = await client.query(
      `INSERT INTO reservations (
         code, customer_id, restaurant_id, reservation_date, reservation_time,
         party_size, tables_count, special_request, status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        reservationCode(),
        customerId,
        restaurantId,
        reservationDate,
        reservationTime,
        partySize,
        tablesCount,
        specialRequest,
        autoConfirm ? 'confirmed' : 'pending',
      ],
    );
    return rows[0];
  });

const listForCustomer = async (customerId, { status, limit, offset }) => {
  const values = [customerId];
  const conditions = ['res.customer_id = $1'];
  if (status) {
    values.push(status);
    conditions.push(`res.status = $${values.length}`);
  }

  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM reservations res WHERE ${conditions.join(' AND ')}`,
    values,
  );

  values.push(limit, offset);
  const { rows } = await query(
    `${DETAIL_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY res.reservation_date DESC, res.reservation_time DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );

  return { reservations: rows, total: countResult.rows[0].total };
};

const listForRestaurant = async (restaurantId, { status, dateFrom, dateTo, limit, offset }) => {
  const values = [restaurantId];
  const conditions = ['res.restaurant_id = $1'];

  if (status) {
    values.push(status);
    conditions.push(`res.status = $${values.length}`);
  }
  if (dateFrom) {
    values.push(dateFrom);
    conditions.push(`res.reservation_date >= $${values.length}`);
  }
  if (dateTo) {
    values.push(dateTo);
    conditions.push(`res.reservation_date <= $${values.length}`);
  }

  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM reservations res WHERE ${conditions.join(' AND ')}`,
    values,
  );

  values.push(limit, offset);
  const { rows } = await query(
    `${DETAIL_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY res.reservation_date ASC, res.reservation_time ASC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );

  return { reservations: rows, total: countResult.rows[0].total };
};

const listAll = async ({ status, search, restaurantId, dateFrom, dateTo, limit, offset }) => {
  const values = [];
  const conditions = ['1 = 1'];

  if (status) {
    values.push(status);
    conditions.push(`res.status = $${values.length}`);
  }
  if (restaurantId) {
    values.push(restaurantId);
    conditions.push(`res.restaurant_id = $${values.length}`);
  }
  if (dateFrom) {
    values.push(dateFrom);
    conditions.push(`res.reservation_date >= $${values.length}`);
  }
  if (dateTo) {
    values.push(dateTo);
    conditions.push(`res.reservation_date <= $${values.length}`);
  }
  if (search) {
    values.push(`%${search}%`);
    conditions.push(
      `(res.code ILIKE $${values.length} OR r.name ILIKE $${values.length} OR u.full_name ILIKE $${values.length} OR u.email ILIKE $${values.length})`,
    );
  }

  const countResult = await query(
    `SELECT COUNT(*)::int AS total
     FROM reservations res
     JOIN restaurants r ON r.id = res.restaurant_id
     JOIN users u ON u.id = res.customer_id
     WHERE ${conditions.join(' AND ')}`,
    values,
  );

  values.push(limit, offset);
  const { rows } = await query(
    `${DETAIL_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY res.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );

  return { reservations: rows, total: countResult.rows[0].total };
};

const updateByOwner = async (id, data, handledBy = null) => {
  const updateQuery = buildUpdate(
    'reservations',
    id,
    { ...data, handled_by: handledBy || undefined },
    [
      'status',
      'owner_note',
      'reservation_date',
      'reservation_time',
      'party_size',
      'tables_count',
      'handled_by',
    ],
  );
  if (!updateQuery) return findById(id);
  await query(updateQuery.text, updateQuery.values);
  return findById(id);
};

const cancelByCustomer = async (id, customerId) => {
  const { rows } = await query(
    `UPDATE reservations
     SET status = 'cancelled'
     WHERE id = $1 AND customer_id = $2 AND status IN ('pending', 'confirmed')
     RETURNING id`,
    [id, customerId],
  );
  return rows.length > 0;
};

const capacityStatuses = (pendingBlocksCapacity = true) =>
  pendingBlocksCapacity ? ['pending', 'confirmed'] : ['confirmed'];

const countSlotUsage = async (restaurantId, date, time, { excludeId = null, pendingBlocksCapacity = true } = {}) => {
  const values = [restaurantId, date, time, capacityStatuses(pendingBlocksCapacity)];
  let exclude = '';
  if (excludeId) {
    values.push(excludeId);
    exclude = `AND id <> $${values.length}`;
  }
  const { rows } = await query(
    `SELECT COALESCE(SUM(party_size), 0)::int AS booked_seats,
            COALESCE(SUM(tables_count), 0)::int AS booked_tables
     FROM reservations
     WHERE restaurant_id = $1
       AND reservation_date = $2
       AND reservation_time = $3
       AND status = ANY($4::text[])
       ${exclude}`,
    values,
  );
  return rows[0];
};

const countBookedSeats = async (restaurantId, date, time, excludeId = null, pendingBlocksCapacity = true) => {
  const usage = await countSlotUsage(restaurantId, date, time, {
    excludeId,
    pendingBlocksCapacity,
  });
  return usage.booked_seats;
};

const getSlotOccupancy = async (restaurantId, date, { pendingBlocksCapacity = true } = {}) => {
  const { rows } = await query(
    `SELECT TO_CHAR(reservation_time, 'HH24:MI') AS time,
            COALESCE(SUM(party_size), 0)::int AS booked_seats,
            COALESCE(SUM(tables_count), 0)::int AS booked_tables,
            COALESCE(SUM(party_size), 0)::int AS booked
     FROM reservations
     WHERE restaurant_id = $1
       AND reservation_date = $2
       AND status = ANY($3::text[])
     GROUP BY reservation_time
     ORDER BY reservation_time`,
    [restaurantId, date, capacityStatuses(pendingBlocksCapacity)],
  );
  return rows;
};

const getRestaurantStatusCounts = async (restaurantId) => {
  const { rows } = await query(
    `SELECT status, COUNT(*)::int AS total FROM reservations
     WHERE restaurant_id = $1 GROUP BY status`,
    [restaurantId],
  );
  return rows.reduce((acc, row) => ({ ...acc, [row.status]: row.total }), {});
};

const countAll = async () => {
  const { rows } = await query(
    `SELECT status, COUNT(*)::int AS total FROM reservations GROUP BY status`,
  );
  return rows.reduce((acc, row) => ({ ...acc, [row.status]: row.total }), {});
};

module.exports = {
  findById,
  findByCode,
  create,
  listForCustomer,
  listForRestaurant,
  listAll,
  updateByOwner,
  cancelByCustomer,
  countSlotUsage,
  countBookedSeats,
  getSlotOccupancy,
  getRestaurantStatusCounts,
  countAll,
};
