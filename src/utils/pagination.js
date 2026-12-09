'use strict';

const MAX_LIMIT = 100;

const getPagination = (query = {}) => {
  const page = Math.max(Number.parseInt(query.page, 10) || 1, 1);
  const rawLimit = Number.parseInt(query.limit, 10) || 20;
  const limit = Math.min(Math.max(rawLimit, 1), MAX_LIMIT);
  return { page, limit, offset: (page - 1) * limit };
};

const buildPagination = ({ page, limit, total }) => ({
  page,
  limit,
  total,
  totalPages: limit > 0 ? Math.ceil(total / limit) : 0,
  hasNextPage: page * limit < total,
  hasPreviousPage: page > 1,
});

module.exports = { getPagination, buildPagination, MAX_LIMIT };
