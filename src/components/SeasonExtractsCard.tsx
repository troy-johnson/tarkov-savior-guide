import { mapIntel } from '../data/mapIntel';
import type { SeasonExtracts } from '../hooks/useSeasonExtracts';
import { CHANGED_MAPS, type ExtractStatus } from '../lib/seasonExtracts';
import { Fold } from './Fold';

// Seasonal mode: every PMC and shared extract on the map with what the squad saw in Season 2, and buttons to mark
// it after a raid. Each player's marks sync with the squad; the newest mark of any player shows.
export function SeasonExtractsCard({ map, season }: { map: string; season: SeasonExtracts }) {
  const extracts = (mapIntel(map)?.extracts ?? []).filter((e) => e.faction !== 'scav' && e.name);
  const btn = (name: string, s: ExtractStatus, label: string) => {
    const on = season.mine(name) === s;
    return (
      <button type="button" className={`lootchip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => season.mark(name, on ? null : s)}
        title={on ? 'Click again to remove your mark' : `Mark ${name} ${label.toLowerCase()} in Season 2`}>{label}</button>
    );
  };
  return (
    <div className="s2xcard">
      <p className="small muted">{CHANGED_MAPS.includes(map)
        ? 'Season 2 changed the extracts on this map. Some open late, are for solo players only, need a skill level or certain gear, or close to enemies of the UN. BSG has not said which ones. Cars cost euros.'
        : 'The Season 2 patch notes list no extract changes on this map.'} After a raid, mark what you saw. The route uses extracts seen open first and skips closed ones.</p>
      {extracts.length ? (
        <ul className="s2xlist">
          {extracts.filter((e, i) => extracts.findIndex((x) => x.name === e.name) === i).map((e) => {
            const st = season.statusOf(e.name!);
            return (
              <li key={e.name} className={`s2xrow ${st?.status ?? 'unconfirmed'}`}>
                <div style={{ minWidth: 0 }}>
                  <div className="t">{e.name}{e.faction === 'shared' || !e.faction ? <span className="small muted"> · shared</span> : null}</div>
                  <div className="s">{season.lineOf(e.name!)}</div>
                </div>
                <span className="s2xbtns" role="group" aria-label={`Your mark for ${e.name}`}>
                  {btn(e.name!, 'open', 'Seen open')}
                  {btn(e.name!, 'closed', 'Closed')}
                </span>
              </li>
            );
          })}
        </ul>
      ) : <p className="small muted">No PMC extract data for {map}.</p>}
    </div>
  );
}

// Seasonal mode: the Season 2 global rules that change how to plan a raid. Links to the Season 2 page.
export function SeasonRulesBanner({ fleaLocked }: { fleaLocked: boolean }) {
  return (
    <div className="s2rules small" role="note" aria-label="Season 2 rules">
      <Fold title="Season 2 rules" summary="No insurance. Limited extracts. Cars cost euros. Bring a UN radio." attention>
        <p>Extracts are limited on seven maps. Without a UN radio, any kill makes the UN hostile.</p>
        <p>The flea market is {fleaLocked ? 'locked' : 'open'}. It uses euros only. Meds and food are scarce.</p>
        <a className="btn" href="#/season">Seasonal starter checklist</a>
      </Fold>
    </div>
  );
}
