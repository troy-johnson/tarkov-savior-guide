import type { StepActions } from './StepDetail';
import { Checkbox, Chip, ItemIcon, SquadTicks, Toggle, stepCheckState } from './ui';
import type { Overlays } from './MapView';
import type { MapIntel } from '../data/mapIntel';
import type { MapLoot } from '../data/mapLoot';
import { usePacked } from '../hooks/usePacked';
import { stepKeys, type BringLine } from '../lib/bring';
import type { StepView } from '../types';

// Parts that the raid planner and the raid screen share.

export function StepRow({ step, number, pinned, selected, actions, onOpen, showKeys }: {
  step: StepView; number?: number; pinned: boolean; selected: boolean; actions: StepActions; onOpen: () => void; showKeys?: boolean;
}) {
  const cls = step.isComplete ? 'done' : !step.isApplicable ? 'na' : step.isAvailable ? '' : 'locked';
  const meta = [step.quest.title, step.progress.status === 'in_progress' && !step.isComplete ? 'In progress' : null].filter(Boolean).join(' · ');
  const keys = showKeys ? stepKeys(step) : [];
  return (
    <div className={`row ${cls}${selected ? ' selected' : ''}`}>
      <Checkbox state={stepCheckState(step)} label={`Mark done: ${step.title}`} onChange={(c) => actions.setStatus(step, c ? 'done' : 'not_started')} />
      {number ? <span className="numb">{number}</span> : step.isAvailable && !pinned ? <span className="numb nopin">no pin</span> : !step.isAvailable && !step.isComplete ? <span className="numb locked">🔒</span> : <span className="numb nopin">✓</span>}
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

// Keys and special equipment for this raid, with "packed" ticks saved per map in this browser.
export function BringList({ lines, runId, map }: { lines: BringLine[]; runId: string; map: string }) {
  const { packed, toggle } = usePacked(runId, map);
  if (!lines.length) return <p className="small muted">No keys or special equipment for the story steps and active trader quests on {map}.</p>;
  return (
    <div>
      {lines.map((l) => {
        const on = packed.has(l.item);
        return (
          <div key={l.item} className={`item${on ? ' is-checked' : ''}`}>
            <Checkbox small state={on ? 'done' : 'empty'} label={`Packed: ${l.item}`} onChange={(c) => toggle(l.item, c)} />
            <ItemIcon label={l.item} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="t">{l.count && l.count > 1 ? `${l.count}× ` : ''}{l.item}</div>
              <div className="s">For: {l.why.slice(0, 3).join(', ')}{l.why.length > 3 ? ` +${l.why.length - 3}` : ''}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Map layer toggles. A layer shows only when the map has that data.
// `all` adds the story step pins and the building outlines, which the planner always shows.
export function LayerToggles({ overlays, set, intel, all }: { overlays: Overlays; set: (patch: Partial<Overlays>) => void; intel: MapIntel | null; all?: boolean }) {
  return (
    <>
      {all ? <Toggle on={overlays.steps} label="Story steps" onChange={(v) => set({ steps: v })} /> : null}
      {all && intel?.layers.length ? <Toggle on={overlays.buildings} label="Buildings with floors" onChange={(v) => set({ buildings: v })} /> : null}
      <Toggle on={overlays.callouts} label="Callouts" onChange={(v) => set({ callouts: v })} />
      {overlays.callouts ? <Toggle on={overlays.moreCallouts} label="More callouts" onChange={(v) => set({ moreCallouts: v })} /> : null}
      <Toggle on={overlays.bosses} label="Bosses" onChange={(v) => set({ bosses: v })} />
      <Toggle on={overlays.extracts} label="Extracts" onChange={(v) => set({ extracts: v })} />
      <Toggle on={overlays.spawns} label="PMC spawns" onChange={(v) => set({ spawns: v })} />
      {intel?.hazards?.length || intel?.artillery?.length ? <Toggle on={overlays.hazards} label="Hazards" onChange={(v) => set({ hazards: v })} /> : null}
      {intel?.btrStops?.length ? <Toggle on={overlays.btr} label="BTR stops" onChange={(v) => set({ btr: v })} /> : null}
      <Toggle on={overlays.quests} label="Trader quests" onChange={(v) => set({ quests: v })} />
      <Toggle on={overlays.keys} label="Locked doors" onChange={(v) => set({ keys: v })} />
      <Toggle on={overlays.loot} label="Loot" onChange={(v) => set({ loot: v })} />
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
