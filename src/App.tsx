import { useCallback, useMemo, useState } from 'react';
import { AppHeader, type RunStats } from './components/AppHeader';
import { useConfirm } from './components/ConfirmDialog';
import type { StepActions } from './components/StepDetail';
import { criticalHeading, noteLevel } from './components/ui';
import { questDataGamePatch, questDataVerifiedOn } from './data/tasks';
import { fieldData } from './data/fieldData';
import { useProgress } from './hooks/useProgress';
import { useRoute } from './hooks/useRoute';
import type { StepStatus, StepView } from './types';
import { JournalView } from './views/JournalView';
import { OverviewView } from './views/OverviewView';
import { PlannerView } from './views/PlannerView';

function App() {
  const { allSteps, error, exportProgress, importProgress, priorityMap, run, selectRun, setStatus, setSubstep, storyQuests, updateStep } = useProgress();
  const { route, go } = useRoute();
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();

  const actions = useMemo<StepActions>(() => ({
    setStatus: (step: StepView, status: StepStatus) => {
      // Ticking a step with a critical warning asks once.
      if (status === 'done' && !step.isComplete && noteLevel(step.notes) === 'critical') {
        void ask({ title: criticalHeading(step.notes), body: `${step.title}\n\n${step.notes}\n\nDid you do this in game?`, okLabel: 'Yes, mark it done', cancelLabel: 'Not yet', danger: true })
          .then((ok) => { if (ok) void setStatus(step.id, status); });
        return;
      }
      void setStatus(step.id, status);
    },
    setSubstep,
    setNote: (stepId: string, note: string) => void updateStep(stepId, { current_note: note }),
  }), [ask, setStatus, setSubstep, updateStep]);

  const evidence = allSteps.filter((s) => s.major_evidence);
  const warnings = allSteps.filter((s) => s.isApplicable && !s.isComplete && noteLevel(s.notes) === 'critical');
  const counted = allSteps.filter((s) => s.is_required && s.isApplicable);
  const stats: RunStats = {
    requiredPct: counted.length ? Math.round((100 * counted.filter((s) => s.isComplete).length) / counted.length) : 0,
    chaptersDone: storyQuests.filter((q) => q.isComplete).length,
    chaptersTotal: storyQuests.length,
    evidenceDone: evidence.filter((s) => s.isComplete).length,
    evidenceTotal: evidence.length,
    evidenceNeed: 8,
    availableNow: allSteps.filter((s) => s.isActive).length,
    warningsAhead: warnings.length,
  };

  const onExport = useCallback(() => {
    const blob = new Blob([exportProgress()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tarkov-savior-progress-${run.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [exportProgress, run.id]);

  const onImport = useCallback(async (file: File) => {
    const ok = await ask({ title: 'Import progress', body: `Replace all progress in run "${run.id}" with ${file.name}?`, okLabel: 'Import' });
    if (!ok) {
      setImportMessage('Import cancelled. Nothing changed.');
      return;
    }
    try {
      const { loaded, unknown } = importProgress(await file.text());
      setImportMessage(`Imported ${loaded} steps.${unknown.length ? ` Skipped ${unknown.length} unknown step IDs.` : ''}`);
    } catch (e) {
      setImportMessage(`Import failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  }, [ask, importProgress, run.id]);

  return (
    <div className="app">
      <AppHeader route={route} go={go} stats={stats} runId={run.id} onLoadRun={(id) => void selectRun(id)} onExport={onExport} onImport={(f) => void onImport(f)} importMessage={importMessage} />
      {error ? <div className="crit savefail" role="alert">Progress could not be saved: {error}</div> : null}

      {route.view === 'planner' ? (
        <PlannerView storyQuests={storyQuests} allSteps={allSteps} bestMap={priorityMap} mapSlugParam={route.map} stepParam={route.step} go={go} actions={actions} runId={run.id} />
      ) : null}
      {route.view === 'journal' ? (
        <JournalView storyQuests={storyQuests} allSteps={allSteps} chapterParam={route.chapter} stepParam={route.step} go={go} actions={actions} />
      ) : null}
      {route.view === 'overview' ? <OverviewView stats={stats} storyQuests={storyQuests} allSteps={allSteps} warnings={warnings} /> : null}

      {dialog}
      <footer className="credits small">
        <p>{Object.values(fieldData.attribution).join(' ')}</p>
        <p>Quest data verified {questDataVerifiedOn} (patch {questDataGamePatch}). Progress is saved in this browser only.</p>
      </footer>
    </div>
  );
}

export default App;
