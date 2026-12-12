import type { RunStats } from '../components/AppHeader';
import { EvidenceDots } from '../components/AppHeader';
import { EndingPicker, SquadTargets } from '../components/EndingPicker';
import { WarnIcon, criticalHeading, stepVerdict } from '../components/ui';
import { endingLabel } from '../lib/endings';
import { mapsForLabel } from '../lib/maps';
import type { Player } from '../lib/squad';
import type { Ending, StepView, StoryQuestView } from '../types';

export function OverviewView({ stats, storyQuests, allSteps, warnings, ending, onEnding, players, me, targets }: {
  stats: RunStats; storyQuests: StoryQuestView[]; allSteps: StepView[]; warnings: StepView[];
  ending: Ending; onEnding: (e: Ending) => void; players: Player[]; me: string; targets: Record<string, Ending>;
}) {
  const available = allSteps.filter((s) => s.isActive);
  const inRaid = available.filter((s) => mapsForLabel(s.map).length);
  const maps = new Set(inRaid.flatMap((s) => mapsForLabel(s.map)));
  const missable = stats.evidenceTotal - stats.evidenceNeed;
  return (
    <main className="page overview">
      <div className="sectionhead"><h1 className="h1">Run overview</h1></div>
      <section className="card target-ending" data-domain="story">
        <div className="label">Your target ending</div>
        <EndingPicker value={ending} onChange={onEnding} summary />
        <SquadTargets players={players} me={me} targets={targets} />
        <p className="small muted">The Journal, the raid planner, and these counts follow each player's target. Saved per game mode. Route details: Escape from Tarkov Wiki, The Ticket (CC BY-NC-SA).</p>
      </section>
      <div className="tiles">
        <div className="card tile">
          <div className="label">Required steps done</div>
          <div className="big num">{stats.requiredPct}%</div>
          <span className="bar"><i style={{ width: `${stats.requiredPct}%` }} /></span>
        </div>
        <div className="card tile">
          <div className="label">Chapters complete</div>
          <div className="big num">{stats.chaptersDone} <small>of {stats.chaptersTotal}</small></div>
          {(storyQuests[0]?.perPlayer.length ?? 0) > 1 ? storyQuests[0].perPlayer.map((pp) => (
            <div key={pp.playerId} className="small">
              <b>{pp.name}{pp.isMe ? ' (you)' : ''}</b>: {storyQuests.filter((q) => { const x = q.perPlayer.find((y) => y.playerId === pp.playerId); return x && x.done === x.required; }).length} of {storyQuests.length}
              <div className="chapter-ticks">{storyQuests.map((q) => { const x = q.perPlayer.find((y) => y.playerId === pp.playerId); return <i key={q.id} title={q.title} className={x && x.done === x.required ? 'on' : ''} />; })}</div>
            </div>
          )) : <div className="chapter-ticks">{storyQuests.map((q) => <i key={q.id} title={q.title} className={q.isComplete ? 'on' : ''} />)}</div>}
        </div>
        <div className="card tile ev" data-domain="proof">
          <div className="label">Major evidence</div>
          <div className="big num">{stats.evidenceDone} <small>of {stats.evidenceTotal} · need {stats.evidenceNeed}</small></div>
          <EvidenceDots done={stats.evidenceDone} total={stats.evidenceTotal} need={stats.evidenceNeed} />
          <p className="small">{ending === 'savior' ? `${Math.max(0, stats.evidenceNeed - stats.evidenceDone)} more needed. You can miss only ${missable}.`
            : ending === 'debtor' ? `Hand in ${stats.evidenceNeed}, then refuse to hand in more.` : `Not needed for the ${endingLabel(ending)} ending.`}</p>
        </div>
        <div className="card tile">
          <div className="label">Available now</div>
          <div className="big num avail-text">{stats.availableNow}</div>
          <p className="small">{inRaid.length} in raid on {maps.size} map{maps.size === 1 ? '' : 's'} · {available.length - inRaid.length} off-raid</p>
        </div>
      </div>

      <section>
        <div className="sectionhead"><h2 className="h2">{endingLabel(ending)} warnings still ahead</h2><span className="count">{warnings.length}</span></div>
        {warnings.map((s) => (
          <div key={s.id} className="crit warnrow">
            <WarnIcon />
            <div style={{ flex: 1 }}>
              <div className="k">{criticalHeading(s.notes).toUpperCase()}</div>
              <b>{s.quest.title} · {s.title}</b>
              {stepVerdict(s) ? <div className="verdict"><b>{stepVerdict(s)!.text}</b></div> : null}
              <div>{s.notes.replace(/^POINT OF NO RETURN\.?\s*/i, '')}</div>
            </div>
            <a href={`#/journal/${s.quest_id}/${s.id}`}>Open</a>
          </div>
        ))}
        {warnings.length === 0 ? <p className="muted">No points of no return ahead.</p> : null}
      </section>
    </main>
  );
}
