'use strict';

const success = (res, data = null, message = 'OK', statusCode = 200, meta = undefined) => {
  const payload = { success: true, message, data };
  if (meta) payload.meta = meta;
  return res.status(statusCode).json(payload);
};

const created = (res, data = null, message = 'Created successfully') =>
  success(res, data, message, 201);

const paginated = (res, data, pagination, message = 'OK') =>
  success(res, data, message, 200, { pagination });

module.exports = { success, created, paginated };
