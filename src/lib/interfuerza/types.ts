// Raw InterFuerza `products` response shapes, as documented in
// joehaf/italstyle-dashboard interfuerza-inventory-answers.md §2.

export interface IfxStockEntry {
  Warehouse?: string;
  Bodega?: string;
  Available?: number | string;
  InStock?: number | string;
  Reserved?: number | string;
}

export interface IfxProductCore {
  id?: string | number;
  Marca?: string;          // style code ("SKU" in the dashboard)
  Category_L1?: string;    // category
  Category_L2?: string;    // colour
  Category_L3?: string;    // size
  Nombre?: string;
  Precio?: string | number;
  Precio_Venta?: string | number;
}

export interface IfxProduct extends IfxProductCore {
  Producto?: IfxProductCore;   // real wrapper key
  Product?: IfxProductCore;    // fallback alias
  InStock?: IfxStockEntry[];   // SIBLING of Producto, NOT inside it
  PriceLists?: Array<{ Name?: string; Precio?: string | number }>;
}

/** One sellable size, ready to write to the `variants` table. */
export interface MappedVariant {
  ifxId: string;
  styleCode: string;
  color: string;
  category: string;        // normalized
  rawCategory: string;     // Category_L1 as InterFuerza sent it
  size: string;            // normalized (3XL/XXXL → XXX)
  sizeSort: number;
  name: string;            // Nombre (POS name)
  price: number;
  stockTotal: number;
  stockByBodega: Record<string, number>;
  stockOnline: number;
}

export type SkipReason =
  | 'no_id'
  | 'no_marca'
  | 'category_not_allowed'
  | 'excluded_keyword'
  | 'excluded_style_prefix'
  | 'price_zero'
  | 'no_stock_entry';

export type MapResult =
  | { ok: true; variant: MappedVariant }
  | { ok: false; reason: SkipReason; category: string; rawCategory: string };
