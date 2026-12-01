/**
 * Home page photos (Dan John product shots, served from their Shopify CDN at
 * the width each block needs). Swap any URL to change a picture.
 */
import { sizedImageUrl } from '@/lib/images/match';

const RAW = {
  /** "Nuevas proporciones · Blazers": close-up of a navy blazer (giacca-stretch-armaturata-blu) */
  editorialBlazers: "https://cdn.shopify.com/s/files/1/1751/7213/files/181225_DJ_14_03250.jpg?v=1770193961",
  /** "Back to office": blazer + chinos, not a suit (giacca-misto-lino-armaturata-blu) */
  editorialOffice: "https://cdn.shopify.com/s/files/1/1751/7213/files/191225_DJ_33_07099.jpg?v=1774006695",
  /** "Ceremonia" banner: black peak-lapel tuxedo, close-up (CONA04-R320) */
  ceremonia: "https://cdn.shopify.com/s/files/1/1751/7213/files/Abito-smoking-rever-a-lancia-nero-slim-2_7561b5ef-d5b2-4719-baf0-085d9d0e14af.jpg?v=1778763081",
};

/** "Compra por categoría" tiles, by collection slug. Missing slugs show a placeholder. */
const TILES: Record<string, string> = {
  "trajes": "https://cdn.shopify.com/s/files/1/1751/7213/files/181225_DJ_02_00478.jpg?v=1772096593",   // giacca-gessata-blu-2
  "blazers": "https://cdn.shopify.com/s/files/1/1751/7213/files/181225_DJ_07_01689.jpg?v=1770896454",   // giacca-jersey-operata-blu-1
  "camisas": "https://cdn.shopify.com/s/files/1/1751/7213/files/191225_DJ_44_09020_1.jpg?v=1774351890",   // camicia-misto-lino-relaxed-blu
  "knitwear": "https://cdn.shopify.com/s/files/1/1751/7213/files/2602_DJ_14S_06087.jpg?v=1773753529",   // maglia-girocollo-treccia-costa-piatta-celeste
  "pantalones": "https://cdn.shopify.com/s/files/1/1751/7213/files/2601_DJ_KIDS_39_08017.jpg?v=1776158724",   // pantaloni-misto-lino-herringbone-sabbia-1
  "zapatos": "https://cdn.shopify.com/s/files/1/1751/7213/files/XUOK33-0612-KAPMORO_1.jpg?v=1777360203",   // mocassino-suede-moro-1
};

export const HOME_IMAGES = {
  editorialBlazers: sizedImageUrl(RAW.editorialBlazers, 1100),
  editorialOffice: sizedImageUrl(RAW.editorialOffice, 1100),
  ceremonia: sizedImageUrl(RAW.ceremonia, 1100),
};

export function tileImage(slug: string): string | null {
  return TILES[slug] ? sizedImageUrl(TILES[slug], 600) : null;
}
