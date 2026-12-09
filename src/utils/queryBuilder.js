'use strict';

const { camelToSnake } = require('./case');

/**
 * Build a safe parameterized UPDATE statement from a plain object.
 * Only keys present in `allowed` are written; undefined values are skipped.
 */
const buildUpdate = (table, id, data, allowed) => {
  const assignments = [];
  const values = [];
  let index = 1;

  for (const column of allowed) {
    const value = data[column];
    if (value === undefined) continue;
    assignments.push(`${column} = $${index}`);
    values.push(value);
    index += 1;
  }

  if (assignments.length === 0) return null;

  values.push(id);
  return {
    text: `UPDATE ${table} SET ${assignments.join(', ')} WHERE id = $${index} RETURNING *`,
    values,
  };
};

module.exports = { buildUpdate, camelToSnake };
