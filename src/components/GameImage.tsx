import { useEffect, useState, type ReactNode } from 'react';
import { useShowImages } from '../hooks/useGameImages';
import { useImageData } from '../hooks/useGameImages';
import { CREDIT_LINE, initials, itemImage, slotState } from '../lib/gameImages';

// One slot for one game image (docs/design-system.md, "Image components"). The slot has a fixed size in CSS
// (`.gimg--<slot>`), so the page does not move when the image loads.
// - "Show game images" off, or no URL: the `fallback` (step number, item initials) on --well, or nothing.
// - Download error: grey Exfil tags in the same slot.
// External images load lazily and send no referrer.
export type ImageSlot = 'chip' | 'step' | 'raid' | 'pin' | 'quest' | 'portrait' | 'gear' | 'boss' | 'extract' | 'item' | 'chapter' | 'row' | 'icon' | 'tiny' | 'gun';

// `whenOff`: what to show while game images are off (default: the fallback). Rows pass null, so they fall back to text.
export function GameImage({ src, slot, alt = '', fallback, whenOff = fallback, eager, className = '', size }: {
  src: string | null | undefined; slot: ImageSlot; alt?: string; fallback?: ReactNode; whenOff?: ReactNode; eager?: boolean; className?: string; size?: number;
}) {
  const style = size ? { width: size, height: size } : undefined;
  const [show] = useShowImages();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const cls = `gimg gimg--${slot}${className ? ` ${className}` : ''}`;
  const state = slotState(show, src, failed);
  if (state === 'off' || state === 'placeholder') {
    const empty = state === 'off' ? whenOff : fallback;
    return empty == null ? null : <span className={`${cls} gimg--empty`} style={style} aria-hidden="true">{empty}</span>;
  }
  if (state === 'failed') {
    return (
      <span className={`${cls} gimg--failed`} style={style} title="The image did not load">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
      </span>
    );
  }
  return (
    <span className={cls} style={style}>
      <img src={src!} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    </span>
  );
}

// Item art from tarkov.dev by item ID: "base" for rows and tiles, "512" for the item card. Initials when game images
// are off or the item has no ID.
export function ItemArt({ id, name = '', slot, size = 'base', px }: { id: string | null | undefined; name?: string; slot: ImageSlot; size?: 'base' | '512'; px?: number }) {
  const data = useImageData();
  return <GameImage src={id ? itemImage(id, size, data) : null} slot={slot} size={px} fallback={name ? initials(name) : ''} />;
}

// The credit line on every page that shows game art. Hidden while game images are off.
export function GameArtCredit({ compact }: { compact?: boolean }) {
  const [show] = useShowImages();
  if (!show) return null;
  return <p className={`artcredit${compact ? ' compact' : ''}`}>{CREDIT_LINE} · <a href="#/credits">Image credits</a></p>;
}
