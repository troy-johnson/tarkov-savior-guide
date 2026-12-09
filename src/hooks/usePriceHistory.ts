import { useEffect, useState } from 'react';
import type { GameMode } from '../data/mapIntel';
import { dailyFromApi, datesInRange, mergeSeries, ownSeries, type ApiPoint, type HistoryDay, type HistoryIndex, type Point } from '../lib/priceHistory';

// Loads price history only when a chart opens. Day files never change, so the browser and this cache keep them.
// The tarkov.dev API adds up to 30 days when it answers; it has been down at times, so the chart works without it.
const indexes = new Map<GameMode, Promise<HistoryIndex>>();
const days = new Map<string, Promise<HistoryDay | null>>();
const api = new Map<string, Promise<Point[]>>();

const loadIndex = (mode: GameMode) => {
  if (!indexes.has(mode)) indexes.set(mode, fetch(`history/${mode}/index.json`).then((r) => (r.ok ? r.json() : { ids: [], dates: [] })).catch(() => ({ ids: [], dates: [] })));
  return indexes.get(mode)!;
};
const loadDay = (mode: GameMode, d: string) => {
  const k = `${mode}/${d}`;
  if (!days.has(k)) days.set(k, fetch(`history/${k}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return days.get(k)!;
};

const QUERY = 'query($id: ID!, $m: GameMode, $d: Int) { historicalItemPrices(id: $id, gameMode: $m, days: $d) { price timestamp } }';
const loadApi = (mode: GameMode, id: string) => {
  const k = `${mode}/${id}`;
  if (!api.has(k)) {
    api.set(k, fetch('https://api.tarkov.dev/graphql', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { id, m: mode, d: 30 } }),
      signal: AbortSignal.timeout(15000),
    }).then((r) => r.json()).then((j) => (Array.isArray(j?.data?.historicalItemPrices) ? dailyFromApi(j.data.historicalItemPrices as ApiPoint[]) : []))
      .catch(() => []));
  }
  return api.get(k)!;
};

export type ItemHistory = { series: Map<string, Point[]>; ownDays: number; apiDays: number; since: string; loading: boolean };

// Daily flea price series for each id in `ids`, for the last `weeks` weeks (up to the days we keep).
export function usePriceHistory(mode: GameMode, ids: string[], weeks: number, on: boolean): ItemHistory {
  const key = ids.join(',');
  const [state, setState] = useState<ItemHistory>({ series: new Map(), ownDays: 0, apiDays: 0, since: '', loading: true });
  useEffect(() => {
    if (!on) return;
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    (async () => {
      const index = await loadIndex(mode);
      const list = (await Promise.all(datesInRange(index, weeks, Date.now()).map((d) => loadDay(mode, d)))).filter((x): x is HistoryDay => Boolean(x));
      const own = new Map(ids.map((id) => [id, ownSeries(index, list, id)]));
      const since = index.dates[0] ?? '';
      if (live) setState({ series: own, ownDays: list.length, apiDays: 0, since, loading: true });
      const fromApi = await Promise.all(ids.map((id) => loadApi(mode, id)));
      if (!live) return;
      const series = new Map(ids.map((id, i) => [id, mergeSeries(own.get(id) ?? [], fromApi[i])]));
      setState({ series, ownDays: list.length, apiDays: Math.max(0, ...fromApi.map((s) => s.length)), since, loading: false });
    })();
    return () => { live = false; };
  }, [mode, key, weeks, on]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
