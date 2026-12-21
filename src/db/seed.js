'use strict';

const bcrypt = require('bcryptjs');
const crypto = require('crypto');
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
    title: 'A new city.\nA familiar craving.\nFind your flavour.',
    content:
      "From the comfort food you miss to the local gems you'll fall in love with. Discover your next favourite bite in Da Nang.",
    image_url:
      'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1400&q=80',
  },
  {
    key: 'homepage_featured_heading',
    title: 'Your next food story.',
    content:
      'From the flavours you grew up with to the dishes you came here for.',
  },
  {
    key: 'homepage_about',
    title: 'Food that feels like home',
    content:
      'Hidden Food Spots connects locals and travellers with authentic restaurants, memorable events and warm hospitality.',
  },
];

const DEMO_ACCOUNTS = [
  {
    email: 'owner@hiddenfoodspots.com',
    password: 'Owner@12345',
    name: 'Linh Nguyen',
    role: 'owner',
  },
  {
    email: 'customer@hiddenfoodspots.com',
    password: 'Customer@12345',
    name: 'Alex Tran',
    role: 'customer',
  },
];

const img = (id) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=80`;

const RESTAURANTS = [
  {
    name: 'Pho Thin Da Nang',
    description:
      'A tiny family-run noodle shop serving slow-simmered beef pho, crispy spring rolls and strong Vietnamese coffee since 1998.',
    countryOfOrigin: 'Vietnam',
    address: '12 Tran Phu Street',
    city: 'Da Nang',
    state: 'Da Nang',
    postalCode: '550000',
    lat: 16.0678,
    lng: 108.2208,
    rating: 4.7,
    reviews: 312,
    phone: '+84 236 382 1234',
    email: 'hello@phothin.example',
    website: 'https://phothin.example',
    priceRange: '$$',
    cover: img('photo-1504674900247-0877df9cc836'),
    featured: true,
    cuisines: ['Vietnamese', 'Street Food'],
    menu: [
      {
        name: 'Signature bowls',
        description: 'Slow-simmered broths and fresh herbs.',
        items: [
          ['Beef pho', 'Twelve-hour beef broth, rice noodles, herbs and lime.', 4.5],
          ['Chicken pho', 'Ginger chicken broth with rice noodles and spring onion.', 4.0],
          ['Bun bo Hue', 'Spicy lemongrass beef noodle soup with pork roll.', 5.0],
        ],
      },
      {
        name: 'Small plates',
        description: 'Perfect for sharing.',
        items: [
          ['Crispy spring rolls', 'Pork and vegetable rolls with dipping sauce.', 3.5],
          ['Banh mi', 'Grilled pork, pate, pickles and coriander.', 3.0],
          [' Vietnamese coffee', 'Condensed milk, strong robusta, served iced.', 2.0],
        ],
      },
    ],
  },
  {
    name: 'Sakura Ramen House',
    description:
      'A cosy ramen bar with hand-pulled noodles, rich tonkotsu broth and a short list of Japanese small plates.',
    countryOfOrigin: 'Japan',
    address: '45 Bach Dang Street',
    city: 'Da Nang',
    state: 'Da Nang',
    postalCode: '550000',
    lat: 16.0692,
    lng: 108.2242,
    rating: 4.6,
    reviews: 208,
    phone: '+84 236 382 5678',
    email: 'hello@sakuraramen.example',
    website: 'https://sakuraramen.example',
    priceRange: '$$',
    cover: img('photo-1569718212165-3a8278d5f624'),
    featured: true,
    cuisines: ['Japanese'],
    menu: [
      {
        name: 'Ramen',
        description: 'Rich broths, springy noodles.',
        items: [
          ['Tonkotsu ramen', 'Pork bone broth, chashu, egg and nori.', 7.5],
          ['Spicy miso ramen', 'Miso broth, minced pork, chilli oil and corn.', 7.0],
          ['Shoyu ramen', 'Soy broth, chicken, bamboo shoots and spring onion.', 6.5],
        ],
      },
      {
        name: 'Small plates',
        description: 'Japanese comfort bites.',
        items: [
          ['Gyoza', 'Pan-fried pork dumplings with ponzu.', 4.5],
          ['Karaage', 'Crispy fried chicken with yuzu mayonnaise.', 5.0],
        ],
      },
    ],
  },
  {
    name: 'Amalfi Corner',
    description:
      'Wood-fired pizza, handmade pasta and a sunny terrace inspired by the Amalfi coast. Great for long dinners with friends.',
    countryOfOrigin: 'Italy',
    address: '8 Nguyen Chi Thanh Street',
    city: 'Da Nang',
    state: 'Da Nang',
    postalCode: '550000',
    lat: 16.0618,
    lng: 108.2167,
    rating: 4.5,
    reviews: 176,
    phone: '+84 236 382 9012',
    email: 'hello@amalficorner.example',
    website: 'https://amalficorner.example',
    priceRange: '$$$',
    cover: img('photo-1517248135467-4c7edcad34c4'),
    featured: true,
    cuisines: ['Italian', 'Mediterranean'],
    menu: [
      {
        name: 'Pizza',
        description: '72-hour dough, wood-fired.',
        items: [
          ['Margherita', 'San Marzano tomato, fior di latte and basil.', 9.0],
          ['Diavola', 'Spicy salami, mozzarella and chilli honey.', 11.0],
          ['Quattro formaggi', 'Four cheeses, walnut and thyme.', 11.5],
        ],
      },
      {
        name: 'Pasta',
        description: 'Rolled fresh every morning.',
        items: [
          ['Cacio e pepe', 'Pecorino, black pepper and tonnarelli.', 10.0],
          ['Pappardelle ragu', 'Slow beef ragu and parmesan.', 12.0],
        ],
      },
    ],
  },
  {
    name: 'Seoul Table BBQ',
    description:
      'Table-top grills, smoky short rib and all the banchan you can eat. A lively spot for groups and celebrations.',
    countryOfOrigin: 'South Korea',
    address: '21 Le Duan Street',
    city: 'Da Nang',
    state: 'Da Nang',
    postalCode: '550000',
    lat: 16.0735,
    lng: 108.2181,
    rating: 4.8,
    reviews: 421,
    phone: '+84 236 382 3456',
    email: 'hello@seoultable.example',
    website: 'https://seoultable.example',
    priceRange: '$$$',
    cover: img('photo-1544025162-d76694265947'),
    featured: true,
    cuisines: ['Korean'],
    menu: [
      {
        name: 'Grill',
        description: 'Served with rice, soup and banchan.',
        items: [
          ['Beef short rib', 'Marinated galbi, sesame and spring onion.', 16.0],
          ['Pork belly', 'Thick-cut samgyeopsal with lettuce wraps.', 13.0],
          ['Spicy chicken', 'Gochujang-marinated chicken thigh.', 11.0],
        ],
      },
      {
        name: 'Sides',
        description: 'Korean classics.',
        items: [
          ['Kimchi pancake', 'Crispy kimchi jeon with soy dip.', 6.0],
          ['Bibimbap', 'Rice, vegetables, egg and chilli paste.', 8.0],
        ],
      },
    ],
  },
  {
    name: 'Coconut Garden',
    description:
      'A leafy garden restaurant serving fragrant Thai curries, fresh salads and vegetarian plates with herbs from its own garden.',
    countryOfOrigin: 'Thailand',
    address: '77 Hoang Dieu Street',
    city: 'Da Nang',
    state: 'Da Nang',
    postalCode: '550000',
    lat: 16.0562,
    lng: 108.2221,
    rating: 4.4,
    reviews: 143,
    phone: '+84 236 382 7788',
    email: 'hello@coconutgarden.example',
    website: 'https://coconutgarden.example',
    priceRange: '$$',
    cover: img('photo-1555396273-367ea4eb4db5'),
    featured: false,
    cuisines: ['Thai', 'Vegetarian'],
    menu: [
      {
        name: 'Curries',
        description: 'Slow-cooked and fragrant.',
        items: [
          ['Green curry', 'Coconut milk, Thai basil, chicken and bamboo.', 7.0],
          ['Massaman curry', 'Potato, peanut, cinnamon and beef.', 8.0],
          ['Vegetable red curry', 'Pumpkin, tofu and green beans.', 6.5],
        ],
      },
      {
        name: 'Salads',
        description: 'Bright and fresh.',
        items: [
          ['Som tam', 'Green papaya, lime, peanut and chilli.', 5.0],
          ['Glass noodle salad', 'Herbs, cucumber and lime dressing.', 5.5],
        ],
      },
    ],
  },
  {
    name: 'Banh Mi Alley',
    description:
      'The best grab-and-go banh mi in the neighbourhood, baked fresh each morning and filled to order. Cash only, always busy.',
    countryOfOrigin: 'Vietnam',
    address: '3 Phan Chau Trinh Street',
    city: 'Da Nang',
    state: 'Da Nang',
    postalCode: '550000',
    lat: 16.0647,
    lng: 108.2214,
    rating: 4.9,
    reviews: 689,
    phone: '+84 236 382 4455',
    email: 'hello@banhmialley.example',
    website: 'https://banhmialley.example',
    priceRange: '$',
    cover: img('photo-1555939594-58d7cb561ad1'),
    featured: false,
    cuisines: ['Vietnamese', 'Street Food', 'Breakfast'],
    menu: [
      {
        name: 'Banh mi',
        description: 'Baked here every morning.',
        items: [
          ['Classic banh mi', 'Pork, pate, pickles, coriander and chilli.', 2.5],
          ['Chicken banh mi', 'Lemongrass chicken and pickled carrot.', 2.5],
          ['Tofu banh mi', 'Crispy tofu, herbs and vegan mayo.', 2.5],
        ],
      },
      {
        name: 'Drinks',
        description: 'Fresh and cold.',
        items: [
          ['Vietnamese iced coffee', 'Strong coffee with condensed milk.', 2.0],
          ['Fresh lime soda', 'Lime, soda and a little sugar.', 1.5],
        ],
      },
    ],
  },
];

const EVENTS = [
  {
    restaurant: 'Pho Thin Da Nang',
    title: 'Pho & Stories Supper Club',
    slug: 'pho-stories-supper-club',
    description:
      'A long-table dinner with three pho broths, family stories and a guided tasting of Vietnamese herbs.',
    daysFromNow: 7,
    start: '18:30',
    end: '21:00',
    cover: img('photo-1414235077428-338989a2e8c0'),
    tickets: [
      ['Dinner seat', 'Includes all three bowls and dessert.', 18, 40],
      ['Chef’s table', 'Front-row seat with the family, plus a cooking demo.', 28, 10],
    ],
  },
  {
    restaurant: 'Amalfi Corner',
    title: 'Pasta Making on the Terrace',
    slug: 'pasta-making-on-the-terrace',
    description:
      'Roll, cut and cook your own pasta with our chef, then sit down to a family-style lunch with wine.',
    daysFromNow: 14,
    start: '11:00',
    end: '14:00',
    cover: img('photo-1556761223-4c4282c73f77'),
    tickets: [
      ['Workshop + lunch', 'Apron, ingredients and a three-course lunch.', 32, 24],
    ],
  },
  {
    restaurant: 'Seoul Table BBQ',
    title: 'Korean Grill Night',
    slug: 'korean-grill-night',
    description:
      'Unlimited banchan, soju cocktails and a guided grill masterclass across five cuts of meat.',
    daysFromNow: 21,
    start: '19:00',
    end: '22:00',
    cover: img('photo-1598515214211-89d3c73ae83b'),
    tickets: [
      ['Grill night', 'All-you-can-eat grill and one soju cocktail.', 26, 50],
      ['Group table (4)', 'Reserved table for four with a shared platter.', 90, 12],
    ],
  },
];

const upsertUser = async (client, account) => {
  const passwordHash = await bcrypt.hash(account.password, env.bcryptSaltRounds);
  const { rows } = await client.query(
    `INSERT INTO users (email, password_hash, full_name, role, preferred_language, status, email_verified_at)
     VALUES ($1, $2, $3, $4, $5, 'active', NOW())
     ON CONFLICT (email) DO UPDATE
       SET full_name = EXCLUDED.full_name,
           role = EXCLUDED.role,
           status = 'active',
           email_verified_at = COALESCE(users.email_verified_at, NOW())
     RETURNING id, email, role`,
    [account.email, passwordHash, account.name, account.role, env.defaultLanguage],
  );
  return rows[0];
};

const seedRestaurant = async (client, ownerId, data) => {
  const slug = slugify(data.name);
  const { rows } = await client.query(
    `INSERT INTO restaurants (
       owner_id, name, slug, description, country_of_origin, address_line,
       city, state, country, postal_code, latitude, longitude, google_maps_url,
       google_rating, google_review_count, phone, email, website, price_range,
       cover_image_url, status, is_featured, published_at
     ) VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, 'Vietnam', $9, $10, $11, $12,
       $13, $14, $15, $16, $17, $18, $19, 'approved', $20, NOW()
     )
     ON CONFLICT (slug) DO UPDATE SET
       name = EXCLUDED.name,
       description = EXCLUDED.description,
       country_of_origin = EXCLUDED.country_of_origin,
       address_line = EXCLUDED.address_line,
       city = EXCLUDED.city,
       state = EXCLUDED.state,
       country = EXCLUDED.country,
       postal_code = EXCLUDED.postal_code,
       latitude = EXCLUDED.latitude,
       longitude = EXCLUDED.longitude,
       google_maps_url = EXCLUDED.google_maps_url,
       google_rating = EXCLUDED.google_rating,
       google_review_count = EXCLUDED.google_review_count,
       phone = EXCLUDED.phone,
       email = EXCLUDED.email,
       website = EXCLUDED.website,
       price_range = EXCLUDED.price_range,
       cover_image_url = EXCLUDED.cover_image_url,
       status = 'approved',
       is_featured = EXCLUDED.is_featured,
       published_at = COALESCE(restaurants.published_at, NOW())
     RETURNING id`,
    [
      ownerId,
      data.name,
      slug,
      data.description,
      data.countryOfOrigin,
      data.address,
      data.city,
      data.state,
      data.postalCode,
      data.lat,
      data.lng,
      `https://www.google.com/maps/search/?api=1&query=${data.lat},${data.lng}`,
      data.rating,
      data.reviews,
      data.phone,
      data.email,
      data.website,
      data.priceRange,
      data.cover,
      data.featured,
    ],
  );
  const restaurantId = rows[0].id;

  // Cuisines -------------------------------------------------------------
  for (const cuisineName of data.cuisines) {
    const cuisine = await client.query('SELECT id FROM cuisines WHERE slug = $1', [
      slugify(cuisineName),
    ]);
    if (cuisine.rows.length) {
      await client.query(
        `INSERT INTO restaurant_cuisines (restaurant_id, cuisine_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [restaurantId, cuisine.rows[0].id],
      );
    }
  }

  // Gallery photos --------------------------------------------------------
  const photos = [
    [data.cover, 'Dining room', 'cover'],
    [img('photo-1467003909585-2f8a72700288'), 'Signature plate', 'food'],
    [img('photo-1559339352-11d035aa65de'), 'The terrace', 'interior'],
    [img('photo-1476224203421-9ac39bcb3327'), 'Fresh ingredients', 'gallery'],
  ];
  for (let index = 0; index < photos.length; index += 1) {
    const [url, caption, category] = photos[index];
    await client.query(
      `INSERT INTO restaurant_photos (restaurant_id, url, caption, category, sort_order)
       SELECT $1, $2, $3, $4, $5
       WHERE NOT EXISTS (
         SELECT 1 FROM restaurant_photos WHERE restaurant_id = $1 AND url = $2
       )`,
      [restaurantId, url, caption, category, index],
    );
  }

  // Opening hours ---------------------------------------------------------
  for (let day = 0; day <= 6; day += 1) {
    await client.query(
      `INSERT INTO opening_hours (restaurant_id, day_of_week, open_time, close_time, is_closed)
       VALUES ($1, $2, '10:00', '22:00', FALSE)
       ON CONFLICT (restaurant_id, day_of_week) DO NOTHING`,
      [restaurantId, day],
    );
  }

  // Reservation settings --------------------------------------------------
  await client.query(
    `INSERT INTO reservation_settings (restaurant_id)
     VALUES ($1) ON CONFLICT (restaurant_id) DO NOTHING`,
    [restaurantId],
  );

  // Menu ------------------------------------------------------------------
  const existingMenu = await client.query(
    'SELECT COUNT(*)::int AS total FROM menu_categories WHERE restaurant_id = $1',
    [restaurantId],
  );
  if (existingMenu.rows[0].total === 0) {
    for (let categoryIndex = 0; categoryIndex < data.menu.length; categoryIndex += 1) {
      const category = data.menu[categoryIndex];
      const categoryResult = await client.query(
        `INSERT INTO menu_categories (restaurant_id, name, description, sort_order)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [restaurantId, category.name, category.description, categoryIndex],
      );
      for (let itemIndex = 0; itemIndex < category.items.length; itemIndex += 1) {
        const [name, description, price] = category.items[itemIndex];
        // Demo prices are written in VND for the Da Nang pay-on-site pilot.
        const priceVnd = Math.round((Number(price) * 25000) / 1000) * 1000;
        await client.query(
          `INSERT INTO menu_items (
             restaurant_id, category_id, name, description, price, currency,
             is_available, is_featured, is_signature, sort_order
           ) VALUES ($1, $2, $3, $4, $5, 'VND', TRUE, $6, $7, $8)`,
          [
            restaurantId,
            categoryResult.rows[0].id,
            name,
            description,
            priceVnd,
            itemIndex === 0,
            itemIndex === 0,
            itemIndex,
          ],
        );
      }
    }
  }

  return { id: restaurantId, slug };
};

const seedEvent = async (client, restaurantId, data) => {
  const { rows } = await client.query(
    `INSERT INTO events (
       restaurant_id, title, slug, description, cover_image_url,
       event_date, start_time, end_time, status, published_at
     ) VALUES (
       $1, $2, $3, $4, $5,
       CURRENT_DATE + ($6 || ' days')::interval, $7, $8, 'published', NOW()
     )
     ON CONFLICT (slug) DO UPDATE SET
       restaurant_id = EXCLUDED.restaurant_id,
       title = EXCLUDED.title,
       description = EXCLUDED.description,
       cover_image_url = EXCLUDED.cover_image_url,
       event_date = EXCLUDED.event_date,
       start_time = EXCLUDED.start_time,
       end_time = EXCLUDED.end_time,
       status = 'published',
       published_at = COALESCE(events.published_at, NOW())
     RETURNING id`,
    [
      restaurantId,
      data.title,
      data.slug,
      data.description,
      data.cover,
      String(data.daysFromNow),
      data.start,
      data.end,
    ],
  );
  const eventId = rows[0].id;

  for (let index = 0; index < data.tickets.length; index += 1) {
    const [name, description, price, quantity] = data.tickets[index];
    await client.query(
      `INSERT INTO event_ticket_types (
         event_id, name, description, price, currency, quantity_total,
         quantity_sold, is_active, sort_order
       )
       SELECT $1, $2::varchar(120), $3, $4, 'USD', $5, 0, TRUE, $6
       WHERE NOT EXISTS (
         SELECT 1 FROM event_ticket_types WHERE event_id = $1 AND name = $2::varchar(120)
       )`,
      [eventId, name, description, price, quantity, index],
    );
  }

  return eventId;
};

const hashText = (text) =>
  crypto.createHash('sha256').update(String(text)).digest('hex');

const decodeEntities = (value = '') =>
  String(value)
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');

const collectTranslatableContent = async (client) => {
  const tasks = [];
  const add = (rows, entityType, fields) => {
    for (const row of rows) {
      for (const field of fields) {
        if (row[field]) {
          tasks.push({
            entityType,
            entityId: row.id,
            field,
            text: String(row[field]),
          });
        }
      }
    }
  };

  add(
    (await client.query('SELECT id, name, description FROM restaurants')).rows,
    'restaurant',
    ['name', 'description'],
  );
  add(
    (await client.query('SELECT id, name FROM cuisines')).rows,
    'cuisine',
    ['name'],
  );
  add(
    (
      await client.query(
        'SELECT id, title, content FROM content_blocks WHERE is_active = TRUE',
      )
    ).rows,
    'content_block',
    ['title', 'content'],
  );
  add(
    (await client.query('SELECT id, title, description FROM events')).rows,
    'event',
    ['title', 'description'],
  );
  add(
    (
      await client.query(
        'SELECT id, name, description FROM menu_categories',
      )
    ).rows,
    'menu_category',
    ['name', 'description'],
  );
  add(
    (await client.query('SELECT id, name, description FROM menu_items')).rows,
    'menu_item',
    ['name', 'description'],
  );

  return tasks;
};

const translateBatch = async (texts, locale) => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(
        `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(env.translation.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            q: texts,
            source: env.defaultLanguage,
            target: locale,
            format: 'text',
          }),
        },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      return payload.data.translations.map((item) =>
        decodeEntities(item.translatedText),
      );
    } catch (error) {
      if (attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  return [];
};

/**
 * Fill the `translations` cache for the demo content in every active locale,
 * using the GOOGLE_TRANSLATE_API_KEY configured in `.env`. This makes
 * `?lang=vi` (and the other locales) return translated content immediately
 * instead of English. Missing keys are skipped when no key is configured.
 */
const seedTranslations = async (client) => {
  if (!env.translation.apiKey) {
    console.log('[seed] translations skipped (GOOGLE_TRANSLATE_API_KEY not set)');
    return;
  }

  const tasks = await collectTranslatableContent(client);
  const languageResult = await client.query(
    `SELECT code FROM supported_languages
     WHERE is_active = TRUE AND code <> $1 ORDER BY sort_order`,
    [env.defaultLanguage],
  );
  const locales = languageResult.rows.map((row) => row.code);

  for (const locale of locales) {
    const existingResult = await client.query(
      `SELECT entity_type, entity_id, field, source_hash
       FROM translations WHERE locale = $1`,
      [locale],
    );
    const existing = new Map(
      existingResult.rows.map((row) => [
        `${row.entity_type}:${row.entity_id}:${row.field}`,
        row.source_hash,
      ]),
    );

    const pending = tasks.filter((task) => {
      const key = `${task.entityType}:${task.entityId}:${task.field}`;
      return existing.get(key) !== hashText(task.text);
    });
    if (!pending.length) {
      console.log(`[seed] translations already complete for ${locale}`);
      continue;
    }

    let translated = 0;
    for (let index = 0; index < pending.length; index += 90) {
      const chunk = pending.slice(index, index + 90);
      let outputs;
      try {
        outputs = await translateBatch(
          chunk.map((task) => task.text),
          locale,
        );
      } catch (error) {
        console.warn(
          `[seed] translations for ${locale} stopped: ${error.message}`,
        );
        break;
      }
      for (let i = 0; i < chunk.length; i += 1) {
        const task = chunk[i];
        if (!outputs[i]) continue;
        await client.query(
          `INSERT INTO translations (
             entity_type, entity_id, field, locale, text, source_hash, provider
           ) VALUES ($1, $2, $3, $4, $5, $6, 'google_cloud_translation')
           ON CONFLICT (entity_type, entity_id, field, locale)
           DO UPDATE SET text = EXCLUDED.text,
                         source_hash = EXCLUDED.source_hash,
                         provider = EXCLUDED.provider,
                         updated_at = NOW()`,
          [
            task.entityType,
            task.entityId,
            task.field,
            locale,
            outputs[i],
            hashText(task.text),
          ],
        );
        translated += 1;
      }
    }
    console.log(`[seed] translations filled for ${locale}: ${translated}`);
  }
};

const run = async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // --- Administrator -----------------------------------------------------
    const passwordHash = await bcrypt.hash(env.admin.password, env.bcryptSaltRounds);
    const adminResult = await client.query(
      `INSERT INTO users (email, password_hash, full_name, role, preferred_language, email_verified_at)
       VALUES ($1, $2, $3, 'admin', $4, NOW())
       ON CONFLICT (email) DO UPDATE
         SET full_name = EXCLUDED.full_name,
             email_verified_at = COALESCE(users.email_verified_at, NOW())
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

    // --- Demo accounts -----------------------------------------------------
    const accounts = {};
    for (const account of DEMO_ACCOUNTS) {
      const user = await upsertUser(client, account);
      accounts[account.role] = user;
      console.log(`[seed] ${account.role} ready: ${user.email}`);
    }
    const ownerId = accounts.owner.id;

    // --- Homepage content --------------------------------------------------
    for (const block of CONTENT_BLOCKS) {
      await client.query(
        `INSERT INTO content_blocks (key, title, content, image_url, updated_by)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (key) DO UPDATE SET
           title = EXCLUDED.title,
           content = EXCLUDED.content,
           image_url = EXCLUDED.image_url,
           is_active = TRUE`,
        [
          block.key,
          block.title,
          block.content,
          block.image_url || null,
          adminResult.rows[0].id,
        ],
      );
    }
    console.log(`[seed] homepage content ready (${CONTENT_BLOCKS.length} blocks)`);

    // --- Demo restaurants --------------------------------------------------
    const restaurantIds = new Map();
    for (const restaurant of RESTAURANTS) {
      const saved = await seedRestaurant(client, ownerId, restaurant);
      restaurantIds.set(restaurant.name, saved.id);
      console.log(`[seed] restaurant ready: ${restaurant.name}`);
    }

    // --- Demo events -------------------------------------------------------
    for (const event of EVENTS) {
      const restaurantId = restaurantIds.get(event.restaurant);
      if (!restaurantId) continue;
      await seedEvent(client, restaurantId, event);
      console.log(`[seed] event ready: ${event.title}`);
    }

    // --- Content translations ---------------------------------------------
    // Uses the configured Google key so the seeded database already serves
    // translated restaurant/menu/event/CMS copy for every supported locale.
    await seedTranslations(client);

    await client.query('COMMIT');
    console.log('[seed] completed successfully');
    console.log(`[seed] demo logins: ${DEMO_ACCOUNTS.map((a) => a.email).join(', ')}`);
    console.log('[seed] demo passwords: Owner@12345, Customer@12345');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[seed] failed:', error.message);
    console.error(error.stack);
    process.exitCode = 1;
  } finally {
    client.release();
    await closePool();
  }
};

run();
