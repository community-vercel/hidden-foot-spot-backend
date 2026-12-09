'use strict';

const { query } = require('../config/database');

const add = async (userId, restaurantId) => {
  const { rowCount } = await query(
    `INSERT INTO favorites (user_id, restaurant_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [userId, restaurantId],
  );
  return rowCount > 0;
};

const remove = async (userId, restaurantId) => {
  const { rowCount } = await query(
    'DELETE FROM favorites WHERE user_id = $1 AND restaurant_id = $2',
    [userId, restaurantId],
  );
  return rowCount > 0;
};

const list = async (userId, { limit, offset }) => {
  const countResult = await query(
    'SELECT COUNT(*)::int AS total FROM favorites WHERE user_id = $1',
    [userId],
  );

  const { rows } = await query(
    `SELECT r.*,
            COALESCE(cj.list, '[]'::json) AS cuisines,
            f.created_at AS favorited_at
     FROM favorites f
     JOIN restaurants r ON r.id = f.restaurant_id
     LEFT JOIN LATERAL (
       SELECT json_agg(
                json_build_object('id', c.id, 'name', c.name, 'slug', c.slug)
                ORDER BY c.name
              ) AS list
       FROM restaurant_cuisines rc
       JOIN cuisines c ON c.id = rc.cuisine_id
       WHERE rc.restaurant_id = r.id
     ) cj ON TRUE
     WHERE f.user_id = $1 AND r.status = 'approved'
     ORDER BY f.created_at DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset],
  );

  return { favorites: rows, total: countResult.rows[0].total };
};

const isFavorite = async (userId, restaurantId) => {
  const { rows } = await query(
    'SELECT 1 FROM favorites WHERE user_id = $1 AND restaurant_id = $2',
    [userId, restaurantId],
  );
  return rows.length > 0;
};

module.exports = { add, remove, list, isFavorite };
