// Game images: URL rules, credits, and the "Show game images" setting. No runtime imports, so the tests load it directly.
// Rules from docs/design-system.md ("Imagery"). The data (src/data/images.json, scripts/build_images.py) holds only
// URLs and credits; the browser loads each image from tarkov.dev or the EFT Wiki.

// The setting: on unless the saved value is "off". One switch hides all game art in the app.
export const IMAGES_KEY = 'tarkov-savior-guide-images';
export const parseShowImages = (value: unknown): boolean => value !== 'off';

// What one image slot shows: the image, the placeholder (no URL), the "off" content (setting off), or grey Exfil tags
// (download error). The setting wins over everything, so "off" never loads a game image.
export type SlotState = 'image' | 'placeholder' | 'off' | 'failed';
export const slotState = (show: boolean, src: string | null | undefined, failed: boolean): SlotState =>
  !show ? 'off' : !src ? 'placeholder' : failed ? 'failed' : 'image';

// The credit line on every page that shows game art (owner's wording).
export const CREDIT_LINE = 'Art © Battlestate Games and its licensors · via tarkov.dev / EFT Wiki (CC BY-NC-SA) · Exfil is not affiliated with Battlestate Games';

// [path under the wiki image store, cache key, uploader]
export type WikiFile = [string, string, string];
export type ImageData = {
  built_at: string;
  attribution: string;
  items: Record<string, string>; // item ID -> asset base, only where the link does not use the item ID
  tasks: Record<string, string>; // task ID -> link, only where the link does not use the task ID
  traders: Record<string, string>;
  bosses: Record<string, string>; // mob ID (map-intel bosses[].mob) -> portrait link
  maps: Record<string, WikiFile>;
  chapters: Record<string, WikiFile>; // story chapter ID -> banner
  extracts: Record<string, Record<string, WikiFile>>; // map -> extract name (map-intel) -> photo
  names: Record<string, string>; // lower-case item name -> item ID
};

const ASSETS = 'https://assets.tarkov.dev/';
const WIKI_IMAGES = 'https://static.wikia.nocookie.net/escapefromtarkov_gamepedia/images/';

// Item art. "base" (64 px per grid cell, transparent) for lists and tiles, "512" (transparent) for the item card,
// "icon" (64 px on the game's dark grid) where the game look is wanted.
export function itemImage(id: string | null | undefined, size: 'icon' | 'base' | '512', data?: ImageData | null): string | null {
  if (!id) return null;
  const base = data?.items[id] ?? id;
  return base ? `${ASSETS}${base}-${size === 'base' ? 'base-image' : size}.webp` : null;
}
export const taskImage = (id: string, data?: ImageData | null): string => data?.tasks[id] || `${ASSETS}${id}.webp`;
export const traderImage = (id: string, data?: ImageData | null): string => data?.traders[id] || `${ASSETS}${id}.webp`;
export const bossPortrait = (mob: string, data?: ImageData | null): string | null => data?.bosses[mob] ?? null;

export const wikiThumb = (file: WikiFile | null | undefined, width: number): string | null =>
  file ? `${WIKI_IMAGES}${file[0]}/revision/latest/scale-to-width-down/${width}${file[1] ? `?cb=${file[1]}` : ''}` : null;
export const wikiFileName = (file: WikiFile): string => decodeURIComponent(file[0].split('/').pop() ?? '');
export const wikiFilePage = (file: WikiFile): string => `https://escapefromtarkov.fandom.com/wiki/File:${encodeURIComponent(wikiFileName(file))}`;
// A wiki thumbnail URL from field-data.json at another width (smaller files for row thumbnails).
export const rescaleWikiThumb = (url: string, width: number): string => url.replace(/scale-to-width-down\/\d+/, `scale-to-width-down/${width}`);

// The item ID for a name on the Bring or Keys card ("A or B": the first name that has an ID).
export function itemIdByName(name: string, data?: ImageData | null): string | null {
  if (!data) return null;
  for (const part of name.split(/\s+or\s+/i)) {
    const id = data.names[part.trim().toLowerCase()];
    if (id) return id;
  }
  return null;
}

// The first useful objective photo: skip map screenshots (the app already shows the map).
export function pickStepPhoto<T extends { caption: string; thumb: string }>(images: T[] | undefined): T | null {
  if (!images?.length) return null;
  return images.find((i) => !/\bmaps?\b/i.test(i.caption) && !/map/i.test(i.thumb.split('/revision')[0].split('/').pop() ?? '')) ?? null;
}

// Initials for a placeholder tile ("Machinery key" -> "MK").
export const initials = (name: string): string =>
  name.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

// Credits for the wiki files, grouped for the credits page.
export type CreditRow = { group: 'Map banners' | 'Chapter banners' | 'Extract photos'; label: string; file: string; page: string; user: string };
export function wikiCredits(data: ImageData, chapterTitle: (id: string) => string = (id) => id): CreditRow[] {
  const row = (group: CreditRow['group'], label: string, f: WikiFile): CreditRow => ({ group, label, file: wikiFileName(f), page: wikiFilePage(f), user: f[2] });
  return [
    ...Object.entries(data.maps).map(([m, f]) => row('Map banners', m, f)),
    ...Object.entries(data.chapters).map(([c, f]) => row('Chapter banners', chapterTitle(c), f)),
    ...Object.entries(data.extracts).flatMap(([m, xs]) => Object.entries(xs).map(([x, f]) => row('Extract photos', `${m} · ${x}`, f))),
  ];
}
