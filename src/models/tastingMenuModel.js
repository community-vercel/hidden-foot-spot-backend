'use strict';

const { query, withTransaction } = require('../config/database');
const { buildUpdate } = require('../utils/queryBuilder');

const COURSE_COLUMNS = [
  'name',
  'description',
  'course_type',
  'sort_order',
  'is_optional',
  'dietary_notes',
];

const mapCourse = (course, index = 0) => ({
  name: course.name,
  description: course.description || null,
  course_type: course.courseType || course.course_type || 'course',
  sort_order: course.sortOrder ?? course.sort_order ?? index,
  is_optional: Boolean(course.isOptional ?? course.is_optional ?? false),
  dietary_notes: course.dietaryNotes ?? course.dietary_notes ?? null,
});

const insertCourses = async (client, menuId, courses = []) => {
  for (let index = 0; index < courses.length; index += 1) {
    const course = mapCourse(courses[index], index);
    await client.query(
      `INSERT INTO tasting_menu_courses
         (tasting_menu_id, name, description, course_type, sort_order, is_optional, dietary_notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        menuId,
        course.name,
        course.description,
        course.course_type,
        course.sort_order,
        course.is_optional,
        course.dietary_notes,
      ],
    );
  }
};

const listByRestaurant = async (restaurantId, { includeInactive = false } = {}) => {
  const { rows: menus } = await query(
    `SELECT * FROM tasting_menus WHERE restaurant_id = $1
     ${includeInactive ? '' : 'AND is_active = TRUE'}
     ORDER BY sort_order ASC, created_at ASC`,
    [restaurantId],
  );
  if (!menus.length) return [];

  const { rows: courses } = await query(
    `SELECT c.* FROM tasting_menu_courses c
     JOIN tasting_menus m ON m.id = c.tasting_menu_id
     WHERE m.restaurant_id = $1
     ORDER BY c.sort_order ASC, c.created_at ASC`,
    [restaurantId],
  );

  return menus.map((menu) => ({
    ...menu,
    currency: menu.currency || 'VND',
    courses: courses.filter((course) => course.tasting_menu_id === menu.id),
  }));
};

const findById = async (id) => {
  const { rows } = await query('SELECT * FROM tasting_menus WHERE id = $1', [id]);
  const menu = rows[0];
  if (!menu) return null;
  const { rows: courses } = await query(
    `SELECT * FROM tasting_menu_courses WHERE tasting_menu_id = $1
     ORDER BY sort_order ASC, created_at ASC`,
    [id],
  );
  return { ...menu, currency: menu.currency || 'VND', courses };
};

const create = async ({ restaurantId, data, courses = [] }) =>
  withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO tasting_menus (
         restaurant_id, name, description, price_vnd, currency,
         welcome_drink_included, welcome_drink_description, is_active,
         available_days, available_from, available_until,
         min_guests, max_guests, dietary_notes, sort_order
       ) VALUES (
         $1, $2, $3, $4, 'VND', $5, $6, $7, $8::smallint[], $9, $10, $11, $12, $13, $14
       ) RETURNING *`,
      [
        restaurantId,
        data.name,
        data.description || null,
        data.priceVnd ?? 0,
        data.welcomeDrinkIncluded ?? false,
        data.welcomeDrinkDescription || null,
        data.isActive ?? true,
        data.availableDays || [],
        data.availableFrom || null,
        data.availableUntil || null,
        data.minGuests ?? 1,
        data.maxGuests ?? 10,
        data.dietaryNotes || null,
        data.sortOrder ?? 0,
      ],
    );
    await insertCourses(client, rows[0].id, courses);
    return { ...rows[0], currency: 'VND', courses };
  });

const update = async (id, data, courses) =>
  withTransaction(async (client) => {
    const updateQuery = buildUpdate(
      'tasting_menus',
      id,
      {
        name: data.name,
        description: data.description,
        price_vnd: data.priceVnd,
        welcome_drink_included: data.welcomeDrinkIncluded,
        welcome_drink_description: data.welcomeDrinkDescription,
        is_active: data.isActive,
        available_days: data.availableDays,
        available_from: data.availableFrom,
        available_until: data.availableUntil,
        min_guests: data.minGuests,
        max_guests: data.maxGuests,
        dietary_notes: data.dietaryNotes,
        sort_order: data.sortOrder,
      },
      [
        'name',
        'description',
        'price_vnd',
        'welcome_drink_included',
        'welcome_drink_description',
        'is_active',
        'available_days',
        'available_from',
        'available_until',
        'min_guests',
        'max_guests',
        'dietary_notes',
        'sort_order',
      ],
    );
    if (updateQuery) await client.query(updateQuery.text, updateQuery.values);

    if (Array.isArray(courses)) {
      await client.query('DELETE FROM tasting_menu_courses WHERE tasting_menu_id = $1', [id]);
      await insertCourses(client, id, courses);
    }
  }).then(() => findById(id));

const remove = async (id) => {
  const { rowCount } = await query('DELETE FROM tasting_menus WHERE id = $1', [id]);
  return rowCount > 0;
};

module.exports = {
  COURSE_COLUMNS,
  listByRestaurant,
  findById,
  create,
  update,
  remove,
};
