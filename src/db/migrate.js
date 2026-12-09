'use strict';

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const env = require('../config/env');
const { pool, closePool } = require('../config/database');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

const ensureMigrationsTable = async (client) => {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
};

const appliedMigrations = async (client) => {
  const { rows } = await client.query('SELECT filename FROM schema_migrations');
  return new Set(rows.map((row) => row.filename));
};

const quoteIdent = (name) => `"${String(name).replace(/"/g, '""')}"`;

/**
 * Create the application database if it does not exist yet, so that
 * `npm run db:setup` works on a fresh PostgreSQL server.
 * Connects to the maintenance database ("postgres") as the same user.
 * UTF8 + template0 avoids encoding mismatches with a differently-encoded
 * default template (the app stores multilingual text).
 */
const ensureDatabase = async () => {
  let adminConfig;
  let dbName;

  if (env.db.url) {
    const url = new URL(env.db.url);
    dbName = decodeURIComponent(url.pathname.replace(/^\//, '')) || env.db.name;
    url.pathname = '/postgres';
    adminConfig = { connectionString: url.toString() };
  } else {
    dbName = env.db.name;
    adminConfig = {
      host: env.db.host,
      port: env.db.port,
      database: 'postgres',
      user: env.db.user,
      password: env.db.password,
    };
  }
  if (env.db.ssl) adminConfig.ssl = { rejectUnauthorized: false };

  const admin = new Client(adminConfig);
  await admin.connect();
  try {
    const { rows } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (rows.length === 0) {
      console.log(`[migrate] database "${dbName}" not found — creating it (UTF8)...`);
      await admin.query(`CREATE DATABASE ${quoteIdent(dbName)} ENCODING 'UTF8' TEMPLATE template0`);
      console.log(`[migrate] database "${dbName}" created.`);
    }
  } finally {
    await admin.end();
  }
};

const run = async () => {
  await ensureDatabase();
  const client = await pool.connect();
  const target = env.db.url ? 'DATABASE_URL' : `${env.db.host}:${env.db.port}/${env.db.name}`;
  console.log(`[migrate] connecting to ${target}`);

  try {
    await ensureMigrationsTable(client);
    const applied = await appliedMigrations(client);
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((file) => file.endsWith('.sql'))
      .sort();

    let count = 0;
    for (const file of files) {
      if (applied.has(file)) {
        console.log(`[migrate] skip ${file}`);
        continue;
      }

      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      console.log(`[migrate] applying ${file}`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
        count += 1;
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${error.message}`);
      }
    }

    console.log(`[migrate] done. ${count} migration(s) applied.`);
  } finally {
    client.release();
    await closePool();
  }
};

run().catch((error) => {
  console.error('[migrate] fatal:', error.message);
  process.exit(1);
});
