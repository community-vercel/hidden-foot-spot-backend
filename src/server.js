'use strict';

const app = require('./app');
const env = require('./config/env');
const { query, closePool } = require('./config/database');
const tokenModel = require('./models/tokenModel');

let server = null;

const checkDatabase = async () => {
  try {
    await query('SELECT 1');
    console.log('[database] connection established');
    return true;
  } catch (error) {
    console.error(`[database] unavailable: ${error.message}`);
    console.error('[database] start PostgreSQL, set credentials in .env and run npm run db:setup');
    return false;
  }
};

const start = async () => {
  await checkDatabase();

  server = app.listen(env.port, () => {
    console.log(`[server] Hidden Food Spots API listening on http://localhost:${env.port}`);
    console.log(`[server] API base: http://localhost:${env.port}${env.apiPrefix}`);
    console.log(`[server] environment: ${env.nodeEnv}`);
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`[server] port ${env.port} is already in use`);
    } else {
      console.error('[server] failed to start', error);
    }
    process.exit(1);
  });

  // Housekeeping: expired refresh tokens are removed once a day.
  const cleanup = async () => {
    try {
      const removed = await tokenModel.deleteExpired();
      if (removed) console.log(`[cleanup] removed ${removed} expired refresh token(s)`);
    } catch (error) {
      console.error('[cleanup] failed to prune refresh tokens', error.message);
    }
  };
  await cleanup();
  setInterval(cleanup, 24 * 60 * 60 * 1000).unref();
};

const shutdown = async (signal) => {
  console.log(`[server] received ${signal}. Shutting down...`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  try {
    await closePool();
  } catch (error) {
    console.error('[server] error while closing database pool', error.message);
  }
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  console.error('[process] unhandled rejection:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[process] uncaught exception:', error);
  shutdown('uncaughtException');
});

start();
