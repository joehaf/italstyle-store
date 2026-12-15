'use client';

/**
 * Client state: menu/cart drawers, cart and favourites. Cart and favourites
 * live in this browser only (localStorage); there are no accounts yet.
 * Orders are sent over WhatsApp until a payment gateway is added (plan §9).
 */
import type { RefStock } from '@/lib/allocate';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { track } from '@/lib/analytics';
import { insight } from '@/lib/insights-client';
import { ecommerceParams, gaItem } from '@/lib/tracking';

/** GA4 add_to_cart / remove_from_cart for `qty` units of a cart line (sent from event handlers, never from state updaters). */
function trackCart(name: 'add_to_cart' | 'remove_from_cart', i: Pick<CartItem, 'slug' | 'styleCode' | 'name' | 'price' | 'size' | 'category'>, qty: number) {
  if (qty <= 0) return;
  track(name, ecommerceParams([gaItem({ sku: i.styleCode, name: i.name, price: i.price, qty, size: i.size, category: i.category })]));
  if (name === 'add_to_cart') insight('add_to_cart', { slug: i.slug, label: i.name, size: i.size, value: i.price * qty });
}

export interface CartItem { slug: string; name: string; size: string; price: number; styleCode: string; image?: string | null; category?: string;
  /** Stock per InterFuerza code when added (merged products), to name the code in WhatsApp orders. */
  refs?: RefStock[];
  /** Already discounted (sale price): not eligible for "2.º artículo al 50%". */
  onSale?: boolean; qty: number }
export interface FavItem { slug: string; name: string; price: number; image: string | null }

interface Store {
  menuOpen: boolean; setMenuOpen: (v: boolean) => void;
  cartOpen: boolean; setCartOpen: (v: boolean) => void;
  cart: CartItem[];
  addToCart: (item: Omit<CartItem, 'qty'>) => void;
  setQty: (slug: string, size: string, qty: number) => void;
  clearCart: () => void;
  favs: FavItem[];
  isFav: (slug: string) => boolean;
  toggleFav: (item: FavItem) => void;
}

const Ctx = createContext<Store | null>(null);

function useStored<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setValue(JSON.parse(raw) as T);
    } catch { /* private mode / blocked storage: start empty */ }
  }, [key]);
  const set = useCallback((v: T | ((p: T) => T)) => {
    setValue(prev => {
      const next = typeof v === 'function' ? (v as (p: T) => T)(prev) : v;
      try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, [key]);
  return [value, set];
}

export function Providers({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useStored<CartItem[]>('dj-cart', []);
  const [favs, setFavs] = useStored<FavItem[]>('dj-favs', []);

  // Lock page scroll while a drawer is open; Esc closes it.
  useEffect(() => {
    const open = menuOpen || cartOpen;
    document.documentElement.style.overflow = open ? 'hidden' : '';
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenuOpen(false); setCartOpen(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen, cartOpen]);

  const store = useMemo<Store>(() => ({
    menuOpen, setMenuOpen, cartOpen, setCartOpen, cart, favs,
    addToCart: item => {
      const had = cart.find(x => x.slug === item.slug && x.size === item.size)?.qty ?? 0;
      trackCart('add_to_cart', item, Math.min(had + 1, 9) - had);
      setCart(prev => {
        const i = prev.findIndex(x => x.slug === item.slug && x.size === item.size);
        if (i < 0) return [...prev, { ...item, qty: 1 }];
        return prev.map((x, j) => (j === i ? { ...x, image: item.image ?? x.image, category: item.category ?? x.category, refs: item.refs ?? x.refs, onSale: item.onSale ?? x.onSale, qty: Math.min(x.qty + 1, 9) } : x));
      });
    },
    setQty: (slug, size, qty) => {
      const line = cart.find(x => x.slug === slug && x.size === size);
      if (line) {
        const next = Math.max(0, Math.min(qty, 9));
        if (next > line.qty) trackCart('add_to_cart', line, next - line.qty);
        else trackCart('remove_from_cart', line, line.qty - next);
      }
      setCart(prev =>
        qty <= 0 ? prev.filter(x => !(x.slug === slug && x.size === size))
          : prev.map(x => (x.slug === slug && x.size === size ? { ...x, qty: Math.min(qty, 9) } : x)));
    },
    clearCart: () => setCart([]),
    isFav: slug => favs.some(f => f.slug === slug),
    toggleFav: item => setFavs(prev => (prev.some(f => f.slug === item.slug) ? prev.filter(f => f.slug !== item.slug) : [item, ...prev])),
  }), [menuOpen, cartOpen, cart, favs, setCart, setFavs]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside <Providers>');
  return s;
}
