import { useState } from 'react';
import { Fold } from './Fold';
import { useTaskData } from '../data/traderTaskData';
import { ACCESS, endgame, lightSteps } from '../lib/endgame';
import { QUEST_LEVELS_LINK } from '../lib/questSummaries';
import type { Player } from '../lib/squad';
import type { StepProgressRecord } from '../types';

type Props = {
  squad: Player[]; me: string; mode: 'regular' | 'pve';
  progress: Record<string, Record<string, StepProgressRecord>>;
  setCheck: (record: string, id: string, checked: boolean) => void;
};

export function EndgamePlans({ squad, me, mode, progress, setCheck }: Props) {
  const { data, error } = useTaskData(mode);
  const [tab, setTab] = useState('Kappa');
  const light = tab === 'Lightkeeper';
  const [player, setPlayer] = useState(me);
  const [all, setAll] = useState(false);
  if (error) return <p role="alert">Could not load quest plans.</p>;
  if (!data) return <p>Loading quest plans…</p>;
  const who = squad.find(p => p.id === player) ?? squad[0];
  const plan = endgame(data, progress[who.id] ?? {});
  const { collector, quests, items, checked } = plan;
  const traders = light ? plan.lightTraders : plan.kappaTraders;
  const outstanding = traders.filter(t => !t.met);
  const left = quests.filter(q => !q.state.isDone);
  const missing = items.filter(item => !checked(plan.key, item.id));
  const steps = lightSteps.filter(([id]) => !checked(ACCESS, id));
  const tick = (record: string, id: string, label: string) => <label className="goal-check">
    <input type="checkbox" checked={checked(record, id)} disabled={who.id !== me}
      onChange={e => setCheck(record, id, e.target.checked)} /> {label}
  </label>;
  return <section className="card pad strip" data-domain="quest" aria-label="Quest plans">
    <div className="sectionhead">
      <h2 className="h3">Quest plans</h2>
      <div className="status">{['Kappa', 'Lightkeeper', 'BTR'].map(label =>
        <button key={label} className={tab === label ? 'on' : ''} aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>)}</div>
      {squad.length > 1 && <select className="field" style={{ width: 'auto', maxWidth: '100%' }} aria-label="Plan for" value={who.id} onChange={e => setPlayer(e.target.value)}>
        {squad.map(p => <option key={p.id} value={p.id}>{p.name}{p.id === me ? ' (you)' : ''}</option>)}
      </select>}
      <label className="goal-check small"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> Show completed</label>
    </div>
    {tab === 'BTR' ? <BtrPlan plan={plan.btr} all={all} /> : <>
    {who.id !== me && <p className="small muted">Viewing {who.name}’s plan. Only they can edit these checks here.</p>}
    <h3 className="h3">{light ? (plan.access ? 'Access marked complete in Batya' : `To the Light · ${steps.length} steps left`)
      : (plan.kappaDone ? 'Collector complete' : `${left.length} prerequisite quests · ${missing.length} items left`)}</h3>
    <p className="small">Trader loyalty · {traders.filter(t => t.met).length}/{traders.length} at LL{light ? 3 : 4} or higher. <a href={QUEST_LEVELS_LINK}>Update levels in Quests</a>.</p>
    <div className="bringfilter">{(all ? traders : outstanding).map(t => <span className="chip" key={t.name}>{t.name} · {t.current ? `LL${t.current}` : 'unset'} {t.met ? '✓' : `→ LL${t.required}`}</span>)}</div>
    {light ? <>
      <p className="small muted">The patch and wiki differ on Prapor and Fence. Check Prapor LL3 and Fence +2 in game. Treat the list as a guide.</p>
      <p className="small">Check your own steps as they appear. These checks do not change the <a href={`#/journal/batya/${ACCESS}`}>Batya access mark</a>.</p>
      {steps.length > 0 && !plan.access && <strong>Next unchecked: {steps[0][1]}</strong>}
      <ol>{lightSteps.map(([id, name, hint], i) => !all && checked(ACCESS, id) ? null :
        <li key={id} value={i + 1}>{tick(ACCESS, id, name)}<span className="small muted">{hint}</span></li>)}</ol>
      <p className="small">Before crossing the bridge, verify that everyone in your group has an encoded transmitter.</p>
    </> : collector ? <>
      <div className="sectionhead">
        <a href={`#/quests/search/${collector.id}`}>Collector</a>
        <span>Level {collector.minLevel} · {plan.level ? `current ${plan.level}` : 'current level unset'}</span>
        {tick(plan.key, 'karma', 'Scav karma +3 or higher')}
      </div>
      <div className="list-folds">
      <Fold title="Prerequisites" count={`${quests.length - left.length}/${quests.length} done`}>
      {left.length > 0 && <p className="small">{left.filter(q => q.state.isAvailable).length} open at recorded levels. Unset levels do not block quests.</p>}
      {(all ? quests : left).map(({ task, state, trader }) => <div className="row" key={task.id}>
        <div className="row__main">
          <div><a href={`#/quests/search/${task.id}`}>{task.name}</a> · {trader}</div>
          <div className="small muted">{state.isDone ? 'Done' : state.isFailed ? 'Failed · check in game' : state.status === 'in_progress' ? 'Active'
            : state.waitingFor.length ? `Needs: ${state.waitingFor.join(' · ')}` : state.isGated ? 'Check in game' : 'Open at recorded levels'}</div>
        </div>
      </div>)}
      </Fold>
      <Fold title="Found in raid" count={`${items.length - missing.length}/${items.length} collected`}>
        <p className="small muted">Check items you have saved or handed over. This does not complete Collector.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))' }}>
          {(all ? items : missing).map(item => <div key={item.id}>{tick(plan.key, item.id, item.label)}</div>)}
        </div>
      </Fold>
      </div>
    </> : <p role="alert">Collector is missing from the quest data for this mode.</p>}
    <p className="small muted">Sources: tarkov.dev · <a href={`https://escapefromtarkov.fandom.com/wiki/${light ? 'To_the_Light_-_Trust_but_Verify' : 'Collector'}`}>Escape from Tarkov Wiki</a> (CC BY-NC-SA).</p>
    </>}
  </section>;
}

function BtrPlan({ plan, all }: { plan: ReturnType<typeof endgame>['btr']; all: boolean }) {
  const finished = plan.driverDone || plan.skierDone;
  return <>
    <h3 className="h3">BTR Driver · {plan.driverDone && plan.skierDone ? 'Conflicting finales recorded'
      : plan.skierDone ? 'Skier finale complete' : plan.driverDone ? 'Driver finale complete' : 'All-Wheel Drive'}</h3>
    <p className="note small"><strong>For Savior:</strong> Complete The Price of Independence. Completing Choose Your Friends Wisely ends the Savior route.
      {' '}<a href="#/journal/the-ticket/the-ticket--reach-0-4-standing-with-btr-driver">Check the 0.4 standing requirement</a>.</p>
    <p className="small">Accept A Helping Hand from Mechanic. Talk to the Driver inside the BTR during a raid.
      Open a quest to update progress. Follow the route you see in game. Only one Battery Change and one finale apply.</p>
    {plan.groups.map(({ title, rows }) => {
      const visible = rows.filter(r => all || !r.state.isDone);
      if (!visible.length) return null;
      return <div key={title}>
        <h4>{title}</h4>
        {title === 'Lighthouse' && rows.some(r => r.task.id.startsWith('btr-')) && <p className="small">Update these quests manually. The tray cannot track them yet.</p>}
        {title === 'Driver finale' && <p className="small">For The Price of Independence, bring two yellow flares. Transit Customs → Reserve → Woods → Lighthouse.</p>}
        {visible.map(({ task, state, trader, route }) => <div className="row" key={task.id}>
          <div className="row__main">
            <a href={`#/quests/search/${task.id}`}>{task.name}{route && ` · ${route}`}</a> · {trader}
            <div className="small muted">{state.isDone ? 'Done' : state.isFailed ? 'Failed' : state.status === 'in_progress' ? 'Active'
              : finished && title !== 'Other Driver quests' ? 'Finale already recorded'
              : state.waitingFor.length ? `Needs: ${state.waitingFor.join(' · ')}` : 'Check availability in game'}
              {task.maps.length > 0 && task.maps.length <= 4 && ` · ${task.maps.join(' · ')}`}</div>
          </div>
        </div>)}
      </div>;
    })}
    <p className="small muted">Sources: tarkov.dev · <a href="https://escapefromtarkov.fandom.com/wiki/BTR_Driver">Escape from Tarkov Wiki</a> (CC BY-NC-SA).</p>
  </>;
}
