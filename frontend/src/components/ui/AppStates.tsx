'use client';

import type { ReactNode } from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { AppButton } from './AppButton';
import styles from './ui.module.css';

export function AppSkeleton({
  height = 20,
  width = '100%',
  className,
}: {
  height?: number | string;
  width?: number | string;
  className?: string;
}) {
  return (
    <span
      className={`${styles.skeleton} ${className ?? ''}`.trim()}
      style={{ height, width }}
      aria-hidden="true"
    />
  );
}

export function AppEmptyState({
  title,
  message,
  icon,
  action,
}: {
  title: string;
  message: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={styles.stateBox} role="status">
      <div className={styles.stateIcon} aria-hidden="true">
        {icon ?? <Inbox size={20} strokeWidth={1.7} />}
      </div>
      <h3 className={styles.stateTitle}>{title}</h3>
      <p className={styles.stateMessage}>{message}</p>
      {action ? <div className={styles.stateActions}>{action}</div> : null}
    </div>
  );
}

export function AppErrorState({
  title = 'Unable to load information',
  message = "We couldn't complete your request. Please try again.",
  onRetry,
  retrying = false,
  action,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retrying?: boolean;
  action?: ReactNode;
}) {
  return (
    <div className={`${styles.stateBox} ${styles.stateBoxError}`} role="alert">
      <div className={styles.stateIcon} aria-hidden="true">
        <AlertCircle size={20} strokeWidth={1.75} />
      </div>
      <h3 className={styles.stateTitle}>{title}</h3>
      <p className={styles.stateMessage}>{message}</p>
      {(onRetry || action) && (
        <div className={styles.stateActions}>
          {onRetry && (
            <AppButton
              variant="secondary"
              size="sm"
              isLoading={retrying}
              loadingLabel="Retrying…"
              onClick={onRetry}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Try again</span>
            </AppButton>
          )}
          {action}
        </div>
      )}
    </div>
  );
}
