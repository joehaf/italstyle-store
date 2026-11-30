'use client';

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from 'react';

/**
 * Full-bleed campaign video: vertical file on phones, horizontal on desktop.
 * The poster shows instantly (picture + media queries, no JS); the video
 * fades in once it plays. Reduced-motion users keep the still image.
 */
export function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const desktop = window.matchMedia('(min-width: 768px)');
    const pick = () => setSrc(desktop.matches ? '/video/home-desktop.mp4' : '/video/home-mobile.mp4');
    pick();
    desktop.addEventListener('change', pick);
    return () => desktop.removeEventListener('change', pick);
  }, []);

  useEffect(() => {
    setPlaying(false);
    ref.current?.load();
    ref.current?.play().catch(() => { /* autoplay blocked: poster stays */ });
  }, [src]);

  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
      <picture>
        <source media="(min-width: 768px)" srcSet="/video/home-desktop.jpg" />
        <img src="/video/home-mobile.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" fetchPriority="high" />
      </picture>
      {src && (
        <video
          ref={ref}
          src={src}
          muted
          loop
          playsInline
          autoPlay
          preload="auto"
          onPlaying={() => setPlaying(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${playing ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      {/* design: 20% black overlay so the white text and logo stay readable */}
      <div className="absolute inset-0 bg-black/20" />
    </div>
  );
}
