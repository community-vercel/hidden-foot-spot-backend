'use strict';

const { query } = require('../config/database');
const { buildUpdate } = require('../utils/queryBuilder');

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
const listCategories = async (restaurantId, { includeInactive = false } = {}) => {
  const { rows } = await query(
    `SELECT * FROM menu_categories WHERE restaurant_id = $1
     ${includeInactive ? '' : 'AND is_active = TRUE'}
     ORDER BY sort_order ASC, name ASC`,
    [restaurantId],
  );
  return rows;
};

const findCategory = async (id) => {
  const { rows } = await query('SELECT * FROM menu_categories WHERE id = $1', [id]);
  return rows[0] || null;
};

const createCategory = async ({ restaurantId, name, description = null, sortOrder = 0 }) => {
  const { rows } = await query(
    `INSERT INTO menu_categories (restaurant_id, name, description, sort_order)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [restaurantId, name, description, sortOrder],
  );
  return rows[0];
};

const updateCategory = async (id, data) => {
  const updateQuery = buildUpdate('menu_categories', id, data, [
    'name',
    'description',
    'sort_order',
    'is_active',
  ]);
  if (!updateQuery) return findCategory(id);
  const { rows } = await query(updateQuery.text, updateQuery.values);
  return rows[0] || null;
};

const deleteCategory = async (id) => {
  const { rowCount } = await query('DELETE FROM menu_categories WHERE id = $1', [id]);
  return rowCount > 0;
};

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------
const findItem = async (id) => {
  const { rows } = await query('SELECT * FROM menu_items WHERE id = $1', [id]);
  return rows[0] || null;
};

const createItem = async (data) => {
  const { rows } = await query(
    `INSERT INTO menu_items (
       restaurant_id, category_id, name, description, price, currency,
       image_url, is_available, is_featured, is_signature, sort_order,
       is_vegetarian, is_vegan, is_gluten_free, is_nut_free, dietary_notes
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
     RETURNING *`,
    [
      data.restaurantId,
      data.categoryId,
      data.name,
      data.description || null,
      data.price,
      data.currency || 'VND',
      data.imageUrl || null,
      data.isAvailable ?? true,
      data.isFeatured ?? false,
      data.isSignature ?? false,
      data.sortOrder ?? 0,
      data.isVegetarian ?? false,
      data.isVegan ?? false,
      data.isGlutenFree ?? false,
      data.isNutFree ?? false,
      data.dietaryNotes || null,
    ],
  );
  return rows[0];
};

const updateItem = async (id, data) => {
  const updateQuery = buildUpdate('menu_items', id, data, [
    'category_id',
    'name',
    'description',
    'price',
    'currency',
    'image_url',
    'is_available',
    'is_featured',
    'is_signature',
    'sort_order',
    'is_vegetarian',
    'is_vegan',
    'is_gluten_free',
    'is_nut_free',
    'dietary_notes',
  ]);
  if (!updateQuery) return findItem(id);
  const { rows } = await query(updateQuery.text, updateQuery.values);
  return rows[0] || null;
};

const deleteItem = async (id) => {
  const { rowCount } = await query('DELETE FROM menu_items WHERE id = $1', [id]);
  return rowCount > 0;
};

const listItems = async (
  restaurantId,
  { includeUnavailable = false, categoryId = null } = {},
) => {
  const values = [restaurantId];
  const conditions = ['restaurant_id = $1'];

  if (!includeUnavailable) conditions.push('is_available = TRUE');
  if (categoryId) {
    values.push(categoryId);
    conditions.push(`category_id = $${values.length}`);
  }

  const { rows } = await query(
    `SELECT * FROM menu_items WHERE ${conditions.join(' AND ')}
     ORDER BY sort_order ASC, name ASC`,
    values,
  );
  return rows;
};

/** Public dish search across approved restaurants. */
const searchDishes = async ({ search, city, cuisine, limit = 20, offset = 0 }) => {
  const values = [`%${search}%`];
  const conditions = [
    "r.status = 'approved'",
    'mi.is_available = TRUE',
    'mi.name ILIKE $1',
  ];

  if (city) {
    values.push(`%${city}%`);
    conditions.push(`r.city ILIKE $${values.length}`);
  }
  if (cuisine) {
    values.push(cuisine);
    conditions.push(`EXISTS (
      SELECT 1 FROM restaurant_cuisines rc
      JOIN cuisines c ON c.id = rc.cuisine_id
      WHERE rc.restaurant_id = r.id AND c.slug = $${values.length}
    )`);
  }

  const countResult = await query(
    `SELECT COUNT(*)::int AS total
     FROM menu_items mi JOIN restaurants r ON r.id = mi.restaurant_id
     WHERE ${conditions.join(' AND ')}`,
    values,
  );

  values.push(limit, offset);
  const { rows } = await query(
    `SELECT mi.*, r.name AS restaurant_name, r.slug AS restaurant_slug,
            r.cover_image_url AS restaurant_cover_image_url,
            r.city AS restaurant_city, r.country AS restaurant_country
     FROM menu_items mi
     JOIN restaurants r ON r.id = mi.restaurant_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY mi.is_featured DESC, mi.name ASC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );

  return { items: rows, total: countResult.rows[0].total };
};

const countItems = async (restaurantId) => {
  const { rows } = await query(
    `SELECT
       (SELECT COUNT(*)::int FROM menu_categories WHERE restaurant_id = $1) AS categories,
       (SELECT COUNT(*)::int FROM menu_items WHERE restaurant_id = $1) AS items`,
    [restaurantId],
  );
  return rows[0];
};

module.exports = {
  listCategories,
  findCategory,
  createCategory,
  updateCategory,
  deleteCategory,
  findItem,
  createItem,
  updateItem,
  deleteItem,
  listItems,
  searchDishes,
  countItems,
};
