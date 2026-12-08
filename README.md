# Italstyle Store

Online store for Italstyle's Dan John stock. The full plan is in
[`docs/ECOMMERCE_PLAN.md`](docs/ECOMMERCE_PLAN.md).

**Status:** Phase 1 (data foundation) is live: a scheduled job copies
InterFuerza's catalog, prices and stock into Supabase. The storefront follows
the Claude Design reference (`docs/DanJohn_Panama_Design.html`), reads from
Supabase, and shows photo placeholders until product photos are added.

```
InterFuerza ──(Fixie static IP)──► scripts/sync-inventory.ts ──► Supabase ◄── storefront (later)
  products action only               GitHub Actions cron              products, variants,
                                                                      product_images, sync_runs
```

The website never calls InterFuerza. The sync uses **only** InterFuerza's
`products` action (catalog, stock, price). The dry run also reads `warehouses`
and `products-eshop` once each. The client refuses every other action, so it
can never fetch sales or invoices.

### Where things run

| Piece | Runs on | Needs |
|---|---|---|
| Inventory sync | **GitHub Actions** (schedule below) | GitHub secrets: `INTERFUERZA_TOKEN`, `FIXIE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| Storefront | **Vercel** (deploys `main`) | Vercel env vars: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (the **publishable** key, never the secret one) |

The sync doesn't run on Vercel: a full walk of InterFuerza takes minutes, and
Vercel functions (60 s on Hobby) and Hobby cron (once a day) are too short.
**Env vars set in Vercel aren't visible to GitHub Actions**, so the sync's
secrets have to be added in GitHub too.

---

## Storefront (website)

Next.js 16 + Tailwind 4, design tokens from the "Guía de estilo" in
`src/app/globals.css`. Pages: home, collection (`/coleccion/[slug]`), product
(`/producto/[slug]`), search, favourites, store, size guide, help pages, plus
the slide-out menu and cart drawer.

- **Data:** server-side only, with the Supabase **publishable** key, so the
  site can only read what the RLS rules allow. If a secret key is configured by
  mistake, the site refuses to use it.
- **Preview mode** (`store_settings.catalog_preview`, on by default after
  migration 0002): drafts are shown with grey photo placeholders and the site
  asks search engines not to index it. **Before launch** turn it off in the
  Supabase SQL editor:
  `update store_settings set catalog_preview = false where id = 1;`
  From then on only products with `status = 'published'` **and at least one
  photo** appear (plan §6.3).
- **Product names:** `name_es` if you wrote one, otherwise generated from
  category + colour ("Camisa blanca", "Traje azul marino"). The Italian
  InterFuerza colours are translated in `src/lib/naming.ts`.
- **Orders:** no payment gateway yet. The cart sends the order by WhatsApp
  ("Enviar pedido por WhatsApp"), and each product has "Comprar por WhatsApp".
- **Store details** (WhatsApp number, address, hours, free-shipping amount,
  legal name, social links): `src/config/store.ts`. Anything still in
  `[BRACKETS]` shows as-is on the site.
- **Newsletter:** saved in `newsletter_signups` (visitors can only add an
  email, never read the list).

### Vercel setup

1. Run `supabase/migrations/0002_storefront.sql` in the Supabase SQL editor.
2. Vercel → Project → Settings → Environment Variables (Production + Preview):
   - `SUPABASE_URL`: same project URL as the sync
   - `SUPABASE_ANON_KEY`: Supabase → Project Settings → API Keys →
     **Publishable key** (`sb_publishable_...`) or legacy **`anon`** key
   - optional `SITE_URL`, e.g. `https://danjohn.com.pa` (sitemap/robots and
     the address PagueloFácil returns customers to)
3. Redeploy. Pages refresh their data every 5 minutes.

The InterFuerza token and Fixie URL are **not** needed in Vercel.

### Card payments (PagueloFácil)

Customers pay on PagueloFácil's own secure page ("Enlace de Pago"); card
numbers never reach this site. The "Pagar con tarjeta" button appears only
when everything below is set.

1. Run `supabase/migrations/0003_orders.sql` in the Supabase SQL editor
   (creates the `orders` table, invisible to the public key).
2. Vercel → Environment Variables (server-only, never `NEXT_PUBLIC_`):
   - `PAGUELOFACIL_CCLW`: web code (CCLW) from PagueloFácil
   - `PAGUELOFACIL_ACCESS_TOKEN`: API access token (used to verify payments)
   - `PAGUELOFACIL_ENV`: `sandbox` while testing, `production` to charge real cards
     (sandbox and production have **different** CCLW/token)
   - `SUPABASE_SERVICE_ROLE_KEY`: same secret key as in GitHub; the website uses
     it only to write orders
3. Redeploy.
4. Ask customerservice@paguelofacil.com to set the webhook URL to
   `https://<your-domain>/api/pagos/paguelofacil` (backup confirmation if a
   customer closes the browser before returning to the site).

How an order works: `/checkout` → the server recalculates prices, stock and the
3 x $119 discount from the catalog, saves the order (`DJ-1001`, `pending`) and
asks PagueloFácil for a one-time payment link → the customer pays →
PagueloFácil sends them to `/pedido/<id>` → the site looks the payment up in
PagueloFácil's API and marks the order `paid` only if it is an approved charge
of exactly that amount for that order. Paid orders: Supabase → Table editor →
`orders` (or PagueloFácil's dashboard). Stock is not reserved; enter the sale in
InterFuerza as usual.

### Launch checklist

1. Run `supabase/migrations/0006_launch.sql` (products show automatically once
   they have a photo; ITBMS stored on orders).
2. `/admin/productos` → **Abrir la tienda al público**.
3. Connect the domain in Vercel, set `SITE_URL=https://<domain>`, redeploy.
4. Ask customerservice@paguelofacil.com to set the webhook to
   `https://<domain>/api/pagos/paguelofacil`.
5. Order alerts: install the **ntfy** app, subscribe to a private topic, and set
   `ORDER_NOTIFY_URL=https://ntfy.sh/<topic>` in Vercel.

New products: the daily full sync (6:00 AM Panamá) creates them, then imports
their Dan John photos, Spanish names and descriptions automatically; they show
on the site as soon as they have a photo. Hide any product from
`/admin/productos`. Prices on the site are before ITBMS (7%), which the cart and
checkout add.

### Admin (orders, products and sales)

`/admin` is protected by one shared password.

1. Run `supabase/migrations/0004_admin.sql` in the Supabase SQL editor.
2. Vercel → Environment Variables: `ADMIN_PASSWORD` (at least 8 characters;
   changing it logs everyone out). Needs `SUPABASE_SERVICE_ROLE_KEY` too.
3. Redeploy, open `https://<site>/admin` and log in.

- **Pedidos**: web orders. "Por hacer" lists paid orders not yet entered in
  InterFuerza or not yet delivered; mark each step with its button.
- **Secciones**: pick any section (home carousels, Ceremonia, Nuevos, Rebajas,
  every category) and remove products from it or add others (added ones show
  first). Needs `0007_codes_sections.sql`.
- **Códigos**: promo codes — % off, optional max $ discount, minimum purchase,
  start/end dates, max uses, one use per customer, with or without sale items.
  Applied at card checkout after the shirts promo and before ITBMS.
- **Productos y ofertas**: search by code/name/colour (`cong50`), filter by
  stock ("Stock menor a 3"), category or sale; tick rows and apply a % off or
  a fixed sale price, or remove it. The site shows the old price crossed out,
  a red "-30%" badge and a "Rebajas" section in the menu. Changes show within
  1–2 minutes. The inventory sync never overwrites sales.

### Run the website locally

```bash
npm run dev
```

Without Supabase variables, local dev shows built-in **demo products** so you
can work on the design. Production never uses demo data.

---

## InterFuerza token (create a dedicated one)

InterFuerza → **Configuración → Apps → InterFuerza API → Configurar → Agregar
Token**. Each token has its own **permissions** and **IP list**, and won't work
with no permissions. Create one just for the store:

| Field | Value |
|---|---|
| Nombre | `Tienda online - sync inventario` |
| Ips | **Both** Fixie static IPs (Fixie dashboard → your app → Outbound IPs) |
| Permisos | **GET products** (required). **GET warehouses** and **GET products-eshop** (optional, used only by the dry-run report). Nothing else: no invoices, customers, payments or any PUT. |

Using a separate token means you can switch off the store without touching the
dashboard, and the dashboard's token stays as it is. InterFuerza's rate limit
(20 requests / 10 s, then a 1-hour block) applies **per IP**, so the store
going through Fixie and the dashboard going through Noble don't block each
other.

Phase 4 (checkout) will need a second step: `PUT quotes` (with
`Reservar_Productos`) or `PUT invoice`, plus `GET/PUT customers`, to record
online orders in InterFuerza. Don't grant those until then.

---

## Project layout

| Path | What |
|---|---|
| `supabase/migrations/0001_initial_schema.sql` | Tables, indexes and RLS. Run it once in the Supabase SQL editor. |
| `supabase/migrations/0002_storefront.sql` | Preview switch, public read rules, `ifx_created_at`, newsletter. Run after 0001. |
| `scripts/sync-inventory.ts` | The sync job: `full`, `stock` or `retry`, plus `--dry-run`. |
| `src/config/sync.ts` | **Business rules you edit**: allowed bodegas, stock buffer, category allow-list, excluded keywords and style prefixes. |
| `src/lib/interfuerza/` | InterFuerza client (Fixie proxy, pacing, retries, pagination guard), mapping, and `normalizeCategory` copied from the dashboard. |
| `src/lib/sync/` | Supabase writes and the dry-run report. |
| `.github/workflows/sync-inventory.yml` | Schedule and the "Run workflow" (run now) button. |
| `src/app/`, `src/components/` | Storefront pages and components. |
| `src/config/store.ts` | Store details shown on the site (WhatsApp, address, hours…). |
| `src/lib/catalog.ts`, `src/lib/naming.ts` | Reads the catalog from Supabase; Spanish names, collections, colours. |
| `tests/` | Unit tests (`npm test`). They need no network or secrets. |

---

## Environment variables

| Variable | Required | Where to find it |
|---|---|---|
| `INTERFUERZA_TOKEN` | yes | The same InterFuerza API token the dashboard uses. Sent as the `x-ifx-token` header. |
| `FIXIE_URL` | yes | Fixie dashboard → your app → Proxy URL. Format: `http://fixie:<password>@<host>.usefixie.com:80` |
| `SUPABASE_URL` | yes, except for `--dry-run` | Supabase → Project Settings → API → Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | yes, except for `--dry-run` | Supabase → Project Settings → API → `service_role` key. It bypasses RLS, so use it only in the sync job and never in browser code. |
| `ALERT_WEBHOOK_URL` | optional | A Slack or Discord incoming webhook. Failed or aborted syncs POST `{"text": "..."}` to it. GitHub also emails you when a workflow run fails. |
| `ALLOWED_BODEGAS` | optional | Comma-separated bodega names. Overrides `ALLOWED_BODEGAS` in `src/config/sync.ts`. |

Locally, put them in `.env.local`, which is gitignored. Start from
`.env.example`. **Never commit real values.**

---

## Run it locally

Requires Node 22 or newer.

```bash
npm ci
```

```bash
cp .env.example .env.local
```

Then fill in `.env.local`.

> **Rate limit:** InterFuerza allows 20 requests per 10 seconds per token and
> bans the IP for an hour if you go over. The sync sends about 1 request per
> second, but the dashboard uses the same token and can't see the sync. Don't
> run a sync while someone is loading inventory in the dashboard.

### 1. Connection test (3 pages, writes nothing)

```bash
npm run sync:dry -- --max-pages 3
```

This checks the token, the Fixie proxy and the pagination guard in about 10
seconds.

### 2. Full dry run (writes nothing)

```bash
npm run sync:dry
```

This walks every page, maps everything and prints a report. It needs only
`INTERFUERZA_TOKEN` and `FIXIE_URL`. The report covers:

- **Fetch:** pages, requests, time taken, and page 1's metadata.
- **Counts:** raw items, variants (sizes), products (style + colour), styles.
- **Skipped, by reason:** price 0, no stock entry, category not allowed,
  service or gift-card keyword, and so on.
- **Does Marca already contain the colour?** A verdict, with examples.
- **Bodegas:** every bodega name, with units, and whether each counts as
  online stock.
- **Categories kept and skipped**, sizes, and price range.
- **Sample variants** and the first 2 raw InterFuerza items exactly as received.
- **InterFuerza warehouses** with their `Tienda` / POS flags, and what
  InterFuerza's own Tienda Virtual data looks like (`products-eshop`: count,
  photos, web names). If the token lacks those permissions, the report says so
  and carries on.
- **Fixie usage:** pages and MB downloaded per sync, and the monthly estimate.

The full report and every mapped variant are also saved to
`tmp/dry-run-*.json` (gitignored).

**After the first dry run, edit `src/config/sync.ts`:**
1. Set `ALLOWED_BODEGAS` to the bodegas the website may sell from. Until you
   do, every bodega counts.
2. Add any category from "Categories skipped" that should be online.
3. Add keywords or style prefixes for anything else that must stay off the
   site.

Then run the dry run again to confirm.

### 3. Create the database

In Supabase, open **SQL Editor → New query**, paste the contents of
`supabase/migrations/0001_initial_schema.sql`, and click **Run**. It is safe to
run again.

### 4. First real sync

```bash
npm run sync -- full
```

New products are created as `draft`, so nothing appears on the site until you
publish it. To check the result, run this in the SQL editor:

```sql
select * from sync_runs order by id desc limit 10;
select count(*) from products;
select count(*), sum(stock_online) from variants;
```

### 5. Other modes

```bash
npm run sync -- stock
```

`stock` updates price and stock of existing variants only. It never creates
products.

```bash
npm run sync -- retry
```

`retry` runs a full sync only if today's full sync (Panama time) isn't `ok`.

### Flags

| Flag | Effect |
|---|---|
| `--dry-run` | Fetch and report only. Writes nothing and needs no Supabase. |
| `--max-pages N` | Dry run only. Stops after N pages. Not allowed for real syncs, because a partial walk would zero every item it didn't reach. |
| `--force` | Skips the "20% drop" safety check. Use it only after you've confirmed the drop is real, for example after shrinking the category allow-list. |
| `--no-proxy` | Connects directly instead of through Fixie. For local debugging only. |

---

## GitHub Actions setup

1. Go to **GitHub → this repo → Settings → Secrets and variables → Actions**.
2. On the **Secrets** tab, add these as **New repository secret**:
   - `INTERFUERZA_TOKEN`
   - `FIXIE_URL`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ALERT_WEBHOOK_URL` (optional)
3. Optional: on the **Variables** tab, add `ALLOWED_BODEGAS` if you'd rather set
   the bodegas there than in code.
4. **Make `main` the default branch** (Settings → General → Default branch).
   GitHub runs scheduled workflows only from the default branch.
5. **Run now:** go to **Actions → Sync InterFuerza inventory → Run workflow**,
   then pick `full`, `stock` or `retry`. Tick "Dry run" to test with the real
   secrets without writing anything.

### Schedule

Panama is UTC-5 all year, with no daylight saving. Cron runs in UTC.

| Job | Panama time | Cron (UTC) |
|---|---|---|
| Full sync | 6:17 AM every 3 days (1st, 4th, 7th… of the month) | `17 11 */3 * *` |
| Retry (only if 6:17 failed) | 7:17 AM the same days | `17 12 */3 * *` |

Every 3 days keeps Fixie well inside its free plan (about 10 syncs, ~5 MB a
month). For fresher stock, run it by hand (Actions → Run workflow).

GitHub can start scheduled runs 5 to 15 minutes late, which is fine here. Only
one sync runs at a time (`concurrency: ifx-sync`). A full sync takes about
3 minutes (168 pages); the job timeout is 60 minutes.

### Fixie

- Current plan: **Tricycle (free): 500 requests + 100 MB a month.**
- HTTPS goes through Fixie as an encrypted tunnel, so Fixie counts **one
  request per connection**, not per page. The sync keeps a single connection
  open for the whole run, so a sync should cost only a few Fixie requests.
  **Data counts in full**: every run logs how much it downloaded
  (`Downloaded 168 pages, …`). Compare it with the Fixie dashboard.
- **Measured:** about **1 Fixie request and 0.33 MB per sync**, so 5 syncs a
  day ≈ 150 requests + 50 MB a month, half the Tricycle limits. Manual runs
  count too. If a month runs out, Fixie refuses connections: the sync fails
  safely (nothing is written) until the quota resets.
- Fixie uses **two** static IPs. If InterFuerza whitelists by IP, give them
  **both** (they're on the Fixie dashboard), or requests will fail at random.
- A **407** error means the Fixie URL or password is wrong. The sync stops
  immediately and doesn't retry.

---

## Safety rules built into the sync

1. **Inventory only.** The client sends only `products` (plus `warehouses` and
   `products-eshop` once in a dry run). Any other action is refused in code.
2. **`page` is always a JSON number.** If page 2 starts with the same product
   as page 1, the sync aborts (`PAGINATION STUCK`).
3. **Slow and serial.** One request at a time, starting at least 1 second
   apart. Failed requests are retried twice (after 5 s, then 10 s). A 429, 401,
   403 or 407 stops the sync straight away.
4. **Deduplicated.** Repeats of the same `Producto.id` are dropped. If two
   different ids share style + colour + size, the lowest id is kept (and the
   dry run lists these cases).
5. **Abort on a big drop.** If a run sees 20% or more fewer variants than the
   last good run, nothing is written and the run is logged as `aborted`.
6. **Never deletes.** Variants InterFuerza stops returning go to stock 0. Their
   product page, photos and text survive a restock.
7. **New products arrive as `draft`.** The sync only ever inserts products and
   never updates them, so editorial fields (`name_*`, `description_*`,
   `composition`, `care`, `fit`, `status`, `featured`) are never overwritten. On
   variants it writes only price, stock, size and `last_seen_at`.
8. **Non-products are left out.** That covers anything outside the category
   allow-list, tailoring or alteration services, gift cards, price 0, and items
   with no stock entry.
9. **Every run is logged** in `sync_runs` (`running`, `ok`, `failed` or
   `aborted`). A run killed mid-way is marked `aborted` on the next run.

### How stock is stored

- `stock_by_bodega` is the per-bodega breakdown, for example
  `{"Tienda Multiplaza": 3, "Bodega": 5}`, keyed by each stock entry's
  `WareHouse` name and using `Available` (or `InStock` if `Available` is
  missing).
- `stock_total` is the sum over all bodegas.
- `stock_online` is `max(0, sum over ALLOWED_BODEGAS − ONLINE_STOCK_BUFFER)`.
  The buffer is 0.

---

## Development

```bash
npm test
```

Runs the unit tests: mapping, client against a mock InterFuerza and a mock
Fixie, database write rules, and the SQL migration on embedded Postgres.

```bash
npm run typecheck
```

```bash
npm run build
```

Builds the Next.js placeholder.

The InterFuerza logic is ported from the dashboard (`joehaf/italstyle-dashboard`:
`api/interfuerza.ts`, `src/lib/interfuerza.ts`, `interfuerza-inventory-answers.md`).
`src/lib/interfuerza/categoryNorm.ts` is a verbatim copy of the dashboard's
`src/utils/categoryNorm.ts`. If you change categories in one repo, change them
in the other too.
