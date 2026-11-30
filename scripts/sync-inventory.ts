/**
 * InterFuerza → Supabase inventory sync (ECOMMERCE_PLAN.md §4).
 * INVENTORY ONLY: uses InterFuerza's `products` action. Never sales/invoices.
 *
 *   npx tsx scripts/sync-inventory.ts full    # catalog: new products (draft) + price + stock
 *   npx tsx scripts/sync-inventory.ts stock   # price + stock of existing variants only
 *   npx tsx scripts/sync-inventory.ts retry   # full, but only if today's full run isn't 'ok'
 *
 * Flags:
 *   --dry-run        fetch + map everything, print a report, write NOTHING
 *                    (no Supabase needed). Saves the report to tmp/.
 *   --max-pages N    dry run only: stop after N pages (quick connection test)
 *   --force          skip the "20% drop" safety check (after you've checked why)
 *   --no-proxy       connect directly instead of through Fixie (local testing only)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  EXCLUDED_KEYWORDS, EXCLUDED_STYLE_PREFIXES, ALLOWED_CATEGORIES, MAX_DROP_FRACTION,
  MAX_PAGES, ONLINE_STOCK_BUFFER, REQUEST_GAP_MS, STYLE_ALIASES, SYNCS_PER_DAY, resolveAllowedBodegas,
} from '../src/config/sync';
import { InterFuerzaClient } from '../src/lib/interfuerza/client';
import { dedupe, mapVariant, type MapRules } from '../src/lib/interfuerza/mapping';
import type { MappedVariant, SkippedItem } from '../src/lib/interfuerza/types';
import {
  abortStaleRuns, createDb, finishRun, lastSuccessfulVariantCount, startRun,
  todaysFullRunOk, writeVariants, zeroMissing, type SyncKind,
} from '../src/lib/sync/db';
import { buildSummary, formatSummary } from '../src/lib/sync/summary';

// ─── CLI ─────────────────────────────────────────────────────────────────────

interface Args {
  mode: SyncKind | 'retry';
  dryRun: boolean;
  maxPages: number | null;
  force: boolean;
  noProxy: boolean;
}

function usage(msg: string): never {
  console.error(`${msg}\nUsage: tsx scripts/sync-inventory.ts <full|stock|retry> [--dry-run] [--max-pages N] [--force] [--no-proxy]`);
  process.exit(2);
}

function parseArgs(argv: string[]): Args {
  const args: Args = { mode: 'full', dryRun: false, maxPages: null, force: false, noProxy: false };
  let modeSeen = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--force') args.force = true;
    else if (a === '--no-proxy') args.noProxy = true;
    else if (a === '--max-pages' || a.startsWith('--max-pages=')) {
      const v = a.includes('=') ? a.split('=')[1] : argv[++i];
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1) usage(`--max-pages needs a whole number ≥ 1, got "${v}"`);
      args.maxPages = n;
    } else if (a === 'full' || a === 'stock' || a === 'retry') {
      if (modeSeen) usage('Only one mode allowed.');
      args.mode = a; modeSeen = true;
    } else usage(`Unknown argument "${a}".`);
  }
  if (args.maxPages && !args.dryRun) {
    usage('--max-pages only works with --dry-run: a partial walk would zero out every item it didn\'t reach.');
  }
  return args;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);

function loadLocalEnv(): void {
  // Local runs: read .env.local / .env. Real env vars (GitHub secrets) win.
  for (const f of ['.env.local', '.env']) {
    try { process.loadEnvFile(f); } catch { /* not there: fine */ }
  }
}

function requireEnv(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) {
    console.error(`Missing env var ${name}. Put it in .env.local (local) or GitHub → Settings → Secrets and variables → Actions.`);
    process.exit(2);
  }
  return v;
}

async function alert(text: string): Promise<void> {
  console.error(text);
  const url = process.env.ALERT_WEBHOOK_URL?.trim();
  if (!url) return;
  try {
    await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(10_000) });
  } catch (e) {
    console.error(`(alert webhook failed: ${String(e)})`);
  }
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  loadLocalEnv();

  const token = requireEnv('INTERFUERZA_TOKEN');
  const proxyUrl = args.noProxy ? undefined : requireEnv('FIXIE_URL');
  if (args.noProxy) log('⚠ --no-proxy: connecting to InterFuerza directly, NOT through Fixie.');

  const db = args.dryRun ? null : createDb(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'));

  let kind: SyncKind;
  if (args.mode === 'retry') {
    if (db && await todaysFullRunOk(db)) {
      log('Retry: today\'s 6:00 full sync already succeeded. Nothing to do.');
      return;
    }
    log('Retry: no successful full sync today, running a full sync now.');
    kind = 'full';
  } else {
    kind = args.mode;
  }

  const allowedBodegas = resolveAllowedBodegas();
  if (!allowedBodegas) log('⚠ ALLOWED_BODEGAS not configured: every bodega counts toward stock_online. Set it in src/config/sync.ts.');
  const rules: MapRules = {
    allowedCategories: ALLOWED_CATEGORIES,
    excludedKeywords: EXCLUDED_KEYWORDS,
    excludedStylePrefixes: EXCLUDED_STYLE_PREFIXES,
    allowedBodegas,
    buffer: ONLINE_STOCK_BUFFER,
    styleAliases: STYLE_ALIASES,
  };

  const seenAt = new Date().toISOString();
  let runId: number | null = null;
  if (db) {
    await abortStaleRuns(db);
    runId = await startRun(db, kind, seenAt);
  }
  log(`${args.dryRun ? 'DRY RUN' : `Run #${runId}`}: ${kind} sync started${proxyUrl ? ' (via Fixie)' : ''}.`);

  let pages: number | undefined;
  let variantsSeen: number | undefined;
  try {
    // 1–2. Walk InterFuerza one page at a time
    const client = new InterFuerzaClient({ token, proxyUrl, gapMs: REQUEST_GAP_MS, log });
    const t0 = Date.now();
    const maxPages = Math.min(MAX_PAGES, args.maxPages ?? MAX_PAGES);
    const walk = await client.walkAllPages(maxPages);
    pages = walk.pagesFetched;
    const mbDecoded = (walk.bytesDecoded / 1_048_576).toFixed(1);
    log(`Downloaded ${walk.requests} pages, ${walk.bytesWire != null ? `${(walk.bytesWire / 1_048_576).toFixed(1)} MB` : `compressed (${walk.contentEncodings.join(', ')}), ${mbDecoded} MB decoded`} via ${client.viaProxy ? 'Fixie' : 'direct connection'}.`);

    // 3. Map, filter, dedupe
    const kept: MappedVariant[] = [];
    const skipped: SkippedItem[] = [];
    for (const item of walk.items) {
      const r = mapVariant(item, rules);
      if (r.ok) kept.push(r.variant);
      else { const { ok: _ok, ...item } = r; skipped.push(item); }
    }
    const deduped = dedupe(kept, ONLINE_STOCK_BUFFER);
    const variants = deduped.variants;
    variantsSeen = variants.length;
    log(`Mapped ${walk.items.length} raw items → ${variants.length} variants (${skipped.length} skipped, ${deduped.repeatedIds} repeats, ${deduped.keyCollisions.length} sizes merged from duplicate records).`);

    if (args.dryRun) {
      // Two extra read-only requests to show what InterFuerza's own online-store
      // data looks like. A missing token permission is reported, not fatal.
      log('Checking warehouses and products-eshop (one request each)…');
      const probes = { warehouses: await client.probe('warehouses'), eshop: await client.probe('products-eshop') };
      const summary = buildSummary({
        probes,
        walk, kept, dedupe: deduped, skipped, allowedBodegas, buffer: ONLINE_STOCK_BUFFER,
        syncsPerDay: SYNCS_PER_DAY, elapsedMs: Date.now() - t0, viaProxy: client.viaProxy,
        capped: walk.reportedPages > walk.pagesFetched,
      });
      console.log(formatSummary(summary, walk.items.slice(0, 2)));
      mkdirSync('tmp', { recursive: true });
      const file = join('tmp', `dry-run-${seenAt.replace(/[:.]/g, '-')}.json`);
      writeFileSync(file, JSON.stringify({ summary, variants, skipped }, null, 2));
      console.log(`\nFull report + every mapped variant saved to ${file} (gitignored). Nothing was written to the database.`);
      return;
    }
    if (!db || runId == null) throw new Error('unreachable: no database');

    // 4. Safety: never trust a suspiciously small result
    if (variants.length === 0) {
      await finishRun(db, runId, 'aborted', { pages, variants_seen: 0, error: 'InterFuerza returned no usable variants. Nothing changed.' });
      await alert('Store sync ABORTED: InterFuerza returned no usable variants. Nothing changed.');
      process.exit(1);
    }
    const lastCount = await lastSuccessfulVariantCount(db);
    if (lastCount && variants.length < lastCount * (1 - MAX_DROP_FRACTION)) {
      const msg = `Only ${variants.length} variants vs ${lastCount} last time (>${MAX_DROP_FRACTION * 100}% drop). Aborting, nothing changed. If this is expected, re-run with --force.`;
      if (!args.force) {
        await finishRun(db, runId, 'aborted', { pages, variants_seen: variants.length, error: msg });
        await alert(`Store sync ABORTED: ${msg}`);
        process.exit(1);
      }
      log(`⚠ --force: ignoring safety check. ${msg}`);
    }

    // 5. Write (new products as draft; synced variant fields only)
    const w = await writeVariants(db, variants, kind, seenAt);
    log(`Wrote: ${w.createdProducts} new products (draft), ${w.createdVariants} new variants, ${w.updatedVariants} updated${w.skippedNew ? `, ${w.skippedNew} new variants left for the next full sync` : ''}.`);

    // 6. Variants InterFuerza no longer returns → stock 0 (never deleted)
    const zeroed = await zeroMissing(db, seenAt);
    log(`Zeroed ${zeroed} variants InterFuerza no longer returns.`);

    await finishRun(db, runId, 'ok', {
      pages, variants_seen: variants.length,
      created: w.createdProducts + w.createdVariants, updated: w.updatedVariants, zeroed,
    });
    log(`Run #${runId} ok.`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (db && runId != null) {
      try { await finishRun(db, runId, 'failed', { pages, variants_seen: variantsSeen, error: msg.slice(0, 2000) }); }
      catch (e2) { console.error(`(could not record failure in sync_runs: ${String(e2)})`); }
    }
    await alert(`Store sync FAILED (${kind}${args.dryRun ? ', dry run' : ''}): ${msg}`);
    process.exit(1);
  }
}

main();
