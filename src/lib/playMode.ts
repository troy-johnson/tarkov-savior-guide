// Separate progress per game mode. PvP records keep their plain keys (so existing progress stays PvP); PvE and
// Seasonal records get a key prefix. The record "play-mode" (no prefix) holds the mode a player has switched to,
// so the squad can see it. No runtime imports, so the tests can load it directly.
export type PlayMode = 'regular' | 'pve' | 'seasonal';
export const PLAY_MODES: Array<[PlayMode, string]> = [['regular', 'PvP'], ['pve', 'PvE'], ['seasonal', 'Seasonal']];
export const playModeLabel = (m?: string | null) => PLAY_MODES.find(([k]) => k === m)?.[1] ?? 'PvP';
export const isPlayMode = (m: unknown): m is PlayMode => m === 'regular' || m === 'pve' || m === 'seasonal';
export const PLAY_MODE_KEY = 'play-mode';
const PREFIX: Record<PlayMode, string> = { regular: '', pve: 'pve--', seasonal: 'seasonal--' };

export const rawKey = (mode: PlayMode, id: string) => PREFIX[mode] + id;

// Records of no mode: "play-mode", and "live-raid" (the Exfil tray app's live raid state, lib/liveRaid.ts).
const NO_MODE = new Set([PLAY_MODE_KEY, 'live-raid']);

// The mode a raw key belongs to, and the key without its prefix. "play-mode" and "live-raid" belong to no mode.
export function splitKey(raw: string): { mode: PlayMode; id: string } | null {
  if (NO_MODE.has(raw)) return null;
  if (raw.startsWith(PREFIX.pve)) return { mode: 'pve', id: raw.slice(PREFIX.pve.length) };
  if (raw.startsWith(PREFIX.seasonal)) return { mode: 'seasonal', id: raw.slice(PREFIX.seasonal.length) };
  return { mode: 'regular', id: raw };
}

// One mode's records with plain keys. `fix` lets the caller set the record's own key field.
export function modeView<T>(raw: Record<string, T>, mode: PlayMode, fix: (rec: T, id: string) => T = (r) => r): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [k, rec] of Object.entries(raw)) {
    const s = splitKey(k);
    if (s && s.mode === mode) out[s.id] = fix(rec, s.id);
  }
  return out;
}

// Raw records with one mode's records replaced by `next` (plain keys). Other modes and the records of no mode are kept.
export function replaceMode<T>(raw: Record<string, T>, mode: PlayMode, next: Record<string, T>, fix: (rec: T, key: string) => T = (r) => r): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [k, rec] of Object.entries(raw)) if (splitKey(k)?.mode !== mode) out[k] = rec;
  for (const [id, rec] of Object.entries(next)) out[rawKey(mode, id)] = fix(rec, rawKey(mode, id));
  return out;
}
