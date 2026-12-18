# Hidden Food Spots — Backend API

Centralized Node.js / PostgreSQL REST API for the Hidden Food Spots platform.
One backend serves three front-ends:

| Front-end | Role | Access |
|-----------|------|--------|
| Customer site / Flutter app | `customer` | Discover restaurants, menus, events; book tables & tickets |
| Restaurant owner portal | `owner` | Manage own restaurant profile, menu, gallery, reservations, events |
| Admin dashboard | `admin` | Approve restaurants, manage users/cuisines/languages/content/reports |

---

## 1. Quick start

```bash
cd backend
npm install
cp .env.example .env          # then edit the values (see §3)
npm run db:setup               # runs migrations + seed (admin user, cuisines, homepage)
npm run dev                    # or: npm start
```

Health checks:

```bash
curl http://localhost:5000/health
curl http://localhost:5000/api/v1/health
```

Seeded administrator (change the password immediately in production):

```
email:    admin@hiddenfoodspots.com        (ADMIN_EMAIL)
password: Admin@12345                      (ADMIN_PASSWORD)
```

### Database requirements

- PostgreSQL **12+**, created with UTF-8 encoding:
  ```sql
  CREATE DATABASE hidden_food_spots ENCODING 'UTF8';
  ```
- The `pg_trgm` extension is used for search indexes (ships with PostgreSQL;
  the migration enables it, which needs to run as a superuser or as the DB owner).
- Migrations are tracked in `schema_migrations` and are idempotent — safe to re-run.

## 2. Project structure

```
backend/
├── src/
│   ├── config/        env.js · constants.js · database.js (pg Pool, tx helper)
│   ├── controllers/   auth · user · restaurant · ownerRestaurant · menu ·
│   │                  reservation · event · favorite · cuisine · upload ·
│   │                  translation · admin
│   ├── models/        user · token · restaurant · menu · reservation · event ·
│   │                  favorite · cuisine · translation · content
│   ├── routes/        index (mounts all at API_PREFIX) · auth · user ·
│   │                  restaurant · event · booking · reservation · owner ·
│   │                  admin · public
│   ├── services/      authService · restaurantService (ownership, profile
│   │                  completion, availability) · translationService ·
│   │                  localizationService · googlePlacesService
│   ├── middlewares/   auth (JWT + authorize) · validate · upload (multer) ·
│   │                  rateLimiters · errorHandler · notFound
│   ├── validations/   express-validator rules per resource
│   ├── utils/         ApiError · asyncHandler · response · pagination ·
│   │                  slugify · codes · dateTime · case · queryBuilder
│   ├── locales/       UI message catalogues (en vi th km lo zh es nl de pt fr)
│   └── db/            migrate.js · seed.js · migrations/001… 002…
├── uploads/images/    uploaded photos (served at /uploads)
├── docs/API.md        full endpoint catalogue
└── scripts/check-syntax.js
```

## 3. Environment variables

Copy `.env.example` to `.env`. Key values:

| Variable | Required | Notes |
|----------|----------|-------|
| `DATABASE_URL` | yes* | `postgresql://user:pass@host:5432/hidden_food_spots` (*or the `DB_*` set) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | **yes** | Long random strings; server refuses to start in production with defaults |
| `GOOGLE_TRANSLATE_API_KEY` | for auto-translation | Cloud Translation v2 key. Without it, translation endpoints return `503` and content falls back to English/manual translations |
| `GOOGLE_MAPS_API_KEY` | for Google sync | Places API (New) key; enables rating/review sync |
| `CORS_ORIGINS` | recommended | Comma-separated front-end origins |
| `FIREBASE_SERVICE_ACCOUNT_PATH` or `FIREBASE_SERVICE_ACCOUNT_JSON` | for push | Firebase service account (path to JSON file or inline JSON). Without it, push notifications are disabled and the backend logs a single warning. Mobile apps also need `google-services.json` / `GoogleService-Info.plist`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | for seed | Initial administrator credentials |
| `ONBOARDING_ACCESS_CODE` | for `/onboarding` | Shared access code for the public onboarding form. Required in production |
| `ONBOARDING_FORM_URL` | for `/onboarding` | Public page URL used in the resume-link email |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` | for resume email | SMTP account used to send the onboarding resume link. Without it, development prints the email to the server log |
| `EMAIL_FROM` | for resume email | Sender name and address |

## 4. Authentication & roles

- `POST /auth/register` — role is `customer` by default; `owner` allowed;
  self-registering as `admin` is rejected.
- `POST /auth/login` → short-lived access JWT (15m) + rotating refresh token
  (7d, hashed in `refresh_tokens`, presented as an httpOnly cookie or in the
  JSON payload for mobile clients).
- `Authorization: Bearer <accessToken>` on protected routes.
- Passwordless flow not included — password reset is intentionally a
  front-end/back-end integration point (`POST /auth/forgot-password` exists;
  wire it to your mailer).

## 5. Multilingual support

The platform is multilingual at three layers:

1. **UI strings** — `GET /translations/ui/:locale` serves the message catalogue
   (`src/locales/<code>.json`, 109 keys × 11 languages, merged over English).
2. **Content fields** — restaurant name/description, menu items, events,
   cuisines and homepage blocks are localized at response time from the
   `translations` cache table. Pass `?lang=vi` (or the user's
   `preferred_language`) on any public endpoint.
3. **Cloud Translation** — `translationService` calls Google Cloud Translation
   v2 server-side with the configured API key, caches results keyed by a hash
   of the source text (source edits auto-invalidate), and supports manual
   overrides via `PUT /admin/translations/manual`. Owners can trigger
   translation of their own content (`POST /owner/translations/translate`).

Supported locales (seeded): `en` (default), `vi`, `th`, `km`, `lo`, `zh`, `es`,
`nl`, `de`, `pt`, `fr`. Admins can add more via `POST /admin/languages`;
localization falls back to English for any missing translation.

> **Google Places policy:** ratings/reviews are fetched through the official
> Places API only (no scraping), stored with attribution, and refreshed via
> `POST /admin/restaurants/:id/sync-google` or on demand through
> `GET /restaurants/:identifier/google-reviews`.

## 6. Core business rules implemented

- **Restaurant lifecycle:** `draft → pending → approved/rejected/suspended`.
  New owner profiles start as `draft` and become `pending` only after
  submission. Owners cannot submit for review until the profile is 100% complete
  (name, description ≥30 chars, ≥1 cuisine, country of origin, address, city,
  country, Google Maps link, contact, cover image, ≥3 gallery photos, opening
  hours, ≥1 menu item). Admins cannot approve incomplete profiles either.
- **Table reservations:** capacity-checked in a transaction with an advisory
  lock (no double-booking past `max_guests_per_slot` or `max_tables_per_slot`),
  respecting opening hours, slot size, minimum notice cut-off, advance window
  and max party size. Pending bookings consume capacity unless
  `pending_blocks_capacity` is disabled. Customers pay directly at the
  restaurant (pay-on-site); menu and tasting-menu prices are in VND.
- **Onboarding form:** public form behind a shared access code. Saves create
  a draft in `onboarding_submissions` and email a private resume link so the
  restaurant can return and continue editing later.
- **Guest photos:** guest submissions start as `pending` and are hidden from
  public pages until an admin approves them.
- **Tasting menus, X-Factors, social proof & dietary tags:** see
  [`docs/FUNCTIONAL_REQUIREMENTS.md`](docs/FUNCTIONAL_REQUIREMENTS.md).
- **Event tickets:** inventory is locked with `SELECT … FOR UPDATE`; sold
  counters can never go negative or oversell; cancelling a booking restores
  inventory.
- **Uploads:** image-only, size-capped (multer), stored under
  `uploads/images`, served statically at `/uploads`. Swap the storage layer
  for S3/Cloudinary in production by replacing
  `middlewares/upload.js` + `controllers/uploadController.js`.

## 7. Scripts

| Command | Purpose |
|---------|---------|
| `npm start` | Production server |
| `npm run dev` | Development server (nodemon) |
| `npm run db:migrate` | Apply pending SQL migrations |
| `npm run db:seed` | Seed admin, cuisines, homepage content |
| `npm run db:setup` | Migrate + seed |
| `npm run check` | Syntax-check every JS file |

## 8. Response format

```json
{ "success": true, "message": "OK", "data": { /* … */ }, "meta": { "pagination": { } } }
```

Errors use the same envelope with `success: false`, a human-readable
`message`, and optional `errors` details. HTTP status codes follow REST
conventions (400 validation, 401 unauthenticated, 403 forbidden, 404,
409 conflict, 503 unconfigured optional service).

See [`docs/API.md`](docs/API.md) for the endpoint catalogue.
