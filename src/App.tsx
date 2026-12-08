import { useEffect, useMemo, useState } from 'react';
import { getTabFromHash, tabs, tabMeta } from './components/dashboard/dashboardData';
import { PriorityDeploymentView } from './components/views/PriorityDeploymentView';
import { QuestInformationView } from './components/views/QuestInformationView';
import { StorylineProgressView } from './components/views/StorylineProgressView';
import { questDataGamePatch, questDataVerifiedOn } from './data/tasks';
import { useProgress } from './hooks/useProgress';

function App() {
  const {
    activeMapBreakdown,
    bossIntel,
    bossIntelByMap,
    completion,
    error,
    lastSavedAt,
    mapTelemetryByMap,
    mapPriorityPlans,
    mapTelemetry,
    nextNonRaidSteps,
    priorityMap,
    prioritySetupSteps,
    prioritySteps,
    run,
    selectRun,
    setStatus,
    storyQuests,
    updateStep,
  } = useProgress();
  const [runInput, setRunInput] = useState(run.id);
  const [activeTab, setActiveTab] = useState(() => getTabFromHash(window.location.hash));
  const [selectedPriorityMap, setSelectedPriorityMap] = useState(priorityMap);

  useEffect(() => {
    setRunInput(run.id);
  }, [run.id]);

  useEffect(() => {
    if (!mapPriorityPlans.some((plan) => plan.map === selectedPriorityMap)) {
      setSelectedPriorityMap(priorityMap);
    }
  }, [mapPriorityPlans, priorityMap, selectedPriorityMap]);

  useEffect(() => {
    const syncTabFromLocation = () => setActiveTab(getTabFromHash(window.location.hash));
    syncTabFromLocation();
    window.addEventListener('hashchange', syncTabFromLocation);
    return () => window.removeEventListener('hashchange', syncTabFromLocation);
  }, []);

  useEffect(() => {
    const nextHash = tabMeta[activeTab].hash;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  }, [activeTab]);

  const activeTabMeta = useMemo(() => tabMeta[activeTab], [activeTab]);
  const requiredSteps = storyQuests.reduce((sum, quest) => sum + quest.requiredSteps, 0);
  const selectedPlan = useMemo(
    () => mapPriorityPlans.find((plan) => plan.map === selectedPriorityMap) ?? mapPriorityPlans[0],
    [mapPriorityPlans, selectedPriorityMap],
  );
  const displayedPriorityMap = selectedPlan?.map ?? priorityMap;
  const displayedPrioritySteps = selectedPlan?.currentSteps ?? prioritySteps;
  const displayedPrioritySetupSteps = selectedPlan?.setupSteps ?? prioritySetupSteps;
  const selectedMapTelemetry = mapTelemetryByMap[displayedPriorityMap] ?? mapTelemetry;
  const selectedBossIntel = bossIntelByMap[displayedPriorityMap] ?? bossIntel;

  return (
    <main className="dashboard-shell">
      <header className="topbar">
        <div className="topbar__brand">
          <div className="brand">TARKOV_SAVIOR_GUIDE</div>
          <div className="brand-subtitle">{activeTabMeta.description}</div>
        </div>
        <nav className="topbar__nav" aria-label="Dashboard views">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              className={`tab-button${tab === activeTab ? ' is-active' : ''}`}
              onClick={() => setActiveTab(tab)}
              aria-current={tab === activeTab ? 'page' : undefined}
            >
              {tabMeta[tab].label}
            </button>
          ))}
        </nav>
      </header>

      <section className={`status-banner${error ? ' status-banner--error' : ''}`}>
        <div className="status-banner__content">
          <span>
            {error
              ? `Progress could not be saved: ${error}`
              : `Progress is saved in this browser only. Quest data verified ${questDataVerifiedOn} (patch ${questDataGamePatch}).`}
          </span>
        </div>
        <span>{error ? 'SAVE FAILED' : 'LOCAL'}</span>
      </section>

      <section className="control-strip">
        <label className="control-card">
          <span className="meta-label">RUN PROFILE</span>
          <div className="control-card__inline">
            <input value={runInput} onChange={(event) => setRunInput(event.target.value)} placeholder="shared-savior-run" />
            <button type="button" onClick={() => void selectRun(runInput)}>LOAD RUN</button>
          </div>
        </label>
        <div className="control-card control-card--stats">
          <div>
            <span className="meta-label">STEP COMPLETION</span>
            <strong>{completion}%</strong>
          </div>
          <div>
            <span className="meta-label">PRIORITY MAP</span>
            <strong>{displayedPriorityMap}</strong>
          </div>
          <div>
            <span className="meta-label">TRACKED STEPS</span>
            <strong>{requiredSteps}</strong>
          </div>
          <div>
            <span className="meta-label">LAST SAVE</span>
            <strong>{lastSavedAt ? new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'}</strong>
          </div>
        </div>
      </section>

      {activeTab === 'PRIORITY_DEPLOYMENT' ? (
        <PriorityDeploymentView
          activeMapBreakdown={activeMapBreakdown}
          bossIntel={selectedBossIntel}
          completion={completion}
          mapTelemetry={selectedMapTelemetry}
          nextNonRaidSteps={nextNonRaidSteps}
          priorityMap={displayedPriorityMap}
          prioritySetupSteps={displayedPrioritySetupSteps}
          prioritySteps={displayedPrioritySteps}
          run={run}
          selectedPriorityMap={displayedPriorityMap}
          setStatus={setStatus}
          setSelectedPriorityMap={setSelectedPriorityMap}
          updateStep={updateStep}
        />
      ) : null}

      {activeTab === 'STORYLINE_PROGRESS' ? <StorylineProgressView storyQuests={storyQuests} /> : null}
      {activeTab === 'QUEST_INFORMATION' ? (
        <QuestInformationView storyQuests={storyQuests} setStatus={setStatus} updateStep={updateStep} />
      ) : null}

      <footer className="footer-bar">
        <span>◼ STORAGE: LOCAL</span>
        <span>GAME PATCH: {questDataGamePatch}</span>
        <span>VIEW: {activeTabMeta.label}</span>
        <span>CURRENT TIME: {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
      </footer>
    </main>
  );
}

export default App;
