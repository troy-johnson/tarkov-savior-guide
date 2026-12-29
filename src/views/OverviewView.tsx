import { useEffect, useRef, useState } from 'react';
import { EndingPicker, SquadTargets } from '../components/EndingPicker';
import { WarnIcon, criticalHeading, stepVerdict } from '../components/ui';
import { loadAchievements } from '../data/achievementData';
import { useTaskData } from '../data/traderTaskData';
import { useHideoutData } from '../hooks/useHideoutData';
import { collectorTasks } from '../lib/endgame';
import { endingLabel, evidenceNeed } from '../lib/endings';
import { tickedAchievements, type AchievementFile } from '../lib/goals';
import { HIDEOUT_KEY, parseHideout } from '../lib/hideout';
import { countTraderQuests, emptyQuestCount, progressLabel, progressPercent, type ProgressCount } from '../lib/overview';
import type { PlayMode } from '../lib/playMode';
import { QUEST_LEVELS_LINK } from '../lib/questSummaries';
import type { Player } from '../lib/squad';
import { playerLevels, taskKey } from '../lib/traderTasks';
import type { Ending, StepProgressRecord, StepView, StoryQuestView } from '../types';

type Props = {
  storyQuests: StoryQuestView[];
  allSteps: StepView[];
  warnings: StepView[];
  ending: Ending;
  onEnding: (ending: Ending) => void;
  players: Player[];
  me: string;
  targets: Record<string, Ending>;
  mode: PlayMode;
  progressByPlayer: Record<string, Record<string, StepProgressRecord>>;
  section?: 'warnings';
};

type PlayerCount = ProgressCount & { id: string; name?: string; detail?: string };

function ProgressBar({ count }: { count: ProgressCount }) {
  return <span className={`bar${count.total > 0 && count.done === count.total ? ' done' : ''}`} aria-hidden="true">
    <i style={{ width: `${progressPercent(count)}%` }} />
  </span>;
}

function Headline({ label, href, domain, metric, figures, pending }: {
  label: string; href: string; domain: 'story' | 'quest'; metric: string; figures: PlayerCount[]; pending?: string;
}) {
  return (
    <a className="card overview__headline" data-domain={domain} href={href}>
      <h2 className="h2">{label} <span aria-hidden="true">→</span></h2>
      {pending ? <span className="small muted">{pending}</span> : figures.map(figure => (
        <div key={figure.id} className="overview__figure">
          {figure.name ? <b className="small">{figure.name}</b> : null}
          <div className="overview__measure">
            <strong>{progressLabel(figure)}</strong>
            <span>{figure.done} of {figure.total} {metric}</span>
          </div>
          <ProgressBar count={figure} />
          <span className="small muted">{figure.detail}</span>
        </div>
      ))}
    </a>
  );
}

function ProgressRow({ label, href, figures }: { label: string; href?: string; figures: PlayerCount[] }) {
  return <li className="overview__row">
    {href ? <a href={href}>{label}</a> : <b>{label}</b>}
    <div className="overview__row-figures">
      {figures.map(figure => <div className="overview__row-figure" key={figure.id}>
        {figure.name ? <span className="small muted">{figure.name}</span> : null}
        <span className="mono">{figure.done} / {figure.total}</span>
        <ProgressBar count={figure} />
      </div>)}
    </div>
  </li>;
}

export function OverviewView({ storyQuests, allSteps, warnings, ending, onEnding, players, me, targets, mode, progressByPlayer, section }: Props) {
  const { data, error } = useTaskData(mode);
  const { data: hideout } = useHideoutData();
  const [achievements, setAchievements] = useState<AchievementFile | null>(null);
  const warningsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    let live = true;
    loadAchievements().then(file => { if (live) setAchievements(file); }).catch(() => {});
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (section === 'warnings') {
      warningsRef.current?.focus({ preventScroll: true });
      warningsRef.current?.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
  }, [section]);

  const squad = (players.length ? [...players] : [{ id: me, name: 'Me' }])
    .sort((a, b) => Number(b.id === me) - Number(a.id === me)).map(player => {
      const records = progressByPlayer[player.id] ?? {};
      const { side } = playerLevels(key => records[key]);
      const statusOf = (id: string) => records[taskKey(id)]?.status ?? 'not_started';
      return {
        id: player.id, name: players.length > 1 ? `${player.name}${player.id === me ? ' (you)' : ''}` : undefined,
        records, side, statusOf, quests: countTraderQuests(data?.tasks ?? [], side, statusOf),
      };
    });
  const mine = squad[0];
  const chapters = storyQuests.map(chapter => ({
    id: chapter.id, title: chapter.title,
    figures: squad.map(({ id, name }) => {
      const mark = chapter.perPlayer.find(player => player.playerId === id);
      return { id, name, done: mark?.done ?? 0, total: mark?.required ?? 0 };
    }),
  }));
  const storyFigures = squad.map(({ id, name }, index) => {
    const counts = chapters.map(chapter => chapter.figures[index]);
    const complete = counts.filter(count => count.total > 0 && count.done === count.total).length;
    const totalChapters = counts.filter(count => count.total > 0).length;
    return {
      id, name, done: counts.reduce((sum, count) => sum + count.done, 0),
      total: counts.reduce((sum, count) => sum + count.total, 0),
      detail: `${complete} of ${totalChapters} chapters done`,
    };
  });
  const questFigures = squad.map(({ id, name, quests: { total } }) => ({
    id, name, ...total, detail: `${total.active} in progress${total.failed ? ` · ${total.failed} failed` : ''}`,
  }));
  // Use the trader order from Your levels in Quests. Include any traders that the feed did not name.
  const traderIds = [...new Set([...Object.keys(data?.traders ?? {}), ...squad.flatMap(player => [...player.quests.byTrader.keys()])])]
    .filter(id => squad.some(player => player.quests.byTrader.has(id)));

  const otherGoals: Array<{ title: string; href: string; count: ProgressCount }> = [];
  if (data) {
    const { collector, prerequisites } = collectorTasks(data.tasks, mine.side);
    if (collector && prerequisites.length && (mine.side || !prerequisites.some(t => t.faction))) {
      otherGoals.push({ title: 'Collector (Kappa) prerequisites', href: '#/goals/plans', count: {
        done: prerequisites.filter(t => mine.statusOf(t.id) === 'done').length, total: prerequisites.length,
      } });
    }
  }
  if (hideout) {
    const built = parseHideout(mine.records[HIDEOUT_KEY]?.current_note);
    otherGoals.push({ title: 'Hideout levels built', href: '#/hideout', count: {
      done: hideout.stations.reduce((sum, s) => sum + s.levels.filter(l => l.level <= (built[s.id] ?? 0)).length, 0),
      total: hideout.stations.reduce((sum, s) => sum + s.levels.length, 0),
    } });
  }
  if (achievements) {
    const ticks = tickedAchievements(mine.records);
    otherGoals.push({ title: 'Achievements ticked', href: '#/goals/achievements', count: {
      done: achievements.achievements.filter(a => ticks.has(a.id)).length, total: achievements.achievements.length,
    } });
  }
  const evidence = allSteps.filter(step => step.major_evidence);
  const evidenceDone = evidence.filter(step => step.me.isComplete).length;
  const needed = evidenceNeed(ending);

  return (
    <main className="page overview">
      <header className="sectionhead"><h1 className="h1">Your progress</h1></header>
      <div className="overview__headlines">
        <Headline label="Story" href="#/journal" domain="story" metric="required steps" figures={storyFigures} />
        <Headline label="Trader quests" href="#/quests" domain="quest" metric="quests" figures={questFigures}
          pending={!data ? error ?? 'Loading quests…' : undefined} />
      </div>
      <p className="small muted overview__note">
        Counts progress you mark in Exfil. Trader totals exclude Arena and prestige quests.
        {data && !mine.side ? <> <a href={QUEST_LEVELS_LINK}>Set your side in Quests</a> to count unfinished quests for your side.</> : null}
        {data && mine.quests.total.done === 0 ? <> <a href="#/quests/catch-up">Catch up on your quests</a>.</> : null}
      </p>
      <div className="overview__breakdowns">
        <section className="card pad strip" data-domain="quest">
          <div className="sectionhead"><h2 className="h3">By trader</h2></div>
          {traderIds.length > 0 ? <ul className="overview__rows">
            {traderIds.map(id => <ProgressRow key={id} label={data?.traders[id]?.name ?? id}
              figures={squad.map(player => ({ id: player.id, name: player.name, ...(player.quests.byTrader.get(id) ?? emptyQuestCount()) }))} />)}
          </ul> : <p className="small muted">{error ? 'Trader totals are unavailable.' : data ? 'No quests to count.' : 'Loading traders…'}</p>}
        </section>
        <section className="card pad strip" data-domain="story">
          <div className="sectionhead"><h2 className="h3">Story by chapter</h2></div>
          <ul className="overview__rows">
            {chapters.map(chapter => <ProgressRow key={chapter.id} label={chapter.title}
              href={`#/journal/${chapter.id}`} figures={chapter.figures} />)}
          </ul>
        </section>
      </div>
      {otherGoals.length > 0 ? <section>
        <div className="sectionhead"><h2 className="h3">Other goals</h2></div>
        <div className="overview__goals">
          {otherGoals.map(({ title, href, count }) => <a className="card overview__goal" href={href} key={title}>
            <span>{title}</span><strong className="num">{count.done} / {count.total}</strong>
          </a>)}
        </div>
      </section> : null}
      <section className="card pad overview__evidence" data-domain="proof">
        <h2 className="h3">Major evidence</h2>
        <span>{evidenceDone} of {evidence.length} · need {needed}</span>
        <span className="ev-dots" aria-hidden="true">{evidence.map((step, i) => (
          <i key={step.id} className={`ev-dot${i < evidenceDone ? ' on' : i < needed ? ' needed' : ''}`} />
        ))}</span>
      </section>
      <section className="card target-ending" data-domain="story">
        <h2 className="h3">Your target ending</h2>
        <EndingPicker value={ending} onChange={onEnding} summary />
        <SquadTargets players={players} me={me} targets={targets} />
        <p className="small muted">Story progress counts required steps for each player’s target ending. Exfil saves the ending per game mode.</p>
      </section>
      <section className="overview__warnings" ref={warningsRef} id="/overview/warnings" tabIndex={-1} aria-labelledby="overview-warnings-heading">
        <div className="sectionhead"><h2 className="h3" id="overview-warnings-heading">{endingLabel(ending)} warnings still ahead</h2><span className="count">{warnings.length}</span></div>
        {warnings.map(step => {
          const verdict = stepVerdict(step);
          return <details className="crit warnrow" key={step.id}>
            <summary><WarnIcon /><b>{step.quest.title} · {step.title}</b></summary>
            <p className="label">{criticalHeading(step.notes)}</p>
            {verdict ? <p className="verdict"><b>{verdict.text}</b></p> : null}
            <p>{step.notes.replace(/^POINT OF NO RETURN\.?\s*/i, '')}</p>
            <a href={`#/journal/${step.quest_id}/${step.id}`}>Open in Story</a>
          </details>;
        })}
        {warnings.length === 0 ? <p className="muted">No points of no return ahead.</p> : null}
      </section>
    </main>
  );
}
