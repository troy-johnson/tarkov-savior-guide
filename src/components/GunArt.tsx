import { useMemo } from 'react';
import { useImageData, useShowImages } from '../hooks/useGameImages';
import { itemImage } from '../lib/gameImages';
import { drawGun, type ArtFile } from '../lib/gunArt';
import type { Fitted } from '../lib/gunBuild';
import type { Armory } from '../lib/gunData';

// The gun with exactly the parts of a build. Click a part, or the plus sign of an empty slot, to change it. The tiles
// around the gun do the same, so the picture is only a shortcut and stays out of the keyboard order.
export function GunArt({ armory, art, gun, tree, picked, plus, onPick }: { armory: Armory; art: ArtFile; gun: string; tree: Fitted[]; picked: string | null; plus: boolean; onPick: (path: string) => void }) {
  const images = useImageData();
  const [show] = useShowImages();
  const drawing = useMemo(() => {
    const names = new Map<string, string[]>();
    return drawGun(art, gun, tree, (id) => {
      if (!names.has(id)) names.set(id, (id === gun ? armory.gun(gun).slots : armory.partOf(gun)(id)?.slots ?? []).filter((s) => s.allowed.length).map((s) => s.name));
      return names.get(id)!;
    });
  }, [armory, art, gun, tree]);
  if (!drawing || !show) return null;
  const { view } = drawing;
  const x = (v: number) => `${((v - view.x) / view.w) * 100}%`;
  const y = (v: number) => `${((v - view.y) / view.h) * 100}%`;
  return (
    <div className="gunart" role="img" aria-label={`${armory.name(gun)} with these parts`} style={{ aspectRatio: `${view.w} / ${view.h}`, maxWidth: `calc(var(--gunart-high) * ${view.w / view.h})` }}>
      {drawing.pieces.map((p) => (
        <img key={`${p.path || 'gun'}${p.keep?.[0] ? ' back' : ''}`} src={itemImage(p.id, '512', images) ?? undefined} alt="" draggable={false} referrerPolicy="no-referrer" decoding="async" className={picked && p.path === picked ? 'on' : ''}
          style={{ left: x(p.x), top: y(p.y), width: `${(p.width / view.w) * 100}%`, transform: p.turn ? `scale(${p.squash.join(', ')}) rotate(${p.turn}deg)` : undefined, clipPath: p.keep ? `inset(0 ${(1 - p.keep[1]) * 100}% 0 ${p.keep[0] * 100}%)` : undefined }} />
      ))}
      {drawing.pieces.filter((p) => p.path).map((p) => (
        <span key={p.path} className={`gunart__hit${p.path === picked ? ' on' : ''}`} title={armory.fullName(p.id)} onClick={() => onPick(p.path)}
          style={{ left: x(p.box[0]), top: y(p.box[1]), width: `${((p.box[2] - p.box[0]) / view.w) * 100}%`, height: `${((p.box[3] - p.box[1]) / view.h) * 100}%` }} />
      ))}
      {plus ? drawing.empty.map((e) => <span key={e.path} className={`gunart__plus${e.path === picked ? ' on' : ''}`} onClick={() => onPick(e.path)} style={{ left: x(e.x), top: y(e.y) }}>+</span>) : null}
    </div>
  );
}
