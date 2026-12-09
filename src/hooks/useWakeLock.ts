import { useEffect } from 'react';

// Keeps the screen on while the component is shown (a phone next to the keyboard). The browser drops the lock when
// the page is hidden, so ask again when it comes back. Browsers without the API just let the screen sleep.
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let live = true;
    const ask = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const l = await navigator.wakeLock?.request('screen');
        if (live) lock = l ?? null; else void l?.release();
      } catch { /* denied, for example in battery saver */ }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => { live = false; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
  }, []);
}
