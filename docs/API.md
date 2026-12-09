# Hidden Food Spots API — Endpoint Catalogue

Base URL: `http://localhost:5000/api/v1` (configurable via `API_PREFIX`).
All responses use `{ success, message, data, meta? }`.

**Auth legend:** `pub` = public · `auth` = any signed-in user ·
`customer` · `owner` · `admin`.

Identifiers: restaurant/event endpoints accept **either a UUID or a slug**.

---

## Localization

| Method & path | Auth | Description |
|---------------|------|-------------|
| `GET /languages` | pub | Active platform languages |
| `GET /translations/ui/:locale` | pub | UI message catalogue for a locale (merged over English) |
| `GET /translations/status` | pub | Translation provider configuration status |
| `GET /cuisines?lang=vi` | pub | Localized cuisine list (`?includeInactive=true` admin-style list is under admin) |

Pass `?lang=<code>` (e.g. `vi`, `th`, `km`, `lo`, `zh`, `es`, `nl`, `de`, `pt`, `fr`)
to any public endpoint to localize content fields.

## Authentication

| Method & path | Auth | Description |
|---------------|------|-------------|
| `POST /auth/register` | pub | Register (`role`: `customer` default, or `owner`; `preferredLanguage`) |
| `POST /auth/login` | pub | Sign in → access + refresh tokens |
| `POST /auth/refresh` | pub | Rotate tokens with a refresh token |
| `POST /auth/logout` | any | Revoke current refresh token |
| `GET /auth/me` | auth | Current user (+ preferences) |
| `PATCH /auth/me` | auth | Update profile (name, phone, avatar, preferredLanguage) |
| `DELETE /auth/me` | auth | Delete own account |
| `POST /auth/forgot-password` | pub | Start password reset (wire to mailer) |
| `POST /auth/reset-password` | pub | Complete password reset with token |
| `GET /users/me/preferences` | auth | Customer taste preferences (viewed cuisines, price range, favorites context) |
| `PUT /users/me/preferences` | auth | Update taste preferences |

## Public discovery

| Method & path | Auth | Description |
|---------------|------|-------------|
| `GET /health` · `GET /` (health) | pub | Service health |
| `GET /content/home?lang=` | pub | Homepage: content blocks, featured restaurants, upcoming events, cuisines |
| `GET /restaurants` | pub | Search/filter (`search`, `cuisine`, `dish`, `country`, `city`, `priceRange`, `featured`, `minRating`, `lat/lng/radiusKm`, `sort`, pagination) |
| `GET /restaurants/featured` | pub | Featured restaurants |
| `GET /restaurants/dishes/search?q=` | pub | Dish search across restaurants |
| `GET /restaurants/:identifier/menu` | pub | Full menu (localized) |
| `GET /restaurants/:identifier/availability?date=YYYY-MM-DD` | pub | Bookable slots + occupancy |
| `GET /restaurants/:identifier/google-reviews` | pub | Google rating/reviews via Places API (requires `GOOGLE_MAPS_API_KEY`, else 503) |
| `GET /restaurants/:identifier` | pub | Restaurant landing page (photos, hours, settings, menu, upcoming events) |
| `GET /events` | pub | Published event listing (filters, pagination, `?lang=`) |
| `GET /events/:identifier` | pub | Event detail incl. ticket types & remaining inventory |
| `POST /reports` | auth | Report a restaurant/event (`entityType`, `entityId`, `reason`) |

## Customer

| Method & path | Auth | Description |
|---------------|------|-------------|
| `POST /reservations` | customer | Create table reservation (capacity-checked) |
| `GET /reservations` | customer | My reservations |
| `GET /reservations/:id` | customer | Reservation detail |
| `PATCH /reservations/:id/cancel` | customer | Cancel my reservation |
| `POST /events/:id/bookings` | customer | Reserve tickets (`items: [{ticketTypeId, quantity}]`) |
| `GET /event-bookings` / `GET /event-bookings/:id` | customer | My ticket reservations |
| `PATCH /event-bookings/:id/cancel` | customer | Cancel → inventory restored |
| `POST /favorites/:restaurantId` | customer | Add favorite |
| `DELETE /favorites/:restaurantId` | customer | Remove favorite |
| `GET /favorites` | customer | My favorites |
| `POST /uploads/image` | auth | Upload an image → `{ url }` |

## Owner portal (`/owner`, role `owner`)

| Method & path | Description |
|---------------|-------------|
| `GET /owner/restaurants` | My restaurants |
| `POST /owner/restaurants` | Create profile (starts `pending`) |
| `GET /owner/restaurants/:id` | Detail + profile-completion checklist |
| `PATCH /owner/restaurants/:id` | Update profile fields |
| `POST /owner/restaurants/:id/submit` | Submit for review (requires 100% complete profile) |
| `PUT /owner/restaurants/:id/cuisines` | Set cuisine tags |
| `GET/PUT /owner/restaurants/:id/hours` | Opening hours |
| `GET/PUT /owner/restaurants/:id/reservation-settings` | Slot capacity, notice, party size, auto-confirm |
| `GET /owner/restaurants/:id/availability?date=` | Owner view of slots |
| `GET /owner/restaurants/:id/dashboard` | Stats: completion, menu counts, reservations, ticket bookings, upcoming |
| `GET /owner/restaurants/:id/preview` | Public preview of own (even unpublished) page |
| `GET/POST /owner/restaurants/:id/photos` | Gallery (`category`: cover/gallery/interior/dish/…) |
| `PATCH /owner/restaurants/:id/photos/reorder` | Reorder gallery |
| `PATCH/DELETE /owner/restaurants/:id/photos/:photoId` | Edit/remove photo |
| `GET /owner/restaurants/:id/menu` | Own menu incl. unavailable items |
| `POST /owner/restaurants/:id/menu/categories` | Create category |
| `PATCH/DELETE /owner/menu/categories/:categoryId` | Edit/remove category |
| `POST /owner/restaurants/:id/menu/items` | Create dish |
| `PATCH/DELETE /owner/menu/items/:itemId` | Edit/remove dish |
| `GET /owner/restaurants/:restaurantId/reservations` | Incoming reservations (filterable) |
| `PATCH /owner/reservations/:id` | Confirm / decline / complete a reservation |
| `GET /owner/restaurants/:restaurantId/events` | My events |
| `POST /owner/restaurants/:restaurantId/events` | Create event |
| `GET/PATCH/DELETE /owner/events/:id` | Event CRUD |
| `POST /owner/events/:id/publish` · `/cancel` | Publish / cancel event |
| `GET/POST /owner/events/:id/tickets` | Ticket types |
| `PATCH/DELETE /owner/tickets/:ticketId` | Edit/remove ticket type |
| `GET /owner/events/:id/bookings` | Event ticket bookings |
| `PATCH /owner/bookings/:id/status` | Confirm/cancel a ticket booking |
| `POST /owner/translations/translate` | Auto-translate own content (Cloud Translation) |
| `GET /owner/translations/:entityType/:entityId` | Own translations status |

## Admin (`/admin`, role `admin`)

| Method & path | Description |
|---------------|-------------|
| `GET /admin/stats` | Platform overview: users, restaurants by status, reservations, events, revenue, recent registrations/reservations |
| `GET /admin/audit-logs` | Admin action audit trail |
| `GET /admin/users` · `GET /admin/users/:id` | User management list/detail |
| `PATCH /admin/users/:id/status` | Activate / suspend / delete user |
| `PATCH /admin/users/:id/role` | Change role |
| `DELETE /admin/users/:id` | Delete user |
| `GET /admin/restaurants` | All restaurants (any status) |
| `GET /admin/restaurants/:id` | Detail + owner + completion checklist |
| `PATCH /admin/restaurants/:id/status` | Approve / reject (reason required) / suspend — approval requires complete profile |
| `PATCH /admin/restaurants/:id/feature` | Toggle homepage featuring |
| `PATCH /admin/restaurants/:id` | Full-field moderation edit |
| `DELETE /admin/restaurants/:id` | Delete restaurant |
| `POST /admin/restaurants/:id/sync-google` | Refresh Google rating/reviews (503 without key) |
| `GET/POST /admin/cuisines` · `PATCH/DELETE /admin/cuisines/:id` | Cuisine catalogue CRUD |
| `GET /admin/reservations` · `PATCH /admin/reservations/:id` | Oversight of all table reservations |
| `GET /admin/events` · `GET /admin/events/:id` | All events |
| `PATCH /admin/events/:id/status` | Publish / unpublish / cancel event |
| `GET /admin/event-bookings` · `PATCH /admin/event-bookings/:id/status` | All ticket bookings + status control |
| `GET /admin/reports` · `GET/PATCH /admin/reports/:id` | Reported-issue queue |
| `GET/POST /admin/content` · `PATCH/DELETE /admin/content/:id` | Homepage/platform content blocks |
| `GET/POST /admin/languages` · `PATCH /admin/languages/:code` · `PATCH /admin/languages/:code/default` · `DELETE /admin/languages/:code` | Language management (protects the default) |
| `GET /admin/translation-status` | Cloud Translation configuration |
| `GET /admin/translations` | Translation cache browser |
| `GET /admin/translations/entity/:entityType/:entityId` | Translations for one entity |
| `POST /admin/translations/translate` | Auto-translate any entity |
| `PUT /admin/translations/manual` | Save a human translation override |
| `DELETE /admin/translations/:id` | Remove a cached translation |

## Notes

- **Errors:** `{ success: false, message, errors? }` — validation details are
  returned as `errors: [{ field, message }]`.
- **Pagination:** `?page=&limit=` (max 100) → `meta.pagination` with `total`,
  `totalPages`, `hasNextPage`, `hasPreviousPage`.
- **Unpublished content** is visible only to its owner and admins.
- **Booking codes:** reservations `HFS-R-xxxxxx`, ticket bookings `HFS-E-xxxxxx`.
