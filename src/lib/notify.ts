import 'server-only';

/**
 * Push notification to the team's phones when an order is paid, through
 * ntfy (free app for iPhone/Android, no account): install "ntfy", subscribe
 * to your private topic, and set in Vercel
 *   ORDER_NOTIFY_URL=https://ntfy.sh/<your-private-topic>
 * Anyone who knows the topic name can read it, so the message carries no
 * customer details: order number, total and delivery type only.
 */
export async function notifyOrderPaid(o: { id: string; number: number; total: number; delivery: string; items: Array<{ qty: number }> }, siteUrl?: string): Promise<void> {
  const url = process.env.ORDER_NOTIFY_URL?.trim();
  if (!url) return;
  const units = o.items.reduce((s, i) => s + i.qty, 0);
  const body = `Pedido DJ-${o.number} · $${o.total.toFixed(2)} · ${units} artículo${units === 1 ? '' : 's'} · ${o.delivery === 'pickup' ? 'Retiro en tienda' : 'Envío a domicilio'}`;
  const headers: Record<string, string> = { Title: 'Nuevo pedido pagado', Tags: 'shopping_bags', Priority: 'high' };
  if (siteUrl) headers.Click = `${siteUrl.replace(/\/$/, '')}/admin/pedidos`;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    await fetch(url, { method: 'POST', body, headers, signal: ctrl.signal });
    clearTimeout(t);
  } catch (e) {
    console.warn('[notify] failed', String(e));   // never block the order on a notification
  }
}
