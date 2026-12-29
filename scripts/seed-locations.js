'use strict';

const { query } = require('../src/config/database');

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
  'Hue': ['Hue City', 'Huong Thuy', 'Phu Vang'],
  'Can Tho': ['Can Tho City', 'Ninh Kieu', 'Cai Rang'],
  'Nha Trang': ['Nha Trang City', 'Cam Ranh', 'Ninh Hoa'],
  'Hoi An': ['Hoi An City', 'An Bang', 'Cam Nam'],
  'Vung Tau': ['Vung Tau City', 'Ba Ria', 'Long Hai'],
  'Bangkok': ['Sukhumvit', 'Silom', 'Sathorn', 'Thonglor', 'Ekkamai', 'Ari'],
  'Chiang Mai': ['Old City', 'Nimman', 'Santitham'],
  'Phuket': ['Patong', 'Kata', 'Karon', 'Rawai'],
  'Pattaya': ['Pattaya City', 'Jomtien', 'Bang Lamung'],
  'Krabi': ['Krabi Town', 'Ao Nang', 'Railay'],
  'Koh Samui': ['Chaweng', 'Lamai', 'Bo Phut'],
  'Phnom Penh': ['Chamkar Mon', 'Daun Penh', 'Toul Kork', 'BKK1'],
  'Siem Reap': ['Old Market', 'Pub Street', 'Wat Bo'],
  'Sihanoukville': ['Sihanoukville', 'Otres Beach', 'Serendipity Beach'],
  'Battambang': ['Battambang City', 'Sangker', 'Banan'],
  'Vientiane': ['Chanthabuly', 'Sisattanak', 'Xaysettha'],
  'Luang Prabang': ['Luang Prabang', 'Mekong Riverside', 'Ban Xang Hai'],
  'Pakse': ['Pakse City', 'Champasak', 'Si Phan Don'],
  'California': ['Los Angeles', 'San Francisco', 'San Diego'],
  'New York': ['New York City', 'Brooklyn', 'Buffalo'],
  'Texas': ['Houston', 'Dallas', 'Austin'],
  'Florida': ['Miami', 'Orlando', 'Tampa'],
  'Illinois': ['Chicago', 'Springfield', 'Naperville'],
  'London': ['Soho', 'Mayfair', 'Shoreditch', 'Covent Garden', 'Chelsea'],
  'Manchester': ['Manchester', 'Salford', 'Chinatown'],
  'Edinburgh': ['Edinburgh', 'Leith', 'New Town'],
  'Birmingham': ['Birmingham', 'Digbeth', 'Jewellery Quarter'],
  'North Holland': ['Haarlem', 'Alkmaar', 'Zaanstad'],
  'South Holland': ['Rotterdam', 'The Hague', 'Leiden'],
  'Utrecht': ['Utrecht City', 'Amersfoort', 'Zeist'],
  'North Brabant': ['Eindhoven', 'Tilburg', 'Breda'],
  'Amsterdam': ['Centrum', 'Jordaan', 'De Pijp', 'Oud-West'],
  'Bavaria': ['Munich', 'Nuremberg', 'Augsburg'],
  'Berlin': ['Berlin City', 'Kreuzberg', 'Mitte'],
  'Hamburg': ['Hamburg City', 'Altona', 'St. Pauli'],
  'Hesse': ['Frankfurt', 'Wiesbaden', 'Darmstadt'],
  'Ile-de-France': ['Paris', 'Versailles', 'Boulogne-Billancourt'],
  'Provence-Alpes-Cote d\'Azur': ['Marseille', 'Nice', 'Cannes'],
  'Auvergne-Rhone-Alpes': ['Lyon', 'Grenoble', 'Annecy'],
  'Madrid': ['Madrid City', 'Salamanca', 'Chamberi'],
  'Catalonia': ['Barcelona', 'Girona', 'Tarragona'],
  'Andalusia': ['Seville', 'Malaga', 'Granada'],
  'Valencia': ['Valencia City', 'Alicante', 'Castellon'],
  'Lisbon': ['Lisbon City', 'Sintra', 'Cascais'],
  'Porto': ['Porto City', 'Vila Nova de Gaia', 'Braga'],
  'Algarve': ['Faro', 'Lagos', 'Albufeira'],
  'Beijing': ['Beijing City', 'Chaoyang', 'Haidian'],
  'Shanghai': ['Shanghai City', 'Pudong', 'Huangpu'],
  'Guangdong': ['Guangzhou', 'Shenzhen', 'Foshan'],
  'Sichuan': ['Chengdu', 'Leshan', 'Mianyang'],
};

async function seed() {
  console.log('Seeding locations...');
  let countryCount = 0;
  let provinceCount = 0;
  let cityCount = 0;

  for (const c of countries) {
    // Reuse the country if it already exists; create it only when missing.
    let countryId;
    const existingCountry = await query(
      'SELECT id FROM locations_countries WHERE code = $1',
      [c.code],
    );
    if (existingCountry.rows.length > 0) {
      countryId = existingCountry.rows[0].id;
    } else {
      const { rows } = await query(
        `INSERT INTO locations_countries (code, name_official, name_search_en, default_review_language, default_chat_app)
         VALUES ($1, $2, $2, $3, $4)
         ON CONFLICT (code) DO NOTHING RETURNING id`,
        [c.code, c.name, c.lang, c.chat],
      );
      if (rows.length === 0) continue;
      countryId = rows[0].id;
      countryCount++;
    }

    const provinces = provincesByCountry[c.code] || [];
    for (const pName of provinces) {
      // Reuse the province if it already exists under this country.
      let provinceId;
      const existingProvince = await query(
        `SELECT id FROM locations_provinces_regions
         WHERE country_id = $1 AND LOWER(name_official) = LOWER($2)`,
        [countryId, pName],
      );
      if (existingProvince.rows.length > 0) {
        provinceId = existingProvince.rows[0].id;
      } else {
        const { rows: provRows } = await query(
          `INSERT INTO locations_provinces_regions (country_id, name_official, name_search_en)
           VALUES ($1, $2, $2) RETURNING id`,
          [countryId, pName],
        );
        if (provRows.length === 0) continue;
        provinceId = provRows[0].id;
        provinceCount++;
      }

      const cities = citiesByProvince[pName] || [];
      for (const cityName of cities) {
        const existingCity = await query(
          `SELECT id FROM locations_cities
           WHERE province_id = $1 AND LOWER(name_official) = LOWER($2)`,
          [provinceId, cityName],
        );
        if (existingCity.rows.length > 0) continue;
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
