'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type ToastTone = 'success' | 'error';
type ToastMessage = { id: number; message: string; tone: ToastTone };
type ToastContextValue = { notify: (message: string, tone?: ToastTone) => void };

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextIdRef = useRef(0);

  const dismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    setToast(null);
  }, []);

  const notify = useCallback((message: string, tone: ToastTone = 'success') => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const id = ++nextIdRef.current;
    setToast({ id, message, tone });
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setToast((current) => current?.id === id ? null : current);
    }, 5000);
  }, []);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="admin-toast-region" role="region" aria-label="Notifications" aria-live="polite" aria-relevant="additions text">
        {toast && (
          <div key={toast.id} className={`admin-toast admin-toast-${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'} aria-atomic="true">
            <span className="admin-toast-mark" aria-hidden="true">{toast.tone === 'error' ? '!' : '✓'}</span>
            <div className="admin-toast-copy">
              <strong className="admin-toast-title">{toast.tone === 'error' ? 'Action failed' : 'Success'}</strong>
              <p className="admin-toast-message">{toast.message}</p>
            </div>
            <button type="button" className="admin-icon-button admin-toast-dismiss" aria-label="Dismiss notification" title="Dismiss notification" onClick={dismiss}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="m4 4 8 8m0-8-8 8" stroke="currentColor" strokeWidth="1.5" /></svg>
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider.');
  return context;
}
