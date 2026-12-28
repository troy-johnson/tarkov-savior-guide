import { useEffect, useMemo, useState } from 'react';
import { rub } from '../lib/crafts';
import { ergoNeeded, flat, stats, type Fitted, type Stats } from '../lib/gunBuild';
import { GEAR, META, type Access, type Armory } from '../lib/gunData';
import { bill, closestPreset, fitSight, places, sightsFor, swap, type Path, type Place } from '../lib/gunEdit';
import { slotName, unlockText, where } from '../lib/gunText';
import { HP, killChances, ttk, type Ttk } from '../lib/gunTtk';
import { useShowImages } from '../hooks/useGameImages';
import { useGunArt } from '../hooks/useGunData';
import { Choice } from './Choice';
import { GunArt } from './GunArt';
import { ItemArt } from './GameImage';
import { Change, GunPanel, type PanelRow } from './GunPanel';
import { WarnIcon } from './ui';

// Gun workbench: the gun in the middle, a tile for each slot around it, and a part list for the slot that you pick.
type Props = {
  armory: Armory; gun: string; tree: Fitted[]; start: Fitted[]; title: string;
  // `who`: what the player can buy. `access`: whose prices count (everything, for the Meta build).
  // `startKey` changes when the start build changes, for example when the player picks another sight.
  who: Access; access: Access; startKey: string; onChange: (tree: Fitted[]) => void; onSight: (id: string | null) => void;
};

type Zone = 'top' | 'left' | 'right' | 'bottom';
const ZONES: Array<[Zone, RegExp]> = [
  ['left', /muzzle|barrel|gas_block|launcher|bipod/], ['right', /stock|charge|trigger|hammer|catch/],
  ['top', /scope|sight|reciever|nvg/], ['bottom', /./],
];
const zoneOf = (p: Place): Zone => ZONES.find(([, r]) => r.test(p.slot.name))![0];
const keyOf = (path: Path) => path.join('/');
// `round`: the weight of one round, when it is not the gun's usual ammo.
function statsOf(a: Armory, gun: string, tree: readonly Fitted[], round?: number): Stats {
  const partOf = a.partOf(gun);
  const parts = flat(tree).map((id) => partOf(id)!);
  const s = stats(a.gun(gun), parts);
  return round == null ? s : { ...s, weight: s.weight + parts.reduce((n, p) => n + (p.capacity ?? 0), 0) * (round - a.file.guns[gun].aw) };
}

// Ammo for each gun and the target, saved in this browser.
const AMMO_KEY = 'tarkov-savior-guide-gun-ammo';
const TARGET_KEY = 'tarkov-savior-guide-gun-target';
type Target = { where: 'chest' | 'head'; level: number };
function read<T extends object>(key: string, none: T): T {
  try { return { ...none, ...JSON.parse(window.localStorage.getItem(key) || '{}') }; } catch { return none; }
}
const save = (key: string, v: object) => window.localStorage.setItem(key, JSON.stringify(v));

function killTime(a: Armory, gun: string, ammo: string, t: Target): Ttk | null {
  const [, pen, damage, pellets, , , armorDamage, penSpread] = a.file.ammo[ammo];
  const row = a.file.armor[t.where][t.level];
  const armor = row ? { level: t.level, durability: row[1], destructibility: row[2], blunt: row[3] } : null;
  const g = a.file.guns[gun];
  return ttk(killChances({ damage, pen, pellets, armorDamage, penSpread }, armor, HP[t.where]), g.auto ? g.rpm : null);
}
const shotsText = (t: Ttk) => `${t.shots} ${t.shots === 1 ? 'shot' : 'shots'}`;

function Tile({ armory, gun, place, on, onPick }: { armory: Armory; gun: string; place: Place; on: boolean; onPick: () => void }) {
  const p = place.part ? armory.partOf(gun)(place.part.id)! : null;
  const g = armory.file.guns[gun];
  const label = slotName(place.slot.name);
  return (
    <button type="button" className={`bench__tile${on ? ' on' : ''}${p ? '' : ' empty'}${!p && place.slot.required ? ' need' : ''}`} aria-pressed={on} onClick={onPick}
      title={`${label}${place.parent ? ` on ${armory.fullName(place.parent)}` : ''}: ${p ? armory.fullName(p.id) : 'empty'}`}>
      <span className="bench__slot">{label}</span>
      {p ? <ItemArt id={p.id} name={armory.name(p.id)} slot="row" /> : <span className="bench__plus" aria-hidden="true">+</span>}
      <span className="bench__name">{p ? armory.name(p.id) : place.slot.required ? 'Needs a part' : 'Empty'}</span>
      {p ? <span className="bench__fx">{p.recoil ? <Change value={p.recoil * g.v} lowIsGood digits={1} unit=" rec" /> : null}{p.ergo ? <Change value={p.ergo} digits={1} unit=" ergo" /> : null}</span> : null}
    </button>
  );
}

const SORTS = [['recoil', 'Least recoil'], ['ergo', 'Most ergonomics'], ['cost', 'Cheapest']] as const;
type ListProps = Pick<Props, 'armory' | 'gun' | 'tree' | 'who' | 'access'> & { onClose: () => void };

// What a build is worth next to the build that the player has now.
function useCompare({ armory, gun, tree, access }: Pick<Props, 'armory' | 'gun' | 'tree' | 'access'>) {
  return useMemo(() => {
    const s = statsOf(armory, gun, tree);
    const cost = bill(armory, gun, flat(tree), access).total;
    const had = new Set(places(armory, gun, tree).filter((p) => p.slot.required && !p.part).map((p) => keyOf(p.path)));
    return {
      s, cost,
      to: (next: readonly Fitted[]) => {
        const n = statsOf(armory, gun, next);
        const d = { recoil: n.recoilV - s.recoilV, ergo: n.ergo - s.ergo, cost: bill(armory, gun, flat(next), access).total - cost };
        const needs = places(armory, gun, next).filter((p) => p.slot.required && !p.part && !had.has(keyOf(p.path))).map((p) => slotName(p.slot.name).toLowerCase());
        return {
          needs, sort: { recoil: Number(d.recoil.toFixed(3)), ergo: -Number(d.ergo.toFixed(3)), cost: d.cost },
          nums: <><span><Change value={d.recoil} lowIsGood digits={1} /> recoil</span><span><Change value={d.ergo} digits={1} /> ergo</span><span><Change value={d.cost} lowIsGood unit=" ₽" /></span></>,
        };
      },
    };
  }, [armory, gun, tree, access]);
}

function seller(a: Armory, id: string, who: Access) {
  const offer = a.offer(id, who);
  return { mine: offer != null, from: offer ? where(a, offer) : unlockText(a, id, who), name: a.fullName(id), text: `${a.fullName(id)} ${a.name(id)}`.toLowerCase() };
}

function PartList({ armory, gun, tree, place, who, access, onPick, onClose }: ListProps & { place: Place; onPick: (tree: Fitted[]) => void }) {
  const now = useCompare({ armory, gun, tree, access });
  const names = (ids: string[]) => ids.map(armory.name).join(', ');
  const rows = useMemo(() => place.slot.allowed.filter((id) => id !== place.part?.id && armory.partOf(gun)(id)).map((id): PanelRow => {
    const got = swap(armory, gun, tree, place.path, id);
    const { needs, ...rest } = now.to(got.tree);
    return {
      id, ...seller(armory, id, who), ...rest, blocked: got.blocked ? `Cannot fit with ${armory.name(got.blocked)}` : undefined,
      notes: got.blocked ? [] : [...(got.removed.length ? [`Takes off ${got.removed.map(armory.name).join(', ')}`] : []), ...(needs.length ? [`Then needs: ${needs.join(', ')}`] : [])],
    };
  }), [armory, gun, tree, place, who, now]);
  const off = place.part && !place.slot.required ? swap(armory, gun, tree, place.path, null) : null;
  return (
    <GunPanel title={slotName(place.slot.name)} what="a part" sorts={SORTS} rows={rows} onClose={onClose} onPick={(id) => onPick(swap(armory, gun, tree, place.path, id).tree)} head={<>
      <p className="small">Now: recoil <b>{now.s.recoilV.toFixed(1)}</b> · ergonomics <b>{now.s.ergo.toFixed(1)}</b> · <b>{rub(now.cost)}</b></p>
      <p className="small">On the gun: <b>{place.part ? armory.fullName(place.part.id) : 'nothing'}</b></p>
      {off ? <button type="button" className="btn" onClick={() => onPick(off.tree)}>Take it off{off.removed.length ? ` (with ${names(off.removed)})` : ''}</button> : null}
    </>} />
  );
}

const zoomText = (z?: number[]) => (z ? z.map((x) => `${x}×`).join(' to ') : '');

function SightList({ armory, gun, tree, who, access, sight, onSight, onClose }: ListProps & { sight: string | null; onSight: Props['onSight'] }) {
  const now = useCompare({ armory, gun, tree, access });
  const rows = useMemo(() => sightsFor(armory, gun).filter((id) => id !== sight).map((id): PanelRow => {
    const next = fitSight(armory, gun, tree, id, access);
    const { needs, ...rest } = now.to(next ?? tree);
    const before = flat(tree);
    const mounts = next ? flat(next).filter((x) => x !== id && !before.includes(x)) : [];
    const p = armory.file.parts[id];
    return {
      id, ...seller(armory, id, who), ...rest, info: [zoomText(p.z), p.o === 3 ? 'night or thermal' : ''].filter(Boolean).join(' · '), blocked: next ? undefined : 'Does not fit with these parts',
      notes: [...(mounts.length ? [`With mount ${mounts.map(armory.name).join(', ')}`] : []), ...(needs.length ? [`Then needs: ${needs.join(', ')}`] : [])],
      sort: { ...rest.sort, zoom: -(p.z ? p.z[p.z.length - 1] : 0) },
    };
  }), [armory, gun, tree, who, access, sight, now]);
  return (
    <GunPanel title="Sight" what="a sight" sorts={[['cost', 'Cheapest'], ['ergo', 'Most ergonomics'], ['zoom', 'Most zoom']]} rows={rows} onClose={onClose} onPick={onSight} head={<>
      <p className="small">On the gun: <b>{sight ? armory.fullName(sight) : 'no sight'}</b></p>
      {sight ? <button type="button" className="btn" onClick={() => onSight(null)}>Take it off</button> : null}
    </>} />
  );
}

function AmmoList({ armory, gun, who, ammo, target, onAmmo, onClose }: Pick<Props, 'armory' | 'gun' | 'who'> & { ammo: string; target: Target; onAmmo: (id: string) => void; onClose: () => void }) {
  const rows = useMemo(() => armory.file.guns[gun].a.map((id): PanelRow => {
    const [, pen, damage, pellets, , recoil] = armory.file.ammo[id];
    const price = (armory.offer(id, who) ?? armory.offer(id, META))?.price;
    const t = killTime(armory, gun, id, target);
    return {
      id, ...seller(armory, id, who), on: id === ammo, info: `Penetration ${pen} · damage ${pellets > 1 ? `${pellets}× ` : ''}${damage}`,
      sort: { kill: t ? t.shots * 1000 + t.sure : 1e9, pen: -pen, cost: price ?? 1e9 },
      nums: <><span><b>{!t ? 'Over 60 shots' : t.ms == null ? shotsText(t) : `${t.ms} ms`}</b></span>{t?.ms != null ? <span>{shotsText(t)}</span> : null}{recoil ? <span><Change value={recoil * 100} lowIsGood unit="%" /> recoil</span> : null}{price != null ? <span>{rub(price)}</span> : null}</>,
    };
  }), [armory, gun, who, ammo, target]);
  return (
    <GunPanel title="Ammo" what="ammo" sorts={[['kill', 'Fastest kill'], ['pen', 'Most penetration'], ['cost', 'Cheapest']]} rows={rows} onClose={onClose} onPick={onAmmo}
      head={<p className="small">Target: <b>{target.where}, {target.level ? `class ${target.level} armor` : 'no armor'}</b></p>} />
  );
}

// Time to kill with the picked ammo, for each armor class.
function KillTimes({ armory, gun, ammo, target, onTarget }: { armory: Armory; gun: string; ammo: string; target: Target; onTarget: (t: Target) => void }) {
  const levels = [0, ...Object.keys(armory.file.armor[target.where]).map(Number)];
  const all = useMemo(() => [0, ...Object.keys(armory.file.armor[target.where]).map(Number)].map((level) => ({ level, t: killTime(armory, gun, ammo, { where: target.where, level }) })), [armory, gun, ammo, target.where]);
  const now = all.find((x) => x.level === target.level)?.t;
  const armor = armory.file.armor[target.where][target.level];
  const auto = armory.file.guns[gun].auto;
  const pellets = armory.file.ammo[ammo][3];
  return (
    <section className="bench__kill" aria-label="Time to kill">
      <div className="bench__killhead">
        <h3 className="h3">Time to kill</h3>
        <Choice label="Hits" options={[['chest', 'Chest'], ['head', 'Head']] as const} value={target.where} onChange={(w) => onTarget({ where: w, level: armory.file.armor[w][target.level] ? target.level : Math.min(target.level, ...[Math.max(...Object.keys(armory.file.armor[w]).map(Number))]) })} />
      </div>
      <div className="bench__armor" role="radiogroup" aria-label="Target armor" style={{ gridTemplateColumns: `repeat(${levels.length}, minmax(0, 1fr))` }}>
        {all.map(({ level, t }) => (
          <button key={level} type="button" role="radio" aria-checked={level === target.level} className={level === target.level ? 'on' : ''} onClick={() => onTarget({ ...target, level })}>
            <span className="label">{level ? `Class ${level}` : 'No armor'}</span>
            <b>{!t ? '60+' : t.ms ?? t.shots}{t?.ms != null ? <small> ms</small> : null}</b>
            <span className="small muted">{!t || t.ms == null ? 'shots' : shotsText(t)}</span>
          </button>
        ))}
      </div>
      <p className="small muted">
        {now ? <>More likely dead than not after {shotsText(now)}{now.sure > now.shots ? `; 90% sure after ${now.sure}` : ''}. </> : null}
        {armor ? `Class ${target.level} here is a new ${armor[0]}. ` : ''}
        Counts hits in the same place at close range{pellets > 1 ? ', with every pellet on target' : ''}{target.where === 'chest' && armor ? ', and no soft armor behind the plate' : ''}.
        {auto ? '' : ' This gun is not full auto, so the time depends on how fast you shoot.'} Parts do not change this; ammo does.
      </p>
    </section>
  );
}

export function GunBench({ armory, gun, tree, start, title, who, access, startKey, onChange, onSight }: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  const [empties, setEmpties] = useState(true);
  const [target, setTargetState] = useState<Target>(() => read<Target>(TARGET_KEY, { where: 'chest', level: 4 }));
  const setTarget = (t: Target) => { save(TARGET_KEY, t); setTargetState(t); };
  const [rounds, setRounds] = useState(() => read<Record<string, string>>(AMMO_KEY, {}));
  const setAmmo = (id: string) => { const next = { ...read<Record<string, string>>(AMMO_KEY, {}), [gun]: id }; save(AMMO_KEY, next); setRounds(next); };
  const g = armory.file.guns[gun];
  // The player's ammo, or the round with the most penetration that they can buy.
  const ammo = g.a.includes(rounds[gun]) ? rounds[gun] : (armory.ammo(gun, who)[0] ?? armory.ammo(gun, META)[0])?.id ?? g.a[0];
  const round = ammo ? armory.file.ammo[ammo] : null;
  const [past, setPast] = useState<Fitted[][]>([]);
  useEffect(() => { setPast([]); }, [startKey]);
  const all = useMemo(() => places(armory, gun, tree), [armory, gun, tree]);
  const parts = useMemo(() => flat(tree), [tree]);
  const s = useMemo(() => statsOf(armory, gun, tree, round?.[4]), [armory, gun, tree, round]);
  const base = useMemo(() => statsOf(armory, gun, start, round?.[4]), [armory, gun, start, round]);
  const cost = useMemo(() => bill(armory, gun, parts, access), [armory, gun, parts, access]);
  const baseCost = useMemo(() => bill(armory, gun, flat(start), access).total, [armory, gun, start, access]);
  const art = useGunArt();
  const [images] = useShowImages();
  const picture = useMemo(() => closestPreset(armory, gun, parts), [armory, gun, parts]);
  const edited = tree !== start;
  const place = all.find((p) => keyOf(p.path) === picked) ?? null;
  const need = ergoNeeded(s.weight, GEAR);
  const missing = all.filter((p) => p.slot.required && !p.part);
  const sights = parts.filter((id) => armory.partOf(gun)(id)?.sight);
  const quiet = parts.some((id) => armory.partOf(gun)(id)?.silencer);
  const anySight = useMemo(() => sightsFor(armory, gun).length > 0, [armory, gun]);
  const close = () => setPicked(null);
  const toggle = (k: string) => setPicked(k === picked ? null : k);
  const seen = all.filter((p) => p.part || p.slot.required || empties || keyOf(p.path) === picked);
  const hidden = all.filter((p) => !p.part && !p.slot.required).length;
  const apply = (next: Fitted[]) => { setPast((h) => [...h, tree]); onChange(next); };
  const undo = () => { const last = past[past.length - 1]; setPast((h) => h.slice(0, -1)); onChange(last); };
  const zone = (z: Zone) => (
    <div className={`bench__zone ${z}`}>
      {seen.filter((p) => zoneOf(p) === z).map((p) => {
        const k = keyOf(p.path);
        return <Tile key={k} armory={armory} gun={gun} place={p} on={k === picked} onPick={() => toggle(k)} />;
      })}
    </div>
  );
  return (
    <section className="card pad bench" aria-label="Workbench">
      <div className="sectionhead">
        <h2 className="h3">Workbench: {title}{edited ? ' (edited)' : ''}</h2>
        <span className="bench__tools">
          <button type="button" className="btn" disabled={!past.length} onClick={undo}>Undo</button>
          <button type="button" className="btn" disabled={!edited} onClick={() => apply(start)}>Reset</button>
        </span>
      </div>
      <dl className="bench__stats" aria-live="polite">
        <div><dt className="label">Recoil</dt><dd><b>{s.recoilV.toFixed(1)}</b>{edited ? <Change value={s.recoilV - base.recoilV} lowIsGood digits={1} /> : null}</dd>{round?.[5] ? <span className="small muted">{(s.recoilV * (1 + round[5])).toFixed(1)} with {round[0]}</span> : null}</div>
        <div><dt className="label">Ergonomics</dt><dd><b>{s.ergo.toFixed(1)}</b>{edited ? <Change value={s.ergo - base.ergo} digits={1} /> : null}</dd></div>
        <div><dt className="label">Weight</dt><dd><b>{s.weight.toFixed(2)}</b><span className="small muted">kg</span>{edited ? <Change value={s.weight - base.weight} lowIsGood digits={2} /> : null}</dd></div>
        <div><dt className="label">Cost</dt><dd><b>{rub(cost.total)}</b>{edited ? <Change value={cost.total - baseCost} lowIsGood /> : null}</dd></div>
      </dl>
      <div className="bench__notes small">
        {missing.length ? <p className="guns__warn"><WarnIcon /> This gun does not work yet. It needs: {missing.map((p) => slotName(p.slot.name).toLowerCase()).join(', ')}.</p> : null}
        {Math.min(s.ergo, 100) < need - 1e-6 ? <p className="guns__warn"><WarnIcon /> Overswings: needs {Math.ceil(need)} ergonomics at this weight.</p> : null}
        {sights.length > 1 ? <p className="muted">This build has {sights.length} sights.</p> : null}
        {cost.locked ? <p className="muted">{cost.locked} {cost.locked === 1 ? 'item is' : 'items are'} still locked for you. The cost uses the price after the unlock.</p> : null}
      </div>
      <div className="bench__setup">
        {round ? (
          <button type="button" className={`bench__pick${picked === 'ammo' ? ' on' : ''}`} aria-pressed={picked === 'ammo'} onClick={() => toggle('ammo')}>
            <ItemArt id={ammo} name={round[0]} slot="row" />
            <span><span className="label">Ammo</span><b>{round[0]}</b><span className="small muted">Penetration {round[1]} · damage {round[3] > 1 ? `${round[3]}× ` : ''}{round[2]}{round[5] ? ` · recoil ${round[5] > 0 ? '+' : '−'}${Math.abs(Math.round(round[5] * 100))}%` : ''}{armory.offer(ammo, who) ? '' : ' · locked for you'}</span></span>
            <span className="bench__go">Change</span>
          </button>
        ) : null}
        {anySight ? (
          <button type="button" className={`bench__pick${picked === 'sight' ? ' on' : ''}`} aria-pressed={picked === 'sight'} onClick={() => toggle('sight')}>
            {sights[0] ? <ItemArt id={sights[0]} name={armory.name(sights[0])} slot="row" /> : <span className="bench__plus" aria-hidden="true">+</span>}
            <span><span className="label">Sight</span><b>{sights[0] ? armory.name(sights[0]) : 'Pick a sight'}</b><span className="small muted">{sights[0] ? zoomText(armory.file.parts[sights[0]].z) : 'The build has no sight yet. The mount is added for you.'}</span></span>
            <span className="bench__go">{sights[0] ? 'Change' : 'Pick'}</span>
          </button>
        ) : null}
        <p className="small muted bench__quiet">{quiet ? 'Silenced' : 'Not silenced'}</p>
      </div>
      {ammo ? <KillTimes armory={armory} gun={gun} ammo={ammo} target={target} onTarget={setTarget} /> : null}
      <div className={`bench__area${place || picked === 'ammo' || picked === 'sight' ? ' open' : ''}`}>
        <div className="bench__board">
          {zone('top')}
          {zone('left')}
          <figure className="bench__gun">
            {art?.art[gun] && images ? <GunArt armory={armory} art={art} gun={gun} tree={tree} picked={picked} plus={empties} onPick={toggle} /> : (
              <>
                <ItemArt id={picture.id} name={armory.name(gun)} slot="gun" size="512" />
                {picture.exact ? null : <figcaption className="small muted">Closest factory build. The picture does not show your exact parts.</figcaption>}
              </>
            )}
          </figure>
          {zone('right')}
          {zone('bottom')}
          <div className="bench__foot">
            <span className="small muted">Pick a part on the gun, or a tile, to change it.</span>
            {hidden ? <button type="button" className="btn" aria-pressed={empties} onClick={() => setEmpties(!empties)}>{empties ? 'Hide empty slots' : `Show ${hidden} empty slots`}</button> : null}
          </div>
        </div>
        {place ? <PartList key={picked} armory={armory} gun={gun} tree={tree} place={place} who={who} access={access} onPick={apply} onClose={close} /> : null}
        {picked === 'ammo' && ammo ? <AmmoList armory={armory} gun={gun} who={who} ammo={ammo} target={target} onAmmo={setAmmo} onClose={close} /> : null}
        {picked === 'sight' ? <SightList armory={armory} gun={gun} tree={tree} who={who} access={access} sight={sights[0] ?? null} onSight={onSight} onClose={close} /> : null}
      </div>
    </section>
  );
}
