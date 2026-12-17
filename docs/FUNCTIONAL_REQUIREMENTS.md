# Hidden Food Spots — Functional Requirements, Data Model & Acceptance Criteria

Da Nang pilot scope. This document covers the restaurant discovery, creator,
gallery, tasting-menu, dietary, communication, reservation and pay-on-site
requirements added on top of the original platform (auth, discovery, menu,
reservations, events & ticketing, admin, multilanguage).

**Payment model:** Customers reserve through Hidden Food Spots and pay the
restaurant directly. There are no prepaid reservations and no in-app advance
payments in the Da Nang pilot. All menu and tasting-menu prices are shown in VND.

---

## 1. Functional Requirement IDs

### Restaurant profile & onboarding

| ID | Requirement |
|----|-------------|
| FR-OWN-01 | An owner creates a restaurant profile. The restaurant starts in `draft` while the owner is still setting it up. It becomes `pending` after the owner submits it for review. Only an admin can move it to `approved`, `rejected`, or `suspended`. |
| FR-OWN-02 | Owners complete: name, description ≥30 chars, ≥1 cuisine, country of origin, address, city, country, Google Maps URL, contact, cover image, ≥3 approved gallery photos, opening hours, ≥1 menu item. |
| FR-OWN-03 | Owners configure reservation settings: slot duration, max guests per slot, max tables per slot, capacity basis, pending-booking capacity hold, advance booking window, max party size, auto-confirm and minimum notice (cut-off) hours. |
| FR-OWN-04 | Owners manage menu categories and dishes with prices in VND (default currency), signature flag, dietary toggles and dietary/allergy notes. |
| FR-OWN-05 | Owners build tasting/fixed menus: name, description, price in VND, welcome drink toggle and description, availability controls (active, available days, date range, min/max guests), dietary notes and configurable courses. |
| FR-OWN-06 | Owners mark a menu item as the signature photo dish. The item must belong to the same restaurant. |
| FR-OWN-07 | Owners set the best photo spot / photo table text, creator-table availability and conditions, and X-Factor badges. |
| FR-OWN-08 | Owners add social media URLs, viral-video URLs, influencer-review URLs, WhatsApp number (international format) and Zalo number/ID. |

### Public onboarding form (`/onboarding`)

| ID | Requirement |
|----|-------------|
| FR-ONB-01 | The public onboarding page at `/onboarding` is protected by a shared access code. Visitors cannot create or update a saved form without the code or a valid personal resume link. |
| FR-ONB-02 | The form mirrors the current restaurant onboarding form sections and fields. |
| FR-ONB-03 | A Save button at the bottom of the form requires the user's email address and stores the entered data as a draft in `onboarding_submissions`. |
| FR-ONB-04 | After the first save, the backend emails a private resume link to the user's email. Opening the link reopens the same saved form so the user can edit and save again later. |
| FR-ONB-05 | Resume links use a random token; only its SHA-256 hash is stored. Users can request the link again from their saved form. |

### Gallery & moderation

| ID | Requirement |
|----|-------------|
| FR-GAL-01 | Gallery photos use separate categories: cover, atmosphere, dishes, tasting/special menu dishes, interior/location, menu photos, X-Factor photos and guest/atmosphere photos. Legacy categories (`gallery`, `food`, `event`) stay valid for old rows. |
| FR-GAL-02 | Owner-uploaded photos are approved immediately. Guest-submitted photos are created with moderation state `pending`. |
| FR-GAL-03 | Public restaurant pages show only photos with moderation state `approved`. Pending or rejected guest photos are never published. |
| FR-GAL-04 | Admins review pending guest photos and can approve or reject them with an optional note. Actions are written to the admin audit log. |

### Public restaurant page

| ID | Requirement |
|----|-------------|
| FR-PUB-01 | Public pages display social links, supported viral videos, influencer reviews, X-Factor badges, best photo spot, signature photo dish and creator-table information. |
| FR-PUB-02 | Public pages display approved photos grouped/filtered by category, the menu with dietary tags and notes, tasting menus with VND prices, courses, welcome drink, guest range and availability, and the direct pay-at-restaurant notice. |
| FR-PUB-03 | Customers can open WhatsApp, Zalo, phone, email, map and social links from the restaurant page. |
| FR-PUB-04 | Signed-in customers can submit a guest photo by URL. The submission is pending until admin approval. |

### Reservation & capacity

| ID | Requirement |
|----|-------------|
| FR-RES-01 | Each restaurant sets a minimum advance booking lead time in hours (`min_notice_hours`, default 2). The backend rejects requests inside this buffer. |
| FR-RES-02 | Availability and booking calculations enforce both maximum seats per slot and maximum tables per slot. Capacity basis (`seats` or `tables`) controls the primary remaining count shown. |
| FR-RES-03 | Pending and confirmed bookings consume capacity by default. The owner can set `pending_blocks_capacity=false` so only confirmed bookings consume capacity. |
| FR-RES-04 | Concurrent bookings are serialized per restaurant/date/time with a PostgreSQL advisory transaction lock; overbooking returns HTTP 409. |
| FR-RES-05 | Reservations use direct pay-on-site. No payment step or prepayment record exists in the pilot. |

### Admin

| ID | Requirement |
|----|-------------|
| FR-ADM-01 | Admins review restaurant profiles in `pending` (and resubmitted `rejected`/`suspended`) and approve, reject with a reason, suspend or return to pending. |
| FR-ADM-02 | Admin restaurant detail shows and edits all new profile fields, tasting menus, dietary tags, photo moderation status and capacity settings. |
| FR-ADM-03 | Admins see and moderate guest photos in a dedicated `Guest photos` queue. |

### Communication channels

| ID | Requirement |
|----|-------------|
| FR-COM-01 | Restaurant profiles store WhatsApp number (international format `+` followed by 7–15 digits), Zalo number/ID and email for booking confirmations and operational contact. |
| FR-COM-02 | Contact fields are stored and displayed only. Automated messaging integrations (e.g. WhatsApp Business API, Zalo OA, email providers) require separate confirmation and are not part of this release. |

### Localization & scope

| ID | Requirement |
|----|-------------|
| FR-LOC-01 | Existing multilingual UI/content localization stays in place. New UI strings are in the English catalogue and fall back to English for other locales until translated. |
| FR-SCOPE-01 | Existing modules stay in scope, including Events & Ticketing. Events & Ticketing remains available in the pilot codebase; its public launch priority for the Da Nang pilot must be confirmed with stakeholders before disabling or deferring it. |

---

## 2. Registration status correction (FR-OWN-01 vs onboarding journey)

The original inconsistency: `POST /owner/restaurants` created a restaurant as
`pending`, while the onboarding journey described `DRAFT` during setup and
`PENDING` after submission.

Correction implemented in migration `003` and owner controller:

1. `restaurants.status` now allows `draft | pending | approved | rejected | suspended`.
2. `POST /owner/restaurants` creates the restaurant with `status = 'draft'`.
3. `PATCH /owner/restaurants/:id` edits a draft (or other owned) profile.
4. `POST /owner/restaurants/:id/submit` requires a 100% complete profile and sets
   `status = 'pending'`, clearing `rejection_reason`.
5. Admin approval requires a complete profile and sets `approved` + `published_at`.
6. Only `approved` restaurants are visible publicly. Drafts are visible only to
   the owner (`/owner/restaurants/:id`, `/owner/restaurants/:id/preview`) and admin.

---

## 3. Database entities & relationships

Migration: `src/db/migrations/003_restaurant_experience_features.sql`.

### `restaurants` (extended)

- `status` check includes `draft`.
- Social proof: `social_facebook_url`, `social_instagram_url`, `social_tiktok_url`, `viral_video_urls` (JSONB array), `influencer_review_urls` (JSONB array).
- Creator features: `best_photo_spot`, `signature_dish_id → menu_items(id) ON DELETE SET NULL`, `creator_table_available`, `creator_table_conditions`.
- X-Factors: `x_factors TEXT[]` (validated against 17 codes).
- Channels: `whatsapp_number`, `zalo_number` (email already existed).
- Payment: `payment_mode` fixed to `pay_on_site`.

### `restaurant_photos` (extended)

- Category check: `cover | atmosphere | dishes | tasting_dishes | interior | menu_photos | x_factor | guest` plus legacy `gallery | food | event`.
- Moderation: `moderation_status` (`pending | approved | rejected`, default `approved`), `source` (`owner | guest`), `submitted_by → users(id)`, `moderation_note`, `reviewed_by → users(id)`, `reviewed_at`.
- Relationship: many photos belong to one restaurant; guest photos optionally reference the submitting customer.

### `menu_items` (extended)

- `is_signature`, `is_vegetarian`, `is_vegan`, `is_gluten_free`, `is_nut_free`, `dietary_notes`.
- Default `currency` changed to `VND` for new rows.

### `tasting_menus` & `tasting_menu_courses` (new)

- `tasting_menus`: one restaurant has many tasting menus. Fields: `name`, `description`, `price_vnd` (numeric ≥0), `currency` (VND), `welcome_drink_included`, `welcome_drink_description`, `is_active`, `available_days` (smallint[] 0–6), `available_from`, `available_until`, `min_guests`, `max_guests` (≥ min), `dietary_notes`, `sort_order`.
- `tasting_menu_courses`: one tasting menu has many ordered courses. Fields: `name`, `description`, `course_type` (`welcome | amuse | starter | main | dessert | drink | course | other`), `sort_order`, `is_optional`, `dietary_notes`.

### `reservation_settings` & `reservations` (extended)

- `reservation_settings`: `max_tables_per_slot` (default 10, >0), `capacity_basis` (`seats | tables`, default `seats`), `pending_blocks_capacity` (default true). Existing `max_guests_per_slot`, `min_notice_hours`, etc. remain.
- `reservations`: `tables_count` (smallint >0, default 1).
- Relationship: reservations belong to a customer and a restaurant; settings are 1:1 with a restaurant.

### X-Factor codes

`courtyard_garden_rooftop`, `hidden_backyard_patio`, `spectacular_view`,
`unique_interior`, `secret_location_entrance`, `remarkable_story`,
`historical_heritage`, `hotel_restaurant`, `live_culture_entertainment`,
`wine_cellar`, `craft_beverage_pairing`, `tableside_cooking`, `chefs_table`,
`traditional_feast`, `creator_table`, `special_tasting_menu`, `secret_mystery`.

---

## 4. API endpoints added/changed

All responses keep `{ success, message, data, meta? }`.

### Public

| Method & path | Auth | Description |
|---------------|------|-------------|
| `GET /x-factors` | pub | X-Factor category catalogue (`code`, `label`) |
| `GET /restaurants/:identifier` | pub | Detail now includes `x_factors`, `x_factor_details`, `signature_dish`, `tasting_menus`, approved photos only, new social/creator/channel fields, `payment_mode`, and capacity settings |
| `POST /restaurants/:identifier/guest-photos` | customer | Submit a guest photo (`url`, `caption`) → returns photo with `moderation_status: pending` |

### Owner

| Method & path | Description |
|---------------|-------------|
| `POST /owner/restaurants` | Creates a restaurant in `draft` (was `pending`) |
| `PATCH /owner/restaurants/:id` | Accepts social URLs, viral/influencer URL arrays, best photo spot, signature dish ID, creator table toggle/conditions, X-Factors, WhatsApp, Zalo |
| `POST /owner/restaurants/:id/photos` | Accepts new gallery categories; owner photos are approved on creation |
| `GET/POST /owner/restaurants/:id/tasting-menus` | List / create tasting menus with courses |
| `GET/PATCH/DELETE /owner/tasting-menus/:menuId` | Read / update (including replacing courses) / delete a tasting menu |
| `POST /owner/restaurants/:id/menu/items` · `PATCH /owner/menu/items/:itemId` | Accept `isSignature`, dietary toggles, `dietaryNotes`; default currency VND |
| `PUT /owner/restaurants/:id/reservation-settings` | Accept `maxTablesPerSlot`, `capacityBasis`, `pendingBlocksCapacity` |

### Admin

| Method & path | Description |
|---------------|-------------|
| `GET /admin/photos?status=&source=` | Photo moderation queue (join restaurant + submitter) |
| `PATCH /admin/photos/:photoId/moderate` | Body `{ status: 'approved' \| 'rejected', note? }`; logs audit action `photo.<status>` |
| `GET /admin/restaurants/:id` | Detail includes all photos (incl. pending/rejected), tasting menus, new fields |
| `PATCH /admin/restaurants/:id` | Full-field moderation edit incl. new profile fields and signature dish check |

---

## 5. Validation summary

| Area | Rule |
|------|------|
| Social URLs | Valid URL, max 500 chars |
| Viral/influencer URLs | Arrays of valid URLs |
| X-Factors | Array of codes in the 17-code catalogue |
| WhatsApp | `^\+[1-9]\d{6,14}$` (international format) |
| Zalo | Max 80 chars |
| Signature dish | Must be a UUID of a menu item owned by the same restaurant |
| Photo category | One of the allowed canonical or legacy categories |
| Guest photo | `url` required, `caption` ≤255 chars; server forces `category=guest`, `source=guest`, `moderation_status=pending` |
| Tasting menu price | `priceVnd` numeric ≥0 |
| Tasting courses | `name` required; `courseType` in allowed list; optional flag boolean |
| Tasting guest range | `maxGuests >= minGuests` checked in controller |
| Reservation settings | `maxTablesPerSlot` 1–200; `capacityBasis` `seats`/`tables`; `pendingBlocksCapacity` boolean; `minNoticeHours` 0–720 |
| Reservation create | `partySize` 1–50; `tablesCount` optional 1–50; date/time format valid; slot must be open, inside notice buffer, advance window, with enough seats AND tables |
| Restaurant status | Owner create always `draft`; submit requires complete profile and sets `pending`; admin approves/rejects/suspends |

---

## 6. User journeys

### 6.1 Owner onboarding (FR-OWN-01)
1. Owner registers (`role=owner`) and opens “New restaurant”.
2. Owner fills fields and saves → restaurant is `draft` (visible only to owner/admin).
3. Owner adds photos, hours, menu and settings. Profile completion shows missing checks.
4. Owner clicks “Submit for admin review” → complete profile required → `pending`.
5. Admin reviews: approves → publicly visible, or rejects with reason → owner fixes and resubmits.

### 6.2 Owner sets up tasting menu + dietary details
1. Owner opens restaurant → Tasting / fixed menus → Add tasting menu.
2. Enters VND price, welcome-drink option, guest range, availability, dietary notes.
3. Adds course rows (name, description, optional). Saves.
4. Public restaurant page shows tasting menu, courses, VND price and “pay at the restaurant”.

### 6.3 Guest photo submission & moderation
1. Signed-in customer opens an approved restaurant and taps “Share a guest photo”.
2. Enters image URL + optional caption → API stores `pending`, response says it will appear after approval.
3. Photo does not appear on the public page.
4. Admin opens `Guest photos` → Approve (photo becomes public) or Reject (stays hidden).

### 6.4 Reservation with cut-off and capacity
1. Customer picks date/time. Availability API marks slots inside the notice buffer, outside the window, or full as unavailable.
2. Customer submits inside the buffer → backend returns 400 with minimum notice message.
3. Concurrent requests for the last seats/tables → advisory lock serializes; second returns 409.
4. Pending requests hold capacity by default; if owner disables that, only confirmed bookings count.
5. Customer pays at the restaurant; no payment step.

---

## 7. Test scenarios

| ID | Scenario | Expected |
|----|----------|----------|
| T-01 | Create restaurant | Saved with `status=draft`; not visible on public endpoints |
| T-02 | Submit incomplete restaurant | 400 with missing checklist |
| T-03 | Submit complete restaurant | `status=pending`, `rejection_reason=null` |
| T-04 | Approve incomplete restaurant | 400; approval blocked |
| T-05 | Approve pending complete restaurant | `approved`, `published_at` set, visible publicly |
| T-06 | Save invalid X-Factor code | 400 validation error |
| T-07 | Save WhatsApp `0901234567` | 400; require `+` international format |
| T-08 | Set signature dish from another restaurant | 400 |
| T-09 | Owner uploads photo category `tasting_dishes` | 201, approved, appears publicly |
| T-10 | Guest submits photo | 201, `pending`, `source=guest`; absent from public detail/photo count |
| T-11 | Admin approves pending guest photo | `approved`, now appears publicly |
| T-12 | Admin rejects guest photo | `rejected`, stays hidden; audit log entry created |
| T-13 | Create tasting menu with courses, priceVnd 450000 | 201, currency VND, courses ordered |
| T-14 | Tasting menu maxGuests < minGuests | 400 |
| T-15 | Menu item with vegetarian/gluten-free flags + notes | Returned and displayed on public page |
| T-16 | Book inside `min_notice_hours` | 400 with notice message |
| T-17 | Book when seats remain but tables full | 409 |
| T-18 | Two concurrent bookings for last seats | One succeeds, one 409; no overbooking |
| T-19 | Owner sets `pendingBlocksCapacity=false`; pending booking created | Slot remaining does not decrease for pending; confirmed does |
| T-20 | Public restaurant detail | No prepay fields; payment_mode `pay_on_site`; prices in VND |
| T-21 | Non-approved restaurant detail as guest | 404 |
| T-22 | Admin edit new fields | Persisted and shown in detail/audit log |
| T-23 | GET /x-factors | Returns 17 categories |
| T-24 | Menu/tasting prices | Displayed in VND (menu default and tasting forced VND) |

---

## 8. Acceptance criteria

1. Restaurants are created as `draft` and only become `pending` after submission; public endpoints never expose drafts.
2. Every restaurant profile can store and return the social, viral-video, influencer-review, best-photo-spot, signature-dish, creator-table, X-Factor and communication fields; invalid URLs/numbers/codes are rejected.
3. Public restaurant pages show approved photos only, all new profile content, tasting menus with VND prices and the pay-on-site notice.
4. Guest photos cannot be published without admin approval; admin can approve/reject with audit logging.
5. Tasting menus support configurable courses, optional welcome drinks, availability controls, VND pricing and dietary notes.
6. Menu items support vegetarian, vegan, gluten-free, nut-free toggles and dietary/allergy notes; tasting menus/courses support dietary notes.
7. Reservation API rejects bookings inside the configured cut-off buffer and prevents concurrent overbooking across seats and tables.
8. Pending vs confirmed capacity behaviour is explicit and configurable (`pending_blocks_capacity`).
9. No prepaid reservation or in-app advance payment path exists for the Da Nang pilot.
10. Existing modules, including Events & Ticketing, remain functional; pilot vs later-phase scope is documented and Events & Ticketing launch priority is flagged for stakeholder confirmation.

---

## 9. Development scope & phases

### Da Nang pilot launch (in scope)
- Restaurant discovery, profiles, approved gallery & moderation, X-Factors, creator/aesthetic features, social proof links.
- Menu (VND) with dietary/allergy flags, tasting/fixed menu builder (VND).
- Reservation cut-off, seats/tables capacity, pending vs confirmed consumption, direct pay-on-site.
- Communication channels (WhatsApp, Zalo, email) as contact fields; no automated messaging integration.
- Admin restaurant review and guest photo moderation; mobile customer/owner experience; admin web.
- Events & Ticketing stays in the codebase and API. **Launch priority for Events & Ticketing must be confirmed with stakeholders** before it is promoted or deferred.

### Later phase (not in this release)
- In-app payments / prepaid reservations.
- Automated messaging integrations (WhatsApp Business API, Zalo Official Account, transactional email provider).
- Additional gallery upload flows (native camera/gallery picker; current mobile upload uses image URLs).
- Customer web storefront (repository currently has mobile app + admin web only).
- Advanced analytics/reporting for creator campaigns and photo performance.
