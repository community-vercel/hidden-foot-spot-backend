'use strict';

const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { pool, closePool } = require('../config/database');
const { slugify } = require('../utils/slugify');

const CUISINES = [
  'Vietnamese',
  'Thai',
  'Cambodian',
  'Laotian',
  'Chinese',
  'Japanese',
  'Korean',
  'Indian',
  'Italian',
  'French',
  'Spanish',
  'Dutch',
  'German',
  'Portuguese',
  'Mexican',
  'American',
  'Mediterranean',
  'Middle Eastern',
  'Seafood',
  'Vegetarian',
  'Vegan',
  'Street Food',
  'Desserts',
  'Breakfast',
  'Coffee & Tea',
];

const CONTENT_BLOCKS = [
  {
    key: 'homepage_hero',
    title: 'Discover hidden food spots',
    content:
      'Find restaurants by cuisine, dish, location or the tastes of home. Reserve a table or book a restaurant event.',
  },
  {
    key: 'homepage_featured_heading',
    title: 'Featured restaurants',
    content: 'Hand-picked places worth discovering this week.',
  },
  {
    key: 'homepage_about',
    title: 'Food that feels like home',
    content:
      'Hidden Food Spots connects locals and travellers with authentic restaurants, memorable events and warm hospitality.',
  },
];

const run = async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // --- Administrator -----------------------------------------------------
    const passwordHash = await bcrypt.hash(env.admin.password, env.bcryptSaltRounds);
    const adminResult = await client.query(
      `INSERT INTO users (email, password_hash, full_name, role, preferred_language)
       VALUES ($1, $2, $3, 'admin', $4)
       ON CONFLICT (email) DO UPDATE
         SET full_name = EXCLUDED.full_name
       RETURNING id, email, full_name, role`,
      [env.admin.email, passwordHash, env.admin.name, env.defaultLanguage],
    );
    console.log(`[seed] administrator ready: ${adminResult.rows[0].email}`);

    // --- Cuisines ----------------------------------------------------------
    let cuisineCount = 0;
    for (let index = 0; index < CUISINES.length; index += 1) {
      const name = CUISINES[index];
      const result = await client.query(
        `INSERT INTO cuisines (name, slug, sort_order)
         VALUES ($1, $2, $3)
         ON CONFLICT (slug) DO NOTHING
         RETURNING id`,
        [name, slugify(name), index + 1],
      );
      cuisineCount += result.rowCount;
    }
    console.log(`[seed] cuisines inserted: ${cuisineCount}`);

    // --- Homepage content --------------------------------------------------
    for (const block of CONTENT_BLOCKS) {
      await client.query(
        `INSERT INTO content_blocks (key, title, content, updated_by)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (key) DO NOTHING`,
        [block.key, block.title, block.content, adminResult.rows[0].id],
      );
    }
    console.log('[seed] homepage content ready');

    await client.query('COMMIT');
    console.log('[seed] completed successfully');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[seed] failed:', error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await closePool();
  }
};

run();
