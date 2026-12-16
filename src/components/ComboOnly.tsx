'use client';

import { useEffect, useState } from 'react';
import { CHRISTMAS_COMBO, comboOn } from '@/config/promos';

/**
 * Shows its children only while the Christmas combo runs. Pages are cached
 * for up to a day, so the date is checked again in the browser: the first
 * render matches the server's HTML, then it hides after the last day.
 */
export function ComboOnly({ children }: { children: React.ReactNode }) {
  const [on, setOn] = useState(CHRISTMAS_COMBO.active);
  useEffect(() => setOn(comboOn()), []);
  return on ? <>{children}</> : null;
}
