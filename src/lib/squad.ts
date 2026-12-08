// Client for the squad sync Worker (worker/src/index.ts).
export const SYNC_API = 'https://tarkov-savior-sync.troyjohnson.workers.dev';

export type SyncRecord = { status: 'not_started' | 'in_progress' | 'blocked' | 'done'; current_note: string; updated_at: string; substeps?: Record<string, boolean> };
export type Player = { id: string; name: string };
export type ServerMessage =
  | { t: 'state'; players: Player[]; progress: Record<string, Record<string, SyncRecord>> }
  | { t: 'players'; players: Player[] }
  | { t: 'set'; player: string; records: Record<string, SyncRecord> }
  | { t: 'joined'; player: Player }
  | { t: 'error'; error: string }
  | { t: 'pong' };

export type Session = { squad: string; me: string | null };
const SESSION_KEY = 'tarkov-savior-guide-squad';

export function readSession(): Session | null {
  try {
    const s = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? 'null');
    return s && typeof s.squad === 'string' ? { squad: s.squad, me: typeof s.me === 'string' ? s.me : null } : null;
  } catch {
    return null;
  }
}
export function writeSession(s: Session | null) {
  if (s) window.localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else window.localStorage.removeItem(SESSION_KEY);
}

export const inviteLink = (squad: string) => `${window.location.origin}${window.location.pathname}#/join/${squad}`;

export async function createSquad(name: string): Promise<{ squad: string; player: Player }> {
  const res = await fetch(`${SYNC_API}/api/squads`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
  if (!res.ok) throw new Error(`Could not create the squad (HTTP ${res.status}).`);
  return res.json();
}

export type Connection = { send: (msg: unknown) => boolean; close: () => void };

// Keeps a WebSocket open to the squad. Reconnects with backoff and sends queued changes when it is open again.
export function connectSquad(squad: string, handlers: { onMessage: (m: ServerMessage) => void; onStatus: (s: 'connecting' | 'live' | 'offline' | 'not_found') => void }): Connection {
  let ws: WebSocket | null = null;
  let closed = false;
  let attempt = 0;
  let timer: number | undefined;
  let ping: number | undefined;
  const queue: string[] = [];

  const open = () => {
    handlers.onStatus('connecting');
    const socket = new WebSocket(`${SYNC_API.replace(/^http/, 'ws')}/api/squads/${encodeURIComponent(squad)}/ws`);
    ws = socket;
    let opened = false;
    socket.onopen = () => {
      opened = true;
      attempt = 0;
      handlers.onStatus('live');
      while (queue.length && socket.readyState === WebSocket.OPEN) socket.send(queue.shift()!);
      ping = window.setInterval(() => socket.readyState === WebSocket.OPEN && socket.send('ping'), 30000);
    };
    socket.onmessage = (e) => {
      if (e.data === 'pong') return;
      try { handlers.onMessage(JSON.parse(e.data)); } catch { /* ignore bad frames */ }
    };
    socket.onclose = () => {
      window.clearInterval(ping);
      if (closed) return;
      // A refused first connection usually means the squad does not exist.
      if (!opened && attempt >= 2) handlers.onStatus('not_found');
      else handlers.onStatus('offline');
      attempt += 1;
      timer = window.setTimeout(open, Math.min(15000, 1000 * 2 ** Math.min(attempt, 4)));
    };
  };
  open();

  return {
    // Sends now, or queues until the connection is open again. Returns false only after close().
    send: (msg) => {
      if (closed) return false;
      const data = JSON.stringify(msg);
      if (ws?.readyState === WebSocket.OPEN) ws.send(data);
      else if (queue.length < 500) queue.push(data);
      return true;
    },
    close: () => {
      closed = true;
      window.clearTimeout(timer);
      window.clearInterval(ping);
      ws?.close(1000, 'leave');
    },
  };
}
