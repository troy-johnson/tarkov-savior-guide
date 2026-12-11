import { useState } from 'react';
import type { SyncStatus } from '../hooks/useProgress';
import { inviteLink, type Player, type Session } from '../lib/squad';
import type { LivePlayer } from '../hooks/useLiveRaid';
import { LiveLine } from './LiveRaid';

export const syncLabel: Record<SyncStatus, string> = {
  local: 'This browser only',
  connecting: 'Connecting…',
  live: 'Live',
  offline: 'Offline, reconnecting…',
  not_found: 'Squad not found',
};

export function SyncDot({ sync }: { sync: SyncStatus }) {
  return <span className={`syncdot ${sync}`} title={syncLabel[sync]} aria-label={`Sync: ${syncLabel[sync]}`} />;
}

// Squad section of the profile menu.
export function SquadPanel({ session, players, me, sync, onStart, onChooseMe, onLeave, describe, live }: {
  // Short text after each player's name, for example "PvP · USEC · level 50".
  describe?: (playerId: string) => string;
  // Live raid state from the Exfil tray app, per player (hidden when stale).
  live?: LivePlayer[] | null;
  session: Session | null;
  players: Player[];
  me: string;
  sync: SyncStatus;
  onStart: (name: string, upload: boolean) => Promise<void>;
  onChooseMe: (id: string) => void;
  onLeave: () => void;
}) {
  const [name, setName] = useState('');
  const [upload, setUpload] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!session) {
    return (
      <div className="squadpanel">
        <div className="label">Squad sync</div>
        <p className="small muted">Play with a friend: both of you see and tick the same plan, live.</p>
        <label className="label" htmlFor="squad-name">Your name</label>
        <input id="squad-name" className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="For example: Troy" />
        <label className="toggle small">
          <input type="checkbox" checked={upload} onChange={(e) => setUpload(e.target.checked)} style={{ width: 18, height: 18 }} />
          Upload my current progress as mine
        </label>
        <button type="button" className="btn primary wide center" disabled={!name.trim() || busy}
          onClick={async () => {
            setBusy(true); setMsg(null);
            try { await onStart(name.trim(), upload); setMsg('Squad created. Copy the invite link below and send it to your buddy.'); }
            catch (e) { setMsg(e instanceof Error ? e.message : 'Could not create the squad.'); }
            finally { setBusy(false); }
          }}>
          {busy ? 'Creating…' : 'Create a squad'}
        </button>
        {msg ? <p className="small" role="status">{msg}</p> : null}
        <p className="small muted">Have an invite link? Open it in this browser to join.</p>
      </div>
    );
  }

  const link = inviteLink(session.squad);
  return (
    <div className="squadpanel">
      <div className="label">Squad · <SyncDot sync={sync} /> {syncLabel[sync]}</div>
      <ul className="players">
        {players.map((p) => (
          <li key={p.id}>
            <label className="toggle small">
              <input type="radio" name="me" checked={p.id === me} onChange={() => onChooseMe(p.id)} style={{ width: 18, height: 18 }} />
              {p.name}{p.id === me ? ' (you)' : ''}
            </label>
            {describe ? <span className="small muted"> {describe(p.id)}</span> : null}
            {live?.find((l) => l.id === p.id) ? <div><LiveLine player={live.find((l) => l.id === p.id)!} /></div> : null}
          </li>
        ))}
      </ul>
      <button type="button" className="btn wide center"
        onClick={async () => {
          try { await navigator.clipboard.writeText(link); setMsg('Invite link copied. Anyone with it can see and edit this squad.'); }
          catch { setMsg(link); }
        }}>
        Copy invite link
      </button>
      {msg ? <p className="small" role="status" style={{ wordBreak: 'break-all' }}>{msg}</p> : null}
      <button type="button" className="btn wide center" onClick={onLeave}>Leave squad (use this browser only)</button>
    </div>
  );
}
