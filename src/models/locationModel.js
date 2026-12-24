'use strict';

const { query } = require('../config/database');

// Countries
const listCountries = async () => {
  const { rows } = await query(
    'SELECT * FROM locations_countries WHERE is_active = TRUE ORDER BY sort_order, name_official',
  );
  return rows;
};

const findCountryById = async (id) => {
  const { rows } = await query('SELECT * FROM locations_countries WHERE id = $1', [id]);
  return rows[0] || null;
};

const createCountry = async (data) => {
  const { rows } = await query(
    `INSERT INTO locations_countries (code, name_official, name_search_en, default_review_language, default_chat_app, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [data.code, data.nameOfficial, data.nameSearchEn || data.nameOfficial, data.defaultReviewLanguage || 'en', data.defaultChatApp || 'messaging', data.sortOrder || 0],
  );
  return rows[0];
};

const updateCountry = async (id, data) => {
  const fields = [];
  const values = [];
  let idx = 1;
  if (data.code !== undefined) { fields.push(`code = $${idx++}`); values.push(data.code); }
  if (data.nameOfficial !== undefined) { fields.push(`name_official = $${idx++}`); values.push(data.nameOfficial); }
  if (data.nameSearchEn !== undefined) { fields.push(`name_search_en = $${idx++}`); values.push(data.nameSearchEn); }
  if (data.defaultReviewLanguage !== undefined) { fields.push(`default_review_language = $${idx++}`); values.push(data.defaultReviewLanguage); }
  if (data.defaultChatApp !== undefined) { fields.push(`default_chat_app = $${idx++}`); values.push(data.defaultChatApp); }
  if (data.isActive !== undefined) { fields.push(`is_active = $${idx++}`); values.push(data.isActive); }
  if (data.sortOrder !== undefined) { fields.push(`sort_order = $${idx++}`); values.push(data.sortOrder); }
  if (fields.length === 0) return findCountryById(id);
  values.push(id);
  const { rows } = await query(
    `UPDATE locations_countries SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values,
  );
  return rows[0] || null;
};

// Provinces/Regions
const listProvincesByCountry = async (countryId) => {
  const { rows } = await query(
    'SELECT * FROM locations_provinces_regions WHERE country_id = $1 AND is_active = TRUE ORDER BY sort_order, name_official',
    [countryId],
  );
  return rows;
};

const findProvinceById = async (id) => {
  const { rows } = await query('SELECT * FROM locations_provinces_regions WHERE id = $1', [id]);
  return rows[0] || null;
};

const createProvince = async (data) => {
  const { rows } = await query(
    `INSERT INTO locations_provinces_regions (country_id, name_official, name_search_en, sort_order)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [data.countryId, data.nameOfficial, data.nameSearchEn || data.nameOfficial, data.sortOrder || 0],
  );
  return rows[0];
};

const updateProvince = async (id, data) => {
  const fields = [];
  const values = [];
  let idx = 1;
  if (data.nameOfficial !== undefined) { fields.push(`name_official = $${idx++}`); values.push(data.nameOfficial); }
  if (data.nameSearchEn !== undefined) { fields.push(`name_search_en = $${idx++}`); values.push(data.nameSearchEn); }
  if (data.isActive !== undefined) { fields.push(`is_active = $${idx++}`); values.push(data.isActive); }
  if (data.sortOrder !== undefined) { fields.push(`sort_order = $${idx++}`); values.push(data.sortOrder); }
  if (fields.length === 0) return findProvinceById(id);
  values.push(id);
  const { rows } = await query(
    `UPDATE locations_provinces_regions SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values,
  );
  return rows[0] || null;
};

// Cities
const listCitiesByProvince = async (provinceId) => {
  const { rows } = await query(
    'SELECT * FROM locations_cities WHERE province_id = $1 AND is_active = TRUE ORDER BY sort_order, name_official',
    [provinceId],
  );
  return rows;
};

const findCityById = async (id) => {
  const { rows } = await query('SELECT * FROM locations_cities WHERE id = $1', [id]);
  return rows[0] || null;
};

const createCity = async (data) => {
  const { rows } = await query(
    `INSERT INTO locations_cities (province_id, name_official, name_search_en, sort_order)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [data.provinceId, data.nameOfficial, data.nameSearchEn || data.nameOfficial, data.sortOrder || 0],
  );
  return rows[0];
};

const updateCity = async (id, data) => {
  const fields = [];
  const values = [];
  let idx = 1;
  if (data.nameOfficial !== undefined) { fields.push(`name_official = $${idx++}`); values.push(data.nameOfficial); }
  if (data.nameSearchEn !== undefined) { fields.push(`name_search_en = $${idx++}`); values.push(data.nameSearchEn); }
  if (data.isActive !== undefined) { fields.push(`is_active = $${idx++}`); values.push(data.isActive); }
  if (data.sortOrder !== undefined) { fields.push(`sort_order = $${idx++}`); values.push(data.sortOrder); }
  if (fields.length === 0) return findCityById(id);
  values.push(id);
  const { rows } = await query(
    `UPDATE locations_cities SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values,
  );
  return rows[0] || null;
};

// Neighborhoods
const listNeighborhoodsByCity = async (cityId, { status } = {}) => {
  let sql = 'SELECT * FROM locations_neighborhoods WHERE city_id = $1';
  const values = [cityId];
  if (status) {
    values.push(status);
    sql += ` AND status = $${values.length}`;
  }
  sql += ' ORDER BY sort_order, name_official';
  const { rows } = await query(sql, values);
  return rows;
};

const findNeighborhoodById = async (id) => {
  const { rows } = await query('SELECT * FROM locations_neighborhoods WHERE id = $1', [id]);
  return rows[0] || null;
};

const createNeighborhood = async (data) => {
  const { rows } = await query(
    `INSERT INTO locations_neighborhoods (city_id, name_official, name_search_en, status, sort_order)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [data.cityId, data.nameOfficial, data.nameSearchEn || data.nameOfficial, data.status || 'pending', data.sortOrder || 0],
  );
  return rows[0];
};

const updateNeighborhood = async (id, data) => {
  const fields = [];
  const values = [];
  let idx = 1;
  if (data.nameOfficial !== undefined) { fields.push(`name_official = $${idx++}`); values.push(data.nameOfficial); }
  if (data.nameSearchEn !== undefined) { fields.push(`name_search_en = $${idx++}`); values.push(data.nameSearchEn); }
  if (data.status !== undefined) { fields.push(`status = $${idx++}`); values.push(data.status); }
  if (data.isActive !== undefined) { fields.push(`is_active = $${idx++}`); values.push(data.isActive); }
  if (data.sortOrder !== undefined) { fields.push(`sort_order = $${idx++}`); values.push(data.sortOrder); }
  if (fields.length === 0) return findNeighborhoodById(id);
  values.push(id);
  const { rows } = await query(
    `UPDATE locations_neighborhoods SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values,
  );
  return rows[0] || null;
};

module.exports = {
  listCountries,
  findCountryById,
  createCountry,
  updateCountry,
  listProvincesByCountry,
  findProvinceById,
  createProvince,
  updateProvince,
  listCitiesByProvince,
  findCityById,
  createCity,
  updateCity,
  listNeighborhoodsByCity,
  findNeighborhoodById,
  createNeighborhood,
  updateNeighborhood,
};
