'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import styles from './ui.module.css';

export type AppButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'destructive'
  | 'icon';

export type AppButtonSize = 'sm' | 'md' | 'lg';

export interface AppButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AppButtonVariant;
  size?: AppButtonSize;
  isLoading?: boolean;
  loadingLabel?: string;
  fullWidth?: boolean;
  children?: ReactNode;
}

export function AppButton({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  loadingLabel,
  fullWidth = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: AppButtonProps) {
  const variantClass =
    variant === 'primary'
      ? styles.btnPrimary
      : variant === 'secondary'
        ? styles.btnSecondary
        : variant === 'outline'
          ? styles.btnOutline
          : variant === 'ghost'
            ? styles.btnGhost
            : variant === 'destructive'
              ? styles.btnDestructive
              : styles.btnIcon;

  const sizeClass =
    size === 'sm' ? styles.btnSm : size === 'lg' ? styles.btnLg : '';

  const classes = [
    styles.btn,
    variantClass,
    sizeClass,
    fullWidth ? styles.btnFull : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type={type}
      className={classes}
      disabled={Boolean(disabled || isLoading)}
      aria-busy={isLoading || undefined}
      {...rest}
    >
      {isLoading ? (
        <>
          <Loader2 className={styles.spinner} aria-hidden="true" />
          {variant !== 'icon' && (
            <span>{loadingLabel ?? children ?? 'Processing…'}</span>
          )}
        </>
      ) : (
        children
      )}
    </button>
  );
}
