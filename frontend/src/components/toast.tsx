'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  X,
} from 'lucide-react';
import styles from './toast.module.css';

export type ToastTone = 'success' | 'error' | 'warning' | 'info' | 'loading';

export interface ToastOptions {
  tone?: ToastTone;
  title?: string;
  message: string;
  durationMs?: number;
  persistent?: boolean;
}

interface ToastRecord {
  id: number;
  tone: ToastTone;
  title?: string;
  message: string;
  durationMs: number;
  persistent: boolean;
  revision: number;
}

export interface ToastApi {
  show: (options: ToastOptions | string, tone?: ToastTone) => number;
  success: (message: string, title?: string, options?: Partial<ToastOptions>) => number;
  error: (message: string, title?: string, options?: Partial<ToastOptions>) => number;
  warning: (message: string, title?: string, options?: Partial<ToastOptions>) => number;
  info: (message: string, title?: string, options?: Partial<ToastOptions>) => number;
  loading: (message: string, title?: string) => number;
  update: (id: number, options: ToastOptions) => void;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const DURATION_BY_TONE: Record<ToastTone, number> = {
  success: 4000,
  info: 5000,
  warning: 6000,
  error: 8500,
  loading: 0,
};

const DEFAULT_TITLE_BY_TONE: Partial<Record<ToastTone, string>> = {
  success: 'Completed',
  error: 'Unable to complete the request',
  warning: 'Attention',
  info: 'Information',
};

const MAX_VISIBLE = 4;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const show = useCallback<ToastApi['show']>((options, explicitTone) => {
    const normalized: ToastOptions =
      typeof options === 'string'
        ? { message: options, tone: explicitTone ?? 'info' }
        : options;

    const tone: ToastTone = normalized.tone ?? 'info';
    const message = normalized.message.trim();
    const title = normalized.title?.trim() || DEFAULT_TITLE_BY_TONE[tone];
    const persistent =
      normalized.persistent ?? (tone === 'loading');
    const durationMs = persistent
      ? 0
      : (normalized.durationMs ?? DURATION_BY_TONE[tone]);

    let matchedId: number | null = null;
    const candidateId = nextId.current;

    setToasts((current) => {
      const existing = current.find(
        (item) =>
          item.tone === tone &&
          item.message === message &&
          (item.title ?? '') === (title ?? ''),
      );
      if (existing) {
        matchedId = existing.id;
        return current.map((item) =>
          item.id === existing.id
            ? { ...item, durationMs, persistent, revision: item.revision + 1 }
            : item,
        );
      }

      const id = candidateId;
      nextId.current += 1;
      matchedId = id;
      const record: ToastRecord = {
        id,
        tone,
        title,
        message,
        durationMs,
        persistent,
        revision: 0,
      };
      // A success replaces the errors that were shown before the retry.
      const kept = tone === 'success' ? current.filter((item) => item.tone !== 'error') : current;
      return [...kept, record].slice(-MAX_VISIBLE);
    });

    return matchedId ?? candidateId;
  }, []);

  const update = useCallback<ToastApi['update']>((id, options) => {
    const tone: ToastTone = options.tone ?? 'info';
    const persistent = options.persistent ?? (tone === 'loading');
    const durationMs = persistent
      ? 0
      : (options.durationMs ?? DURATION_BY_TONE[tone]);

    setToasts((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              tone,
              title: options.title?.trim() || DEFAULT_TITLE_BY_TONE[tone],
              message: options.message.trim(),
              durationMs,
              persistent,
              revision: item.revision + 1,
            }
          : item,
      ),
    );
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (message, title, opts) =>
        show({ ...opts, message, title, tone: 'success' }),
      error: (message, title, opts) =>
        show({ ...opts, message, title, tone: 'error' }),
      warning: (message, title, opts) =>
        show({ ...opts, message, title, tone: 'warning' }),
      info: (message, title, opts) =>
        show({ ...opts, message, title, tone: 'info' }),
      loading: (message, title) =>
        show({ message, title: title ?? 'In progress', tone: 'loading', persistent: true }),
      update,
      dismiss,
    }),
    [show, update, dismiss],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}

      <div className={styles.viewport} role="region" aria-label="Notifications">
        <ol className={styles.list} aria-live="polite" aria-relevant="additions text">
          {toasts.map((item) => (
            <ToastItem key={item.id} toast={item} onDismiss={dismiss} />
          ))}
        </ol>
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastRecord;
  onDismiss: (id: number) => void;
}) {
  useEffect(() => {
    if (toast.persistent || toast.durationMs <= 0) {
      return undefined;
    }
    const timer = window.setTimeout(() => onDismiss(toast.id), toast.durationMs);
    return () => window.clearTimeout(timer);
  }, [toast.id, toast.durationMs, toast.persistent, toast.revision, onDismiss]);

  const Icon =
    toast.tone === 'success'
      ? CheckCircle2
      : toast.tone === 'error'
        ? AlertCircle
        : toast.tone === 'warning'
          ? AlertTriangle
          : toast.tone === 'loading'
            ? Loader2
            : Info;

  return (
    <li
      className={styles.toast}
      data-tone={toast.tone}
      role={toast.tone === 'error' || toast.tone === 'warning' ? 'alert' : 'status'}
      aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
    >
      <span className={styles.iconWrap} aria-hidden="true">
        <Icon
          size={17}
          className={toast.tone === 'loading' ? styles.spinnerIcon : undefined}
        />
      </span>

      <div className={styles.body}>
        {toast.title ? <p className={styles.title}>{toast.title}</p> : null}
        <p className={styles.message}>{toast.message}</p>
      </div>

      {toast.tone !== 'loading' && (
        <button
          type="button"
          className={styles.close}
          aria-label="Dismiss notification"
          onClick={() => onDismiss(toast.id)}
        >
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error('useToast must be used inside a ToastProvider.');
  }

  return context;
}
