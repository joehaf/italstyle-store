// Raw InterFuerza `products` response shapes, as documented in
// joehaf/italstyle-dashboard interfuerza-inventory-answers.md §2.

// Real field names per InterFuerza's API v4 docs: WareHouse (capital H),
// Reservado, Intransit, Display. The docs also show an "Instock" spelling.
// Bodega/Warehouse/Reserved are kept as fallbacks from the dashboard's types.
export interface IfxStockEntry {
  WareHouse?: string;
  Warehouse?: string;
  Bodega?: string;
  Available?: number | string;
  InStock?: number | string;
  Instock?: number | string;
  Reservado?: number | string;
  Reserved?: number | string;
  Intransit?: number | string;
  Display?: number | string;
}

export interface IfxProductCore {
  id?: string | number;
  Marca?: string;          // style code ("SKU" in the dashboard)
  Category_L1?: string;    // category
  Category_L2?: string;    // colour
  Category_L3?: string;    // size
  Nombre?: string;
  Item_Number?: string;    // e.g. 'CONC11-1101-YIWBIANCO37' = Marca-fabric+colour+size
  UPC_Code?: string;       // barcode, same scheme as Dan John's ('200770…')
  Type?: string;           // 'PRODUCTO' or a service type
  Status?: string;         // 'ACTIVO' …
  Precio?: string | number;
  Precio_Venta?: string | number;
  Created?: string;
  Updated?: string;        // 'YYYY-MM-DD hh:mm:ss'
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
  /** Code the product is shown under (after STYLE_ALIASES). */
  styleCode: string;
  /** Code as entered in InterFuerza (Marca), before merging. */
  sourceStyle?: string;
  /** InterFuerza Item_Number, e.g. CONG80-R300-JTEBLU50. */
  itemNumber?: string;
  color: string;
  category: string;        // normalized
  rawCategory: string;     // Category_L1 as InterFuerza sent it
  size: string;            // normalized (3XL/XXXL → XXX)
  sizeSort: number;
  name: string;            // Nombre (POS name)
  price: number;
  stockTotal: number;
  stockByBodega: Record<string, number>;
  /** Sum over allowed bodegas before buffer/clamp; used when merging duplicates. */
  stockAllowed: number;
  stockOnline: number;
  updated: string;         // Producto.Updated, for picking the current price among duplicates
  /** Producto.Created as ISO (Panama time, UTC-5), or null. Drives "Nuevos ingresos". */
  createdAt: string | null;
}

export type SkipReason =
  | 'no_id'
  | 'no_marca'
  | 'service'
  | 'category_not_allowed'
  | 'excluded_keyword'
  | 'excluded_style_prefix'
  | 'price_zero'
  | 'no_stock_entry';

export interface SkippedItem {
  reason: SkipReason;
  category: string;
  rawCategory: string;
  styleCode: string;
  name: string;
  /** Units InterFuerza reports for it (sum of Available), so we can see if a skip hides real stock. */
  stock: number;
  /** excluded_keyword only: which keyword matched. */
  matched?: string;
}

export type MapResult =
  | { ok: true; variant: MappedVariant }
  | ({ ok: false } & SkippedItem);
