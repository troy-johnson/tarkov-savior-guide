import { useEffect, useState, useSyncExternalStore } from 'react';
import { IMAGES_KEY, parseShowImages, type ImageData } from '../lib/gameImages';

// "Show game images" (profile menu): one switch for every game image in the app, saved in this browser.
const listeners = new Set<() => void>();
const read = () => { try { return parseShowImages(window.localStorage.getItem(IMAGES_KEY)); } catch { return true; } };
let show = typeof window === 'undefined' ? true : read();
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === IMAGES_KEY) { show = read(); listeners.forEach((l) => l()); } });
}

export function setShowImages(on: boolean) {
  show = on;
  try { window.localStorage.setItem(IMAGES_KEY, on ? 'on' : 'off'); } catch { /* private mode: lasts until reload */ }
  listeners.forEach((l) => l());
}

export function useShowImages(): [boolean, (on: boolean) => void] {
  const value = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => show);
  return [value, setShowImages];
}

// The image URL table (src/data/images.json, about 11 kB gzip), loaded once on first use. Not loaded while the
// setting is off, unless `always` (the credits page lists the sources either way).
let cache: ImageData | null = null;
let loading: Promise<ImageData> | null = null;
export function useImageData(always = false): ImageData | null {
  const [show] = useShowImages();
  const on = show || always;
  const [data, setData] = useState<ImageData | null>(cache);
  useEffect(() => {
    if (!on || cache) return;
    loading ??= import('../data/images.json').then((m) => (cache = m.default as unknown as ImageData));
    let live = true;
    loading.then((d) => { if (live) setData(d); }).catch(() => { loading = null; });
    return () => { live = false; };
  }, [on]);
  return on ? data ?? cache : null;
}
