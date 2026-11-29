import type { IfxProduct } from '../src/lib/interfuerza/types';

/** A raw InterFuerza `products` item, shaped like the real API (InStock is a sibling of Producto). */
export function item(over: {
  id?: string | number; marca?: string; cat?: string; color?: string; size?: string;
  nombre?: string; precio?: string | number; stock?: Array<[string, number | string]> | null;
} = {}): IfxProduct {
  return {
    Producto: {
      id: over.id ?? '1001',
      Marca: over.marca ?? 'XUOM48-1428',
      Category_L1: over.cat ?? 'SHIRT',
      Category_L2: over.color ?? 'AZUL',
      Category_L3: over.size ?? 'L',
      Nombre: over.nombre ?? 'CAMISA LINO',
      Precio_Venta: over.precio ?? '89.00',
    },
    ...(over.stock === null ? {} : {
      InStock: (over.stock ?? [['Tienda Multiplaza', 2], ['Bodega', 3]]).map(([Bodega, Available]) => ({ Bodega, Available })),
    }),
  };
}
