import { useNow, type LivePlayer } from '../hooks/useLiveRaid';
import { agoText, type LiveRaid } from '../lib/liveRaid';
import { TRAY_DOWNLOAD, TRAY_RELEASE } from '../lib/trayRelease';
import { QUEST_LEVELS_LINK } from '../lib/questSummaries';

// The last event, whatever its age: "In raid on Woods", "Queuing for Customs".
function eventText(l: LiveRaid) {
  const map = l.map ?? (l.rawMap || 'an unknown map');
  if (l.state === 'matching') return `Queuing for ${map}`;
  if (l.state === 'loading') return `Loading ${map}`;
  if (l.state === 'in_raid') return `In raid on ${map}`;
  return `Raid on ${map} ended${l.exit ? ` (${l.exit.replace(/_/g, ' ')})` : ''}`;
}

// The "Tray app" page (#/tray): what the Exfil tray app is, how to set it up, what it reads, and its last event.
export function TrayView({ live }: { live: LivePlayer[] | null }) {
  const now = useNow();
  const mine = live?.find((p) => p.isMe);
  const others = (live ?? []).filter((p) => !p.isMe && p.live);
  return (
    <main className="page tray">
      <div className="trayhero">
        <img className="trayhero__logo" src={`${import.meta.env.BASE_URL}favicon.svg`} width="96" height="96" alt="Exfil logo" />
        <div><h1 className="h2">Exfil tray app</h1><span className="small muted">Live raid status for your squad, from the game's log files.</span></div>
      </div>
      <section className="card pad traystatus" aria-live="polite">
        <a href="#/quests/catch-up">Catch up missed quests</a>
        {' · '}<a href={QUEST_LEVELS_LINK}>Set your levels</a>
        <p className="traystatus__line">
          {mine?.live ? <>Last event from the tray app: <b>{eventText(mine.live)}</b>, {agoText(mine.live.updatedAt, now)}.</> : 'No tray app events yet.'}
        </p>
        {others.map((p) => <p key={p.id} className="small">{p.name}: {eventText(p.live!)}, {agoText(p.live!.updatedAt, now)}.</p>)}
        {!live ? <p className="small muted">The tray app sends events to a squad. Create or join a squad first (profile menu).</p> : null}
      </section>
      <div className="tray-grid">
        <section className="card pad">
          <h2 className="h2">What it is</h2>
          <p>A small Windows program that sits in the system tray while you play. It reads the game's log files and tells your squad on this site:</p>
          <ul>
            <li>when you queue, load, are in a raid, and leave it, with the map (Planner and In raid can switch to that map);</li>
            <li>trader quests you start, finish, or fail;</li>
            <li>if you turn it on: your position from the file name of a screenshot you take in raid.</li>
          </ul>
          <p>The logs do not contain your player level. Set it under <b>Your levels</b> on the Quests page.</p>
          <a className="btn primary" href={TRAY_DOWNLOAD}>Download latest tray app (Windows ZIP)</a>
          <p className="small"><a href={TRAY_RELEASE} target="_blank" rel="noreferrer">Release notes and checksums on GitHub</a></p>
        </section>
        <section className="card pad">
          <h2 className="h2">Set it up</h2>
          <ol className="traysteps">
            <li>Download the latest release from the link and unzip it.</li>
            <li>Start <code>exfil-tray.exe</code>. If Windows SmartScreen stops it, click <b>More info</b>, then <b>Run anyway</b>.</li>
            <li>Click <b>Yes</b> at the install prompt to install Exfil and add it to the Start Menu.</li>
            <li>Setup opens in the Exfil window or in your default browser.</li>
            <li>On the site, open the profile menu and click <b>Copy invite link</b>. Paste the link into Exfil to connect your squad.</li>
            <li>Choose your player and save. If Exfil cannot find the game's Logs folder, choose it when prompted.</li>
            <li>Open <b>Status</b> from the tray icon to check the connection. This website shows the last raid event Exfil sent.</li>
          </ol>
        </section>
        <section className="card pad traysafe">
          <h2 className="h2">Safety</h2>
          <ul>
            <li>It reads only the game's log text files and, if you turn it on, the file names of your screenshots (never the pictures).</li>
            <li>It never touches the game process, its memory, or its network traffic. It puts nothing in the game folder.</li>
            <li>It never presses keys or takes screenshots for you.</li>
            <li>It sends only short events to your private squad. It never sends raw log lines or account IDs.</li>
          </ul>
          <p><b>Exfil is not affiliated with or approved by Battlestate Games. Use it at your own risk.</b></p>
        </section>
      </div>
    </main>
  );
}
