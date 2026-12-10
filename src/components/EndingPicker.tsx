import { ENDINGS, ENDING_SUMMARY, endingLabel } from '../lib/endings';
import type { Player } from '../lib/squad';
import type { Ending } from '../types';

// Target ending choice for this browser's player (saved per game mode and synced with the squad).
export function EndingPicker({ value, onChange, summary }: { value: Ending; onChange: (e: Ending) => void; summary?: boolean }) {
  return (
    <div className="endingpick">
      <span className="status" role="radiogroup" aria-label="Your target ending">
        {ENDINGS.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{label}</button>
        ))}
      </span>
      {summary ? <p className="small muted">{ENDING_SUMMARY[value]}</p> : null}
    </div>
  );
}

// "Troy: Savior · Brendan (you): Fallen".
export function SquadTargets({ players, me, targets }: { players: Player[]; me: string; targets: Record<string, Ending> }) {
  if (players.length < 2) return null;
  return (
    <p className="small squadtargets">
      {players.map((pl, i) => (
        <span key={pl.id}>{i ? ' · ' : ''}<b>{pl.name}{pl.id === me ? ' (you)' : ''}</b>: {endingLabel(targets[pl.id] ?? 'savior')}</span>
      ))}
    </p>
  );
}
