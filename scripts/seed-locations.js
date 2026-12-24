'use strict';

const { query } = require('../src/config/database');
const env = require('../src/config/env');

const countries = [
  { code: 'VN', name: 'Vietnam', lang: 'vi', chat: 'zalo' },
  { code: 'TH', name: 'Thailand', lang: 'th', chat: 'line' },
  { code: 'KH', name: 'Cambodia', lang: 'km', chat: 'telegram' },
  { code: 'LA', name: 'Laos', lang: 'lo', chat: 'whatsapp' },
  { code: 'US', name: 'United States', lang: 'en', chat: 'whatsapp' },
  { code: 'GB', name: 'United Kingdom', lang: 'en', chat: 'whatsapp' },
  { code: 'NL', name: 'Netherlands', lang: 'nl', chat: 'whatsapp' },
  { code: 'DE', name: 'Germany', lang: 'de', chat: 'whatsapp' },
  { code: 'FR', name: 'France', lang: 'fr', chat: 'whatsapp' },
  { code: 'ES', name: 'Spain', lang: 'es', chat: 'whatsapp' },
  { code: 'PT', name: 'Portugal', lang: 'pt', chat: 'whatsapp' },
  { code: 'CN', name: 'China', lang: 'zh', chat: 'wechat' },
];

const provincesByCountry = {
  VN: ['Ho Chi Minh City', 'Hanoi', 'Da Nang', 'Hue', 'Can Tho', 'Nha Trang', 'Hoi An', 'Vung Tau'],
  TH: ['Bangkok', 'Chiang Mai', 'Phuket', 'Pattaya', 'Krabi', 'Koh Samui'],
  KH: ['Phnom Penh', 'Siem Reap', 'Sihanoukville', 'Battambang'],
  LA: ['Vientiane', 'Luang Prabang', 'Pakse'],
  US: ['California', 'New York', 'Texas', 'Florida', 'Illinois'],
  GB: ['London', 'Manchester', 'Edinburgh', 'Birmingham'],
  NL: ['North Holland', 'South Holland', 'Utrecht', 'North Brabant'],
  DE: ['Bavaria', 'Berlin', 'Hamburg', 'Hesse'],
  FR: ['Ile-de-France', 'Provence-Alpes-Cote d\'Azur', 'Auvergne-Rhone-Alpes'],
  ES: ['Madrid', 'Catalonia', 'Andalusia', 'Valencia'],
  PT: ['Lisbon', 'Porto', 'Algarve'],
  CN: ['Beijing', 'Shanghai', 'Guangdong', 'Sichuan'],
};

const citiesByProvince = {
  'Ho Chi Minh City': ['District 1', 'District 2', 'District 3', 'District 7', 'Binh Thanh', 'Phu Nhuan'],
  'Hanoi': ['Ba Dinh', 'Hoan Kiem', 'Dong Da', 'Hai Ba Trung', 'Cau Giay'],
  'Da Nang': ['Hai Chau', 'Son Tra', 'Ngu Hanh Son', 'Thanh Khe'],
  'Bangkok': ['Sukhumvit', 'Silom', 'Sathorn', 'Thonglor', 'Ekkamai', 'Ari'],
  'Chiang Mai': ['Old City', 'Nimman', 'Santitham'],
  'Phuket': ['Patong', 'Kata', 'Karon', 'Rawai'],
  'Phnom Penh': ['Chamkar Mon', 'Daun Penh', 'Toul Kork', 'BKK1'],
  'Siem Reap': ['Old Market', 'Pub Street', 'Wat Bo'],
  'Vientiane': ['Chanthabuly', 'Sisattanak', 'Xaysettha'],
  'London': ['Soho', 'Mayfair', 'Shoreditch', 'Covent Garden', 'Chelsea'],
  'Amsterdam': ['Centrum', 'Jordaan', 'De Pijp', 'Oud-West'],
};

async function seed() {
  console.log('Seeding locations...');
  let countryCount = 0;
  let provinceCount = 0;
  let cityCount = 0;

  for (const c of countries) {
    const { rows } = await query(
      `INSERT INTO locations_countries (code, name_official, name_search_en, default_review_language, default_chat_app)
       VALUES ($1, $2, $2, $3, $4)
       ON CONFLICT (code) DO NOTHING RETURNING id`,
      [c.code, c.name, c.lang, c.chat],
    );
    if (rows.length === 0) continue;
    const countryId = rows[0].id;
    countryCount++;

    const provinces = provincesByCountry[c.code] || [];
    for (const pName of provinces) {
      const { rows: provRows } = await query(
        `INSERT INTO locations_provinces_regions (country_id, name_official, name_search_en)
         VALUES ($1, $2, $2) RETURNING id`,
        [countryId, pName],
      );
      if (provRows.length === 0) continue;
      const provinceId = provRows[0].id;
      provinceCount++;

      const cities = citiesByProvince[pName] || [];
      for (const cityName of cities) {
        await query(
          `INSERT INTO locations_cities (province_id, name_official, name_search_en)
           VALUES ($1, $2, $2)`,
          [provinceId, cityName],
        );
        cityCount++;
      }
    }
  }

  console.log(`Seeded ${countryCount} countries, ${provinceCount} provinces, ${cityCount} cities.`);
  process.exit(0);
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});
