import raw from './events.json';

// Built by scripts/build_events.py from the wiki Events page. "current" holds the events that the wiki lists as live.
export type GameEvent = { name: string; date: string; modes: string; maps: string[]; changes: Array<{ level: number; text: string }> };
const data = raw as { built_at: string; source: string; attribution: string; current: GameEvent[]; recent: GameEvent[] };
export const eventsBuiltAt = data.built_at;
export const eventsSource = data.source;
export const currentEvents = data.current;
export const recentEvents = data.recent;

// The current events that touch a map: they link the map, or name it or one of its versions in their changes.
export function eventsForMap(map: string, versionNames: string[] = []) {
  const names = [map, ...versionNames].map((n) => n.toLowerCase());
  return currentEvents.filter((e) => e.maps.includes(map) || e.changes.some((c) => names.some((n) => c.text.toLowerCase().includes(n))));
}
