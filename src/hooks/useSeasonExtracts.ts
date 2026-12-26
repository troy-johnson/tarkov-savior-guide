import { useMemo } from 'react';
import { extractId, extractsRecordId, parseReports, seasonLine, setReport, squadReports, statusFor, type ExtractStatus, type SquadExtract } from '../lib/seasonExtracts';
import type { Player } from '../lib/squad';
import type { StepProgressRecord } from '../types';

export type SeasonExtracts = {
  // Changes when any report on this map changes (for memo keys).
  key: string;
  statusOf: (name: string) => SquadExtract | null;
  lineOf: (name: string) => string;
  mine: (name: string) => ExtractStatus | null;
  mark: (name: string, status: ExtractStatus | null) => void;
};

// Season 2 extract reports on one map, for the whole squad. Returns null outside Seasonal mode.
// `progressByPlayer` holds the current mode's records with plain keys; `setNote` writes my record in that mode.
export function useSeasonExtracts(map: string, seasonal: boolean, players: Player[], me: string,
  progressByPlayer: Record<string, Record<string, StepProgressRecord>>, setNote: (id: string, note: string) => void): SeasonExtracts | null {
  const id = extractsRecordId(map);
  const squad = players.length ? players : [{ id: me, name: 'Me' }];
  const notes = squad.map((p) => progressByPlayer[p.id]?.[id]?.current_note ?? '');
  const key = `${id}|${notes.join('|')}`;
  return useMemo(() => {
    if (!seasonal) return null;
    const per = squad.map((p, i) => ({ id: p.id, name: p.name, reports: parseReports(notes[i]) }));
    const all = squadReports(per);
    const mineReports = per.find((p) => p.id === me)?.reports ?? {};
    return {
      key,
      statusOf: (name) => statusFor(all, name),
      lineOf: (name) => seasonLine(statusFor(all, name), map),
      mine: (name) => mineReports[extractId(name)]?.s ?? null,
      mark: (name, status) => setNote(id, JSON.stringify(setReport(mineReports, name, status, new Date().toISOString()))),
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seasonal, key, me, setNote]);
}
