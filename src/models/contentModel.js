'use strict';

const { query, withTransaction } = require('../config/database');
const { buildUpdate } = require('../utils/queryBuilder');

// ---------------------------------------------------------------------------
// Supported languages
// ---------------------------------------------------------------------------
const listLanguages = async ({ includeInactive = false } = {}) => {
  const { rows } = await query(
    `SELECT sl.*,
            COALESCE((
              SELECT array_agg(lc.country_code ORDER BY lc.country_code)
              FROM language_countries lc
              WHERE lc.language_code = sl.code
            ), '{}') AS countries
     FROM supported_languages sl
     ${includeInactive ? '' : 'WHERE sl.is_active = TRUE'}
     ORDER BY sl.sort_order ASC, sl.name ASC`,
  );
  return rows;
};

const findLanguage = async (code) => {
  const { rows } = await query(
    `SELECT sl.*,
            COALESCE((
              SELECT array_agg(lc.country_code ORDER BY lc.country_code)
              FROM language_countries lc
              WHERE lc.language_code = sl.code
            ), '{}') AS countries
     FROM supported_languages sl WHERE sl.code = $1`,
    [code],
  );
  return rows[0] || null;
};

// Active language mapped to a 2-letter country code (ISO 3166-1 alpha-2).
const findActiveLanguageByCountry = async (countryCode) => {
  const { rows } = await query(
    `SELECT sl.code
     FROM language_countries lc
     JOIN supported_languages sl ON sl.code = lc.language_code
     WHERE lc.country_code = UPPER($1) AND sl.is_active = TRUE`,
    [countryCode],
  );
  return rows[0]?.code || null;
};

// Replace the country list for one language. A country can map to one language
// only, so moving a country code to this language takes it from the old one.
const setLanguageCountries = async (code, countries) =>
  withTransaction(async (client) => {
    await client.query('DELETE FROM language_countries WHERE language_code = $1', [code]);
    for (const country of countries) {
      await client.query(
        `INSERT INTO language_countries (country_code, language_code)
         VALUES (UPPER($1), $2)
         ON CONFLICT (country_code) DO UPDATE SET language_code = EXCLUDED.language_code`,
        [country, code],
      );
    }
    const { rows } = await client.query(
      `SELECT array_agg(country_code ORDER BY country_code) AS countries
       FROM language_countries WHERE language_code = $1`,
      [code],
    );
    return rows[0]?.countries || [];
  });

const createLanguage = async ({ code, name, nativeName, isActive = true, sortOrder = 0 }) => {
  const { rows } = await query(
    `INSERT INTO supported_languages (code, name, native_name, is_active, sort_order)
     VALUES (LOWER($1), $2, $3, $4, $5) RETURNING *`,
    [code, name, nativeName, isActive, sortOrder],
  );
  return rows[0];
};

const updateLanguage = async (code, data) => {
  const columns = [];
  const values = [];
  const mapping = {
    name: data.name,
    native_name: data.nativeName,
    is_active: data.isActive,
    sort_order: data.sortOrder,
  };
  for (const [column, value] of Object.entries(mapping)) {
    if (value === undefined) continue;
    values.push(value);
    columns.push(`${column} = $${values.length}`);
  }
  if (!columns.length) return findLanguage(code);

  values.push(code);
  const { rows } = await query(
    `UPDATE supported_languages SET ${columns.join(', ')}
     WHERE code = $${values.length} RETURNING *`,
    values,
  );
  return rows[0] || null;
};

const setDefaultLanguage = async (code) =>
  withTransaction(async (client) => {
    await client.query('UPDATE supported_languages SET is_default = FALSE WHERE is_default = TRUE');
    const { rows } = await client.query(
      'UPDATE supported_languages SET is_default = TRUE, is_active = TRUE WHERE code = $1 RETURNING *',
      [code],
    );
    return rows[0] || null;
  });

const removeLanguage = async (code) => {
  const { rowCount } = await query('DELETE FROM supported_languages WHERE code = $1', [code]);
  return rowCount > 0;
};

// ---------------------------------------------------------------------------
// Homepage / platform content
// ---------------------------------------------------------------------------
const listContent = async ({ activeOnly = false } = {}) => {
  const { rows } = await query(
    `SELECT cb.*, u.full_name AS updated_by_name
     FROM content_blocks cb
     LEFT JOIN users u ON u.id = cb.updated_by
     ${activeOnly ? 'WHERE cb.is_active = TRUE' : ''}
     ORDER BY cb.key ASC`,
  );
  return rows;
};

const findContentByKey = async (key) => {
  const { rows } = await query('SELECT * FROM content_blocks WHERE key = $1', [key]);
  return rows[0] || null;
};

const upsertContent = async ({ key, title, content, imageUrl, isActive = true, updatedBy }) => {
  const { rows } = await query(
    `INSERT INTO content_blocks (key, title, content, image_url, is_active, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (key) DO UPDATE SET
       title = EXCLUDED.title,
       content = EXCLUDED.content,
       image_url = EXCLUDED.image_url,
       is_active = EXCLUDED.is_active,
       updated_by = EXCLUDED.updated_by
     RETURNING *`,
    [key, title || null, content || null, imageUrl || null, isActive, updatedBy || null],
  );
  return rows[0];
};

const updateContent = async (id, data, updatedBy) => {
  const updateQuery = buildUpdate('content_blocks', id, { ...data, updated_by: updatedBy }, [
    'key',
    'title',
    'content',
    'image_url',
    'is_active',
    'updated_by',
  ]);
  if (!updateQuery) return null;
  const { rows } = await query(updateQuery.text, updateQuery.values);
  return rows[0] || null;
};

const deleteContent = async (id) => {
  const { rowCount } = await query('DELETE FROM content_blocks WHERE id = $1', [id]);
  return rowCount > 0;
};

// ---------------------------------------------------------------------------
// Reported issues
// ---------------------------------------------------------------------------
const createReport = async ({ reportedBy, entityType, entityId, reason, description }) => {
  const { rows } = await query(
    `INSERT INTO reports (reported_by, entity_type, entity_id, reason, description)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [reportedBy, entityType, entityId || null, reason, description || null],
  );
  return rows[0];
};

const findReport = async (id) => {
  const { rows } = await query(
    `SELECT rp.*, u.full_name AS reported_by_name, u.email AS reported_by_email
     FROM reports rp
     LEFT JOIN users u ON u.id = rp.reported_by
     WHERE rp.id = $1`,
    [id],
  );
  return rows[0] || null;
};

const listReports = async ({ status, limit, offset }) => {
  const values = [];
  const conditions = ['1 = 1'];
  if (status) {
    values.push(status);
    conditions.push(`rp.status = $${values.length}`);
  }

  const where = conditions.join(' AND ');
  const countResult = await query(`SELECT COUNT(*)::int AS total FROM reports rp WHERE ${where}`, values);

  values.push(limit, offset);
  const { rows } = await query(
    `SELECT rp.*, u.full_name AS reported_by_name, u.email AS reported_by_email
     FROM reports rp
     LEFT JOIN users u ON u.id = rp.reported_by
     WHERE ${where}
     ORDER BY rp.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );

  return { reports: rows, total: countResult.rows[0].total };
};

const updateReport = async (id, { status, adminNote, resolvedBy }) => {
  const { rows } = await query(
    `UPDATE reports
     SET status = COALESCE($1, status),
         admin_note = COALESCE($2, admin_note),
         resolved_by = CASE WHEN $1 IN ('resolved', 'dismissed') THEN $3 ELSE resolved_by END
     WHERE id = $4
     RETURNING *`,
    [status, adminNote, resolvedBy, id],
  );
  return rows[0] || null;
};

// ---------------------------------------------------------------------------
// Platform statistics
// ---------------------------------------------------------------------------
const getPlatformStats = async () => {
  const { rows } = await query(`
    SELECT
      (SELECT COUNT(*)::int FROM users WHERE role = 'customer') AS customers,
      (SELECT COUNT(*)::int FROM users WHERE role = 'owner') AS restaurant_owners,
      (SELECT COUNT(*)::int FROM users WHERE role = 'admin') AS administrators,
      (SELECT COUNT(*)::int FROM restaurants) AS restaurants_total,
      (SELECT COUNT(*)::int FROM restaurants WHERE status = 'pending') AS restaurants_pending,
      (SELECT COUNT(*)::int FROM restaurants WHERE status = 'approved') AS restaurants_approved,
      (SELECT COUNT(*)::int FROM restaurants WHERE status = 'suspended') AS restaurants_suspended,
      (SELECT COUNT(*)::int FROM reservations) AS reservations_total,
      (SELECT COUNT(*)::int FROM reservations WHERE status = 'pending') AS reservations_pending,
      (SELECT COUNT(*)::int FROM reservations WHERE reservation_date = CURRENT_DATE) AS reservations_today,
      (SELECT COUNT(*)::int FROM events) AS events_total,
      (SELECT COUNT(*)::int FROM events WHERE status = 'published' AND event_date >= CURRENT_DATE) AS events_upcoming,
      (SELECT COUNT(*)::int FROM event_bookings) AS event_bookings_total,
      (SELECT COUNT(*)::int FROM reports WHERE status = 'open') AS reports_open,
      (SELECT COALESCE(SUM(total_amount), 0)::numeric(12, 2)
         FROM event_bookings WHERE status = 'confirmed') AS confirmed_ticket_revenue
  `);

  const recentReservations = await query(`
    SELECT res.id, res.code, res.reservation_date, res.reservation_time, res.party_size,
           res.status, r.name AS restaurant_name, u.full_name AS customer_name
    FROM reservations res
    JOIN restaurants r ON r.id = res.restaurant_id
    JOIN users u ON u.id = res.customer_id
    ORDER BY res.created_at DESC LIMIT 5
  `);

  const recentRegistrations = await query(`
    SELECT id, full_name, email, role, created_at
    FROM users ORDER BY created_at DESC LIMIT 5
  `);

  return {
    ...rows[0],
    recent_reservations: recentReservations.rows,
    recent_registrations: recentRegistrations.rows,
  };
};

// ---------------------------------------------------------------------------
// Dashboard analytics (charts)
// ---------------------------------------------------------------------------
const getDashboardAnalytics = async () => {
  const daily = await query(`
    WITH days AS (
      SELECT generate_series(CURRENT_DATE - INTERVAL '29 days', CURRENT_DATE, INTERVAL '1 day')::date AS day
    )
    SELECT
      to_char(d.day, 'YYYY-MM-DD') AS date,
      (SELECT COUNT(*)::int FROM reservations r WHERE r.created_at::date = d.day) AS reservations,
      (SELECT COUNT(*)::int FROM event_bookings b WHERE b.created_at::date = d.day) AS bookings,
      (SELECT COALESCE(SUM(b.total_amount), 0)::numeric(12, 2)
         FROM event_bookings b WHERE b.created_at::date = d.day AND b.status = 'confirmed') AS revenue,
      (SELECT COUNT(*)::int FROM users u WHERE u.created_at::date = d.day) AS new_users,
      (SELECT COUNT(*)::int FROM reports rp WHERE rp.created_at::date = d.day) AS reports
    FROM days d
    ORDER BY d.day ASC
  `);

  const monthlyRevenue = await query(`
    WITH months AS (
      SELECT generate_series(
        date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
        date_trunc('month', CURRENT_DATE),
        INTERVAL '1 month'
      ) AS month
    )
    SELECT
      to_char(m.month, 'YYYY-MM') AS month,
      COALESCE(SUM(b.total_amount), 0)::numeric(12, 2) AS revenue,
      COUNT(b.id)::int AS bookings
    FROM months m
    LEFT JOIN event_bookings b
      ON date_trunc('month', b.created_at) = m.month AND b.status = 'confirmed'
    GROUP BY m.month
    ORDER BY m.month ASC
  `);

  const reportsByStatus = await query(`
    SELECT status, COUNT(*)::int AS count FROM reports GROUP BY status ORDER BY count DESC
  `);

  const reportsByEntity = await query(`
    SELECT entity_type, COUNT(*)::int AS count FROM reports
    GROUP BY entity_type ORDER BY count DESC
  `);

  const reportsByReason = await query(`
    SELECT reason, COUNT(*)::int AS count FROM reports
    GROUP BY reason ORDER BY count DESC LIMIT 6
  `);

  const reservationsByStatus = await query(`
    SELECT status, COUNT(*)::int AS count FROM reservations GROUP BY status ORDER BY count DESC
  `);

  const bookingsByStatus = await query(`
    SELECT status, COUNT(*)::int AS count FROM event_bookings GROUP BY status ORDER BY count DESC
  `);

  return {
    daily: daily.rows,
    monthly_revenue: monthlyRevenue.rows,
    reports_by_status: reportsByStatus.rows,
    reports_by_entity: reportsByEntity.rows,
    reports_by_reason: reportsByReason.rows,
    reservations_by_status: reservationsByStatus.rows,
    bookings_by_status: bookingsByStatus.rows,
  };
};

// ---------------------------------------------------------------------------
// Admin audit trail
// ---------------------------------------------------------------------------
const logAdminAction = async ({ actorId, action, entityType, entityId, metadata = {} }) => {
  await query(
    `INSERT INTO admin_audit_logs (actor_id, action, entity_type, entity_id, metadata)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [actorId, action, entityType || null, entityId || null, JSON.stringify(metadata)],
  );
};

const listAuditLogs = async ({ limit, offset }) => {
  const countResult = await query('SELECT COUNT(*)::int AS total FROM admin_audit_logs');
  const { rows } = await query(
    `SELECT l.*, u.full_name AS actor_name, u.email AS actor_email
     FROM admin_audit_logs l
     LEFT JOIN users u ON u.id = l.actor_id
     ORDER BY l.created_at DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  return { logs: rows, total: countResult.rows[0].total };
};

module.exports = {
  listLanguages,
  findLanguage,
  findActiveLanguageByCountry,
  setLanguageCountries,
  createLanguage,
  updateLanguage,
  setDefaultLanguage,
  removeLanguage,
  listContent,
  findContentByKey,
  upsertContent,
  updateContent,
  deleteContent,
  createReport,
  findReport,
  listReports,
  updateReport,
  getPlatformStats,
  getDashboardAnalytics,
  logAdminAction,
  listAuditLogs,
};
