import { useCallback, useEffect, useRef, useState } from 'react';

// Opens an always-on-top browser window for part of the page (Document Picture-in-Picture: Chrome and Edge on
// desktop, HTTPS or localhost only). It is an ordinary window: it never touches the game.
type PipApi = { requestWindow: (o: { width: number; height: number }) => Promise<Window> };
const api = () => (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture;

export function usePopOut() {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const win = useRef<Window | null>(null);
  const close = useCallback(() => { win.current?.close(); win.current = null; setContainer(null); }, []);
  const open = useCallback(async () => {
    const pip = api();
    if (!pip) return;
    const w = await pip.requestWindow({ width: 440, height: 720 });
    win.current = w;
    w.document.title = 'Exfil · In raid';
    w.document.documentElement.lang = 'en';
    // Same theme as the page, and follow it when it changes.
    const root = document.documentElement;
    const copyTheme = () => { w.document.documentElement.dataset.theme = root.dataset.theme ?? 'dark'; };
    copyTheme();
    const watch = new MutationObserver(copyTheme);
    watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    w.addEventListener('pagehide', () => watch.disconnect());
    // Same styles as the page. Absolute URLs, because the new document has no address of its own.
    document.querySelectorAll<HTMLElement>('link[rel="stylesheet"], style').forEach((el) => {
      const copy = w.document.importNode(el, true);
      if (el instanceof HTMLLinkElement) (copy as HTMLLinkElement).href = el.href;
      w.document.head.append(copy);
    });
    // The Exfil logo as the window's icon. Absolute URL, for the same reason.
    document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]').forEach((el) => {
      const icon = w.document.createElement('link');
      icon.rel = 'icon';
      icon.href = el.href;
      if (el.type) icon.type = el.type;
      if (el.sizes.value) icon.setAttribute('sizes', el.sizes.value);
      w.document.head.append(icon);
    });
    const box = w.document.createElement('div');
    box.className = 'popout';
    w.document.body.append(box);
    w.addEventListener('pagehide', () => { if (win.current === w) { win.current = null; setContainer(null); } });
    setContainer(box);
  }, []);
  useEffect(() => close, [close]);
  return { supported: Boolean(api()), container, open, close };
}
