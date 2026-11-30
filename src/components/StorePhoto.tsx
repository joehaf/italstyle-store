/* eslint-disable @next/next/no-img-element */
/** Photo of the Multiplaza Pacific store: portrait on phones, landscape from md. */
export function StorePhoto({ className = '' }: { className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-[#D9D7D3] ${className}`}>
      <picture>
        <source media="(min-width: 768px)" srcSet="/store/tienda-desktop.jpg" />
        <img src="/store/tienda-mobile.jpg" alt="Tienda Dan John en Multiplaza Pacific, Panamá" loading="lazy"
          className="absolute inset-0 h-full w-full object-cover object-[center_35%] md:object-center" />
      </picture>
    </div>
  );
}
