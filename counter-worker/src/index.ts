import { DurableObject } from 'cloudflare:workers';
import { parseLiters, recordCheck, STALE_AFTER, TARGET, type CounterState } from './counter';

interface Env {
  COUNTER: DurableObjectNamespace<FuelCounter>;
  DEV_SOURCE_URL?: string;
}

const SOURCE = 'https://www.escapefromtarkov.com/site/api/v1/counter/untar-control';
const ORIGINS = [/^https:\/\/troy-johnson\.github\.io$/, /^http:\/\/localhost(:\d+)?$/, /^https:\/\/tarkov-savior-guide[a-z0-9-]*\.vercel\.app$/];
const EMPTY: CounterState = { latest: null, checkedAt: null, failedAt: null, suspect: null, history: [] };
const iso = (at: number) => new Date(at).toISOString();

export class FuelCounter extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec('CREATE TABLE IF NOT EXISTS counter (id INTEGER PRIMARY KEY CHECK (id = 1), state TEXT NOT NULL)');
  }

  private read(): CounterState {
    const row = this.sql.exec<{ state: string }>('SELECT state FROM counter WHERE id = 1').toArray()[0];
    return row ? JSON.parse(row.state) as CounterState : EMPTY;
  }

  record(at: number, liters: number | null) {
    const before = this.read();
    const after = recordCheck(before, at, liters);
    if (after !== before) {
      this.sql.exec('INSERT OR REPLACE INTO counter (id, state) VALUES (1, ?)', JSON.stringify(after));
    }
  }

  snapshot() {
    const { latest, checkedAt, failedAt, history } = this.read();
    return {
      liters: latest?.liters ?? null,
      target: TARGET,
      readAt: latest ? iso(latest.at) : null,
      checkedAt: checkedAt === null ? null : iso(checkedAt),
      failedAt: failedAt === null ? null : iso(failedAt),
      history: history.map(({ at, liters }) => ({ at: iso(at), liters })),
      stale: !latest || Date.now() - latest.at > STALE_AFTER,
    };
  }
}

export default {
  async fetch(request, env) {
    const headers = new Headers({ Vary: 'Origin' });
    const origin = request.headers.get('Origin');
    if (origin && !ORIGINS.some((pattern) => pattern.test(origin))) {
      return new Response(null, { status: 403, headers });
    }
    if (origin) {
      headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
    }
    if (new URL(request.url).pathname !== '/api/fuel') return new Response(null, { status: 404, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'GET') {
      headers.set('Allow', 'GET, OPTIONS');
      return new Response(null, { status: 405, headers });
    }
    const reading = await env.COUNTER.get(env.COUNTER.idFromName('untar-control')).snapshot();
    headers.set('Cache-Control', reading.liters === null ? 'no-store' : 'public, max-age=300');
    return Response.json(reading, { status: reading.liters === null ? 503 : 200, headers });
  },
  async scheduled(_event, env) {
    const at = Date.now();
    let liters: number | null = null;
    try {
      const url = env.DEV_SOURCE_URL ? new URL(env.DEV_SOURCE_URL) : null;
      const source = url?.protocol === 'http:' && url.hostname === '127.0.0.1' ? url.href : SOURCE;
      const response = await fetch(source, {
        headers: { 'User-Agent': 'tarkov-savior-guide-build/1.0' },
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      if (response.status === 200) liters = parseLiters(await response.text());
    } catch (error) {
      console.warn('Fuel counter request failed', error);
    }
    await env.COUNTER.get(env.COUNTER.idFromName('untar-control')).record(at, liters);
  },
} satisfies ExportedHandler<Env>;
