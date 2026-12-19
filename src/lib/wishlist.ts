export const wishKey = (id: string) => `wish-${id}`;
export const WISH_KEY = /^wish-[a-f0-9]{24}$/;

export function wishes(players: { id: string; name: string }[], progress: Record<string, Record<string, { current_note: string }>>) {
  const items = new Map<string, { id: string; name: string; count: number }[]>();
  for (const player of players) {
    for (const [key, record] of Object.entries(progress[player.id] ?? {})) {
      if (!WISH_KEY.test(key) || !/^[1-9]\d{0,2}$/.test(record.current_note)) continue;
      const id = key.slice(5);
      items.set(id, [...items.get(id) ?? [], { ...player, count: Number(record.current_note) }]);
    }
  }
  return items;
}
