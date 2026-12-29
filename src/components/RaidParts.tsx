import type { StepActions } from './StepDetail';
import { GameImage } from './GameImage';
import { stepField } from '../data/fieldData';
import { itemIdByName, pickStepPhoto, rescaleWikiThumb } from '../lib/gameImages';
import { useImageData } from '../hooks/useGameImages';
import { Checkbox, Chip, ItemIcon, SquadTicks, Toggle, stepCheckState } from './ui';
import type { Overlays } from './MapView';
import type { MapIntel } from '../data/mapIntel';
import type { KeyRow, KeyUse, MapLoot } from '../data/mapLoot';
import { usePacked } from '../hooks/usePacked';
import { useState } from 'react';
import { readSetting, writeSetting } from '../lib/browserStorage';
import { filterBring, stepKeys, type BringLine, type BringSource } from '../lib/bring';
import { conditionsOnly, needFor, type ExtractNeed } from '../lib/extractNeeds';
import type { StepView } from '../types';
import type { SeasonExtracts } from '../hooks/useSeasonExtracts';

// Parts that the raid planner and the raid screen share.

// `compact` (In raid, Pop out): a 64 × 36 photo instead of 96 × 54.
export function StepRow({ step, number, pinned, selected, actions, onOpen, showKeys, compact }: {
  step: StepView; number?: number; pinned: boolean; selected: boolean; actions: StepActions; onOpen: () => void; showKeys?: boolean; compact?: boolean;
}) {
  const photo = pickStepPhoto(stepField(step.id).guide?.images);
  const cls = step.isComplete ? 'done' : !step.isApplicable ? 'na' : step.isAvailable ? '' : 'locked';
  const meta = [step.quest.title, step.progress.status === 'in_progress' && !step.isComplete ? 'In progress' : null,
    step.me.onPath ? null : 'Not on your path'].filter(Boolean).join(' · ');
  const keys = showKeys ? stepKeys(step) : [];
  return (
    <div className={`row ${cls}${selected ? ' selected' : ''}`}>
      <Checkbox state={stepCheckState(step)} label={`Mark done: ${step.title}`} onChange={(c) => actions.setStatus(step, c ? 'done' : 'not_started')} />
      {number ? <span className="numb">{number}</span> : step.isAvailable && !pinned ? <span className="numb nopin">no pin</span> : !step.isAvailable && !step.isComplete ? <span className="numb locked">🔒</span> : <span className="numb nopin">✓</span>}
      <GameImage src={photo ? rescaleWikiThumb(photo.thumb, compact ? 128 : 192) : null} slot={compact ? 'raid' : 'step'} alt={photo?.caption ?? ''}
        fallback={number ? String(number).padStart(2, '0') : '—'} whenOff={null} />
      <div className="row__main">
        <button type="button" className="row__open" onClick={onOpen}>
          <span className="t">{step.title}</span>
          <span className="s">{meta}{step.major_evidence ? <> <Chip kind="ev">Major evidence</Chip></> : null}{!step.isAvailable && !step.isComplete && step.waitingFor[0] ? ` · Waiting for: ${step.waitingFor[0]}${step.waitingFor.length > 1 ? ` +${step.waitingFor.length - 1}` : ''}` : ''}</span>
          {keys.length ? <span className="needkey">⚿ {keys.join(', ')}</span> : null}
        </button>
        {step.squad.length > 1 ? <SquadTicks step={step} onToggle={(p, d) => actions.setStatus(step, d ? 'done' : 'not_started', p)} /> : null}
      </div>
    </div>
  );
}

// Keys and special equipment for this raid, with "packed" ticks saved per map in this browser. The chips show
// what story steps need, what trader quests need, or both; the choice is saved in this browser.
const SHOW_KEY = 'tarkov-savior-guide-bring-show';
const readShow = (): Record<BringSource, boolean> => {
  const base = { story: true, quest: true, extract: true };
  try { return { ...base, ...JSON.parse(window.localStorage.getItem(SHOW_KEY) ?? '{}') }; } catch { return base; }
};

// `needs`: the map's extract needs, for the extract conditions (no armor vest, co-op, pull a lever).
// `season` (Seasonal mode): each extract line also says whether the extract is confirmed for Season 2.
// `packKey`: the browser record of the packed ticks (packedKey).
export function BringList({ lines, packKey, map, needs = [], season }: { lines: BringLine[]; packKey: string; map: string; needs?: ExtractNeed[]; season?: SeasonExtracts | null }) {
  const { packed, toggle, clear } = usePacked(packKey);
  const imgData = useImageData();
  const [show, setShowState] = useState(readShow);
  const setShow = (src: BringSource, on: boolean) => setShowState((s) => { const n = { ...s, [src]: on }; writeSetting(SHOW_KEY, JSON.stringify(n)); return n; });
  const rulesOnly = conditionsOnly(needs);
  if (!lines.length && !rulesOnly.length) return <p className="small muted">No keys or special equipment for the story steps and active trader quests on {map}.</p>;
  const count = (src: BringSource) => lines.filter((l) => l.from.some((f) => f.src === src)).length + (src === 'extract' ? rulesOnly.length : 0);
  const shown = filterBring(lines, show);
  const conds = (l: BringLine) => l.from.filter((f) => f.src === 'extract').map((f) => ({ name: f.name, c: needFor(needs, f.name)?.conditions ?? [] })).filter((x) => x.c.length);
  return (
    <div>
      <div className="bringfilter" role="group" aria-label="Show items for">
        {([['story', 'Story'], ['quest', 'Side quests'], ['extract', 'Extracts']] as const).map(([src, label]) => (
          <button key={src} type="button" className={`lootchip${show[src] ? ' on' : ''}`} aria-pressed={show[src]} disabled={!count(src)} onClick={() => setShow(src, !show[src])}>
            {label} <span className="muted">{count(src)}</span>
          </button>
        ))}
        {packed.size ? <button type="button" className="linkish small" onClick={clear}>Clear packed ({packed.size})</button> : null}
      </div>
      {shown.length || (show.extract && rulesOnly.length) ? null : <p className="small muted">Turn on Story, Side quests, or Extracts to see what to bring.</p>}
      {shown.map((l) => {
        const on = packed.has(l.item);
        const n = l.from.reduce((a, f) => a + (f.count ?? 0), 0);
        const why = l.from.map((f) => (f.src === 'extract' ? `${f.name} (extract)` : f.name));
        return (
          <div key={l.item} className={`item${on ? ' is-checked' : ''}`}>
            <Checkbox small state={on ? 'done' : 'empty'} label={`Packed: ${l.item}`} onChange={(c) => toggle(l.item, c)} />
            <ItemIcon label={l.item} id={itemIdByName(l.item, imgData)} slot="gear" />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="t">{n > 1 ? `${n}× ` : ''}{l.item}</div>
              <div className="s">For: {why.slice(0, 3).join(', ')}{why.length > 3 ? ` +${why.length - 3}` : ''}</div>
              {show.extract ? conds(l).map((x) => <div key={x.name} className="s xcond">{x.name}: {x.c.join(' · ')}</div>) : null}
              {show.extract && season ? l.from.filter((f) => f.src === 'extract').map((f) => <div key={`s2${f.name}`} className={`s s2x ${season.statusOf(f.name)?.status ?? 'unconfirmed'}`}>{f.name}: {season.lineOf(f.name)}</div>) : null}
            </div>
          </div>
        );
      })}
      {show.extract && rulesOnly.length ? (
        <div className="xrules">
          <div className="label">Extracts with conditions, nothing to bring</div>
          {rulesOnly.map((n) => <div key={n.extract} className="s xcond"><b>{n.extract}</b>: {n.conditions!.join(' · ')}{season ? <span className={`s2x ${season.statusOf(n.extract)?.status ?? 'unconfirmed'}`}> · {season.lineOf(n.extract)}</span> : null}</div>)}
        </div>
      ) : null}
    </div>
  );
}

// Map layer toggles. A layer shows only when the map has that data.
// The planner always shows building outlines.
// `docs`: offer the BattlePass documents layer (Seasonal mode, on a map with document spots).
export function LayerToggles({ overlays, set, intel, all, docs }: { overlays: Overlays; set: (patch: Partial<Overlays>) => void; intel: MapIntel | null; all?: boolean; docs?: boolean }) {
  return (
    <>
      <Toggle on={overlays.steps} label="Story steps" onChange={(v) => set({ steps: v })} />
      <Toggle on={overlays.quests} label="Trader quests" onChange={(v) => set({ quests: v })} />
      {all && intel?.layers.length ? <Toggle on={overlays.buildings} label="Buildings with floors" onChange={(v) => set({ buildings: v })} /> : null}
      <Toggle on={overlays.callouts} label="Callouts" onChange={(v) => set({ callouts: v })} />
      {overlays.callouts ? <Toggle on={overlays.moreCallouts} label="More callouts" onChange={(v) => set({ moreCallouts: v })} /> : null}
      <Toggle on={overlays.bosses} label="Bosses" onChange={(v) => set({ bosses: v })} />
      <Toggle on={overlays.extracts} label="Extracts" onChange={(v) => set({ extracts: v })} />
      <Toggle on={overlays.spawns} label="PMC spawns" onChange={(v) => set({ spawns: v })} />
      {intel?.hazards?.length || intel?.artillery?.length ? <Toggle on={overlays.hazards} label="Hazards" onChange={(v) => set({ hazards: v })} /> : null}
      {intel?.btrStops?.length ? <Toggle on={overlays.btr} label="BTR stops" onChange={(v) => set({ btr: v })} /> : null}
      <Toggle on={overlays.keys} label="Locked doors" onChange={(v) => set({ keys: v })} />
      <Toggle on={overlays.loot} label="Loot" onChange={(v) => set({ loot: v })} />
      {docs ? <Toggle on={overlays.docs} label="Documents" onChange={(v) => set({ docs: v })} /> : null}
    </>
  );
}

export function LootTypes({ loot, overlays, set }: { loot: MapLoot | null; overlays: Overlays; set: (patch: Partial<Overlays>) => void }) {
  if (!overlays.loot || !loot) return null;
  return (
    <div className="overlaybar lootbar" role="group" aria-label="Loot container types">
      <span className="label">Loot</span>
      {Object.entries(loot.containers).sort((a, b) => b[1].length - a[1].length).map(([type, pts]) => {
        const on = overlays.lootTypes.includes(type);
        return (
          <button key={type} type="button" className={`lootchip${on ? ' on' : ''}`} aria-pressed={on}
            onClick={() => set({ lootTypes: on ? overlays.lootTypes.filter((t) => t !== type) : [...overlays.lootTypes, type] })}>
            {type} <span className="muted">{pts.length}</span>
          </button>
        );
      })}
    </div>
  );
}

// Every key on the map, tagged by what it is good for, with chips to filter by use.
const USE_LABEL: Record<KeyUse, string> = { now: 'Needed now', story: 'Story', quest: 'Quests', extract: 'Extract', loot: 'Loot', other: 'Other' };
const KEY_SHOW = 'tarkov-savior-guide-key-show';
export function KeysCard({ rows, map }: { rows: KeyRow[]; map: string }) {
  const [show, setShowState] = useState<KeyUse | 'all'>(() => (readSetting(KEY_SHOW) as KeyUse | null) ?? 'all');
  const setShow = (u: KeyUse | 'all') => { writeSetting(KEY_SHOW, u); setShowState(u); };
  const count = (u: KeyUse) => rows.filter((r) => r.uses.includes(u)).length;
  const shown = show === 'all' ? rows : rows.filter((r) => r.uses.includes(show));
  const imgData = useImageData();
  return (
    <section className="card pad strip" data-domain="gear">
      <div className="sectionhead"><h3 className="h2">Keys on {map}</h3><span className="count">{rows.length}</span></div>
      <div className="bringfilter" role="radiogroup" aria-label="Show keys for">
        <button type="button" role="radio" aria-checked={show === 'all'} className={`lootchip${show === 'all' ? ' on' : ''}`} onClick={() => setShow('all')}>All <span className="muted">{rows.length}</span></button>
        {(Object.keys(USE_LABEL) as KeyUse[]).filter((u) => u === 'story' || u === 'quest' || show === u || count(u)).map((u) => (
          <button key={u} type="button" role="radio" aria-checked={show === u} className={`lootchip${show === u ? ' on' : ''}`} onClick={() => setShow(u)}>{USE_LABEL[u]} <span className="muted">{count(u)}</span></button>
        ))}
      </div>
      <div className="rows">
        {!shown.length ? <p className="small muted">No matching keys on {map}.</p> : null}
        {shown.map((k) => (
          <div key={k.key} className={`keyrow${k.uses[0] === 'now' ? ' useful' : ''}`}>
            <ItemIcon label={k.key} id={itemIdByName(k.key, imgData)} slot="gear" />
            <div className="keyrow__main">
              <div className="t">{k.key} {k.uses.filter((u) => u !== 'other').map((u) => <span key={u} className={`keytag ${u}`}>{USE_LABEL[u]}</span>)}</div>
              <div className="s">
                {k.extract.length ? <div>Opens extract: {k.extract.join(', ')}</div> : null}
                {k.quests.length ? <div>Quests: {k.quests.join(', ')}</div> : null}
                {k.behind ? <div>Behind the lock: {k.behind}</div> : null}
                {k.note ? <div>{k.note}</div> : null}
                {!k.extract.length && !k.quests.length && !k.behind && !k.note ? <div>{[k.doors ? `${k.doors} door${k.doors === 1 ? '' : 's'}` : null, k.trunks ? `${k.trunks} trunk${k.trunks === 1 ? '' : 's'}` : null].filter(Boolean).join(', ') || 'No notes'}</div> : null}
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="small muted">Locks and quests from tarkov.dev. Extract keys and "behind the lock" from the Escape from Tarkov Wiki (CC BY-NC-SA). Turn on Locked doors to see each lock on the map.</p>
    </section>
  );
}
