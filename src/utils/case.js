'use strict';

const camelToSnake = (value = '') =>
  String(value)
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase();

module.exports = { camelToSnake };
