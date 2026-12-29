import { useMemo, useRef, useState } from 'react';
import raw from '../data/season2.json';
import type { ConfirmOptions } from '../components/ConfirmDialog';
import { Fold } from '../components/Fold';
import { FleaMarketCard, type FleaMarket } from '../components/FleaMarket';
import { WarnIcon } from '../components/ui';
import { CHECKLIST_IDS, CHECKLIST_RAW_KEY, STARTER_CHECKLIST, toggleChecked, CREATOR_BUILDS, CREATOR_VIDEOS, PERKS_RAW_KEY, TEMPLATES, balance, matchesSearch, parsePerks, togglePick, unevenText, type Modifier, type Season2File } from '../lib/season2';
import type { Player } from '../lib/squad';
import type { StepProgressRecord } from '../types';

const data = raw as Season2File;
const mods = data.modifiers;
const personal = mods.filter((m) => m.kind !== 'global');
const known = new Set(personal.map((m) => m.id));
const byId = new Map(mods.map((m) => [m.id, m]));

type Filter = 'all' | 'positive' | 'negative' | 'picked';
const FILTERS: Array<[Filter, string]> = [['all', 'All'], ['positive', 'Positive'], ['negative', 'Negative'], ['picked', 'My picks']];
const pts = (n: number) => (n > 0 ? `+${n}` : String(n));

type Props = {
  players: Player[];
  me: string;
  rawProgress: Record<string, Record<string, StepProgressRecord>>;
  setPerks: (ids: string[]) => void;
  // Starter checklist: ticks are saved per player in Seasonal mode only.
  seasonal: boolean;
  setChecklist: (ids: string[]) => void;
  onSeasonal: () => void;
  ask: (o: ConfirmOptions) => Promise<boolean>;
  flea: FleaMarket;
  isSquad: boolean;
};

function Effect({ m }: { m: Modifier }) {
  return (
    <>
      <div className="s">{m.effect.split('\n').map((l, i) => <span key={i} className="s2line">{l}</span>)}</div>
      {m.note ? <details className="small muted"><summary>Wiki notes</summary>{m.note.split('\n').map((l, i) => <div key={i}>{l}</div>)}</details> : null}
    </>
  );
}

function Build({ name, isMe, picks, onClear }: { name: string; isMe: boolean; picks: string[]; onClear?: () => void }) {
  const b = balance(picks, mods);
  const list = picks.map((id) => byId.get(id)).filter((m): m is Modifier => Boolean(m)).sort((x, y) => x.points - y.points);
  return (
    <article className={`card pad s2build${b.net ? ' over' : ''}${isMe ? ' me' : ''}`}>
      <div className="sectionhead">
        <h3 className="h3">{name}{isMe ? ' (you)' : ''}</h3>
        <span className={`s2net${b.net ? ' over' : ''}`} aria-label={`Net points ${b.net}`}>{pts(b.net)}</span>
      </div>
      <div className="small muted">Cost {b.cost} · Gain {b.gain} · {b.picks} pick{b.picks === 1 ? '' : 's'}</div>
      {b.net ? <div className="s2warn small" role="alert"><WarnIcon /> {unevenText(b.net)}</div> : null}
      {list.length ? (
        <ul className="s2picks">
          {list.map((m) => <li key={m.id}><span className={`s2pts ${m.kind}`}>{pts(m.points)}</span> {m.name}</li>)}
        </ul>
      ) : <p className="small muted">{isMe ? 'No picks yet. Pick modifiers below, or start from an example build.' : 'No picks yet.'}</p>}
      {isMe && list.length && onClear ? <button type="button" className="btn" onClick={onClear}>Clear my picks</button> : null}
    </article>
  );
}

type Member = { id: string; name: string; isMe: boolean; picks: string[]; checked: string[] };
const OPEN_CHECKLIST_TEXT: Record<string, string> = {
  'keep-fir': 'Keep found-in-raid items that you still need for quests or the hideout.',
  'fuel-task': 'The flea market is open. Check Peacekeeper’s task in game before you hand in more fuel.',
  'buy-traders': 'Check trader prices and barters before you buy on the flea market.',
};

// First-days steps for Season 2. Each player ticks their own; the squad's ticks show beside each item.
function StarterChecklist({ mine, others, seasonal, fleaOpen, setChecklist, onSeasonal }: { mine: Member; others: Member[]; seasonal: boolean; fleaOpen: boolean; setChecklist: (ids: string[]) => void; onSeasonal: () => void }) {
  const peacekeeper = mine.picks.includes('peacekeepers-insurance');
  return (
    <section className="card s2check" data-domain="season" aria-label="Season 2 starter checklist">
      <Fold title="Starter checklist" count={`${mine.checked.length}/${STARTER_CHECKLIST.length}`}
        storageKey="season-checklist" startClosed={mine.checked.length === STARTER_CHECKLIST.length}>
        <div className="sectionhead">
          <span className="small muted">The first days of Season 2, from the global rules. Our advice, not official.</span>
          {others.map((p) => <span key={p.id} className="chip na">{p.name}: {p.checked.length}/{STARTER_CHECKLIST.length}</span>)}
        </div>
        {seasonal ? null : (
          <p className="small s2check__mode">Ticks are saved in Seasonal mode only. <button type="button" className="linkish" onClick={onSeasonal}>Switch to Seasonal</button></p>
        )}
        <ul className="s2checklist">
          {STARTER_CHECKLIST.map((c) => {
            const on = mine.checked.includes(c.id);
            const also = others.filter((p) => p.checked.includes(c.id));
            return (
              <li key={c.id} className={`s2checkrow${on ? ' on' : ''}`}>
                <label className="s2checkrow__pick">
                  <input type="checkbox" checked={on} disabled={!seasonal} onChange={() => setChecklist(toggleChecked(mine.checked, c.id))} aria-label={`Done: ${c.title}`} />
                </label>
                <Fold title={<>{c.title}{also.map((p) => <span key={p.id} className="chip na s2also">{p.name} ✓</span>)}</>}>
                  <div className="small muted">{c.rule}</div>
                  <div className="s">{(fleaOpen && OPEN_CHECKLIST_TEXT[c.id]) || c.text}</div>
                  {c.id === 'cheap-kits' ? (
                    <div className="s s2check__pk">{peacekeeper ? "You picked Peacekeeper's Insurance: insure the kits that you care about with Peacekeeper (for euros)." : "Peacekeeper's Insurance (a positive modifier) gives back insurance through Peacekeeper, for euros. You have not picked it."}</div>
                  ) : null}
                </Fold>
              </li>
            );
          })}
        </ul>
      </Fold>
    </section>
  );
}

// The Season 2 page (#/season): global modifiers, and a perk planner where each squad player picks personal modifiers.
export function SeasonView({ players, me, rawProgress, setPerks, seasonal, setChecklist, onSeasonal, ask, flea, isSquad }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const modsHead = useRef<HTMLHeadingElement>(null);
  const toPerks = () => { modsHead.current?.scrollIntoView({ block: 'start' }); modsHead.current?.focus({ preventScroll: true }); };
  const squad = useMemo(() => (players.length ? players : [{ id: me, name: 'Me' }]).map((p) => ({
    ...p, isMe: p.id === me, picks: parsePerks(rawProgress[p.id]?.[PERKS_RAW_KEY]?.current_note, known),
    checked: parsePerks(rawProgress[p.id]?.[CHECKLIST_RAW_KEY]?.current_note, CHECKLIST_IDS),
  })), [players, me, rawProgress]);
  const mine = squad.find((p) => p.isMe) ?? squad[0];
  const others = squad.filter((p) => !p.isMe);
  const mineBal = balance(mine.picks, mods);

  const shown = personal
    .filter((m) => (filter === 'picked' ? mine.picks.includes(m.id) : filter === 'all' || m.kind === filter))
    .filter((m) => matchesSearch(m, search))
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'positive' ? -1 : 1) || Math.abs(a.points) - Math.abs(b.points) || a.name.localeCompare(b.name));

  const applyTemplate = async (picks: string[], name: string) => {
    if (mine.picks.length && !(await ask({ title: 'Replace your picks?', body: `Replace your ${mine.picks.length} picks with the "${name}" build?`, okLabel: 'Replace' }))) return;
    setPerks(picks.filter((id) => known.has(id)));
  };

  return (
    <main className="page season" data-domain="season">
      <div className="sectionhead">
        <h1 className="h2">Season 2: UNTAR Control</h1>
        <span className="small muted">Plan your seasonal PvP modifiers. Started 26 December 2026 (patch 1.4.0.0). Picks sync with the squad; each player sets their own.</span>
      </div>
      {seasonal ? <FleaMarketCard flea={flea} isSquad={isSquad} /> : null}
      <div className="s2caveat small" role="note">
        <WarnIcon /> <span><b>Your points must be even:</b> the negative modifiers must pay for the positive ones exactly, so your balance must be 0. There is no cap. These are the launch values, which differ from BSG's sheet of 25 December. The character screen in game is final.</span>
      </div>

      <div className="s2jump">
        <button type="button" className="btn primary" onClick={toPerks}>Plan my perks</button>
        <span className="small">Your balance: <b className={mineBal.net ? 's2bad' : ''}>{pts(mineBal.net)}</b> · {mineBal.picks} pick{mineBal.picks === 1 ? '' : 's'}</span>
        <span className="small muted">Perk picks always save to Seasonal{seasonal ? '' : ', even while you view another game mode'}.</span>
      </div>

      <StarterChecklist mine={mine} others={others} seasonal={seasonal} fleaOpen={seasonal && !flea.locked} setChecklist={setChecklist} onSeasonal={onSeasonal} />

      <div className="s2builds">
        {[mine, ...others].map((p) => (
          <Build key={p.id} name={p.name} isMe={p.isMe} picks={p.picks} onClear={p.isMe ? () => setPerks([]) : undefined} />
        ))}
      </div>

      <div className="s2grid">
        <section className="card pad strip" data-domain="season" aria-label="Modifiers">
          <div className="sectionhead">
            <h3 className="h3" ref={modsHead} tabIndex={-1}>Personal modifiers</h3><span className="count">{shown.length}</span>
            <span className="small muted">Your balance: <b className={mineBal.net ? 's2bad' : ''}>{pts(mineBal.net)}</b></span>
          </div>
          <div className="questfilters s2filters">
            <span className="status small" role="radiogroup" aria-label="Show">
              {FILTERS.map(([k, label]) => (
                <button key={k} type="button" role="radio" aria-checked={filter === k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{label}</button>
              ))}
            </span>
            <label className="qf grow"><span className="label">Search</span>
              <input className="field" type="search" placeholder="Name or effect, for example stamina" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
          </div>
          {shown.length === 0 ? <p className="small muted">No modifiers match.</p> : null}
          <ul className="s2list">
            {shown.map((m) => {
              const on = mine.picks.includes(m.id);
              const also = others.filter((p) => p.picks.includes(m.id));
              return (
                <li key={m.id} className={`s2mod${on ? ' on' : ''}`}>
                  <label className="s2mod__pick">
                    <input type="checkbox" checked={on} onChange={() => setPerks(togglePick(mine.picks, m.id, mods))} />
                    <span className={`s2pts ${m.kind}`}>{pts(m.points)}</span>
                  </label>
                  <div style={{ minWidth: 0 }}>
                    <div className="t">{m.name}{also.map((p) => <span key={p.id} className="chip na s2also">{p.name}</span>)}</div>
                    <Effect m={m} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="s2side">
          <section className="card pad strip" data-domain="season" aria-label="Global modifiers">
            <div className="sectionhead"><h3 className="h3">Global modifiers</h3><span className="small muted">For every seasonal player. No points.</span></div>
            {mods.filter((m) => m.kind === 'global').map((m) => (
              <div key={m.id} className="s2global"><div className="t">{m.name}</div><Effect m={m} /></div>
            ))}
          </section>
          <section className="card pad strip" data-domain="season" aria-label="Creator builds">
            <div className="sectionhead"><h3 className="h3">Creator builds</h3><span className="small muted">What streamers and guides picked. Made before launch.</span></div>
            {CREATOR_BUILDS.map((c) => {
              const b = balance(c.picks, mods);
              const all = [...c.picks, ...(c.maybe ?? [])];
              const list = (ids: string[]) => ids.map((id) => byId.get(id)).filter(Boolean).map((m) => `${m!.name} ${pts(m!.points)}`).join(' · ');
              return (
                <div key={c.id} className="s2tpl">
                  <div className="t">{c.name} <span className="small muted">{c.kind === 'streamer' ? 'streamer' : 'guide site'} · <a href={c.url} target="_blank" rel="noreferrer">{c.by}</a>, {c.date} · net {pts(b.net)}</span></div>
                  {c.note ? <div className="s">{c.note}</div> : null}
                  <div className="small muted">{list(c.picks)}</div>
                  {c.maybe?.length ? <div className="small muted">Maybe: {list(c.maybe)} (net {pts(balance(all, mods).net)} with them)</div> : null}
                  <div className="s2tpl__btns">
                    <button type="button" className="btn" onClick={() => void applyTemplate(c.picks, c.name)}>Use this build</button>
                    {c.maybe?.length ? <button type="button" className="btn" onClick={() => void applyTemplate(all, `${c.name} with the maybes`)}>Use it with the maybes</button> : null}
                  </div>
                </div>
              );
            })}
            <div className="sectionhead sub"><h3 className="h3">Creator videos</h3><span className="small muted">Picks not written down yet.</span></div>
            {CREATOR_VIDEOS.map((v) => (
              <div key={v.url} className="s2tpl">
                <div className="t"><a href={v.url} target="_blank" rel="noreferrer">{v.by}: {v.title}</a> <span className="small muted">{v.date}</span></div>
                {v.note ? <div className="s">{v.note}</div> : null}
              </div>
            ))}
          </section>
          <section className="card pad strip" data-domain="season" aria-label="Example builds">
            <div className="sectionhead"><h3 className="h3">Example builds</h3><span className="small muted">Our ideas, not official.</span></div>
            {TEMPLATES.map((t) => {
              const b = balance(t.picks, mods);
              return (
                <div key={t.id} className="s2tpl">
                  <div className="t">{t.name} <span className="small muted">net {pts(b.net)}</span></div>
                  <div className="s">{t.why}</div>
                  <div className="small muted">{t.picks.map((id) => byId.get(id)).filter(Boolean).map((m) => `${m!.name} ${pts(m!.points)}`).join(' · ')}</div>
                  <button type="button" className="btn" onClick={() => void applyTemplate(t.picks, t.name)}>Use this build</button>
                </div>
              );
            })}
          </section>
        </div>
      </div>
      <p className="small muted">
        Modifier data from the <a href={data.source}>Escape from Tarkov Wiki</a> ({data.attribution} Changed: wiki spellings and values set to the official sheet), as of {data.built_at}. {data.official}
      </p>
    </main>
  );
}
