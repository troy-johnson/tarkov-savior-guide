export function readSetting(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

export function writeSetting(key: string, value: string): void {
  try { window.localStorage.setItem(key, value); } catch { /* Keep the current setting for this visit. */ }
}
