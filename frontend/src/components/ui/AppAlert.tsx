import type { ReactNode } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
} from 'lucide-react';
import styles from './ui.module.css';

export type AppAlertTone = 'info' | 'success' | 'warning' | 'error';

export function AppAlert({
  tone = 'info',
  title,
  children,
  action,
  className,
}: {
  tone?: AppAlertTone;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const toneClass =
    tone === 'success'
      ? styles.alertSuccess
      : tone === 'warning'
        ? styles.alertWarning
        : tone === 'error'
          ? styles.alertError
          : styles.alertInfo;

  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
        ? AlertTriangle
        : tone === 'error'
          ? AlertCircle
          : Info;

  return (
    <div
      className={`${styles.alert} ${toneClass} ${className ?? ''}`.trim()}
      role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'}
    >
      <Icon size={17} className={styles.alertIcon} aria-hidden="true" />
      <div className={styles.alertBody}>
        {title && <strong className={styles.alertTitle}>{title}</strong>}
        <div className={styles.alertMessage}>{children}</div>
      </div>
      {action ? <div>{action}</div> : null}
    </div>
  );
}
