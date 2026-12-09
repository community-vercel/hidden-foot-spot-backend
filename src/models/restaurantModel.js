'use strict';

const { query, withTransaction } = require('../config/database');
const { buildUpdate } = require('../utils/queryBuilder');
const { SORT_OPTIONS } = require('../config/constants');

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CUISINES_LATERAL = `
  LEFT JOIN LATERAL (
    SELECT json_agg(
             json_build_object('id', c.id, 'name', c.name, 'slug', c.slug, 'icon_url', c.icon_url)
             ORDER BY c.name
           ) AS list
    FROM restaurant_cuisines rc
    JOIN cuisines c ON c.id = rc.cuisine_id
    WHERE rc.restaurant_id = r.id
  ) cj ON TRUE
`;

const create = async (data) => {
  const { rows } = await query(
    `INSERT INTO restaurants (
       owner_id, name, slug, description, country_of_origin, address_line, city, state,
       country, postal_code, latitude, longitude, google_maps_url, google_place_id,
       phone, email, website, price_range, cover_image_url, status
     ) VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20
     ) RETURNING *`,
    [
      data.ownerId,
      data.name,
      data.slug,
      data.description || null,
      data.countryOfOrigin || null,
      data.addressLine || null,
      data.city || null,
      data.state || null,
      data.country || null,
      data.postalCode || null,
      data.latitude ?? null,
      data.longitude ?? null,
      data.googleMapsUrl || null,
      data.googlePlaceId || null,
      data.phone || null,
      data.email || null,
      data.website || null,
      data.priceRange || null,
      data.coverImageUrl || null,
      data.status || 'pending',
    ],
  );
  return rows[0];
};

const findById = async (id) => {
  const { rows } = await query('SELECT * FROM restaurants WHERE id = $1', [id]);
  return rows[0] || null;
};

const findBySlug = async (slug) => {
  const { rows } = await query('SELECT * FROM restaurants WHERE slug = $1', [slug]);
  return rows[0] || null;
};

const findByIdentifier = async (identifier) => {
  const column = UUID_PATTERN.test(identifier) ? 'id' : 'slug';
  const { rows } = await query(`SELECT * FROM restaurants WHERE ${column} = $1`, [identifier]);
  return rows[0] || null;
};

const findByOwnerId = async (ownerId) => {
  const { rows } = await query(
    'SELECT * FROM restaurants WHERE owner_id = $1 ORDER BY created_at ASC',
    [ownerId],
  );
  return rows;
};

const update = async (id, data) => {
  const updateQuery = buildUpdate('restaurants', id, data, [
    'name',
    'description',
    'country_of_origin',
    'address_line',
    'city',
    'state',
    'country',
    'postal_code',
    'latitude',
    'longitude',
    'google_maps_url',
    'google_place_id',
    'google_rating',
    'google_review_count',
    'phone',
    'email',
    'website',
    'price_range',
    'cover_image_url',
    'status',
    'rejection_reason',
    'is_featured',
    'reservation_enabled',
    'published_at',
  ]);
  if (!updateQuery) return findById(id);
  const { rows } = await query(updateQuery.text, updateQuery.values);
  return rows[0] || null;
};

const remove = async (id) => {
  const { rowCount } = await query('DELETE FROM restaurants WHERE id = $1', [id]);
  return rowCount > 0;
};

const buildListQuery = ({
  status,
  ownerId,
  search,
  cuisine,
  dish,
  country,
  city,
  priceRange,
  featured,
  minRating,
  customerId,
  isFeaturedOnly,
  includeAllStatuses,
  lat,
  lng,
  radiusKm,
  sort,
}) => {
  const values = [];
  const conditions = [];

  if (includeAllStatuses) {
    if (status) {
      values.push(status);
      conditions.push(`r.status = $${values.length}`);
    }
  } else {
    values.push(status || 'approved');
    conditions.push(`r.status = $${values.length}`);
  }

  if (ownerId) {
    values.push(ownerId);
    conditions.push(`r.owner_id = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    const p = `$${values.length}`;
    conditions.push(`(
      r.name ILIKE ${p}
      OR r.description ILIKE ${p}
      OR r.country ILIKE ${p}
      OR r.city ILIKE ${p}
      OR EXISTS (
        SELECT 1 FROM restaurant_cuisines src
        JOIN cuisines sc ON sc.id = src.cuisine_id
        WHERE src.restaurant_id = r.id AND sc.name ILIKE ${p}
      )
      OR EXISTS (
        SELECT 1 FROM menu_items smi
        WHERE smi.restaurant_id = r.id AND smi.name ILIKE ${p}
      )
    )`);
  }

  if (cuisine) {
    values.push(cuisine);
    conditions.push(`EXISTS (
      SELECT 1 FROM restaurant_cuisines rc
      JOIN cuisines c ON c.id = rc.cuisine_id
      WHERE rc.restaurant_id = r.id
        AND (c.slug = $${values.length} OR c.id::text = $${values.length})
    )`);
  }

  if (dish) {
    values.push(`%${dish}%`);
    conditions.push(`EXISTS (
      SELECT 1 FROM menu_items dmi
      WHERE dmi.restaurant_id = r.id AND dmi.name ILIKE $${values.length}
    )`);
  }

  if (country) {
    values.push(`%${country}%`);
    conditions.push(`r.country ILIKE $${values.length}`);
  }

  if (city) {
    values.push(`%${city}%`);
    conditions.push(`r.city ILIKE $${values.length}`);
  }

  if (priceRange) {
    values.push(priceRange);
    conditions.push(`r.price_range = $${values.length}`);
  }

  if (featured === true || isFeaturedOnly) {
    conditions.push('r.is_featured = TRUE');
  }

  if (minRating) {
    values.push(Number(minRating));
    conditions.push(`r.google_rating >= $${values.length}`);
  }

  const hasCoordinates =
    Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && lat !== '' && lng !== '';

  let distanceSelect = '';
  let distanceOrder = null;

  if (hasCoordinates) {
    // Coordinates are appended after filter values so the count query can reuse filters.
    values.push(Number(lat), Number(lng));
    const latParam = `$${values.length - 1}`;
    const lngParam = `$${values.length}`;
    const distanceExpression = `(
      6371 * ACOS(LEAST(1, GREATEST(-1,
        SIN(RADIANS(${latParam})) * SIN(RADIANS(r.latitude)) +
        COS(RADIANS(${latParam})) * COS(RADIANS(r.latitude)) *
        COS(RADIANS(r.longitude - ${lngParam}))
      )))
    )`;

    distanceSelect = `, CASE WHEN r.latitude IS NOT NULL AND r.longitude IS NOT NULL
      THEN ${distanceExpression} END AS distance_km`;
    distanceOrder = 'distance_km ASC NULLS LAST';

    if (radiusKm) {
      values.push(Number(radiusKm));
      conditions.push(`r.latitude IS NOT NULL AND r.longitude IS NOT NULL
        AND ${distanceExpression} <= $${values.length}`);
    }
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const filterValueCount = values.length;

  let favoriteSelect = 'FALSE AS is_favorite';
  if (customerId) {
    values.push(customerId);
    favoriteSelect = `EXISTS (
      SELECT 1 FROM favorites f WHERE f.restaurant_id = r.id AND f.user_id = $${values.length}
    ) AS is_favorite`;
  }

  const orderBy =
    sort === 'distance' && distanceOrder
      ? distanceOrder
      : SORT_OPTIONS[sort] || SORT_OPTIONS.featured;

  return {
    filterValues: values.slice(0, filterValueCount),
    where,
    text: `
      SELECT r.*,
             o.full_name AS owner_name,
             o.email AS owner_email,
             COALESCE(cj.list, '[]'::json) AS cuisines,
             (SELECT COUNT(*)::int FROM restaurant_photos p WHERE p.restaurant_id = r.id) AS photo_count,
             (SELECT COUNT(*)::int FROM menu_items mi
               WHERE mi.restaurant_id = r.id AND mi.is_available = TRUE) AS dish_count,
             ${favoriteSelect}
             ${distanceSelect}
      FROM restaurants r
      JOIN users o ON o.id = r.owner_id
      ${CUISINES_LATERAL}
      ${where}
      ORDER BY ${orderBy}
    `,
    values,
  };
};

const list = async (filters) => {
  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const offset = (page - 1) * limit;

  const built = buildListQuery(filters);
  const dataValues = [...built.values, limit, offset];
  const dataText = `${built.text} LIMIT $${dataValues.length - 1} OFFSET $${dataValues.length}`;

  // Distance coordinates only affect the count query when a radius filter uses them.
  const countBuilt = buildListQuery({
    ...filters,
    lat: filters.radiusKm ? filters.lat : undefined,
    lng: filters.radiusKm ? filters.lng : undefined,
    sort: undefined,
  });

  const [dataResult, countResult] = await Promise.all([
    query(dataText, dataValues),
    query(
      `SELECT COUNT(*)::int AS total FROM restaurants r ${countBuilt.where}`,
      countBuilt.filterValues,
    ),
  ]);

  return { restaurants: dataResult.rows, total: countResult.rows[0].total };
};

const getCuisines = async (restaurantId) => {
  const { rows } = await query(
    `SELECT c.* FROM restaurant_cuisines rc
     JOIN cuisines c ON c.id = rc.cuisine_id
     WHERE rc.restaurant_id = $1 ORDER BY c.name`,
    [restaurantId],
  );
  return rows;
};

const setCuisines = async (restaurantId, cuisineIds = []) =>
  withTransaction(async (client) => {
    await client.query('DELETE FROM restaurant_cuisines WHERE restaurant_id = $1', [restaurantId]);
    if (cuisineIds.length) {
      await client.query(
        `INSERT INTO restaurant_cuisines (restaurant_id, cuisine_id)
         SELECT $1, UNNEST($2::uuid[])
         ON CONFLICT DO NOTHING`,
        [restaurantId, cuisineIds],
      );
    }
  });

const getPhotos = async (restaurantId) => {
  const { rows } = await query(
    `SELECT * FROM restaurant_photos WHERE restaurant_id = $1
     ORDER BY sort_order ASC, created_at ASC`,
    [restaurantId],
  );
  return rows;
};

const findPhoto = async (photoId) => {
  const { rows } = await query('SELECT * FROM restaurant_photos WHERE id = $1', [photoId]);
  return rows[0] || null;
};

const addPhoto = async ({ restaurantId, url, caption = null, category = 'gallery' }) => {
  const { rows: orderRows } = await query(
    'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM restaurant_photos WHERE restaurant_id = $1',
    [restaurantId],
  );

  const { rows } = await query(
    `INSERT INTO restaurant_photos (restaurant_id, url, caption, category, sort_order)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [restaurantId, url, caption, category, orderRows[0].next_order],
  );

  if (category === 'cover') {
    await query('UPDATE restaurants SET cover_image_url = $1 WHERE id = $2', [url, restaurantId]);
  }
  return rows[0];
};

const updatePhoto = async (photoId, data) => {
  const updateQuery = buildUpdate('restaurant_photos', photoId, data, [
    'url',
    'caption',
    'category',
    'sort_order',
  ]);
  if (!updateQuery) return findPhoto(photoId);
  const { rows } = await query(updateQuery.text, updateQuery.values);
  const photo = rows[0];
  if (photo && photo.category === 'cover') {
    await query('UPDATE restaurants SET cover_image_url = $1 WHERE id = $2', [
      photo.url,
      photo.restaurant_id,
    ]);
  }
  return photo || null;
};

const deletePhoto = async (photo) => {
  await query('DELETE FROM restaurant_photos WHERE id = $1', [photo.id]);
  if (photo.category === 'cover') {
    await query(
      'UPDATE restaurants SET cover_image_url = NULL WHERE id = $1 AND cover_image_url = $2',
      [photo.restaurant_id, photo.url],
    );
  }
};

const reorderPhotos = async (restaurantId, photoIds = []) =>
  withTransaction(async (client) => {
    for (let index = 0; index < photoIds.length; index += 1) {
      await client.query(
        'UPDATE restaurant_photos SET sort_order = $1 WHERE id = $2 AND restaurant_id = $3',
        [index, photoIds[index], restaurantId],
      );
    }
  });

const getOpeningHours = async (restaurantId) => {
  const { rows } = await query(
    'SELECT * FROM opening_hours WHERE restaurant_id = $1 ORDER BY day_of_week',
    [restaurantId],
  );
  return rows;
};

const replaceOpeningHours = async (restaurantId, hours = []) =>
  withTransaction(async (client) => {
    await client.query('DELETE FROM opening_hours WHERE restaurant_id = $1', [restaurantId]);
    for (const entry of hours) {
      await client.query(
        `INSERT INTO opening_hours (restaurant_id, day_of_week, open_time, close_time, is_closed)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          restaurantId,
          entry.dayOfWeek,
          entry.isClosed ? null : entry.openTime,
          entry.isClosed ? null : entry.closeTime,
          Boolean(entry.isClosed),
        ],
      );
    }
  });

const getReservationSettings = async (restaurantId) => {
  const { rows } = await query(
    'SELECT * FROM reservation_settings WHERE restaurant_id = $1',
    [restaurantId],
  );
  return (
    rows[0] || {
      restaurant_id: restaurantId,
      is_enabled: true,
      slot_duration_minutes: 30,
      max_guests_per_slot: 20,
      min_notice_hours: 2,
      advance_booking_days: 30,
      max_party_size: 12,
      auto_confirm: false,
    }
  );
};

const upsertReservationSettings = async (restaurantId, data) => {
  const { rows } = await query(
    `INSERT INTO reservation_settings (
       restaurant_id, is_enabled, slot_duration_minutes, max_guests_per_slot,
       min_notice_hours, advance_booking_days, max_party_size, auto_confirm
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (restaurant_id) DO UPDATE SET
       is_enabled = EXCLUDED.is_enabled,
       slot_duration_minutes = EXCLUDED.slot_duration_minutes,
       max_guests_per_slot = EXCLUDED.max_guests_per_slot,
       min_notice_hours = EXCLUDED.min_notice_hours,
       advance_booking_days = EXCLUDED.advance_booking_days,
       max_party_size = EXCLUDED.max_party_size,
       auto_confirm = EXCLUDED.auto_confirm
     RETURNING *`,
    [
      restaurantId,
      data.isEnabled ?? true,
      data.slotDurationMinutes ?? 30,
      data.maxGuestsPerSlot ?? 20,
      data.minNoticeHours ?? 2,
      data.advanceBookingDays ?? 30,
      data.maxPartySize ?? 12,
      data.autoConfirm ?? false,
    ],
  );
  return rows[0];
};

const getMenu = async (restaurantId, { includeUnavailable = false } = {}) => {
  const { rows } = await query(
    `SELECT * FROM menu_categories WHERE restaurant_id = $1
     ${includeUnavailable ? '' : 'AND is_active = TRUE'}
     ORDER BY sort_order ASC, name ASC`,
    [restaurantId],
  );

  const { rows: items } = await query(
    `SELECT * FROM menu_items WHERE restaurant_id = $1
     ${includeUnavailable ? '' : 'AND is_available = TRUE'}
     ORDER BY sort_order ASC, name ASC`,
    [restaurantId],
  );

  return rows.map((category) => ({
    ...category,
    items: items.filter((item) => item.category_id === category.id),
  }));
};

const getUpcomingEvents = async (restaurantId, limit = 10) => {
  const { rows } = await query(
    `SELECT e.*,
            COALESCE(t.min_price, 0) AS min_price,
            COALESCE(t.remaining, 0)::int AS tickets_remaining
     FROM events e
     LEFT JOIN LATERAL (
       SELECT MIN(price) AS min_price,
              SUM(quantity_total - quantity_sold) AS remaining
       FROM event_ticket_types tt
       WHERE tt.event_id = e.id AND tt.is_active = TRUE
     ) t ON TRUE
     WHERE e.restaurant_id = $1
       AND e.status = 'published'
       AND e.event_date >= CURRENT_DATE
     ORDER BY e.event_date ASC, e.start_time ASC
     LIMIT $2`,
    [restaurantId, limit],
  );
  return rows;
};

const getDetail = async (identifier) => {
  const restaurant = await findByIdentifier(identifier);
  if (!restaurant) return null;

  const [cuisines, photos, openingHours, reservationSettings, menu, events] = await Promise.all([
    getCuisines(restaurant.id),
    getPhotos(restaurant.id),
    getOpeningHours(restaurant.id),
    getReservationSettings(restaurant.id),
    getMenu(restaurant.id),
    getUpcomingEvents(restaurant.id),
  ]);

  return {
    ...restaurant,
    cuisines,
    photos,
    opening_hours: openingHours,
    reservation_settings: reservationSettings,
    menu,
    upcoming_events: events,
  };
};

const countStatuses = async (ownerId = null) => {
  const values = [];
  let where = '';
  if (ownerId) {
    values.push(ownerId);
    where = 'WHERE owner_id = $1';
  }
  const { rows } = await query(
    `SELECT status, COUNT(*)::int AS total FROM restaurants ${where} GROUP BY status`,
    values,
  );
  return rows.reduce((acc, row) => ({ ...acc, [row.status]: row.total }), {});
};

const getOwnerDashboardStats = async (restaurantId) => {
  const [restaurant, reservationStats, eventBookingStats, menuStats] = await Promise.all([
    findById(restaurantId),
    query(
      `SELECT status, COUNT(*)::int AS total FROM reservations
       WHERE restaurant_id = $1 GROUP BY status`,
      [restaurantId],
    ),
    query(
      `SELECT eb.status, COUNT(*)::int AS total
       FROM event_bookings eb
       JOIN events e ON e.id = eb.event_id
       WHERE e.restaurant_id = $1 GROUP BY eb.status`,
      [restaurantId],
    ),
    query(
      `SELECT
         (SELECT COUNT(*)::int FROM menu_categories WHERE restaurant_id = $1) AS categories,
         (SELECT COUNT(*)::int FROM menu_items WHERE restaurant_id = $1) AS items,
         (SELECT COUNT(*)::int FROM restaurant_photos WHERE restaurant_id = $1) AS photos`,
      [restaurantId],
    ),
  ]);

  const upcomingReservations = await query(
    `SELECT r.*, u.full_name AS customer_name, u.email AS customer_email, u.phone AS customer_phone
     FROM reservations r
     JOIN users u ON u.id = r.customer_id
     WHERE r.restaurant_id = $1
       AND r.reservation_date >= CURRENT_DATE
       AND r.status IN ('pending', 'confirmed')
     ORDER BY r.reservation_date ASC, r.reservation_time ASC
     LIMIT 10`,
    [restaurantId],
  );

  return {
    restaurant_status: restaurant.status,
    reservations: reservationStats.rows.reduce(
      (acc, row) => ({ ...acc, [row.status]: row.total }),
      {},
    ),
    event_bookings: eventBookingStats.rows.reduce(
      (acc, row) => ({ ...acc, [row.status]: row.total }),
      {},
    ),
    menu: menuStats.rows[0],
    upcoming_reservations: upcomingReservations.rows,
  };
};

module.exports = {
  UUID_PATTERN,
  create,
  findById,
  findBySlug,
  findByIdentifier,
  findByOwnerId,
  update,
  remove,
  list,
  getCuisines,
  setCuisines,
  getPhotos,
  findPhoto,
  addPhoto,
  updatePhoto,
  deletePhoto,
  reorderPhotos,
  getOpeningHours,
  replaceOpeningHours,
  getReservationSettings,
  upsertReservationSettings,
  getMenu,
  getUpcomingEvents,
  getDetail,
  countStatuses,
  getOwnerDashboardStats,
};
