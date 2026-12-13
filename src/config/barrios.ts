/**
 * Checkout: the "Barrio o corregimiento" list for home delivery. Delivery is
 * only within Ciudad de Panamá (STORE.shippingArea): the corregimientos of the
 * district of Panamá plus well-known barrios, alphabetical. Add or remove names
 * freely; the customer can always pick "Otro" and write it in the address.
 */
export const DELIVERY_COUNTRY = 'Panamá';
export const DELIVERY_CITY = 'Ciudad de Panamá';

export const BARRIOS: string[] = [
  '24 de Diciembre', 'Albrook', 'Alcalde Díaz', 'Altos de Panamá', 'Altos del Golf', 'Amador', 'Ancón',
  'Balboa', 'Bella Vista', 'Betania', 'Boca La Caja', 'Caimitillo', 'Calidonia', 'Campo Alegre',
  'Cárdenas', 'Carrasquilla', 'Casco Antiguo', 'Chanis', 'Chilibre', 'Clayton', 'Coco del Mar',
  'Condado del Rey', 'Corozal', 'Costa del Este', 'Curundú', 'Don Bosco', 'Dos Mares', 'El Bosque',
  'El Cangrejo', 'El Carmen', 'El Chorrillo', 'El Dorado', 'Ernesto Córdoba Campos', 'Hato Pintado',
  'Juan Díaz', 'La Cresta', 'La Locería', 'Las Cumbres', 'Las Garzas', 'Las Mañanitas', 'Llano Bonito',
  'Los Ángeles', 'Los Pueblos', 'Marbella', 'Obarrio', 'Pacora', 'Paitilla', 'Panamá Viejo',
  'Parque Lefevre', 'Pedregal', 'Pueblo Nuevo', 'Punta Pacífica', 'Río Abajo', 'San Felipe',
  'San Francisco', 'San Martín', 'Santa Ana', 'Santa María', 'Tocumen', 'Villa de las Fuentes', 'Villa Zaita',
];

export const OTHER_BARRIO = 'Otro';

/** One line for the order: "Calle 50, Edificio X, apto 5B, Obarrio, Ciudad de Panamá, Panamá (Ref.: frente al banco)". */
export function deliveryAddress(f: { line: string; barrio: string; reference?: string }): string {
  const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
  const barrio = clean(f.barrio) === OTHER_BARRIO ? '' : clean(f.barrio);
  const ref = clean(f.reference);
  if (!clean(f.line)) return '';   // no street address: the order is refused ("Escribe la dirección de entrega")
  return [clean(f.line), barrio, DELIVERY_CITY, DELIVERY_COUNTRY].filter(Boolean).join(', ') + (ref ? ` (Ref.: ${ref})` : '');
}
