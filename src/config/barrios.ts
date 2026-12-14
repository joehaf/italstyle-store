/**
 * Checkout: the delivery areas (home delivery is free, only in these areas of
 * Ciudad de Panamá). Alphabetical. Add or remove names freely: the checkout
 * list and the Envíos help page follow. Customers elsewhere are pointed to
 * WhatsApp or store pickup.
 */
export const DELIVERY_COUNTRY = 'Panamá';
export const DELIVERY_CITY = 'Ciudad de Panamá';

export const BARRIOS: string[] = [
  'Albrook', 'Altos del Golf', 'Avenida Balboa', 'Bella Vista', 'Carrasquilla', 'Casco Viejo', 'Clayton',
  'Coco del Mar', 'Costa del Este', 'El Cangrejo', 'Marbella', 'Obarrio', 'Paitilla', 'Punta Pacífica',
  'San Francisco', 'Santa María',
];

/** "Albrook, Altos del Golf, … y Santa María" */
export function deliveryAreasText(): string {
  return BARRIOS.length > 1 ? `${BARRIOS.slice(0, -1).join(', ')} y ${BARRIOS[BARRIOS.length - 1]}` : BARRIOS.join('');
}

/** One line for the order: "Calle 50, Edificio X, apto 5B, Obarrio, Ciudad de Panamá, Panamá (Ref.: frente al banco)". */
export function deliveryAddress(f: { line: string; barrio: string; reference?: string }): string {
  const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
  const ref = clean(f.reference);
  if (!clean(f.line)) return '';   // no street address: the order is refused ("Escribe la dirección de entrega")
  return [clean(f.line), clean(f.barrio), DELIVERY_CITY, DELIVERY_COUNTRY].filter(Boolean).join(', ') + (ref ? ` (Ref.: ${ref})` : '');
}
