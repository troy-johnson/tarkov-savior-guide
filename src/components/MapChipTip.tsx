import { useState, type CSSProperties, type PointerEvent } from 'react';
import { mapIntel } from '../data/mapIntel';
import { mapNeedsSummary, seasonNeeds } from '../lib/extractNeeds';

// A hover card under a map chip with what that map's extracts need. Mouse only: on a phone a tap opens the map, so
// the card would only get in the way. The card is fixed to the window, because the chip row scrolls and would clip it.
type Tip = { map: string; left: number; top: number };

export function useMapChipTip(seasonal = false) {
  const needs = (map: string) => mapNeedsSummary(seasonNeeds(mapIntel(map)?.extractNeeds, seasonal));
  const [tip, setTip] = useState<Tip | null>(null);
  const handlers = (map: string) => ({
    onPointerEnter: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'mouse' || !needs(map).length) return;
      const r = e.currentTarget.getBoundingClientRect();
      setTip({ map, left: Math.max(8, Math.min(r.left, window.innerWidth - 328)), top: r.bottom + 6 });
    },
    onPointerLeave: () => setTip(null),
  });
  const rows = tip ? needs(tip.map) : [];
  const card = tip ? (
    <div className="hovercard chiptip" role="tooltip" style={{ left: tip.left, '--tip-top': `${tip.top}px` } as CSSProperties}>
      <div className="label">Extract needs on {tip.map}</div>
      <ul>
        {rows.map((r) => <li key={r.extract}><b>{r.extract}</b>: {r.parts.slice(0, 3).join(' · ')}{r.parts.length > 3 ? ' …' : ''}</li>)}
      </ul>
      <div className="small muted">tarkov.dev and the Escape from Tarkov Wiki (CC BY-NC-SA)</div>
    </div>
  ) : null;
  return { handlers, card };
}
