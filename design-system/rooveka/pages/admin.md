# Admin Page Overrides

> **PROJECT:** Rooveka
> **Page Type:** Dashboard / Data View (Dashboard, Products, Inventory, Prices, Orders)
> **Generated:** 2026-11-10

> Rules in this file **override** MASTER.md for `/admin/*` routes only.
> For everything not listed here, follow `design-system/rooveka/MASTER.md`.

---

## Page-Specific Rules

### Layout Overrides

- **Max Width:** 1280px content area (`max-w-[1280px]`, `px-4 sm:px-6 lg:px-8`), admin shell (sidebar + main) instead of storefront Header/Footer
- **Shell:** Fixed left sidebar 224px (`w-56`, `sticky top-0 h-screen`) with brand mark, nav (Dashboard, Products, Inventory, Prices, Orders), back-to-store, account, sign out; on mobile (`<md`) becomes a top bar with hamburger that expands a vertical nav (`aria-expanded` + `aria-controls`)
- **Canvas:** Admin pages sit on the cream canvas (`bg-canvas`), not white — cards float as white surfaces
- **Tables:** Wrap in `overflow-x-auto` with `min-width` (900px products / 940px inventory / 860px prices / 900px orders) — never let tables break the viewport
- **Row detail:** Order rows expand inline (controlled `aria-expanded` + `aria-controls`), no modal for routine inspection
- **Modals:** Product create/edit/delete use `components/admin/Modal.tsx` — focus trap, Escape to close, focus restored to trigger, `role="dialog" aria-modal`, body scroll lock; wide variant (`sm:max-w-3xl`) for forms

### Density Overrides (Dashboard, density 8/10)

- Table cells `px-4 py-3`; toolbar gaps 12px; stat cards `p-4 sm:p-5` in a 2/4-column grid
- Section rhythm: header → stats (`mt-6`) → toolbar/bulk bar (`mt-6`) → table (`mt-3`) — tighter than the Master's marketing-page spacing
- Status chips, filter chips, pills use `text-xs`, `rounded-full`, `py-1`–`py-1.5`

### Typography Overrides

- No font changes — Cormorant (display headings/stat numbers) + Montserrat (UI/body) from Master
- Table headers: `text-[11px] uppercase tracking-wider font-semibold`
- Order IDs and SKUs render in `font-mono` for scanability
- Prices and counts use `tabular-nums` so digits align in columns

### Color Overrides

- **Shell tokens (admin only):** `--color-canvas: #f6f3ec`, `--color-sidebar: #16352b`, `--color-sidebar-active: #234c3f`, `--color-sidebar-muted: #a9c4b8`, `--color-line-soft: #e7e2d8`, `--color-amber: #b45309`, `--color-amber-soft: #fef3c7`
- Sidebar: brand gold accents on deep green; active nav = `bg-sidebar-active text-white` pill; inactive = `text-sidebar-muted`
- Cards: `bg-card border border-line-soft shadow-sm` on cream; table headers `bg-surface/60`, rows divided by `border-line-soft/70`
- Status chips: Pending = `bg-accent-soft text-accent`, Dispatched = `bg-sidebar/10 text-sidebar`, Delivered = `bg-success/10 text-success`, Cancelled = `bg-danger/10 text-danger`
- Product Active = `bg-success/10 text-success`, Inactive = `bg-muted text-muted-ink`
- Stock states (inventory): in = `bg-success/10 text-success`, low = `bg-amber-soft text-amber`, out = `bg-danger/10 text-danger`; numeric cells tint with `text-ink` / `text-amber` / `text-danger`

### Interaction Rules

- Every async mutation shows feedback: per-row `Saving…` disabled state + a polite `role="status"` live message with a reserved `min-h-5` slot (no layout jump)
- Errors render in an `ErrorBanner` with Retry; a failed status change leaves the control reverted to server state
- Filter chips expose `aria-pressed`; search inputs have sr-only labels (shared `SearchInput`)
- Inline editors (prices, inventory): input gains a visible `border-accent` when dirty; Save disabled until changed; Enter saves; Reset clears the draft
- Empty/filtered-empty states always offer a "Clear filters" action — never a blank table
- Destructive delete requires a confirm modal that spells out cascading effects; Active products must be deactivated first (server also enforces 400/404/409)
- Bulk price bar shows a live preview (`₹325 → ₹358`) before applying; with no selection the scope is "all products"; HTTP 409 (no-change) surfaces as a polite message, not an error
- All clickable elements keep `cursor-pointer` and 150–300ms transitions; no layout-shifting hovers

### Data Rules (no mock data)

- Dashboard derives everything from `getAdminOrders` + `getAdminProducts` + `getInventory`; period toggle (7/30 days) recomputes stats, area chart and donut; deltas compare with the previous window
- Charts are hand-rolled SVG (`components/admin/charts.tsx`): smooth area line + donut with direct legend labels, `role="img"` + `aria-describedby` sr-only data tables; colors from `CHART_COLORS` (cocoa/green/gold/sage)
- Price history shows real `price_history` rows (source pills: manual/sizes/bulk); inventory sold/delivered come from the API's order-derived counts
- Timestamps: page headers show "Updated HH:MM" only after data resolves (also serves as the loading gate)

---

## Page-Specific Components

- `components/admin/AdminLayout.tsx` — dark-green sidebar shell + mobile top bar
- `components/admin/ui.tsx` — `AdminPageHeader` (with `updated`), `AdminStat`, `StatsRow`, `Pill`, `OrderStatusChip`, `ProductStatusChip`, `StockStateChip`, `FilterChips`, `SearchInput`, `TableSkeleton`, `LiveMessage`
- `components/admin/Modal.tsx` — accessible dialog (focus trap, Escape, restore focus)
- `components/admin/charts.tsx` — `AreaChart`, `DonutChart`, `CHART_COLORS`
- Pages: `AdminDashboardPage.tsx`, `AdminProductsPage.tsx`, `AdminInventoryPage.tsx`, `AdminPricesPage.tsx`, `AdminOrdersPage.tsx` (all under `pages/admin/`)

---

## Anti-Patterns (Do NOT Use)

- ❌ Wide tables without an overflow wrapper
- ❌ Status changes without loading + live-region feedback
- ❌ Blank empty states (always message + action)
- ❌ Hardcoded colors outside the token set (shell palette lives in `@theme` tokens only)
- ❌ Emojis as icons (Phosphor only, consistent stroke/size)
- ❌ Modal dialogs without focus trap / Escape handling
- ❌ Mock or placeholder numbers in dashboard stats — every figure must come from the API
- ❌ Products with zero size variants hidden from the Prices table (show a "No variants" row pointing to Products)
