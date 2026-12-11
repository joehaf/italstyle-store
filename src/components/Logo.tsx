// Dan John wordmark, traced to vector from the brand logo (public/logo-mask.svg).
// Painted with currentColor through a CSS mask, so it is white over the home
// video and ink on white pages, while the 29 KB drawing is one cached file
// instead of being written into every page (three times: header, menu, footer).
export function Logo({ className = '' }: { className?: string }) {
  return (
    <span role="img" aria-label="Dan John" className={`logo-mark inline-block aspect-[539/89] ${className}`} />
  );
}
