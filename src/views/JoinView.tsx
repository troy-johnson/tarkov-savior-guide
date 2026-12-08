import { useEffect, useState } from 'react';
import { syncLabel, SyncDot } from '../components/SquadPanel';
import type { SyncStatus } from '../hooks/useProgress';
import type { Player, Session } from '../lib/squad';

// #/join/<squad>: open an invite link, then pick who you are or add yourself.
export function JoinView({ squad, session, players, sync, onOpen, onChooseMe, onJoin, onDone }: {
  squad: string;
  session: Session | null;
  players: Player[];
  sync: SyncStatus;
  onOpen: (squad: string) => void;
  onChooseMe: (id: string) => void;
  onJoin: (name: string) => Promise<Player>;
  onDone: () => void;
}) {
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (session?.squad !== squad) onOpen(squad);
  }, [squad, session?.squad, onOpen]);

  const ready = session?.squad === squad && sync === 'live';
  return (
    <main className="page joinpage">
      <div className="card pad join">
        <h1 className="h1">Join the squad</h1>
        <p className="small"><SyncDot sync={sync} /> {syncLabel[sync]}</p>
        {sync === 'not_found' ? <p>This invite link is not valid. Ask for a new one.</p> : null}
        {ready && players.length ? (
          <>
            <div className="label">Who are you?</div>
            <div className="join__players">
              {players.map((p) => (
                <button key={p.id} type="button" className="btn" onClick={() => { onChooseMe(p.id); onDone(); }}>I am {p.name}</button>
              ))}
            </div>
          </>
        ) : null}
        {ready ? (
          <>
            <label className="label" htmlFor="join-name">New player</label>
            <div className="profile__row">
              <input id="join-name" className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
              <button type="button" className="btn primary" disabled={!name.trim()}
                onClick={async () => {
                  try { await onJoin(name.trim()); onDone(); }
                  catch (e) { setMsg(e instanceof Error ? e.message : 'Could not join.'); }
                }}>Join</button>
            </div>
            <p className="small muted">Your progress starts empty in the squad. To bring yours in, use Import progress in the profile menu after you join.</p>
          </>
        ) : null}
        {msg ? <p className="small" role="status">{msg}</p> : null}
      </div>
    </main>
  );
}
