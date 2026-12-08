import { useCallback, useEffect, useRef, useState } from 'react';

// In-app confirm dialog. Browser dialogs (window.confirm) can be blocked or auto-answered "no"
// in embedded browsers, so the app does not use them.
export type ConfirmOptions = { title: string; body: string; okLabel: string; cancelLabel?: string; danger?: boolean };
type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

export function useConfirm() {
  const [pending, setPending] = useState<Pending | null>(null);
  const ask = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...options, resolve })), []);
  const close = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };
  const dialog = pending ? <ConfirmDialog pending={pending} onClose={close} /> : null;
  return { ask, dialog };
}

function ConfirmDialog({ pending, onClose }: { pending: Pending; onClose: (ok: boolean) => void }) {
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="confirm-backdrop" onClick={() => onClose(false)}>
      <div className="hovercard confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="confirm-title" className="h2">{pending.title}</h2>
        <p style={{ whiteSpace: 'pre-line' }}>{pending.body}</p>
        <div className="confirm__actions">
          <button type="button" className="btn" onClick={() => onClose(false)}>{pending.cancelLabel ?? 'Cancel'}</button>
          <button ref={okRef} type="button" className={`btn ${pending.danger ? 'danger' : 'primary'}`} onClick={() => onClose(true)}>{pending.okLabel}</button>
        </div>
      </div>
    </div>
  );
}
