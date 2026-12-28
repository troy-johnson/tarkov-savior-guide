import { useState } from 'react';
import { playModeLabel, type PlayMode } from '../lib/playMode';
import { matchNames, prerequisites, scanLogs, type Change } from '../lib/questHistory';
import type { TaskStatus, TraderTaskFile } from '../lib/traderTasks';

type Props = {
  data: TraderTaskFile; mode: PlayMode; player: string; expanded: boolean; connected: boolean;
  status: (id: string) => TaskStatus;
  apply: (changes: Change[]) => () => boolean;
};
const labels = { in_progress: 'Active', done: 'Done', blocked: 'Failed' };

export function QuestCatchup({ data, mode, player, expanded, connected, status, apply }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [since, setSince] = useState('');
  const [kind, setKind] = useState<'done' | 'in_progress'>('in_progress');
  const [found, setFound] = useState<Change[]>([]);
  const [unknown, setUnknown] = useState<Change[]>([]);
  const [omit, setOmit] = useState(new Set<string>());
  const [undo, setUndo] = useState<null | (() => boolean)>(null);
  const [saved, setSaved] = useState(false);
  const byId = new Map(data.tasks.map(t => [t.id, t]));
  const eligible = (c: Change) => status(c.id) === 'not_started' || (status(c.id) === 'in_progress' && c.status === 'done');
  const selected = found.filter(c => !omit.has(c.id));
  const roots = saved ? data.tasks.flatMap(({ id }) => {
    const s = status(id);
    return s === 'in_progress' || s === 'done' ? [{ id, status: s } as Change] : [];
  }) : selected.filter(c => status(c.id) !== 'blocked');
  const inferred = prerequisites(data.tasks, roots, status).filter(c => !found.some(f => f.id === c.id));
  const changes = [...selected.filter(eligible), ...inferred.filter(c => !omit.has(c.id))];

  async function scan(files: File[], logs: boolean) {
    if (!files.length) return;
    setBusy(true); setFound([]); setUnknown([]); setSaved(false); setOmit(new Set());
    try {
      let results: Change[];
      let skipped = 0;
      if (logs) results = await scanLogs(files, mode, since, setMessage);
      else {
        setMessage('Loading English text recognition…');
        const { createWorker, PSM } = await import('tesseract.js');
        const path = new URL('ocr', document.baseURI).href;
        const worker = await createWorker('eng', 1, {
          workerPath: `${path}/worker.min.js`, langPath: path, corePath: `${path}/tesseract-core-lstm.wasm.js`,
        });
        const ids = new Set<string>();
        try {
          await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
          for (const [i, file] of files.entries()) {
            setMessage(`Reading screenshot ${i + 1} of ${files.length}…`);
            const { data: { text } } = await worker.recognize(file);
            const matches = matchNames(text, data.tasks);
            for (const id of matches.ids) ids.add(id);
            skipped += matches.skipped;
          }
        } finally { await worker.terminate(); }
        results = [...ids].map(id => ({ id, status: kind }));
      }
      const known = results.filter(c => byId.has(c.id));
      skipped += results.length - known.length;
      setFound(known);
      if (logs) setUnknown(results.filter(c => !byId.has(c.id)));
      setMessage(`${known.length} ${known.length === 1 ? 'quest' : 'quests'} matched. ${skipped} unknown or ambiguous matches skipped. ${logs ? 'Logs without a matching session mode are ignored.' : 'Check the names before applying.'}`);
    } catch (e) {
      setMessage(logs && e instanceof Error ? e.message : 'Could not read the screenshots. Try a cropped PNG or JPEG.');
    } finally { setBusy(false); }
  }
  function list(title: string, items: Change[]) {
    if (!items.length) return null;
    return <div><h4>{title} · {items.length}</h4>
      <div style={{ maxHeight: 260, overflow: 'auto' }}>{items.map(c => {
        const t = byId.get(c.id)!;
        return <label key={c.id} style={{ display: 'block', paddingBlock: 5 }}>
          <input type="checkbox" checked={!omit.has(c.id)} onChange={() => {
            const next = new Set(omit);
            if (next.has(c.id)) next.delete(c.id); else next.add(c.id);
            setOmit(next);
          }} /> {t.name} · {data.traders[t.trader]?.name} · {eligible(c) ? labels[c.status] : 'Keep saved status'}
        </label>;
      })}</div>
    </div>;
  }
  return <details className="card pad" open={expanded || undefined}>
    <summary style={{ cursor: 'pointer' }}><strong>Catch up my quests</strong> · {player} · {playModeLabel(mode)}</summary>
    <p className="small">Files stay in this browser. Only applied statuses sync with your squad. Use files from one account and wipe.</p>
    {!connected && <p role="alert">Reconnect to your squad before applying changes or using Undo.</p>}
    <fieldset disabled={busy} style={{ border: 0, padding: 0, minWidth: 0 }}>
      <strong>Game logs</strong>
      <p className="small">Choose the local start time of your wipe or profile reset. Then select the game’s Logs folder.</p>
      <label>Start <input type="datetime-local" value={since} onChange={e => { setSince(e.target.value); setFound([]); setSaved(false); setMessage(''); }} /></label>
      <input type="file" aria-label="Game Logs folder" multiple disabled={!since} ref={el => { if (el) el.webkitdirectory = true; }}
        style={{ display: 'block', maxWidth: '100%', marginBlock: 12 }}
        onChange={e => { void scan(Array.from(e.target.files ?? []), true); e.target.value = ''; }} />
      <strong>Quest screenshots</strong>
      <p className="small">Crop to English quest names. Import active and completed lists separately. Apply each batch before starting another.</p>
      <select aria-label="Screenshot status" value={kind} onChange={e => { setKind(e.target.value === 'done' ? 'done' : 'in_progress'); setFound([]); setSaved(false); setMessage(''); }}>
        <option value="in_progress">Active quests</option><option value="done">Completed quests</option>
      </select>
      <input type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label="Quest screenshots"
        style={{ display: 'block', maxWidth: '100%', marginBlock: 12 }}
        onChange={e => { void scan(Array.from(e.target.files ?? []), false); e.target.value = ''; }} />
      <button className="btn" onClick={() => { setSaved(true); setFound([]); setOmit(new Set()); setMessage('Checking saved active and completed quests.'); }}>Find prerequisites from saved quests</button>
    </fieldset>
    <p role="status" className="small">{message}</p>
    {unknown.length > 0 && <details className="small">
      <summary>Quests in your logs that the app does not know · {unknown.length}</summary>
      <p>The logs give only an ID. It can be a new quest, or a daily or weekly task.</p>
      <ul>{unknown.map(c => <li key={c.id}><code>{c.id}</code> · {labels[c.status]}</li>)}</ul>
    </details>}
    {list('Matches', found)}
    {list('Inferred completions', inferred)}
    {(saved || found.length > 0) && <button className="btn primary" disabled={!connected || !changes.length} onClick={() => {
      const restore = apply(changes);
      setUndo(() => restore); setMessage(`Applied ${changes.length} changes.`); setFound([]); setSaved(false);
    }}>Apply {changes.length} changes to {player} · {playModeLabel(mode)}</button>}
    {undo && <button className="btn" disabled={busy || !connected} onClick={() => {
      setMessage(undo() ? 'Last import undone.' : 'Progress changed since import. No changes undone.');
      setUndo(null);
    }}>Undo last import</button>}
  </details>;
}
