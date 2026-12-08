import { useEffect, useMemo, useRef, useState } from 'react';
import { getTabFromHash, tabs, tabMeta } from './components/dashboard/dashboardData';
import { FieldMapView } from './components/views/FieldMapView';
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
    exportProgress,
    importProgress,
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
    setSubstep,
    storyQuests,
    updateStep,
  } = useProgress();
  const [runInput, setRunInput] = useState(run.id);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    const blob = new Blob([exportProgress()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tarkov-savior-progress-${run.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    if (!window.confirm(`Replace all progress in run "${run.id}" with the contents of ${file.name}?`)) {
      return;
    }
    try {
      const { loaded, unknown } = importProgress(await file.text());
      setImportMessage(`Imported ${loaded} steps.${unknown.length ? ` Skipped ${unknown.length} unknown step IDs.` : ''}`);
    } catch (importError) {
      setImportMessage(`Import failed: ${importError instanceof Error ? importError.message : 'unknown error'}`);
    }
  };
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
  const evidenceSteps = storyQuests.flatMap((quest) => quest.steps).filter((step) => step.major_evidence);
  const evidenceDone = evidenceSteps.filter((step) => step.isComplete).length;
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
        <div className="control-card">
          <span className="meta-label">RUN PROFILE</span>
          <div className="control-card__inline">
            <input value={runInput} onChange={(event) => setRunInput(event.target.value)} placeholder="shared-savior-run" />
            <button type="button" onClick={() => void selectRun(runInput)}>LOAD RUN</button>
          </div>
          <div className="control-card__inline control-card__inline--actions">
            <button type="button" onClick={handleExport}>EXPORT PROGRESS</button>
            <button type="button" onClick={() => importInputRef.current?.click()}>IMPORT PROGRESS</button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(event) => {
                void handleImport(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </div>
          {importMessage ? <small className="control-card__message">{importMessage}</small> : null}
        </div>
        <div className="control-card control-card--stats">
          <div>
            <span className="meta-label">STEP COMPLETION</span>
            <strong>{completion}%</strong>
          </div>
          <div>
            <span className="meta-label">BEST RAID</span>
            <strong>{priorityMap}</strong>
          </div>
          <div>
            <span className="meta-label">MAJOR EVIDENCE</span>
            <strong>{evidenceDone} / {evidenceSteps.length} (need 8)</strong>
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

      {activeTab === 'FIELD_MAP' ? (
        <FieldMapView storyQuests={storyQuests} actions={{ setStatus, updateStep, setSubstep }} bestMap={priorityMap} />
      ) : null}

      {activeTab === 'STORYLINE_PROGRESS' ? <StorylineProgressView storyQuests={storyQuests} /> : null}
      {activeTab === 'QUEST_INFORMATION' ? (
        <QuestInformationView storyQuests={storyQuests} actions={{ setStatus, updateStep, setSubstep }} />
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
