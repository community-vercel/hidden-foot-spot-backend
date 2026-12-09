'use strict';

const { Pool, types } = require('pg');
const env = require('./env');

// Return calendar dates as YYYY-MM-DD strings instead of JS Date objects so
// date-only values never shift because of a timezone conversion.
types.setTypeParser(types.builtins.DATE, (value) => value);

const poolConfig = env.db.url
  ? { connectionString: env.db.url }
  : {
      host: env.db.host,
      port: env.db.port,
      database: env.db.name,
      user: env.db.user,
      password: env.db.password,
    };

poolConfig.max = env.db.poolMax;
poolConfig.idleTimeoutMillis = 30000;
poolConfig.connectionTimeoutMillis = 10000;
if (env.db.ssl) {
  poolConfig.ssl = { rejectUnauthorized: false };
}

const pool = new Pool(poolConfig);

pool.on('error', (error) => {
  // Idle client errors should never crash the process.
  console.error('[postgres] unexpected idle client error', error);
});

const query = (text, params = []) => pool.query(text, params);

const getClient = () => pool.connect();

/**
 * Run a set of queries inside a single transaction.
 * The callback receives a dedicated client and must use it for every query.
 */
const withTransaction = async (callback) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('[postgres] rollback failed', rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
};

const closePool = () => pool.end();

module.exports = {
  pool,
  query,
  getClient,
  withTransaction,
  closePool,
};
