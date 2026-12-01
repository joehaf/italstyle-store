/**
 * Which InterFuerza code a sold size comes from. A merged product
 * (MERGED_STYLES) has the stock of several codes per size; units are taken
 * from the codes in sell order (oldest stock first).
 */
export interface RefStock { ref: string; item: string | null; stock: number }
export interface Pick { ref: string; item: string | null; qty: number }

export function allocate(refs: readonly RefStock[], qty: number): { picks: Pick[]; short: number } {
  const picks: Pick[] = [];
  let left = Math.max(0, Math.floor(qty));
  for (const r of refs) {
    if (left <= 0) break;
    const take = Math.min(left, Math.max(0, r.stock));
    if (take > 0) { picks.push({ ref: r.ref, item: r.item, qty: take }); left -= take; }
  }
  return { picks, short: left };
}

/** "CONG80-R300" or "CONG80-R300 ×1 + CONG86-R330 ×1". */
export function picksLabel(picks: readonly Pick[]): string {
  if (picks.length === 1) return picks[0].ref;
  return picks.map(p => `${p.ref} ×${p.qty}`).join(' + ');
}
