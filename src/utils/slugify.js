'use strict';

const slugify = (value = '') =>
  String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);

const uniqueSlug = (base, idSuffix = 6) => {
  const suffix = Math.random().toString(36).slice(2, 2 + idSuffix);
  return `${slugify(base) || 'restaurant'}-${suffix}`;
};

module.exports = { slugify, uniqueSlug };
