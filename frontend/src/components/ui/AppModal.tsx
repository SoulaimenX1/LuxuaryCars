'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import styles from './ui.module.css';

export type AppModalSize = 'sm' | 'md' | 'lg' | 'fullscreen';
export type AppModalAccent = 'gold' | 'danger' | 'success';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface AppModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  description?: string;
  size?: AppModalSize;
  accent?: AppModalAccent;
  role?: 'dialog' | 'alertdialog';
  dismissDisabled?: boolean;
  hideCloseButton?: boolean;
  printable?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

export function AppModal({
  open,
  onClose,
  title,
  eyebrow,
  description,
  size = 'md',
  accent = 'gold',
  role = 'dialog',
  dismissDisabled = false,
  hideCloseButton = false,
  printable = false,
  footer,
  children,
}: AppModalProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialogEl = dialogRef.current;
    const focusTimer = window.setTimeout(() => {
      if (!dialogEl) return;
      const firstFocusable = dialogEl.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (firstFocusable ?? dialogEl).focus();
    }, 10);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !dismissDisabled) {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Tab' && dialogEl) {
        const focusables = Array.from(
          dialogEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          event.preventDefault();
          dialogEl.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey) {
          if (document.activeElement === first || !dialogEl.contains(document.activeElement)) {
            event.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !dialogEl.contains(document.activeElement)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open, dismissDisabled, onClose]);

  if (!open) return null;

  const sizeClass =
    size === 'sm'
      ? styles.modalSizeSm
      : size === 'lg'
        ? styles.modalSizeLg
        : size === 'fullscreen'
          ? styles.modalSizeFullscreen
          : styles.modalSizeMd;

  const accentClass =
    accent === 'danger'
      ? styles.modalTopAccentDanger
      : accent === 'success'
        ? styles.modalTopAccentSuccess
        : '';

  return (
    <div
      className={styles.modalBackdrop}
      data-printable={printable ? 'true' : undefined}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !dismissDisabled) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className={`${styles.modalDialog} ${sizeClass}`.trim()}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
      >
        <div className={`${styles.modalTopAccent} ${accentClass}`.trim()} aria-hidden="true" />
        <div className={styles.modalHeader}>
          <div>
            {eyebrow && <p className={styles.modalEyebrow}>{eyebrow}</p>}
            <h2 id={titleId} className={styles.modalTitle}>
              {title}
            </h2>
            {description && (
              <p id={descId} className={styles.modalDescription}>
                {description}
              </p>
            )}
          </div>
          {!hideCloseButton && (
            <button
              type="button"
              className={styles.modalClose}
              aria-label="Close dialog"
              disabled={dismissDisabled}
              onClick={onClose}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className={styles.modalBody}>{children}</div>

        {footer ? <div className={styles.modalFooter}>{footer}</div> : null}
      </div>
    </div>
  );
}
