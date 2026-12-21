import type { PlayMode } from './playMode.ts';
import type { TaskStatus, TraderTask } from './traderTasks.ts';

export type Change = { id: string; status: Exclude<TaskStatus, 'not_started'> };
type Event = { at: string } & ({ mode: PlayMode | 'unknown' } | Change);
const modes = new Map<string, PlayMode>([
  ['regular', 'regular'], ['pvp', 'regular'], ['pve', 'pve'],
  ['pvpseason', 'seasonal'], ['seasonal', 'seasonal'], ['szn', 'seasonal'],
]);

// Read only mode changes and quest notifications. Never retain the rest of the log.
async function readEvents(file: File, events: Event[]) {
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  let pending = '', at = '', body = '';
  function finish() {
    if (!at) return;
    try {
      const m = JSON.parse(body)?.message;
      const id = typeof m?.templateId === 'string' && m.templateId.split(' ')[0];
      const status = m?.type === 10 ? 'in_progress' : m?.type === 11 ? 'blocked' : m?.type === 12 ? 'done' : null;
      if (status && id && /^[a-f0-9]{24}$/.test(id)) events.push({ at, id, status });
    } catch { /* Ignore incomplete notifications. */ }
    at = body = '';
  }
  function line(s: string) {
    const h = /^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d+)?)(?: [+-]\d\d:\d\d)?\|[^|]*\|[^|]*\|([^|]+)\|(.*)$/.exec(s);
    if (!h) {
      if (at && body.length < 512_000) body += s + '\n';
      return;
    }
    finish();
    if (h[2] === 'application' && h[3].startsWith('Session mode:')) {
      const mode = modes.get(h[3].slice(13).trim().toLowerCase()) ?? 'unknown';
      events.push({ at: h[1], mode });
    }
    if (/^(push-)?notifications$/.test(h[2]) && h[3].trim() === 'Got notification | ChatMessageReceived') at = h[1];
  }
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = (pending + value).split(/\r?\n/);
    pending = lines.pop()!;
    for (const s of lines) line(s);
  }
  line(pending);
  finish();
}

export async function scanLogs(files: File[], mode: PlayMode, since: string, progress: (s: string) => void) {
  if (!since) throw new Error('Choose the start of this wipe.');
  const sessions = new Map<string, File[]>();
  for (const f of files) {
    if (!/(?:^|[ _-])(?:application|(?:push-)?notifications)(?:_\d+)?\.log$/i.test(f.name)) continue;
    const folder = f.webkitRelativePath.split('/').slice(0, -1).join('/');
    if (!sessions.has(folder)) sessions.set(folder, []);
    sessions.get(folder)!.push(f);
  }
  if (!sessions.size) throw new Error('No game logs found. Choose the game’s Logs folder.');
  const latest = new Map<string, Change & { at: string }>();
  let n = 0;
  for (const group of sessions.values()) {
    progress(`Reading session ${++n} of ${sessions.size}…`);
    const events: Event[] = [];
    for (const file of group) await readEvents(file, events);
    let current: PlayMode | 'unknown' = 'unknown';
    for (const e of events.sort((a, b) => a.at.localeCompare(b.at))) {
      if ('mode' in e) { current = e.mode; continue; }
      if (current !== mode || e.at < since.replace('T', ' ')) continue;
      const prev = latest.get(e.id);
      if (!prev || (prev.status !== 'done' && (e.status === 'done' || prev.at <= e.at))) latest.set(e.id, e);
    }
  }
  return [...latest.values()].map(({ id, status }) => ({ id, status }));
}

const normalize = (s: string) => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function matchNames(text: string, tasks: TraderTask[]) {
  const names = tasks.map(t => ({ id: t.id, name: normalize(t.name) })).filter(t => t.name.length >= 3);
  const ids = new Set<string>();
  const skipped = new Set<string>();
  for (const line of text.split('\n')) {
    const row = ` ${normalize(line)} `;
    const matches = names.filter(t => row.includes(` ${t.name} `));
    const best = matches.filter(t => !matches.some(o => o.name !== t.name && ` ${o.name} `.includes(` ${t.name} `)));
    if (best.length !== 1) {
      for (const t of best) skipped.add(t.name);
    } else if (best[0].name.length >= 6 || row.trim() === best[0].name) ids.add(best[0].id);
  }
  return { ids: [...ids], skipped: skipped.size };
}

// Only a strict completion requirement proves the earlier quest was done.
export function prerequisites(tasks: TraderTask[], selected: Change[], status: (id: string) => TaskStatus) {
  const byId = new Map(tasks.map(t => [t.id, t]));
  const seen = new Set(selected.map(c => c.id));
  const inferred: Change[] = [];
  function visit(id: string) {
    for (const r of byId.get(id)?.requires ?? []) {
      if (r.status.length !== 1 || r.status[0] !== 'complete' || seen.has(r.task) || !byId.has(r.task)) continue;
      seen.add(r.task);
      if (status(r.task) !== 'not_started') continue;
      inferred.push({ id: r.task, status: 'done' });
      visit(r.task);
    }
  }
  for (const c of selected) if (c.status !== 'blocked') visit(c.id);
  return inferred;
}
