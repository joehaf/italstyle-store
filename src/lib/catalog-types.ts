// Shapes the storefront components receive. Safe to import from client code.

/** What a product card needs of a size (lists send only this: smaller pages). */
export interface CardSize { size: string; inStock: boolean }

export interface SizeOption extends CardSize {
  /** Units at the physical shop's bodega (for "Disponible en tienda"). */
  atStore: boolean;
  /** Online units of this size, all codes together. */
  units: number;
  /** Stock per InterFuerza code, in sell order (merged products have several). */
  refs: RefStock[];
}

import type { RefStock } from './allocate';

export interface Swatch {
  slug: string;
  label: string;
  hex: string;
  current: boolean;
  /** Sizes in stock in this colour (product page only; lists leave it out). */
  sizes?: string[];
}

export type SuitRole = 'jacket' | 'pants' | 'vest';

/** A matching piece of the same suit (same line, fabric and colour), with its own sizes. */
export interface SuitPart {
  slug: string;
  name: string;
  price: number;
  image: string | null;
  role: SuitRole;
  styleCode: string;
  sizes: SizeOption[];
  onSale?: boolean;
}

export interface CardProduct {
  slug: string;
  name: string;
  /** What the customer pays (after any sale). */
  price: number;
  /** Regular price when on sale (shown crossed out), else null. */
  compareAt: number | null;
  /** Rounded % off when on sale, for the "-30%" badge. */
  salePct: number | null;
  category: string;
  styleCode: string;
  colorLabel: string;
  hex: string;
  sizes: CardSize[];
  inStock: boolean;
  isNew: boolean;
  image: string | null;
  image2: string | null;
  /** Other colours of the same style, including this one. */
  swatches: Swatch[];
  createdAt: string | null;
  featured: boolean;
  /** Online units across sizes; used for "Destacados" ordering. */
  units: number;
  /** Set when this piece belongs to a suit whose matching piece(s) are in stock. */
  suitRole: SuitRole | null;
  /** Sub-category chip key on a collection page (defaults to category). */
  chip?: string;
}

/** The product page's buy box: a card plus each size's stock (store availability, InterFuerza codes for the cart). */
export interface BuyBoxProduct extends CardProduct { sizes: SizeOption[] }

export interface FullProduct extends BuyBoxProduct {
  /** Database id (server only: the product page loads its texts and photos with it). */
  id?: string;
  images: Array<{ url: string; alt: string }>;
  description: string | null;
  composition: string | null;
  care: string | null;
  fit: string | null;
  collectionSlug: string | null;
  collectionTitle: string | null;
  /** The other pieces of the same suit (empty if none). */
  suit: SuitPart[];
}

export interface Catalog {
  products: FullProduct[];
  /** true = drafts are shown with photo placeholders (store_settings.catalog_preview). */
  preview: boolean;
  source: 'supabase' | 'demo' | 'none';
  error?: string;
  /** Diagnostics for /estado: rows the public key could read, and whether store_settings exists. */
  rawProducts?: number;
  /** Which Supabase download built it: light (the site) or full (feeds, or the light one failed). */
  download?: 'light' | 'full';
  settingsMissing?: boolean;
  /** Old product addresses of merged codes → the product they're shown under. */
  redirects?: Record<string, string>;
  /** Products that exist but aren't listed (no photo): their page answers with "Agotado", never a 404. */
  unlisted?: FullProduct[];
  /** Hand edits from /admin/secciones: per section, product slugs added / removed. */
  overrides?: Record<string, { add: string[]; remove: string[] }>;
}
