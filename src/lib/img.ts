/**
 * Dan John photos come from Shopify's CDN, which resizes on the fly
 * (?width=…). Product cards ask for 600 px instead of the stored 1200 px,
 * thumbnails less: the home page goes from ~7 MB to a fraction of that.
 */
export function sized(url: string | null | undefined, width: number): string | null {
  if (!url) return null;
  if (!/cdn\.shopify\.com/.test(url)) return url;
  return /[?&]width=\d+/.test(url)
    ? url.replace(/([?&]width=)\d+/, `$1${width}`)
    : `${url}${url.includes('?') ? '&' : '?'}width=${width}`;
}
