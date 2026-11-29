// Shapes the storefront components receive. Safe to import from client code.

export interface SizeOption {
  size: string;
  inStock: boolean;
  /** Units at the physical shop's bodega (for "Disponible en tienda"). */
  atStore: boolean;
}

export interface Swatch {
  slug: string;
  label: string;
  hex: string;
  current: boolean;
}

export interface CardProduct {
  slug: string;
  name: string;
  price: number;
  category: string;
  styleCode: string;
  colorLabel: string;
  hex: string;
  sizes: SizeOption[];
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
}

export interface FullProduct extends CardProduct {
  images: Array<{ url: string; alt: string }>;
  description: string | null;
  composition: string | null;
  care: string | null;
  fit: string | null;
  collectionSlug: string | null;
  collectionTitle: string | null;
}

export interface Catalog {
  products: FullProduct[];
  /** true = drafts are shown with photo placeholders (store_settings.catalog_preview). */
  preview: boolean;
  source: 'supabase' | 'demo' | 'none';
  error?: string;
  /** Diagnostics for /estado: rows the public key could read, and whether store_settings exists. */
  rawProducts?: number;
  settingsMissing?: boolean;
}
