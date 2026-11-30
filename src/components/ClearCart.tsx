'use client';

import { useEffect } from 'react';
import { useStore } from './providers';

/** Empties the cart once an order is confirmed as paid. */
export function ClearCart() {
  const { clearCart } = useStore();
  useEffect(() => {
    // Clear storage first: the provider may still be loading the saved cart.
    try { localStorage.removeItem('dj-cart'); } catch { /* blocked storage */ }
    clearCart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
