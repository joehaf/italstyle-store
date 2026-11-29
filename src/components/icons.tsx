// Line icons from the design (24px grid, 1.4 stroke).
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = ({ size = 20, ...p }: P) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.4, 'aria-hidden': true, ...p,
});

export const MenuIcon = (p: P) => <svg {...base(p)}><path d="M3 7h18M3 12h18M3 17h18" /></svg>;
export const SearchIcon = (p: P) => <svg {...base(p)}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>;
export const HeartIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <svg {...base(p)} fill={filled ? 'currentColor' : 'none'}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
);
export const BagIcon = (p: P) => <svg {...base(p)}><path d="M5 8h14l-1 13H6L5 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>;
export const CloseIcon = (p: P) => <svg {...base(p)}><path d="M6 6l12 12M18 6L6 18" /></svg>;
export const ChevronLeft = (p: P) => <svg {...base(p)}><path d="M15 5l-7 7 7 7" /></svg>;
export const ChevronRight = (p: P) => <svg {...base(p)}><path d="M9 5l7 7-7 7" /></svg>;
export const ChevronDown = (p: P) => <svg {...base({ size: 14, strokeWidth: 1.6, ...p })}><path d="M6 9l6 6 6-6" /></svg>;
export const FilterIcon = (p: P) => <svg {...base({ size: 18, ...p })}><path d="M4 6h16M7 12h10M10 18h4" /></svg>;
export const Grid2Icon = (p: P) => <svg {...base({ size: 18, ...p })}><rect x="4" y="4" width="7" height="16" /><rect x="13" y="4" width="7" height="16" /></svg>;
export const Grid4Icon = (p: P) => (
  <svg {...base({ size: 18, ...p })}><rect x="3" y="4" width="3.5" height="16" /><rect x="8" y="4" width="3.5" height="16" /><rect x="13" y="4" width="3.5" height="16" /><rect x="18" y="4" width="3.5" height="16" /></svg>
);
export const TruckIcon = (p: P) => <svg {...base({ size: 18, ...p })}><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="1.6" /><circle cx="17" cy="18" r="1.6" /></svg>;
export const ExchangeIcon = (p: P) => <svg {...base({ size: 18, ...p })}><path d="M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5" /></svg>;
export const PinIcon = (p: P) => <svg {...base({ size: 18, ...p })}><path d="M12 21s-6-5.3-6-11a6 6 0 0 1 12 0c0 5.7-6 11-6 11z" /><circle cx="12" cy="10" r="2" /></svg>;
export const WhatsAppIcon = (p: P) => (
  <svg {...base({ size: 18, ...p })}><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7L4 20z" /><path d="M9 9.5c.3 2 2.2 4.1 4.5 4.8l1.2-1.1 1.8.9-.4 1.6c-3.6.3-7.6-3.4-7.6-7l1.5-.5 1 1.7-1 1.1" /></svg>
);
