/**
 * InterFuerza client for the sync job. INVENTORY ONLY: the sync sends only
 * `products`; the dry run may also read `warehouses` and `products-eshop`
 * once each. Any other action (sales, invoices…) is refused in code.
 *
 * Proven rules from the dashboard (interfuerza-inventory-answers.md):
 *   - POST https://app.interfuerza.com/api/v4/ with header x-ifx-token
 *   - body { class: 'GET', action: 'products', page: <NUMBER> }. A string page
 *     silently returns page 1 forever.
 *   - 25 items per page; total from pages/totalPages/pageCount, else count/25
 *   - 20 requests / 10 s or a 1-hour IP ban → one request at a time, ~1 s apart
 *   - outbound traffic goes through the Fixie static-IP proxy (undici ProxyAgent)
 */
import { fetch, ProxyAgent, type Dispatcher } from 'undici';
import { ifxIdOf } from './mapping';
import type { IfxProduct } from './types';

export const IFX_URL = 'https://app.interfuerza.com/api/v4/';
export const PAGE_SIZE = 25;
const REQUEST_TIMEOUT_MS = 60_000;
const RETRY_BACKOFF_MS = [5_000, 10_000];   // 3 attempts total, never hammer

/** An error that retrying won't fix (bad token, bad proxy password, rate-limited). */
export class FatalIfxError extends Error {}

/** The only InterFuerza actions this client will ever send. All read-only inventory data. */
export const ALLOWED_ACTIONS = ['products', 'warehouses', 'products-eshop'] as const;
export type IfxAction = (typeof ALLOWED_ACTIONS)[number];

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export interface IfxClientOptions {
  token: string;
  /** http://fixie:<password>@<host>.usefixie.com:80, or undefined for a direct connection. */
  proxyUrl?: string;
  gapMs: number;
  log?: (msg: string) => void;
  /** Only for tests against a local mock server. Defaults to IFX_URL. */
  url?: string;
}

export interface WalkResult {
  totalPages: number;
  /** Total pages InterFuerza reports before our cap/--max-pages. */
  reportedPages: number;
  pagesFetched: number;
  requests: number;
  /** Decoded JSON size of all pages. */
  bytesDecoded: number;
  /** Bytes on the wire, from Content-Length (null if the server didn't send it). */
  bytesWire: number | null;
  contentEncodings: string[];
  items: IfxProduct[];
  emptyPages: number[];
  firstPageKeys: string[];
  firstPageMeta: Record<string, unknown>;
}

export function extractProducts(raw: Record<string, unknown>): IfxProduct[] {
  const list = raw['products'] ?? raw['items'] ?? raw['data'] ?? raw['rows'];
  return Array.isArray(list) ? (list as IfxProduct[]) : [];
}

/** Same field order as the dashboard: explicit page count first, then count / 25. */
export function resolveTotalPages(raw: Record<string, unknown>): number {
  const rawPages = raw['pages'] ?? raw['totalPages'] ?? raw['pageCount'] ?? raw['page_count'];
  const rawCount = raw['count'] ?? raw['total'] ?? raw['totalCount'] ?? raw['total_count'];
  if (rawPages != null && Number(rawPages) > 0) return Math.floor(Number(rawPages));
  if (rawCount != null && Number(rawCount) > 0) return Math.ceil(Number(rawCount) / PAGE_SIZE);
  return 1;
}

export class InterFuerzaClient {
  private readonly dispatcher: Dispatcher | undefined;
  private lastRequestAt = 0;
  requests = 0;
  bytesDecoded = 0;
  bytesWire = 0;
  private wireUnknown = false;
  private encodings = new Set<string>();

  constructor(private readonly opts: IfxClientOptions) {
    // ProxyAgent turns the user:password in the URL into Proxy-Authorization.
    // HTTPS through Fixie is one CONNECT tunnel per connection, and Fixie's plan
    // quota counts tunnels (it can't see the requests inside). One connection,
    // kept alive between pages, so a whole sync uses as few tunnels as possible.
    this.dispatcher = opts.proxyUrl
      ? new ProxyAgent({ uri: opts.proxyUrl, connections: 1, keepAliveTimeout: 30_000, keepAliveMaxTimeout: 60_000 })
      : undefined;
  }

  get viaProxy(): boolean { return !!this.dispatcher; }

  /** Wait so request STARTS are at least gapMs apart (also covers retries). */
  private async pace(): Promise<void> {
    const wait = this.lastRequestAt + this.opts.gapMs - Date.now();
    if (wait > 0) await sleep(wait);
    this.lastRequestAt = Date.now();
  }

  private async requestOnce(page: number, action: IfxAction = 'products'): Promise<Record<string, unknown>> {
    if (!ALLOWED_ACTIONS.includes(action)) throw new FatalIfxError(`Refusing InterFuerza action "${action}": inventory only.`);
    await this.pace();
    this.requests++;
    const body = JSON.stringify(action === 'warehouses' ? { class: 'GET', action } : { class: 'GET', action, page });  // page is a NUMBER

    let res;
    try {
      res = await fetch(this.opts.url ?? IFX_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ifx-token': this.opts.token },
        body,
        dispatcher: this.dispatcher,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      // undici hides the real reason (ECONNREFUSED, TLS, proxy refusal) in err.cause.
      // Walk the whole cause chain: undici nests the useful part 2+ levels deep.
      const causes: string[] = [];
      for (let c = (err as { cause?: unknown }).cause, d = 0; c != null && d < 5; d++) {
        causes.push(c instanceof Error ? `${c.name}: ${c.message}` : String(c));
        c = c instanceof Error ? (c as { cause?: unknown }).cause : undefined;
      }
      const causeText = causes.join(' ← ');
      // A Fixie login failure surfaces as a thrown error, not a response:
      // "Proxy response (407) !== 200 when HTTP Tunneling".
      if (/\b407\b|proxy auth/i.test(causeText)) {
        throw new FatalIfxError(`Fixie proxy rejected the login (HTTP 407). Check FIXIE_URL: user, password and host. (${causeText})`);
      }
      const name = (err as Error).name;
      const what = name === 'TimeoutError' || name === 'AbortError'
        ? `timed out after ${REQUEST_TIMEOUT_MS / 1000}s`
        : `${String(err)}${causeText ? ` (cause: ${causeText})` : ''}`;
      throw new Error(`page ${page}: network error${this.viaProxy ? ' via Fixie' : ''}: ${what}`);
    }

    const text = await res.text();
    this.bytesDecoded += Buffer.byteLength(text);
    const wire = Number(res.headers.get('content-length'));
    if (Number.isFinite(wire) && wire > 0 && !res.headers.get('content-encoding')) this.bytesWire += wire;
    else if (res.headers.get('content-encoding')) this.wireUnknown = true;  // undici decodes; compressed size not exposed
    else this.bytesWire += Buffer.byteLength(text);
    this.encodings.add(res.headers.get('content-encoding') ?? 'none');
    if (res.status === 407) {
      throw new FatalIfxError('Fixie proxy rejected the login (HTTP 407). Check FIXIE_URL: user, password and host.');
    }
    if (res.status === 429) {
      throw new FatalIfxError('InterFuerza rate limit hit (HTTP 429). Stopping now to avoid the 1-hour IP ban. Is the dashboard loading at the same time?');
    }
    if (res.status === 401 || res.status === 403) {
      throw new FatalIfxError(`InterFuerza refused the request (HTTP ${res.status}). Check INTERFUERZA_TOKEN, and that InterFuerza whitelists BOTH Fixie IPs. Body: ${text.slice(0, 300)}`);
    }
    if (!res.ok) throw new Error(`page ${page}: HTTP ${res.status} ${res.statusText}: ${text.slice(0, 300)}`);

    try {
      const json = JSON.parse(text);
      if (json === null || typeof json !== 'object' || Array.isArray(json)) {
        throw new Error('not a JSON object');
      }
      return json as Record<string, unknown>;
    } catch {
      throw new Error(`page ${page}: InterFuerza returned non-JSON: ${text.slice(0, 300)}`);
    }
  }

  async getProductsPage(page: number): Promise<Record<string, unknown>> {
    if (!Number.isInteger(page) || page < 1) throw new Error(`invalid page ${page}`);
    let lastErr: unknown;
    for (let attempt = 0; attempt <= RETRY_BACKOFF_MS.length; attempt++) {
      if (attempt > 0) {
        const delay = RETRY_BACKOFF_MS[attempt - 1];
        this.opts.log?.(`  retry ${attempt}/${RETRY_BACKOFF_MS.length} for page ${page} in ${delay / 1000}s: ${String(lastErr)}`);
        await sleep(delay);
      }
      try {
        return await this.requestOnce(page);
      } catch (err) {
        if (err instanceof FatalIfxError) throw err;
        lastErr = err;
      }
    }
    throw lastErr;
  }

  /**
   * Dry run only: one request, no retries. Returns the response, or the error
   * message (e.g. the token lacks that permission) instead of throwing.
   */
  async probe(action: Exclude<IfxAction, 'products'>): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
    try {
      return { ok: true, data: await this.requestOnce(1, action) };
    } catch (err) {
      if (err instanceof FatalIfxError && /429|407/.test(err.message)) throw err;
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /**
   * Walk every page, ONE AT A TIME (no parallel pool on the server).
   * Throws if page 2 starts with the same product as page 1 (page param ignored).
   */
  async walkAllPages(maxPages: number): Promise<WalkResult> {
    const log = this.opts.log ?? (() => {});
    const first = await this.getProductsPage(1);
    const firstItems = extractProducts(first);
    const firstPageKeys = Object.keys(first);
    const firstPageMeta: Record<string, unknown> = {};
    for (const k of ['count', 'total', 'totalCount', 'total_count', 'pages', 'totalPages', 'pageCount', 'page_count', 'page']) {
      if (k in first) firstPageMeta[k] = first[k];
    }
    if (firstItems.length === 0) {
      throw new Error(`Page 1 has no products. Response keys: ${firstPageKeys.join(', ')}. Body starts: ${JSON.stringify(first).slice(0, 300)}`);
    }

    const reportedPages = resolveTotalPages(first);
    const totalPages = Math.min(reportedPages, maxPages);
    log(`Page 1: ${firstItems.length} items. InterFuerza reports ${reportedPages} pages (${JSON.stringify(firstPageMeta)}); walking ${totalPages}.`);

    const items: IfxProduct[] = [...firstItems];
    const emptyPages: number[] = [];
    const firstId = ifxIdOf(firstItems[0]);
    const started = Date.now();

    for (let p = 2; p <= totalPages; p++) {
      const pageItems = extractProducts(await this.getProductsPage(p));
      if (p === 2 && firstId && ifxIdOf(pageItems[0]) === firstId) {
        throw new Error('PAGINATION STUCK: page 2 starts with the same product as page 1, so InterFuerza ignored the page number. Aborting; nothing was written.');
      }
      if (pageItems.length === 0) emptyPages.push(p);
      items.push(...pageItems);
      if (p % 10 === 0 || p === totalPages) {
        const secs = (Date.now() - started) / 1000;
        const eta = Math.round((secs / (p - 1)) * (totalPages - p));
        log(`Page ${p}/${totalPages} · ${items.length} items · ${Math.round(secs)}s elapsed${p < totalPages ? ` · ~${eta}s left` : ''}`);
      }
    }

    return {
      totalPages, reportedPages, pagesFetched: totalPages, requests: this.requests, items, emptyPages, firstPageKeys, firstPageMeta,
      bytesDecoded: this.bytesDecoded, bytesWire: this.wireUnknown ? null : this.bytesWire, contentEncodings: [...this.encodings],
    };
  }
}
