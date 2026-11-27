'use client';

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { AppButton, AppModal } from '@/components/ui';

export type ConfirmTone = 'default' | 'success' | 'danger';

export interface ConfirmOptions {
  /** Heading displayed above the confirmation message; defaults to "Confirm action". */
  title?: string;
  /** Clear explanation of what will occur. */
  message: string;
  /** Explicit action-oriented confirmation label (e.g., "Delete vehicle", "Confirm reservation"). */
  confirmLabel?: string;
  /** Explicit cancel label; defaults to "Cancel". */
  cancelLabel?: string;
  /** Semantic tone driving button & top-border accent. */
  tone?: ConfirmTone;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

interface PendingConfirm extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      setPending({ ...options, resolve });
    });
  }, []);

  const close = useCallback((value: boolean) => {
    setPending((current) => {
      current?.resolve(value);
      return null;
    });
  }, []);

  const tone: ConfirmTone = pending?.tone ?? 'default';

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}

      <AppModal
        open={Boolean(pending)}
        onClose={() => close(false)}
        role="alertdialog"
        size="sm"
        accent={tone === 'danger' ? 'danger' : tone === 'success' ? 'success' : 'gold'}
        eyebrow={tone === 'danger' ? 'Destructive action' : 'Confirmation required'}
        title={pending?.title ?? 'Confirm action'}
        footer={
          <>
            <AppButton variant="secondary" onClick={() => close(false)}>
              {pending?.cancelLabel ?? 'Cancel'}
            </AppButton>
            <AppButton
              variant={tone === 'danger' ? 'destructive' : 'primary'}
              onClick={() => close(true)}
            >
              {pending?.confirmLabel ?? 'Continue'}
            </AppButton>
          </>
        }
      >
        <p style={{ margin: 0, lineHeight: 1.65, whiteSpace: 'pre-line' }}>
          {pending?.message}
        </p>
      </AppModal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const context = useContext(ConfirmContext);

  if (!context) {
    throw new Error('useConfirm must be used inside a ConfirmProvider.');
  }

  return context;
}
