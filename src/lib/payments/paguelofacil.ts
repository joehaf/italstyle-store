import 'server-only';

/**
 * PagueloFácil "Enlace de Pago" (offsite checkout): the customer types the
 * card on PagueloFácil's own page, so card data never reaches this site.
 * Docs: https://developers.paguelofacil.com/guias/enlace-de-pago
 *
 * Vercel environment variables (server only, never NEXT_PUBLIC_):
 *   PAGUELOFACIL_CCLW          web code ("CCLW") of the merchant
 *   PAGUELOFACIL_ACCESS_TOKEN  API access token, used to verify payments
 *   PAGUELOFACIL_ENV           'sandbox' (default) or 'production'
 * Sandbox and production have different credentials.
 */

export type PfEnv = 'sandbox' | 'production';

export interface PfConfig { env: PfEnv; cclw: string; token: string; linkUrl: string; apiUrl: string }

export function pfConfig(env: Record<string, string | undefined> = process.env): PfConfig | null {
  const cclw = env.PAGUELOFACIL_CCLW?.trim();
  const token = env.PAGUELOFACIL_ACCESS_TOKEN?.trim();
  if (!cclw || !token) return null;
  const prod = env.PAGUELOFACIL_ENV?.trim().toLowerCase() === 'production';
  return {
    env: prod ? 'production' : 'sandbox',
    cclw,
    token,
    linkUrl: prod ? 'https://secure.paguelofacil.com/LinkDeamon.cfm' : 'https://sandbox.paguelofacil.com/LinkDeamon.cfm',
    apiUrl: prod ? 'https://admin.paguelofacil.com' : 'https://sandbox.paguelofacil.com',
  };
}

/** RETURN_URL and PF_CF travel hex-encoded. */
export const toHex = (s: string) => Buffer.from(s, 'utf8').toString('hex').toUpperCase();

export interface LinkRequest { amount: number; tax?: number; description: string; returnUrl: string; orderId: string; expiresIn?: number }

/** One-time payment link (new one per attempt). Returns the checkout URL and link code. */
export async function createPaymentLink(cfg: PfConfig, r: LinkRequest, fetchImpl: typeof fetch = fetch): Promise<{ url: string; code: string }> {
  const body = new URLSearchParams({
    CCLW: cfg.cclw,
    CMTN: r.amount.toFixed(2),
    ...(r.tax ? { CTAX: r.tax.toFixed(2) } : {}),   // ITBMS included in CMTN
    CDSC: r.description.slice(0, 150),
    RETURN_URL: toHex(r.returnUrl),
    PARM_1: r.orderId,
    EXPIRES_IN: String(r.expiresIn ?? 3600),
  });
  const res = await fetchImpl(cfg.linkUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: '*/*' },
    body: body.toString(),
    cache: 'no-store',
  });
  const text = await res.text();
  let json: { success?: boolean; data?: { url?: string; code?: string }; headerStatus?: { code?: number; description?: string } } = {};
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  const url = json.data?.url;
  if (!res.ok || !json.success || !url) {
    const why = json.headerStatus ? `${json.headerStatus.code} ${json.headerStatus.description ?? ''}` : `HTTP ${res.status}`;
    throw new Error(`PagueloFácil link: ${why}`.trim());
  }
  return { url, code: json.data?.code ?? '' };
}

/** A transaction as returned by MerchantTransactions (field names vary a little; read defensively). */
export type PfTx = Record<string, unknown>;

/** Look a payment up by its operation code (codOper / "Oper"). */
export async function getTransaction(cfg: PfConfig, codOper: string, fetchImpl: typeof fetch = fetch): Promise<PfTx | null> {
  const url = new URL('/PFManagementServices/api/v1/MerchantTransactions', cfg.apiUrl);
  url.searchParams.set('filter', `codOper::${codOper}`);
  // The management API takes the raw token, without "Bearer".
  const res = await fetchImpl(url, { headers: { Authorization: cfg.token, Accept: 'application/json' }, cache: 'no-store' });
  if (!res.ok) throw new Error(`PagueloFácil lookup: HTTP ${res.status}`);
  const json = await res.json() as { data?: unknown; success?: boolean };
  const data = json.data;
  const list = Array.isArray(data) ? data : Array.isArray((data as { data?: unknown })?.data) ? (data as { data: unknown[] }).data : data ? [data] : [];
  const tx = list.find(t => t && typeof t === 'object' && String((t as PfTx).codOper ?? '') === codOper) ?? list[0];
  return tx && typeof tx === 'object' ? tx as PfTx : null;
}

const CREDITED = new Set(['AUTH_CAPTURE', 'CAPTURE', 'RECURRENT']);

/**
 * Is this transaction an approved payment of exactly this order?
 * Per PagueloFácil: status 1 = approved; only AUTH_CAPTURE / CAPTURE /
 * RECURRENT move money (AUTH, 3DS, REVERSE… do not).
 */
export function txPaysOrder(tx: PfTx, order: { number: number; total: number }): { ok: boolean; reason: string } {
  const status = Number(tx.status ?? tx.txStatus);
  if (status !== 1) return { ok: false, reason: `status ${String(tx.status ?? tx.txStatus ?? '?')}` };
  const op = String(tx.operationType ?? '').toUpperCase();
  if (op && !CREDITED.has(op)) return { ok: false, reason: `operation ${op}` };
  const amount = Number(tx.totalPay ?? tx.amount ?? tx.txAmount ?? tx.requestPayAmount ?? tx.authAmount);
  if (!Number.isFinite(amount) || Math.abs(amount - order.total) > 0.009) return { ok: false, reason: `amount ${String(amount)} ≠ ${order.total}` };
  const desc = String(tx.description ?? tx.CDSC ?? '');
  if (desc && !desc.includes(orderLabel(order.number))) return { ok: false, reason: 'description does not name this order' };
  return { ok: true, reason: 'approved' };
}

export const orderLabel = (n: number) => `DJ-${n}`;
/** "Pedido DJ-1001" in a description → 1001 */
export function orderNumberIn(text: string): number | null {
  const m = /DJ-(\d{3,})/.exec(text);
  return m ? Number(m[1]) : null;
}
