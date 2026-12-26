// Squad sync for the Savior Guide: one Durable Object per squad.
// The squad ID is a long random code; anyone with it can read and write that squad.
import { DurableObject } from 'cloudflare:workers';

export interface Env {
  SQUAD: DurableObjectNamespace<Squad>;
  // Set this secret only while you move a squad (see README.md). Without it, the move endpoints do not exist.
  MOVE_KEY?: string;
}

type Status = 'not_started' | 'in_progress' | 'blocked' | 'done';
type Rec = { status: Status; current_note: string; updated_at: string; substeps?: Record<string, boolean> };
type Player = { id: string; name: string };
type Meta = { created_at: string; players: Player[] };
type Dump = { meta: Meta; rows: [string, Rec][] };

const ALLOWED_ORIGINS = [/^https:\/\/troy-johnson\.github\.io$/, /^http:\/\/localhost(:\d+)?$/, /^https:\/\/tarkov-savior-guide[a-z0-9-]*\.vercel\.app$/];
const STATUSES = new Set<Status>(['not_started', 'in_progress', 'blocked', 'done']);
const SQUAD_ID = /^[A-Za-z0-9_-]{20,40}$/;
const STEP_ID = /^[a-z0-9-]{1,160}$/;
const MAX_PLAYERS = 8;

const randomId = (bytes: number) => {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

function cors(origin: string | null): Record<string, string> {
  if (origin && ALLOWED_ORIGINS.some((r) => r.test(origin))) {
    return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'content-type', Vary: 'Origin' };
  }
  return {};
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

const cleanName = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 40) : '');

function cleanRec(v: unknown): Rec | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Partial<Rec>;
  if (!r.status || !STATUSES.has(r.status)) return null;
  const substeps: Record<string, boolean> = {};
  if (r.substeps && typeof r.substeps === 'object') {
    for (const [k, val] of Object.entries(r.substeps).slice(0, 60)) {
      if (typeof k === 'string' && k.length <= 200) substeps[k] = Boolean(val);
    }
  }
  return {
    status: r.status,
    current_note: typeof r.current_note === 'string' ? r.current_note.slice(0, 4000) : '',
    updated_at: typeof r.updated_at === 'string' ? r.updated_at.slice(0, 40) : new Date().toISOString(),
    substeps,
  };
}

// Compares hashes, so the time does not depend on the key.
async function keyMatches(given: string, key: string): Promise<boolean> {
  const hash = (s: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const [a, b] = await Promise.all([hash(given), hash(key)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

// POST /api/admin/copy {from} -> copy a squad to a new secret ID. The old squad does not change.
// POST /api/admin/retire {from, to} -> shut off the old ID, but only if both squads hold the same data.
async function admin(request: Request, env: Env, action: string): Promise<Response> {
  if (!env.MOVE_KEY || request.method !== 'POST') return json({ error: 'not found' }, 404);
  const given = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
  if (!(await keyMatches(given, env.MOVE_KEY))) return json({ error: 'forbidden' }, 403);
  const body = (await request.json().catch(() => null)) as { from?: unknown; to?: unknown } | null;
  const from = typeof body?.from === 'string' && SQUAD_ID.test(body.from) ? body.from : null;
  if (!from) return json({ error: 'bad squad id' }, 400);
  const old = env.SQUAD.get(env.SQUAD.idFromName(from));
  if (action === 'copy') {
    const dump = await old.dump();
    if (!dump) return json({ error: 'squad not found' }, 404);
    const to = randomId(18);
    await env.SQUAD.get(env.SQUAD.idFromName(to)).load(dump as Dump);
    return json({ squad: to, players: dump.meta.players.length, records: dump.rows.length }, 201);
  }
  const to = typeof body?.to === 'string' && SQUAD_ID.test(body.to) ? body.to : null;
  if (!to || to === from) return json({ error: 'bad squad id' }, 400);
  const result = await old.retire(to);
  return json({ result }, result === 'retired' ? 200 : 409);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const h = cors(origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (origin && !Object.keys(h).length) return json({ error: 'origin not allowed' }, 403);

    // POST /api/squads {name} -> create a squad with one player
    if (url.pathname === '/api/squads' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { name?: unknown };
      const name = cleanName(body.name);
      if (!name) return json({ error: 'name required' }, 400, h);
      const squadId = randomId(18);
      const stub = env.SQUAD.get(env.SQUAD.idFromName(squadId));
      const res = await stub.init(name);
      return json({ squad: squadId, player: res.player }, 201, h);
    }

    // GET /api/squads/<id>/ws -> WebSocket
    const m = url.pathname.match(/^\/api\/squads\/([^/]+)\/ws$/);
    if (m && request.headers.get('Upgrade') === 'websocket') {
      if (!SQUAD_ID.test(m[1])) return json({ error: 'bad squad id' }, 400, h);
      const stub = env.SQUAD.get(env.SQUAD.idFromName(m[1]));
      return stub.fetch(request);
    }

    const move = url.pathname.match(/^\/api\/admin\/(copy|retire)$/);
    if (move) return admin(request, env, move[1]);

    if (url.pathname === '/' || url.pathname === '/api/health') return json({ ok: true }, 200, h);
    return json({ error: 'not found' }, 404, h);
  },
};

export class Squad extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Keep-alive pings get an automatic reply without waking the object (no billable duration).
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async init(name: string): Promise<{ player: Player }> {
    const existing = await this.ctx.storage.get<Meta>('meta');
    if (existing) return { player: existing.players[0] };
    const player = { id: randomId(6), name };
    await this.ctx.storage.put<Meta>('meta', { created_at: new Date().toISOString(), players: [player] });
    return { player };
  }

  // The squad's players, or undefined when there is no squad or its ID is retired.
  private async activeMeta(): Promise<Meta | undefined> {
    if (await this.ctx.storage.get('retired')) return undefined;
    return this.ctx.storage.get<Meta>('meta');
  }

  async dump(): Promise<Dump | null> {
    const meta = await this.activeMeta();
    return meta ? { meta, rows: [...(await this.ctx.storage.list<Rec>({ prefix: 'p:' }))] } : null;
  }

  async load(dump: Dump): Promise<void> {
    if (await this.ctx.storage.get('meta')) throw new Error('squad exists');
    for (let i = 0; i < dump.rows.length; i += 128) await this.ctx.storage.put(Object.fromEntries(dump.rows.slice(i, i + 128)));
    await this.ctx.storage.put('meta', dump.meta);
  }

  // Stops writes first, then compares, so no change can arrive between the check and the shutdown.
  // The data stays in storage, but no client can read it.
  async retire(to: string): Promise<'retired' | 'different' | 'squad not found'> {
    const mine = await this.dump();
    if (!mine) return 'squad not found';
    await this.ctx.storage.put('retired', new Date().toISOString());
    let same = false;
    try {
      const other = await this.env.SQUAD.get(this.env.SQUAD.idFromName(to)).dump();
      same = JSON.stringify(other) === JSON.stringify(mine);
    } finally {
      if (!same) await this.ctx.storage.delete('retired');
    }
    if (!same) return 'different';
    for (const ws of this.ctx.getWebSockets()) {
      try { ws.close(4004, 'squad moved'); } catch { /* closed */ }
    }
    return 'retired';
  }

  async fetch(): Promise<Response> {
    const meta = await this.activeMeta();
    if (!meta) return json({ error: 'squad not found' }, 404);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.send(JSON.stringify(await this.snapshot(meta)));
    return new Response(null, { status: 101, webSocket: client });
  }

  private async snapshot(meta: Meta) {
    const progress: Record<string, Record<string, Rec>> = {};
    for (const p of meta.players) progress[p.id] = {};
    const rows = await this.ctx.storage.list<Rec>({ prefix: 'p:' });
    for (const [key, rec] of rows) {
      const [, player, step] = key.split(':');
      (progress[player] ??= {})[step] = rec;
    }
    return { t: 'state', players: meta.players, progress };
  }

  private broadcast(msg: unknown, except?: WebSocket) {
    const data = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== except) {
        try { ws.send(data); } catch { /* closed */ }
      }
    }
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 400_000) return;
    let msg: { t?: string; [k: string]: unknown };
    try { msg = JSON.parse(raw); } catch { return; }
    const meta = await this.activeMeta();
    if (!meta) return;
    const isPlayer = (id: unknown): id is string => typeof id === 'string' && meta.players.some((p) => p.id === id);

    switch (msg.t) {
      case 'ping':
        ws.send(JSON.stringify({ t: 'pong' }));
        return;
      case 'join': {
        const name = cleanName(msg.name);
        if (!name) return;
        const same = meta.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
        if (same) { ws.send(JSON.stringify({ t: 'joined', player: same })); return; }
        if (meta.players.length >= MAX_PLAYERS) { ws.send(JSON.stringify({ t: 'error', error: 'squad is full' })); return; }
        const player = { id: randomId(6), name };
        meta.players.push(player);
        await this.ctx.storage.put('meta', meta);
        ws.send(JSON.stringify({ t: 'joined', player }));
        this.broadcast({ t: 'players', players: meta.players });
        return;
      }
      case 'set': {
        // {t:'set', player, records: {stepId: rec}}
        if (!isPlayer(msg.player) || !msg.records || typeof msg.records !== 'object') return;
        const clean: Record<string, Rec> = {};
        for (const [step, rec] of Object.entries(msg.records as Record<string, unknown>).slice(0, 20)) {
          const r = cleanRec(rec);
          if (STEP_ID.test(step) && r) clean[step] = r;
        }
        const puts: Record<string, Rec> = {};
        for (const [step, r] of Object.entries(clean)) puts[`p:${msg.player}:${step}`] = r;
        if (!Object.keys(puts).length) return;
        await this.ctx.storage.put(puts);
        // Echo to the sender too: a reconnecting client applies it after the snapshot it got on connect.
        this.broadcast({ t: 'set', player: msg.player, records: clean });
        return;
      }
      case 'replace': {
        // {t:'replace', player, records: {stepId: rec}} -> replaces all of that player's progress
        if (!isPlayer(msg.player) || !msg.records || typeof msg.records !== 'object') return;
        const old = await this.ctx.storage.list({ prefix: `p:${msg.player}:` });
        const keys = [...old.keys()];
        for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.delete(keys.slice(i, i + 128));
        const entries = Object.entries(msg.records as Record<string, unknown>).slice(0, 2000);
        let batch: Record<string, Rec> = {};
        for (const [step, rec] of entries) {
          const r = cleanRec(rec);
          if (STEP_ID.test(step) && r) batch[`p:${msg.player}:${step}`] = r;
          if (Object.keys(batch).length === 128) { await this.ctx.storage.put(batch); batch = {}; }
        }
        if (Object.keys(batch).length) await this.ctx.storage.put(batch);
        this.broadcast(await this.snapshot(meta));
        return;
      }
      case 'rename': {
        if (!isPlayer(msg.player)) return;
        const name = cleanName(msg.name);
        if (!name) return;
        meta.players = meta.players.map((p) => (p.id === msg.player ? { ...p, name } : p));
        await this.ctx.storage.put('meta', meta);
        this.broadcast({ t: 'players', players: meta.players });
        return;
      }
      default:
        return;
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string) {
    try {
      if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) ws.close(code, reason);
      else ws.close();
    } catch { /* already closed */ }
  }
}
