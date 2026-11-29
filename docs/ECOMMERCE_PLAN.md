# Italstyle Online Store — Build Plan

How to build an online store for Italstyle's Dan John stock, with the product
catalog and stock levels coming from **InterFuerza** every day.

Design comes from **Claude Design**, and product photos come from Dan John's
website and catalogs. Payments, shipping and the rest come later. This document
covers the foundation and what's still missing.

> Everything about the InterFuerza API here comes from the existing dashboard
> code in this repo (`api/interfuerza.ts`, `src/lib/interfuerza.ts`,
> `interfuerza-inventory-answers.md`). It's already proven in production, so
> the store should **reuse that knowledge, not rediscover it.**

---

## 1. The big picture

```
                 ┌──────────────────────┐
 InterFuerza ──► │  Sync job (cron)     │  6:00 AM daily: full catalog + stock
 (POS / ERP)     │  via Fixie static IP │  every 2h while open: stock refresh
                 └──────────┬───────────┘
                            │ upsert (stock & price only)
                            ▼
                 ┌──────────────────────┐      ┌───────────────────────┐
                 │  Store database      │ ◄─── │ You (admin): photos,  │
                 │  (Supabase/Postgres) │      │ descriptions, publish │
                 └──────────┬───────────┘      └───────────────────────┘
                            │ read-only
                            ▼
                 ┌──────────────────────┐
                 │  Storefront website  │  ← design from Claude Design
                 │  (Next.js on Vercel) │  ← payments added later
                 └──────────────────────┘
```

**The key rule: the website never calls InterFuerza directly.** A scheduled
sync job copies InterFuerza into our own database, and the website reads only
from that database. Here's why:

- InterFuerza is slow (pages can take 10+ seconds) and allows only
  **20 requests / 10 seconds**. Going over earns a **1-hour IP ban**, which
  would take the store *and* the dashboard down together.
- The API token stays secret on the server.
- We can add things InterFuerza doesn't have (photos, descriptions,
  "published" flags) without touching the POS.
- If InterFuerza is down, the store keeps working from the last good copy.

---

## 2. Recommended stack

| Piece | Choice | Why |
|---|---|---|
| Storefront | **Next.js (React + TypeScript)** on **Vercel** | Same language and host as the dashboard. Claude Design hands off React/HTML that drops straight in. Good SEO with server rendering. |
| Database | **Supabase** (Postgres + file storage + auth) | `@supabase/supabase-js` is already in this repo's dependencies. Free tier is enough to start. Its Storage can hold product photos. |
| Sync job | **Node/TypeScript script** run by **GitHub Actions** on a schedule (or Vercel Cron, see §4.3) | No serverless timeouts, free, logs every run, easy retry. |
| Images | Supabase Storage, or Cloudinary, behind Next.js `<Image>` | Automatic resizing/WebP. Product pages need to load fast on mobile. |
| Payments (later) | A Panama-capable gateway: e.g. **Yappy** (Banco General), **PagueloFacil**, **Tilopay**, or your bank's card gateway (BAC / Banco General) | **Stripe and Shopify Payments don't take Panama merchants.** Confirm with your bank which gateway is cheapest for you. |

**Alternative: Shopify.** If you'd rather not maintain checkout, order
management and emails yourself, Shopify does all of that. The sync job in §4
would then push stock into Shopify's Admin API instead of Supabase. The
trade-offs: a monthly fee, a third-party payment gateway (no Shopify Payments
in Panama), and less freedom with the Claude Design output. **I recommend the
custom route** because you already run this stack and the design will be custom
anyway. If the order-management side starts to feel heavy, revisit Shopify
before adding payments.

Use a **new repo** (e.g. `italstyle-store`) rather than growing the dashboard.
Copy the InterFuerza mapping code from this repo into it.

---

## 3. Data model

Fashion e-commerce works best with **one product page per style + colour**,
with a size picker on that page. Photos differ by colour, not by size.
InterFuerza already gives us exactly these pieces:

| InterFuerza field | Meaning | Store use |
|---|---|---|
| `Producto.id` | unique variant id | `variants.ifx_id` (stable link back to InterFuerza) |
| `Producto.Marca` | style code (the "SKU" in the dashboard) | `products.style_code` |
| `Producto.Category_L1` | category | `products.category` (pass through `normalizeCategory`) |
| `Producto.Category_L2` | colour | `products.color` (title-cased) |
| `Producto.Category_L3` | size | `variants.size` |
| `Producto.Nombre` | name | starting point for `products.name` |
| `Precio_Venta` → `Precio` → `PriceLists[0].Precio` | sell price | `variants.price` |
| `InStock[]` (sibling of `Producto`, **not inside it**) | per-warehouse stock: `Bodega`/`Warehouse`, `Available`, `Reserved` | `variants.stock_by_bodega`, `variants.stock_total` |

> ⚠️ Check in real data whether `Marca` already contains the colour. If it
> does, a product is just `Marca`. If not, a product is `Marca + Category_L2`.

### Tables (Supabase / Postgres)

```sql
-- One row per style+colour = one product page
create table products (
  id             uuid primary key default gen_random_uuid(),
  style_code     text not null,          -- Marca
  color          text not null,          -- Category_L2
  category       text not null,          -- normalized Category_L1
  slug           text unique not null,   -- e.g. 'camisa-lino-azul-xuom48-1428'
  -- ── Editorial fields: YOU own these; the sync NEVER overwrites them ──
  name_es        text,
  name_en        text,
  description_es text,
  description_en text,
  composition    text,                   -- '100% lino'
  care           text,
  fit            text,                   -- slim / regular
  status         text not null default 'draft',  -- draft | published | hidden
  featured       boolean default false,
  first_seen_at  timestamptz default now(),
  unique (style_code, color)
);

-- One row per size
create table variants (
  id               uuid primary key default gen_random_uuid(),
  product_id       uuid references products(id) on delete cascade,
  ifx_id           text unique not null, -- Producto.id
  size             text not null,
  size_sort        int,                  -- so 44<46<48 and S<M<L<XL<XXL<XXX sort right
  -- ── Synced fields: the sync job owns these ──
  price            numeric(10,2),
  stock_total      int not null default 0,
  stock_by_bodega  jsonb,                -- {"Tienda Multiplaza": 3, "Bodega": 5}
  stock_online     int not null default 0,  -- what the website may sell (see §5)
  last_seen_at     timestamptz,          -- last sync that saw this variant
  updated_at       timestamptz default now()
);

create table product_images (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid references products(id) on delete cascade,
  url         text not null,
  position    int default 0,             -- 0 = main image
  alt_es      text
);

-- One row per sync run: your audit trail and health check
create table sync_runs (
  id             bigserial primary key,
  kind           text,                   -- 'full' | 'stock'
  started_at     timestamptz default now(),
  finished_at    timestamptz,
  status         text,                   -- running | ok | failed | aborted
  pages          int,
  variants_seen  int,
  created        int,
  updated        int,
  zeroed         int,                    -- variants that disappeared → stock 0
  error          text
);
```

**Why split editorial and synced fields:** the daily sync must never wipe a
description or photo you spent time on. The sync only writes `price`,
`stock_*` and `last_seen_at`, and it creates new products as **`draft`**.
Nothing appears on the site until you add photos and publish it.

---

## 4. The InterFuerza sync job

### 4.1 What the API needs (learned from the dashboard)

- **Inventory only.** The store uses **only** InterFuerza's `products` action
  (catalog + stock + price). It never pulls sales or invoices.
- **Endpoint:** `POST https://app.interfuerza.com/api/v4/`
- **Header:** `x-ifx-token: <INTERFUERZA_TOKEN>`
- **Body:** `{ "class": "GET", "action": "products", "page": 1 }`
- **`page` MUST be a JSON number.** Sent as a string, InterFuerza silently
  returns page 1 forever. Guard against it: if page 2's first id equals page
  1's, abort.
- **Page size is 25.** Total pages come from `pages`/`totalPages`/`pageCount`,
  falling back to `ceil(count / 25)`. The dashboard caps this at 500 pages.
- **Product list key:** `products` → `items` → `data` → `rows`.
- **Deduplicate.** The same variant shows up on more than one page. Dedupe by
  `sku|color|size` (or by `Producto.id`), first occurrence wins.
- **Route through the Fixie static-IP proxy.**
  Use the env var `FIXIE_URL`
  (`http://fixie:<password>@<host>.usefixie.com:80`) with undici's
  `ProxyAgent`, just like `api/interfuerza.ts`. `ProxyAgent` turns the
  user:password in the URL into the `Proxy-Authorization` header by itself.
  Fixie notes:
  - Fixie sends traffic from **two static IPs**. If InterFuerza whitelists by
    IP, give them **both** (they're on the Fixie dashboard) or requests will
    fail at random.
  - Fixie plans have a **monthly request quota**. Rough usage is
    `pages per sync × 7 syncs a day × 30 days`, plus anything else that uses
    the same Fixie account.
    Run the `--dry-run` once to get the page count and check it fits your
    plan. If it's tight, cut the daytime stock refreshes before anything else.
  - A **407** error means the Fixie URL or password is wrong.
- **Rate limit: 20 req / 10 s, or a 1-hour ban.** Run the sync **slowly**:
  one request at a time, ~1 second apart (≈10 / 10 s). That leaves headroom
  for the Italstyle dashboard, which also calls InterFuerza with the same
  token and can't see the sync job.
- **Cost isn't available** from `products` (the dashboard notes this). That's
  fine for the store, which only needs price.

### 4.2 Sync algorithm

```ts
// scripts/sync-inventory.ts  (run with: npx tsx scripts/sync-inventory.ts full|stock)
import { fetch, ProxyAgent } from 'undici';
import { createClient } from '@supabase/supabase-js';

const IFX = 'https://app.interfuerza.com/api/v4/';
const dispatcher = process.env.FIXIE_URL ? new ProxyAgent(process.env.FIXIE_URL) : undefined;  // creds in URL → Proxy-Authorization
const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const GAP_MS = 1000;                       // ~10 req / 10 s, half the limit

async function ifxPage(page: number, attempt = 1): Promise<any> {
  try {
    const r = await fetch(IFX, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ifx-token': process.env.INTERFUERZA_TOKEN! },
      body: JSON.stringify({ class: 'GET', action: 'products', page }),   // page is a NUMBER
      dispatcher,
      signal: AbortSignal.timeout(60_000),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (e) {
    if (attempt >= 3) throw e;
    await sleep(5000 * attempt);           // back off, never hammer
    return ifxPage(page, attempt + 1);
  }
}

async function main(kind: 'full' | 'stock' | 'retry') {
  // 'retry' = run a full sync only if today's 6:00 full run isn't 'ok'
  if (kind === 'retry') { if (await todaysFullRunOk()) return; kind = 'full'; }
  const run = await startRun(kind);        // insert sync_runs row, status 'running'
  try {
    // 1. Page 1 → work out total pages
    const first = await ifxPage(1);
    const totalPages = resolveTotalPages(first);   // pages → count/25, cap 500

    // 2. Walk pages ONE AT A TIME with a gap (no parallel pool on the server)
    const raw = [...extractProducts(first)];
    for (let p = 2; p <= totalPages; p++) {
      await sleep(GAP_MS);
      const items = extractProducts(await ifxPage(p));
      if (p === 2 && firstId(items) === firstId(raw)) throw new Error('PAGINATION STUCK');
      raw.push(...items);
    }

    // 3. Map + dedupe (reuse mapProductPage logic, but KEEP per-bodega stock)
    const variants = dedupe(raw.map(mapVariant).filter(Boolean));

    // 4. Safety check: never trust a suspiciously small result
    const lastCount = await lastSuccessfulVariantCount();
    if (lastCount && variants.length < lastCount * 0.8)
      throw new Error(`Only ${variants.length} variants vs ${lastCount} last time — aborting, nothing changed`);

    // 5. Write
    //    full:  upsert products (create new ones as 'draft', never touch editorial
    //           fields) + upsert variants (price, stock, last_seen_at)
    //    stock: update stock/price of existing variants only
    const stats = await upsertAll(variants, kind);

    // 6. Variants InterFuerza no longer returns → stock 0 (do NOT delete:
    //    keeps photos/descriptions if the item comes back)
    stats.zeroed = await zeroMissing(run.started_at);

    await finishRun(run.id, 'ok', stats);
  } catch (e) {
    await finishRun(run.id, 'failed', { error: String(e) });
    await alert(`Store sync failed: ${e}`);   // email / WhatsApp / Slack
    process.exit(1);
  }
}
```

**Safety rules built in:**
1. **Abort on a big drop.** If InterFuerza returns 20%+ fewer items than last
   time, nothing is written. This stops an API glitch from showing your whole
   store as sold out.
2. **Never delete.** Missing items go to stock 0, so the product page and its
   photos survive restocks.
3. **New items arrive as `draft`.** Nothing goes live without photos and your
   approval.
4. **Leave non-products out.** Tailoring/alteration services, gift cards and
   anything with no stock entry or price 0 are skipped, and so is any brand
   you don't want online. Keep an explicit category allow-list.
5. **Every run is logged** in `sync_runs`. The dashboard can show "last sync:
   6:04 AM ✓" with a red badge when it fails.

### 4.3 Schedule

Panama is **UTC-5 all year (no daylight saving)**, and cron schedules run in UTC.

| Job | Panama time | Cron (UTC) | What |
|---|---|---|---|
| **Full sync** | **6:00 AM** daily | `0 11 * * *` | Whole catalog: new items, prices, stock |
| Retry | 7:00 AM | `0 12 * * *` | Runs only if the 6:00 run failed |
| **Stock refresh** | 10 AM, 12, 2, 4, 6, 8 PM | `0 15,17,19,21,23,1 * * *` | Stock + price only |

**Why 6:00 and not 8–9:** a full walk of InterFuerza takes minutes, and the API
is sometimes slow. Starting at 6:00 leaves time for a retry *and* for you to
see an alert before the store opens. It also runs when nobody has the
dashboard open, so the two never compete for the rate limit.

**Why also refresh during the day:** the physical store sells from the same
stock. With only one sync a day, a shirt sold in the store at 11 AM still shows
as available online until the next morning. Syncing every 2 hours during
opening hours keeps that window small, and staff check the shelf before
confirming each online order (§5). Adjust the hours to your real opening
times.

#### Option A — GitHub Actions (recommended)

```yaml
# .github/workflows/sync-inventory.yml
name: Sync InterFuerza inventory
on:
  schedule:
    - cron: '0 11 * * *'                 # 6:00 AM Panama — full
    - cron: '0 12 * * *'                 # 7:00 AM Panama — retry if needed
    - cron: '0 15,17,19,21,23,1 * * *'   # stock refresh while open
  workflow_dispatch:                     # "Run now" button
    inputs:
      kind: { type: choice, options: [full, stock], default: full }
concurrency: { group: ifx-sync, cancel-in-progress: false }  # never two at once
jobs:
  sync:
    runs-on: ubuntu-latest
    timeout-minutes: 45
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci
      - run: npx tsx scripts/sync-inventory.ts ${{ github.event.inputs.kind || (github.event.schedule == '0 11 * * *' && 'full') || (github.event.schedule == '0 12 * * *' && 'retry') || 'stock' }}
        env:
          INTERFUERZA_TOKEN:         ${{ secrets.INTERFUERZA_TOKEN }}
          FIXIE_URL:                 ${{ secrets.FIXIE_URL }}
          SUPABASE_URL:              ${{ secrets.SUPABASE_URL }}
          SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
```

(`retry` runs a full sync only if today's 6:00 run isn't `ok` in `sync_runs`.)

Pros: no timeout problems, free minutes, logs for every run, a manual "Run now"
button. Note that GitHub can start scheduled runs 5–15 minutes late, which is
fine here.

#### Option B — Vercel Cron

Possible, but check two limits first. **On the Hobby plan, cron runs at most
once a day and can fire any time within the hour**, so there's no daytime
stock refresh. **Function time is capped**, and a full walk takes at least
`pages × 1 s` plus InterFuerza's response time. To estimate it, see how long
the dashboard takes to load inventory. Use Vercel Cron only if you're on Pro
and the full walk fits comfortably inside the function limit.

### 4.4 Bonus: let the dashboard use the same data

Once the store database has a fresh snapshot, the dashboard's **Inventory** and
**Total Stock** views could read from it instead of walking InterFuerza every
time someone opens them. That means a faster dashboard, fewer API calls, and
less risk of a ban. Do this after the store sync has run reliably for a couple
of weeks.

---

## 5. Stop overselling (the store and website share one stock)

This is the most important business rule to settle before launch.

1. **Which warehouses count?** `InStock[]` is broken down by `Bodega`. Decide
   which ones the website may sell from (e.g. the main store + back warehouse,
   but not in-transit or a second shop). Store the full breakdown in
   `stock_by_bodega` and compute `stock_online` from the allowed ones.
2. **No safety buffer.** `stock_online = allowed_stock`: every unit
   InterFuerza reports is sellable online. Online volume is low and stock is
   deep, so overselling is very unlikely. Staff simply **confirm the item is on
   the shelf before confirming/shipping each online order**. If it was just
   sold in store, contact the customer to offer another size/colour or a
   refund. (Keep `buffer` as a config value set to `0` so it can be raised
   later without code changes.)
3. **Subtract online orders right away.** When an order is paid, lower
   `stock_online` in our database immediately. Don't wait for the next sync.
4. **Close the loop in InterFuerza.** Every online sale must also be recorded
   in InterFuerza (as an invoice) so stock and fiscal invoicing are right. To
   start, staff enter online orders in the POS by hand. Later, if InterFuerza's
   API can create invoices or reservations (ask them, see §8), automate it.

---

## 6. Content: photos, descriptions, sizes

### 6.1 Photos from Dan John's website and catalogs

- **Get written permission from Dan John first** (see §8). Then set up a
  repeatable pipeline:
- **Name files by product key** so they can be matched automatically:
  `{style_code}_{color}_{n}.jpg`, e.g. `XUOM48-1428_AZUL_1.jpg`.
  `_1` is the main image. Then the store can auto-attach images to products.
- **Catalog PDFs:** images can be pulled out of PDFs in bulk (Claude can do
  this with its PDF tools). Match them to style codes printed next to each
  photo in the catalog.
- **Keep the look consistent:** same background (white or light grey), same
  aspect ratio (**4:5 portrait** is the fashion standard), at least 1200 px on
  the long side. Background removal and upscaling tools can even out
  mismatched sources.
- **Add a "missing photos" report** to the admin/dashboard: in-stock products
  with no images, sorted by stock value. Work through that list. A product
  without a photo doesn't sell online.

### 6.2 Text InterFuerza doesn't have

`Nombre` is a POS name, not a customer-facing title. Each product needs:
- A **title and description in Spanish** (primary for Panama), plus English if
  you want tourists and expats.
- **Composition** (fabric %), **care**, and **fit** (slim/regular).
- **A size guide per category:** Italian suit/blazer sizes (44–58), trouser
  waist, shirt collar or S–XXX, shoes EU. Most apparel returns come from
  sizing confusion.

Claude can draft descriptions in bulk from the catalog text + category + colour.
You review and approve them.

### 6.3 Publish rule

A product shows on the site only when **all** of these are true:
`status = 'published'` AND it has ≥ 1 image AND price > 0 AND at least one size
with `stock_online > 0`. If it sells out, keep the page up and mark it
"Agotado", which is better for SEO than deleting it.

---

## 7. Design with Claude Design → build

1. In Claude Design, design the key screens: **home, category listing (with
   filters for size/colour/price), product page (gallery, size picker, size
   guide, stock state), cart, checkout, order confirmation, about/store
   location**, plus mobile versions. Most Panama traffic will be mobile and
   come from Instagram/WhatsApp.
2. Export or hand off the design to Claude Code to implement in the Next.js
   app, wired to the Supabase tables above.
3. Present it as an **authorized Dan John retailer**: Italstyle branding with
   Dan John as the brand you carry. Don't copy Dan John's own site so closely
   that it reads as their official store.

---

## 8. What you're missing (my recommendations)

### Must settle before launch
- [ ] **Dan John's permission, in writing.** Ask them to confirm that: (a) you
      may **sell online** (brand agreements often limit online sales, territory
      or minimum prices), (b) you may **use their photos and catalog images**,
      and (c) how you may use their **name and logo**. This is the biggest
      risk in the plan: without it they can demand you take images down.
- [ ] **Questions for InterFuerza:**
      1. Can the API **create invoices or stock reservations** (so online
         orders update the POS automatically)?
      2. Is there a **"modified since" filter or webhook** for products/stock
         (so the sync doesn't walk every page each time)?
      3. Is the **20 req / 10 s limit per IP or per token**, and can the store
         get its own token?
      4. Which `Bodega` names exist, and what does `Reserved` mean in practice?
- [ ] **Electronic invoicing (Panama DGI factura electrónica).** Online sales
      need a fiscal invoice like store sales do, which is another reason every
      online order must go through InterFuerza. Confirm with your accountant.
- [ ] **ITBMS (7%).** Decide whether website prices include tax (usual for
      consumers) and make sure the price from InterFuerza matches that.
- [ ] **Legal pages:** terms of sale, **returns/exchanges policy** (ACODECO
      consumer rules), **privacy policy** (Panama's Ley 81 de 2019 on personal
      data), shipping policy. Have a local lawyer review them.

### Operations
- [ ] **Delivery:** Panama City delivery (own driver or a courier), interior
      provinces via courier, and **in-store pickup** ("Compra online, retira en
      tienda"), which is cheap and brings people into the store. Set prices and
      delivery times per zone.
- [ ] **Exchanges:** size swaps will be the most common request. Make them easy
      (in store or by courier pickup).
- [ ] **Who handles online orders day to day?** Someone checks the item is on
      the shelf, picks, packs, enters the order in InterFuerza and answers
      questions. Name a person and a
      daily routine.
- [ ] **Order notifications:** email to the customer (confirmation, shipped)
      and to you (new order). Use a transactional email service such as Resend
      or Postmark.

### Sales channels and growth
- [ ] **WhatsApp:** a "Consultar por WhatsApp" button on every product, with a
      pre-filled message naming the item and size. Many Panama customers will
      ask before buying.
- [ ] **Instagram/Facebook Shop + Google Shopping:** the same database can
      generate a product feed (`/feed.xml`) so your stock shows up in the
      Instagram shop and Google Shopping results automatically.
- [ ] **Domain + professional email** (e.g. `italstyle.com.pa`).
- [ ] **Analytics:** Google Analytics 4 + Meta Pixel from day one, so you know
      which products and ads sell.
- [ ] **SEO basics:** Spanish product titles, clean URLs (`/camisas/lino-azul`),
      alt text on images, sitemap.

### Technical
- [ ] **Sync monitoring:** an alert (email/WhatsApp) when a sync fails, and a
      "last sync" status in the dashboard.
- [ ] **Secrets:** `INTERFUERZA_TOKEN`, `FIXIE_URL` and the Supabase
      service key live only in GitHub/Vercel secrets, never in the website
      code.
- [ ] **Backups:** Supabase daily backups, and keep the original photo files
      somewhere safe (Google Drive).
- [ ] **Payment gateway:** start the merchant application early. Bank
      approvals in Panama can take weeks.

---

## 9. Build order

| Phase | What | Done when |
|---|---|---|
| **0. Permissions** | Dan John written OK; InterFuerza questions answered; pick payment gateway and apply | Answers in hand |
| **1. Data foundation** ← *start here* | New repo, Supabase tables, sync script, GitHub Actions schedule, `sync_runs` monitoring | Database matches InterFuerza every morning for a week with no failed runs |
| **2. Catalog enrichment** | Photo pipeline, auto-match by filename, descriptions, size guides, simple admin to publish/hide | Top ~50 best-selling in-stock styles have photos + text |
| **3. Storefront** | Claude Design → Next.js: home, listings, product pages, WhatsApp button. Launch as **catalog only, no checkout**: customers order via WhatsApp | Site live and indexed |
| **4. Checkout** | Cart, payment gateway, order emails, stock decrement, delivery/pickup options, legal pages | First real paid order processed end to end |
| **5. Growth** | Instagram/Google Shopping feeds, analytics, dashboard reads from store DB, automate orders into InterFuerza (if their API allows) | — |

**Tip:** Phase 3 (catalog + WhatsApp, no checkout) can go live weeks before
payments are ready. It tests the sync, photos and demand with very little risk.
