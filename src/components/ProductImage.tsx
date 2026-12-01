/* eslint-disable @next/next/no-img-element */
import { sized } from '@/lib/img';
/** Real photo when the product has one; otherwise the design's grey placeholder. */
export function ProductImage({ src, alt, label = 'Foto producto 3:4', className = '', alt2 }: {
  src: string | null; alt: string; label?: string; className?: string; alt2?: string | null;
}) {
  return (
    <div className={`card-img relative flex aspect-[3/4] items-center justify-center overflow-hidden bg-photo ${className}`}>
      {src ? (
        <>
          <img src={sized(src, 600)!} alt={alt} loading="lazy" className="main absolute inset-0 h-full w-full object-cover" />
          {alt2 && <img src={sized(alt2, 600)!} alt="" loading="lazy" className="alt absolute inset-0 h-full w-full object-cover" />}
        </>
      ) : (
        <span className="ph">{label}</span>
      )}
    </div>
  );
}
