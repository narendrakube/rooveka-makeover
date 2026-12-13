# API_INTEGRATION_MAP.md

Mandatory pre-implementation audit of the existing Rooveka PHP backend.
Every entry below was read from the actual PHP source in `php-backend/` — no endpoint
names or payloads were assumed.

- **Backend root:** `php-backend/`
- **Base URL (dev):** `http://localhost:8000` (image URLs are resolved by `resolveImageUrl()` — absolute Blob URLs pass through, relative paths are prefixed with `IMAGE_BASE_URL`, see §7)
- **DB:** MySQL `rooveka_db` via `config/db.php`
- **Content type:** `application/json; charset=UTF-8` (except product create/update: `multipart/form-data`)
- **CORS:** `Access-Control-Allow-Origin: *`, methods `GET, POST, PUT, PATCH, DELETE, OPTIONS`; preflight returns 200 (`config/db.php`)

## Auth model (existing contract — preserved)

- `POST /api/auth/login.php` and `POST /api/auth/register.php` return `"token": "<userId>"`.
- Every authenticated request sends `Authorization: Bearer <userId>`.
- `helpers/auth.php → authenticateUser()` parses the Bearer token as an **integer user id** and
  loads the row from `users` where `is_active = 1`.
- Roles: `admin` | `shopkeeper` | `customer`.
- There are **no cookies/sessions and no CSRF tokens** — this is a header-token API. The frontend
  stores the token in `localStorage` and must never store or send passwords after login.

Error contract used by `helpers/auth.php → fail()`:

```json
{ "error": "Human readable message", "...extra": "optional keys like details/fields" }
```

Some older files use `http_response_code()` + `{"error": ...}` directly — same shape.

---

## 1. Health

### `GET /api/health.php`
| | |
|---|---|
| **Purpose** | Connectivity check for the API server. |
| **Auth** | None. |
| **Params/body** | None. |
| **Response 200** | `{"status":"ok","message":"...","timestamp":"Y-m-d H:i:s"}` |
| **Errors** | 500 `{"error":"Database connection failed","details":...}` if DB unreachable. |
| **Frontend** | App boot / API-base validation banner (optional). |

---

## 2. Catalog (products, categories, settings)

### `GET /api/products.php`
| | |
|---|---|
| **Purpose** | Full product catalog: products joined with `product_sizes`, `product_images`, and live `inventory.stock_qty`. |
| **Auth** | None (public storefront). |
| **Query params** | `admin=1` → also returns `status='Inactive'` products (admin dashboard mode). |
| **Body** | — |
| **Response 200** | JSON **array**: |

```json
[{
  "id": "rooveka-70-dark",
  "name": "…", "slug": "…", "subtitle": "…",
  "shortDescription": "…", "fullDescription": "…",
  "cocoaPercentage": 70, "category": "Tablets",
  "bgTheme": "…", "imageTag": "…",
  "sizes": [{ "label": "100g", "price": 299.0, "isPopular": false }],
  "ingredients": ["…"], "tastingNotes": ["…"],
  "images": ["http://localhost:8000/uploads/products/….jpg"],   // dev: IMAGE_BASE_URL prefix; Vercel: absolute Blob URL
  "discountPrice": null,
  "stockQuantity": 100, "sku": "…",
  "status": "Active", "tags": ["gift"]
}]
```

- `stockQuantity` = live `inventory` row (`item_type='product'`), falling back to legacy `products.stock_quantity`.
- `ingredients` / `tastingNotes` are **hardcoded in PHP** for the original 3 products only; empty for admin-created products.
- Products with no `product_images` rows return `"images": []` and must be rendered from `imageTag`/`bgTheme` (frontend fallback).
- **Errors:** 500 `{"error":"Failed to fetch products","details":...}`.

**Frontend:** Shop/Home grid, Product detail, cart price source, Rewards pages.

### `PUT /api/products.php` — branch A: status toggle
| | |
|---|---|
| **Purpose** | Activate / deactivate a product. |
| **Auth** | `requireRole('admin')` → 401 `{"error":"Authentication required"}`, 403 `{"error":"Insufficient permissions"}`. |
| **Body** | `{"id": "<productId>", "status": "Active" \| "Inactive"}` |
| **Response 200** | `{"success":true,"id":"…","status":"Active","changed":true}` |
| **Errors** | 400 missing/invalid fields, 401/403 auth, 500 update failure. |

### `PUT /api/products.php` — branch B: size price update
| | |
|---|---|
| **Purpose** | Update price of one size variant (`product_sizes`). |
| **Auth** | ⚠ **NONE — unauthenticated** (gap G3, approved for hardening). |
| **Body** | `{"id":"<productId>","sizeLabel":"100g","price":299}` |
| **Response 200** | `{"success":true,"message":"Updated price for … (…) to ₹…"}` |
| **Errors** | 400 missing fields, 500 update failure. |

### `DELETE /api/products.php`
| | |
|---|---|
| **Purpose** | Permanently delete **all** products whose `status='Inactive'` (no single-id variant). |
| **Auth** | `requireRole('admin')`. |
| **Body** | `{"inactiveOnly": true}` (required, any truthy value) |
| **Response 200** | `{"success":true,"deleted":<int>}` |
| **Errors** | 400 if `inactiveOnly` missing, 500 failure. |

**Frontend:** none (admin dashboard only).

### `GET /api/categories.php`
| | |
|---|---|
| **Purpose** | Category list for filters/nav. |
| **Auth** | None. |
| **Response 200** | `[{"id":1,"name":"Tablets","slug":"tablets"}, …]` (sorted by name) |
| **Errors** | 405 non-GET; 500 fetch failure. |
| ⚠ | **BROKEN (gap G4):** `require_once __DIR__ . '/../../config/db.php'` resolves outside `php-backend/` → fatal error on every request. Approved one-line fix. |

**Frontend:** Shop category filter, nav.

### `GET /api/settings.php`
| | |
|---|---|
| **Purpose** | All store settings as a flat key/value map. |
| **Auth** | None. |
| **Response 200** | `{"free_shipping_threshold":"1299", …}` |
| **Errors** | 500 fetch failure. |
| ⚠ | Table `settings` is **not created by any migration in this repo** — assume it exists on the server; verify before relying on it (frontend must tolerate an error/empty object and fall back to a default threshold). |

**Frontend:** Checkout shipping logic (free shipping above threshold), Shop free-shipping banner.

### `PUT /api/settings.php`
| | |
|---|---|
| **Purpose** | Upsert `free_shipping_threshold`. |
| **Auth** | ⚠ **NONE — unauthenticated** (gap G3). |
| **Body** | `{"threshold": 1299}` |
| **Response 200** | `{"success":true,"message":"Updated free shipping threshold to ₹1299"}` |
| **Errors** | 400 missing value, 500 failure. |

---

## 3. Authentication

### `POST /api/auth/register.php`
| | |
|---|---|
| **Purpose** | Create a `customer` account. |
| **Auth** | None. |
| **Body** | `{"name":"…","email":"…","password":"…","phone":"…"}` (`phone` optional) |
| **Response 200** | `{"success":true,"user":{"id":1,"name":"…","email":"…","role":"customer"},"token":"1"}` |
| **Errors** | 400 name<2 chars / invalid email / password<6; 409 `{"error":"Email already registered"}`; 405 non-POST. |

### `POST /api/auth/login.php`
| | |
|---|---|
| **Purpose** | Login (customer, admin, or shopkeeper — role returned in payload). |
| **Auth** | None. |
| **Body** | `{"email":"…","password":"…"}` |
| **Response 200** | `{"success":true,"user":{"id":1,"name":"…","email":"…","role":"admin","shopName":null},"token":"1"}` |
| **Errors** | 400 missing/invalid format, 401 `{"error":"Invalid email or password"}`, 403 `{"error":"Account is disabled"}`, 405. |

**Frontend:** Login/Register pages; token + user persisted in `localStorage`; role gates nothing on the customer site (admin links stay out of the customer UI).

---

## 4. Orders (checkout, tracking, admin management)

### `POST /api/orders.php` — create order (the checkout contract)
| | |
|---|---|
| **Purpose** | Create order + order items, atomically deduct inventory. |
| **Auth** | None (public checkout). |
| **Body** | |

```json
{
  "customerName": "…", "email": "…", "phone": "…",
  "address": "…", "city": "…", "pincode": "…", "state": "…",
  "paymentMethod": "upi" | "card" | "cod",
  "subtotal": 598, "shippingCost": 0, "totalAmount": 598,
  "orderId": "ROOV-123456",          // optional; server generates ROOV-###### if absent (max 20 chars)
  "items": [{
    "productId": "rooveka-70-dark",
    "name": "…",                      // used only for stock-error messages
    "selectedSize": "100g",
    "quantity": 2,
    "price": 299,                     // ⚠ client-supplied (finding F5)
    "imageTag": "…"                   // optional
  }]
}
```

**Server-side validation (authoritative — reuse, do not duplicate client-side):**
- All 7 address fields required → 400 `Missing required fields: …`
- `paymentMethod` ∈ `upi|card|cod` → 400
- `subtotal/shippingCost/totalAmount` numeric, non-negative, `total = subtotal + shipping` (±0.01) → 400
- ≥1 item; per item: `productId` required, `quantity ≥ 1`, `price ≥ 0` → 400
- **Stock:** atomic `UPDATE inventory … WHERE stock_qty >= qty` per payable product (price>0 only, `ksort` lock order). Failure → rollback + 400 `Insufficient stock for <name> (only N left)` or `Stock not tracked for <name>`.

**Response 201:** `{"success":true,"message":"Order created successfully","orderId":"ROOV-000123"}`
**Errors:** 400 validation/stock, 409 duplicate orderId, 500 `Failed to create order`.

**Frontend:** Checkout submit → Order Confirmation page. Cart must read server stock (`stockQuantity`) before submit and render the 400 stock error inline without clearing the cart.

### `GET /api/orders.php` — list orders
| | |
|---|---|
| **Purpose** | All orders + items, newest first. |
| **Auth** | `requireRole('admin')` today. |
| **Response 200** | Array of `{orderId, createdAt ("d M Y, h:i A"), customerName, email, phone, address, city, pincode, state, paymentMethod, subtotal, shippingCost, totalAmount, status, items:[{id, productId, name, selectedSize, price, quantity, imageTag}]}` |
| **Statuses** | `Pending, Dispatched, Delivered, Cancelled` |
| **Errors** | 401/403, 500 fetch failure. |

### `GET /api/orders.php?orderId=…&email=…` — **NEW (gap G1, approved)**
| | |
|---|---|
| **Purpose** | Public single-order lookup for the customer tracking page (required by integration test #9). |
| **Auth** | None, but **both** `orderId` and `email` must match the stored order (nothing else exposed). |
| **Response 200** | Same single-order object shape as above (array of 1 → object). |
| **Errors** | 400 if either param missing, 404 `{"error":"Order not found"}`. |
| **Frontend:** `/track` page. Admin GET (no params, authorized) keeps returning the full list — unchanged contract for your dashboard. |

### `PATCH /api/orders.php` — status update (admin)
| | |
|---|---|
| **Purpose** | Set order status; restocks/re-deducts inventory across the Cancelled boundary. |
| **Auth** | `requireRole('admin')`. |
| **Body** | `{"orderId":"ROOV-123","status":"Dispatched"}` |
| **Response 200** | `{"success":true,"message":"Updated order ROOV-123 status to Dispatched"}` |
| **Errors** | 400 invalid status/orderId, 404 order not found, 400 `Insufficient stock to reactivate order …`, 500. |
| **Frontend:** none (admin dashboard owns this; customer tracking just re-reads status). |

---

## 5. Rewards (customer)

### `GET /api/customer/programs.php`
| | |
|---|---|
| **Purpose** | Active reward programs joined to their trigger products. |
| **Auth** | `requireAuth()` (any logged-in user). |
| **Response 200** | `{"programs":[{programId, programName, productId, productName, subtitle, imageTag, category, requiredQuantity, rewardName, rewardDescription, description, codesEntered, hasActiveReward}]}` — `codesEntered` = this customer's consumed Gift-Pool codes for the program (same count redeem.php qualifies on); `hasActiveReward` = true when a non-cancelled/expired redemption exists. |
| **Errors** | 401, 500 `Failed to load reward programs`. |
| **Frontend:** My Rewards landing (progress bars + per-product progress in the code-entry form; refreshed after every submit). |

### `POST /api/customer/redeem.php` — submit gift-pool codes
| | |
|---|---|
| **Purpose** | Verify + consume `coupons_pool` codes; when the program threshold is met, deduct 1 from the **gift inventory pile** and create a `qualified` redemption (reward arrives as a ₹0 cart item). |
| **Auth** | `requireAuth()`. Rate limit 20/min per user+action → 429. |
| **Body** | `{"codes":["ABC123…", …], "productId":"rooveka-70-dark"}` (max 20 codes, format 6–64 chars) |
| **Response 200** | `{"success":true,"processed":[{"code","product","status":"accepted"}],"errors":[{"code","error"}],"rewardsEarned":[{"redemptionUid","programName","rewardProduct","customerRewardCode","rewardCart":{"productId","name","price":0,"sizeLabel":"Reward Gift"},"requiredCodes","submittedCodes"}],"warnings":[],"message":"…"}` |
| **Rollback semantics** | No valid codes → `{"success":false,"errors":[…],"message":"No valid codes found"}` and everything rolled back. Gift out of stock → 409 `"<gift> is out of stock"` with codes left **active**. |
| **Errors** | 400 missing/invalid input, 400 no active program, 409, 429, 500. |
| **Frontend:** My Rewards code entry (per-code error list is a feature — render `errors[]` inline). |

### `GET /api/customer/redeem.php?page=&limit=`
| | |
|---|---|
| **Purpose** | The logged-in customer's redemption history + total codes entered. |
| **Auth** | `requireAuth()`. |
| **Response 200** | `{"redemptions":[{id, redemptionUid, programName, rewardProductName, rewardDescription, customerRewardCode, shopVerificationCode, fulfillmentType, status, createdAt}], "totalCodesEntered":n, "total":n}` |
| **Statuses** | `qualified, pending_choice, pending_fulfillment, fulfilled, redeemed, cancelled, expired` |
| **Frontend:** My Rewards history/status list. |

### `POST /api/customer/fulfillment.php` — choose delivery vs shop pickup
| | |
|---|---|
| **Purpose** | Move a `qualified` redemption to `pending_fulfillment`; issues a 16-char shop code for collection. |
| **Auth** | `requireAuth()`; redemption must belong to caller. |
| **Body** | `{"redemptionId":123,"fulfillmentType":"delivery"\|"shop_collection","shippingAddress":"…"}` (`shippingAddress` **required** when `delivery`) |
| **Response 200** | `{"success":true,"message":"…","fulfillmentType":"…","status":"pending_fulfillment"}` + for shop: `{"shopVerificationCode":"…","instructions":"…"}`; for delivery: `{"shippingAddress":"…","shippingStatus":"pending"}` |
| **Errors** | 400 invalid type/missing address, 404 `Reward not found or not eligible`, 500. |
| **Frontend:** My Rewards "choose how to receive" dialog; shop code must be displayed/copyable (shown once). |

---

## 6. Admin / shop endpoints (existing dashboard + shopkeeper — **not modified except approved fixes**)

| Endpoint | Methods | Auth | Purpose | Frontend |
|---|---|---|---|---|
| `/api/admin/products/create.php` | POST `multipart/form-data` | ⚠ **NONE (gap G3)** | Create product: `name, slug, description, price, discount_price?, category_id, stock_quantity, sku?, status, tags?, sizes` (JSON string `[{"label","price","isPopular"}]`), `images[]` (≤5, jpg/png/webp, ≤2MB) → writes `products`, `product_sizes`, `product_images`, `inventory`. 201 `{"success":true,"productId":"<slug>-xxxxxx","message":"…"}`; 422 `{"error":"Validation failed.","fields":{…}}`; 400/500/405. | Admin only |
| `/api/admin/products/update.php` | POST `multipart/form-data` | `requireRole('admin')` | **NEW (gap G2, approved)** — edit existing product: text fields + `sizes` JSON + optional `images[]` add, `removeImageIds[]`. Mirrors `create.php` validation/contract. | Admin only |
| `/api/admin/inventory.php` | GET, POST | admin | List stock rows (`items[]` with `stockQty`, `lowStockThreshold`, `isLowStock`); set stock `{itemId,itemType:"product"\|"gift",stockQty,lowStockThreshold?}` (404 unknown product). | Admin only |
| `/api/admin/codes/generate.php` | POST, GET | admin | Generate/list `product_codes` batches (`productId, quantity≤10000, batchLabel?, status, expiresAt?`; GET: `page,limit,search,productId,batchLabel,status` → `{codes,batches,total,page,limit}`). | Admin only |
| `/api/admin/rewards/programs.php` | GET, POST, PUT, DELETE | GET: any auth; writes: admin | CRUD for reward programs (`name, triggerProductId, requiredQuantity, rewardProductName, …`). | Admin only |
| `/api/admin/rewards/redemptions.php` | GET, PATCH | GET: ⚠ none; PATCH: admin | List redemptions (`search,programId,status,shopId,page,limit`); PATCH sets `cancelled\|expired`. | Admin only |
| `/api/admin/rewards/stats.php` | GET | admin | Rewards dashboard aggregates: `programs, codes, redemptions, shop, filterOptions, recentActivity[10]` (`dateFrom,dateTo,productId,programId,status`). | Admin only |
| `/api/admin_rewards.php` | POST (`action`) | admin | `get_dashboard_data` (active reward + coupon counts), `update_reward` (upsert `rewards_config`), `generate_coupons` (≤500 codes into `coupons_pool`, requires `expiresAt` YYYY-MM-DD). | Admin only |
| `/api/shop/verify.php` | POST, GET | POST `verify`: none (rate-limited 10/min per code); POST `confirm_handover`: `shopkeeper`; GET: `shopkeeper` | Shopkeeper reward handover: verify 16-char code → redemption preview; `confirm_handover` marks `redeemed`. GET lists today's/pending/redeemed/expired pickups (`filter,page,limit`). | Shop UI (not in customer scope) |

---

## 7. Cross-cutting findings (documented, no backend change unless noted)

| # | Finding | Handling |
|---|---|---|
| F1 | Auth token is the raw user id (`"token":"1"`). Weak, but it is the existing contract used by the server dashboard → **preserved**. | Frontend stores/passes it verbatim; never log it. |
| F2 | No payment gateway and no `payment_status` column — orders store `payment_method` (`upi/card/cod`) + `status`. **Decision: keep as-is.** Integration test #10 (gateway match) = N/A. | Checkout shows payment *method* choice; confirmation copy must not claim "paid". |
| F3 | Image URLs came from `'http://localhost:8000/' . image_path` (hardcoded). | ✅ **fixed** — `resolveImageUrl()` in `helpers/auth.php`: absolute URLs (Vercel Blob) pass through, relative `uploads/…` paths are prefixed with `IMAGE_BASE_URL` (same-origin `/…` when unset). Frontend still resolves `images[]` through its `imageUrl()` helper. |
| F4 | Original 3 products likely have **no** `product_images` rows (`images: []`); they carry `imageTag` + `bgTheme` instead. | Product cards/detail render a themed fallback visual when `images` is empty. |
| F5 | `POST /api/orders.php` trusted client `price`/totals (only arithmetic was checked, not recomputed from `product_sizes`). | ✅ **fixed** — server now recomputes every item price from `product_sizes`, shipping from `settings` (rule: free at ₹0 subtotal or ≥ threshold), and rejects any client/server mismatch > ₹0.01 with **409** `Prices or shipping have changed…`. Size-less products (reward gifts) are only accepted at price 0; unknown size labels → 400. Storefront submits live catalog prices via `useLiveCart()` so honest clients never hit the 409. |
| F6 | `settings` table is not created by any migration in this repo. | Frontend tolerates GET failure → default free-shipping threshold. |
| F7 | `coupons_pool` codes are **gift/reward codes**, not checkout discounts. There is no discount-at-checkout API. | No promo-code field at checkout. |
| F8 | No admin "list customers" endpoint (`users` table exists; only `tmp_list_admins.php` touches it). | Out of customer-frontend scope; documented as a backend gap, not built. |
| F9 | No single-product GET endpoint. | Frontend fetches the catalog and selects by `id`/`slug` client-side (catalog is small). |
| F10 | `DELETE /api/products.php` deletes **all** inactive products, not one. | Frontend must not offer single-product delete. |
| F11 | `GET /api/products.php?admin=1` returned inactive products **without auth** (unlike every other admin surface). | ✅ **fixed** — `requireRole('admin')` when `admin=1` (anonymous → 401, customer → 403, admin → 200). Public list still contains only `Active` products. No in-repo caller existed. |

## 8. Gap fixes approved for this redesign

| Gap | Change | Status |
|---|---|---|
| **G1** Customer order lookup | New public branch `GET /api/orders.php?orderId=&email=` (both required, must match); admin list unchanged. | ✅ implemented + smoke-tested |
| **G2** Product edit | `PUT /api/products.php` extended (admin) for JSON text/price/size edits + new `POST /api/admin/products/update.php` (admin, multipart) for image add/remove. | ✅ implemented + smoke-tested; `tags` array→CSV handling added after integration tests caught an array-to-string warning |
| **G3** Auth holes | `requireRole('admin')` added to `products/create.php`, the size-price branch of `PUT products.php`, `PUT settings.php`. | ✅ implemented + smoke-tested |
| **G4** Broken categories | `categories.php` require path → `__DIR__ . '/../config/db.php'`. | ✅ implemented + smoke-tested |

**Hardening risk note (G3):** if the server-side admin dashboard calls `products/create.php`
without an `Authorization` header (the endpoint has never required one), adding auth would break it.
Mitigation: confirm the dashboard sends `Authorization: Bearer …` on product create before deploying;
the change is one line and trivially revertible.

## 9. Frontend page → endpoint matrix

| Frontend page | Endpoints consumed |
|---|---|
| Home / Shop (`/`, `/shop`) | `GET products.php`, `GET categories.php`, `GET settings.php` |
| Product detail (`/product/:id`) | catalog data from `GET products.php` (client-side select, F9) |
| Cart (`/cart`) | catalog data only (no API) |
| Checkout (`/checkout`) | `GET settings.php`, `POST orders.php` |
| Order confirmation (`/order/:orderId`) | `POST orders.php` response |
| Order tracking (`/track`) | **G1** `GET orders.php?orderId=&email=` |
| Login / Register (`/login`, `/register`) | `POST auth/login.php`, `POST auth/register.php` |
| My account / My orders | **G1** lookup (order id + email) — no separate list endpoint exists |
| My Rewards (`/rewards`) | `GET customer/programs.php`, `POST+GET customer/redeem.php`, `POST customer/fulfillment.php` |
| Admin dashboard | untouched — all `/api/admin/*`, `orders.php` GET/PATCH, `admin_rewards.php`, `settings.php` PUT, `products.php` PUT/DELETE |

---

## 10. Integration test suite

`tests/integration-api.ps1` — 12 tests / 44 assertions. Targets `http://localhost:8000` by
default; pass `-Base https://<deployment>.vercel.app` (or set `ROOVEKA_API_BASE`) to run it
against a deployed environment. Backend must be running locally:
`C:\xampp\php\php.exe -S localhost:8000 -t php-backend`.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tests\integration-api.ps1
```

Covers: health; catalog/settings; login 401 + admin id-token auth (F1); admin-route guards;
order create + stock deduct; **G1** lookup (200/404/400); status flow + cancel restock;
**G2** product edit (tags array regression) + customer 403 on price; rewards
programs/redeem/history auth surface; payment method recorded (F2 — gateway N/A);
**F5** price integrity (tampered price → 409, price-0 attack → 409, bad size → 400,
gift-only order → ₹0 totals); **F11** `?admin=1` guard (401/403/200) + programs
progress fields (`codesEntered`, `hasActiveReward`). Self-cleaning: cancels leftover
`test.buyer@example.com` orders on start and end.
