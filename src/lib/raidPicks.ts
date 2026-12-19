type Candidate = {
  map: string;
  steps: { squad: { playerId: string; isAvailable: boolean }[] }[];
  quests: { id: string; active: boolean }[][];
  locked: number;
};

export function rankRaids(maps: Candidate[], filters: { steps: boolean; quests: boolean }) {
  return maps.map(({ map, steps, quests, locked }) => {
    const story = filters.steps ? steps.map(s => s.squad.filter(p => p.isAvailable).map(p => p.playerId)) : [];
    const active = filters.quests ? quests.map(q => q.filter(p => p.active).map(p => p.id)).filter(ids => ids.length) : [];
    const objectives = [...story, ...active];
    const counts = new Map<string, number>();
    for (const ids of objectives) {
      for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return {
      map, counts, story: story.length, side: active.length, total: objectives.length,
      shared: objectives.filter(ids => ids.length > 1).length,
      locked: filters.steps ? locked : 0, available: filters.quests ? quests.length : 0,
    };
  }).sort((a, b) => b.shared - a.shared || b.total - a.total || b.counts.size - a.counts.size ||
    b.available - a.available || b.locked - a.locked);
}
