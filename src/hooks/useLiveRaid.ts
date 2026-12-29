import { useEffect, useRef, useState } from 'react';
import { followStep, type LiveRaid } from '../lib/liveRaid';
import { readSetting, writeSetting } from '../lib/browserStorage';

// One squad player's live raid state from the Exfil tray app (null: no record or a bad note).
export type LivePlayer = { id: string; name: string; isMe: boolean; live: LiveRaid | null };

// The time now, updated every `ms` (for "12 min" and "3 min ago" texts and staleness).
export function useNow(ms = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

const FOLLOW_KEY = 'tarkov-savior-guide-follow-raid';

// "Follow my raid" (saved in this browser, on by default): when my live raid goes to loading or in raid on a map,
// call `onGo` with that map once per raid. While `blocked` (a dialog or step sheet is open) it waits.
export function useFollowRaid(mine: LiveRaid | null, current: string, blocked: boolean, onGo: (map: string) => void) {
  const [on, setOnState] = useState(() => readSetting(FOLLOW_KEY) !== '0');
  const setOn = (v: boolean) => { writeSetting(FOLLOW_KEY, v ? '1' : '0'); setOnState(v); };
  const last = useRef<string | null>(null);
  const goRef = useRef(onGo);
  goRef.current = onGo;
  const now = useNow(60000);
  useEffect(() => {
    if (!on) return;
    const step = followStep(last.current, mine, current, Date.now(), blocked);
    last.current = step.key;
    if (step.go) goRef.current(step.go);
  }, [on, mine, current, blocked, now]);
  return { on, setOn };
}
