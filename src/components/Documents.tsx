import { useEffect, useState } from 'react';
import { DAILY_CAP, DOCS_RAW_KEY, ICEBREAKER_TYPES, WIKI_DAILY_CAP, addDocs, counterAt, parseCounter, typesOnMap, untilText, type DocCounter, type MapDoc } from '../lib/battlepass';
import type { Player } from '../lib/squad';
import type { StepProgressRecord } from '../types';

// BattlePass documents (Seasonal mode only): the types on a map and each player's daily counter.
export type DocsSquad = {
  players: Player[];
  me: string;
  rawProgress: Record<string, Record<string, StepProgressRecord>>;
  setCounter: (c: DocCounter, playerId: string) => void;
};

export const SEASON_NOTE = 'These are Season 1 (Kord Breach) document spots. Season 2 has new documents, and nobody has mapped their spots here yet. The Battle Pass that is active in game decides which documents you find.';

// The time now, updated every minute, so "resets in" and an expired window stay correct.
function useNow() {
  const [, setTick] = useState(0);
  useEffect(() => { const id = window.setInterval(() => setTick((t) => t + 1), 60000); return () => window.clearInterval(id); }, []);
  return new Date();
}

export function DocsCounter({ squad }: { squad: DocsSquad }) {
  const now = useNow();
  const cap = DAILY_CAP.seasonal;
  const list = squad.players.length ? squad.players : [{ id: squad.me, name: 'Me' }];
  return (
    <div className="docscount">
      {list.map((p) => {
        const c = parseCounter(squad.rawProgress[p.id]?.[DOCS_RAW_KEY]?.current_note);
        const s = counterAt(c, now, cap);
        const bump = (d: number) => squad.setCounter(addDocs(c, d, new Date(), cap), p.id);
        const who = list.length > 1 ? p.name : 'You';
        return (
          <div key={p.id} className={`docscount__row${s.full ? ' full' : ''}`}>
            <div className="docscount__who">
              <b>{who}{list.length > 1 && p.id === squad.me ? ' (you)' : ''}</b>
              <span className="docscount__n" aria-label={`${who}: ${s.count} of ${cap} documents today`}>{s.count} / {cap}</span>
              <span className="docscount__btns">
                <button type="button" className="btn" disabled={!s.count} aria-label={`${who}: one document less`} onClick={() => bump(-1)}>−</button>
                <button type="button" className="btn" disabled={s.full} aria-label={`${who}: one more document`} onClick={() => bump(1)}>+1</button>
              </span>
            </div>
            <div className="docscount__bar" aria-hidden="true"><i style={{ width: `${(100 * s.count) / cap}%` }} /></div>
            <span className="small muted">{s.full ? 'Daily limit reached. ' : `${s.left} left. `}{s.resetsAt ? `Resets in ${untilText(s.resetsAt, now)}.` : 'The day starts with the first document you carry out.'}</span>
          </div>
        );
      })}
      <p className="small muted">Count the documents you carry out. Limit: {cap} a day on a Seasonal character (BSG, 13 August 2026; the EFT Wiki says {WIKI_DAILY_CAP.seasonal}),
        shared with PvP and PvE. BSG gives no reset time. Players report a reset 24 hours after the first document. The BattlePass screen in game shows what is left.</p>
    </div>
  );
}

// My count today, for a folded section header.
export function DocsChip({ squad }: { squad: DocsSquad }) {
  const now = useNow();
  const s = counterAt(parseCounter(squad.rawProgress[squad.me]?.[DOCS_RAW_KEY]?.current_note), now);
  return <span className={`chip${s.full ? ' done' : ''}`}>{s.count} / {s.cap}</span>;
}

// The types on this map, the Season 1 note, and the counter.
export function DocsCard({ map, docs, squad, on }: { map: string; docs: MapDoc[]; squad: DocsSquad; on: boolean }) {
  const types = typesOnMap(docs);
  return (
    <section className="card pad" data-domain="season">
      <div className="sectionhead"><h3 className="h2">Documents on {map}</h3><span className="count">{docs.length}</span></div>
      <DocTypes map={map} docs={docs} />
      <p className="small muted">{SEASON_NOTE}{types.length ? (on ? ' D markers show the spots.' : ' Turn on Documents to see the spots.') : ''}</p>
      <DocsCounter squad={squad} />
    </section>
  );
}

export function DocTypes({ map, docs }: { map: string; docs: MapDoc[] }) {
  const types = typesOnMap(docs);
  if (!types.length) {
    return <p className="small">{map === 'Icebreaker' ? `No spots on the map. The EFT Wiki (CC BY-NC-SA) lists ${ICEBREAKER_TYPES.join(', ')} on Icebreaker.` : `No document spots on ${map}.`}</p>;
  }
  return (
    <div className="doctypes">
      {types.map(({ type, t, count }) => (
        <span key={type.id} className="doctype"><i className={`mk-key doc d${t}`}>D</i> {type.name} <span className="muted">{count}</span></span>
      ))}
    </div>
  );
}
