'use client';
import Image from 'next/image';
import { Music } from 'lucide-react';

interface ArtworkProps {
  src?: string;
  size?: number;
  /** Fill the parent instead of a fixed size (parent must be positioned). */
  fill?: boolean;
  sizes?: string;
  className?: string;
  rounded?: 'sm' | 'md' | 'lg' | 'full';
  eager?: boolean;
}

export function Artwork({ src, size = 40, fill, sizes, className = '', rounded = 'sm', eager }: ArtworkProps) {
  const classes = `artwork artwork-${rounded}${fill ? ' artwork-fill' : ''} ${className}`.trim();
  const dims = fill ? undefined : { width: size, height: size };

  return (
    <span className={classes} style={dims}>
      {src ? (
        fill ? (
          <Image src={src} alt="" fill sizes={sizes ?? '200px'} loading={eager ? 'eager' : undefined} />
        ) : (
          <Image src={src} alt="" width={size} height={size} loading={eager ? 'eager' : undefined} />
        )
      ) : (
        <Music size={Math.max(14, Math.round((fill ? 64 : size) * 0.36))} aria-hidden />
      )}
    </span>
  );
}

export function PlayingBars({ active = true }: { active?: boolean }) {
  return (
    <span className={`playing-bars${active ? '' : ' is-paused'}`} aria-hidden>
      <i /><i /><i />
    </span>
  );
}
