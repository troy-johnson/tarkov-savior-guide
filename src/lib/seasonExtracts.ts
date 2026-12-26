// Season 2 ("Tough Times": access to extracts is limited). No extract is confirmed for Season 2 until a player sees
// it in a raid. After a raid, a player marks an extract "seen open" or "closed". Each player's reports for one map
// are saved as JSON in the note of the Seasonal record "extracts-<map slug>", so they sync with the squad.
// Seasonal mode only. No runtime imports, so the tests can load it directly.

// The maps whose extract rules changed, from the patch 1.4.0.0 notes. The notes do not name the extracts.
export const CHANGED_MAPS: readonly string[] = ['Ground Zero', 'Interchange', 'Customs', 'Woods', 'Shoreline', 'Lighthouse', 'Streets of Tarkov'];

export type ExtractStatus = 'open' | 'closed';
export type ExtractReport = { s: ExtractStatus; at: string };
// Extract id -> this player's latest report.
export type ExtractReports = Record<string, ExtractReport>;
// What the squad knows about one extract: the latest report of any player.
export type SquadExtract = { status: ExtractStatus; at: string; by: string };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export const EXTRACTS_PREFIX = 'extracts-';
// The record id (without the "seasonal--" prefix) for one map, for example "extracts-streets-of-tarkov".
export const extractsRecordId = (map: string) => `${EXTRACTS_PREFIX}${slug(map)}`;
export const isExtractsRecordId = (id: string) => /^extracts-[a-z0-9-]{1,100}$/.test(id);

// tarkov.dev and the wiki name some extracts differently ("Scav Camp (Co-Op)", "Scav Camp (Co-op)"), so the id
// leaves out the co-op and flare tags and the case.
export const extractId = (name: string) => slug(name.replace(/\s*\((co-?op|flare)\)/gi, '')).slice(0, 80) || 'extract';

const ID = /^[a-z0-9-]{1,80}$/;
const isDate = (s: unknown): s is string => typeof s === 'string' && s.length <= 40 && !Number.isNaN(Date.parse(s));

export function parseReports(note: string | undefined): ExtractReports {
  try {
    const v = JSON.parse(note || '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: ExtractReports = {};
    for (const [id, r] of Object.entries(v as Record<string, { s?: unknown; at?: unknown }>)) {
      if (ID.test(id) && r && (r.s === 'open' || r.s === 'closed') && isDate(r.at)) out[id] = { s: r.s, at: r.at };
    }
    return out;
  } catch {
    return {};
  }
}

// Sets or clears (status null) one report. Returns a new object.
export function setReport(reports: ExtractReports, name: string, status: ExtractStatus | null, at: string): ExtractReports {
  const id = extractId(name);
  const next = { ...reports };
  if (status) next[id] = { s: status, at };
  else delete next[id];
  return next;
}

// The squad's view: for each extract, the newest report of any player.
export function squadReports(players: Array<{ name: string; reports: ExtractReports }>): Map<string, SquadExtract> {
  const out = new Map<string, SquadExtract>();
  for (const p of players) {
    for (const [id, r] of Object.entries(p.reports)) {
      const old = out.get(id);
      if (!old || Date.parse(r.at) > Date.parse(old.at)) out.set(id, { status: r.s, at: r.at, by: p.name });
    }
  }
  return out;
}

export const statusFor = (squad: Map<string, SquadExtract>, name: string) => squad.get(extractId(name)) ?? null;

// A short line for the map hover, the bring list, and the route, for example "Season 2: seen open by Troy, 12 Jan".
export function seasonLine(r: SquadExtract | null, map?: string): string {
  if (!r) return map && !CHANGED_MAPS.includes(map) ? 'Not seen yet. The patch notes list no extract changes on this map' : 'Not confirmed for Season 2';
  const d = new Date(r.at);
  const day = Number.isNaN(d.getTime()) ? '' : `, ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
  return `Season 2: ${r.status === 'open' ? 'seen open' : 'closed'} (${r.by}${day})`;
}
