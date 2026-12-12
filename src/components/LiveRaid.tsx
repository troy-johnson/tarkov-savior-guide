import { layerAt, type MapIntel } from '../data/mapIntel';
import { useNow, type LivePlayer } from '../hooks/useLiveRaid';
import { agoText, liveLabel, livePosOn, liveShown } from '../lib/liveRaid';

// Each squad player's live state from the Exfil tray app: "Troy: In raid: Woods · 12 min". Stale states are hidden.
export function LiveChips({ live, dark = false }: { live: LivePlayer[] | null; dark?: boolean }) {
  const now = useNow();
  const shown = (live ?? []).map((p) => ({ p, label: liveLabel(p.live, now) })).filter((x) => x.label);
  if (!shown.length) return null;
  return (
    <span className={`livechips${dark ? ' dark' : ''}`} aria-label="Live raid state from the Exfil tray app">
      {shown.map(({ p, label }) => (
        <span key={p.id} className={`livechip ${p.live!.state}`} title={`${p.name}${p.isMe ? ' (you)' : ''}: ${label}. Last update ${agoText(p.live!.updatedAt, now)}.`}>
          <i aria-hidden="true" /><b>{p.isMe ? 'You' : p.name}</b> {label}
        </span>
      ))}
    </span>
  );
}

// One player's chip text, for the squad panel.
export function LiveLine({ player }: { player: LivePlayer }) {
  const now = useNow();
  const label = liveLabel(player.live, now);
  return label ? <span className={`livechip ${player.live!.state}`}><i aria-hidden="true" />{label}</span> : null;
}

export function FollowToggle({ on, onChange, dark = false }: { on: boolean; onChange: (on: boolean) => void; dark?: boolean }) {
  return (
    <button type="button" aria-label="Follow my raid" className={`btn followbtn${dark ? ' dark' : ''}${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onChange(!on)}
      title="When your Exfil tray app reports loading or in raid, switch to that map. Not while a dialog or step is open.">
      <span>Follow<span className="followbtn__t"> my raid</span></span>
      <strong className="followbtn__state" aria-hidden="true">{on ? 'On' : 'Off'}</strong>
    </button>
  );
}

// "You" and squadmates on the map, from a screenshot position the tray app sent. Only in raid on this map.
export function LiveMarkers({ live, map, intel, floor, frac }: {
  live: LivePlayer[]; map: string; intel: MapIntel | null; floor: string | null;
  frac: (x: number, z: number) => { fx: number; fy: number };
}) {
  const now = useNow();
  return (
    <>
      {live.map((p) => {
        const pos = livePosOn(p.live, map, now);
        if (!pos || !liveShown(p.live, now)) return null;
        const f = frac(pos.x, pos.z);
        const fl = layerAt(intel, pos.x, pos.y, pos.z);
        const name = p.isMe ? 'You' : p.name;
        return (
          <span key={p.id} tabIndex={0} className={`mk livepos${p.isMe ? ' me' : ''}${f.fx > 0.7 ? ' flip' : ''}${(fl ?? null) !== floor ? ' otherfloor' : ''}`} style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }}
            aria-label={`${name}: position from a screenshot, ${agoText(pos.at, now)}${fl ? `, ${fl}` : ''}`}>
            <i aria-hidden="true" /><em>{name} · {agoText(pos.at, now)}{fl ? ` · ${fl}` : ''}</em>
          </span>
        );
      })}
    </>
  );
}
