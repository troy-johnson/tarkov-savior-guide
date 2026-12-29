import { useEffect, useState } from 'react';
import type { ArtFile } from '../lib/gunArt';
import { Armory, type GunFile, type OfferFile } from '../lib/gunData';
import type { PlayMode } from '../lib/playMode';

// gun-parts.json and gun-offers-<mode>.json (scripts/build_guns.py), loaded on first use and kept per game mode.
const cache: Partial<Record<PlayMode, Armory>> = {};
const loading: Partial<Record<PlayMode, Promise<Armory>>> = {};
const offers = (mode: PlayMode) => (mode === 'pve' ? import('../data/gun-offers-pve.json') : mode === 'seasonal' ? import('../data/gun-offers-seasonal.json') : import('../data/gun-offers-regular.json'));

let art: ArtFile | null = null;
// Where each part sits in the gun picture. Null while it loads, or when it cannot load: the page then shows a factory gun.
export function useGunArt() {
  const [now, setNow] = useState(art);
  useEffect(() => {
    let live = true;
    if (!art) import('../data/gun-art.json').then((m) => { art = m.default as unknown as ArtFile; if (live) setNow(art); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return now;
}

export function useGunData(mode: PlayMode) {
  const [, refresh] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (cache[mode]) return;
    let live = true;
    setError(false);
    loading[mode] ??= Promise.all([import('../data/gun-parts.json'), offers(mode)])
      .then(([g, o]) => (cache[mode] = new Armory(g.default as unknown as GunFile, o.default as unknown as OfferFile)));
    loading[mode]!.then(() => live && refresh((n) => n + 1)).catch(() => { delete loading[mode]; if (live) setError(true); });
    return () => { live = false; };
  }, [mode]);
  return { armory: cache[mode] ?? null, error };
}
