// The browser record of "packed" ticks. PvP keeps the old key, so its ticks stay. Seasonal and PvE have their own
// ticks per player, because each game mode has its own character and stash.
export function packedKey(runId: string, map: string, mode: string, me: string): string {
  const scope = mode === 'regular' ? runId : `${runId}:${mode}:${me}`;
  return `tarkov-savior-guide-packed:${scope}:${map}`;
}
