import type { ReactNode } from 'react';
import styles from './ui.module.css';

export type AppBadgeTone =
  | 'neutral'
  | 'gold'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

export function AppBadge({
  tone = 'neutral',
  dot = false,
  className,
  children,
}: {
  tone?: AppBadgeTone;
  dot?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const toneClass =
    tone === 'gold'
      ? styles.badgeGold
      : tone === 'success'
        ? styles.badgeSuccess
        : tone === 'warning'
          ? styles.badgeWarning
          : tone === 'danger'
            ? styles.badgeDanger
            : tone === 'info'
              ? styles.badgeInfo
              : styles.badgeNeutral;

  return (
    <span className={`${styles.badge} ${toneClass} ${className ?? ''}`.trim()}>
      {dot && <span className={styles.badgeDot} aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}
