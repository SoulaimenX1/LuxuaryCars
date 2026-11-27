'use client';

import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { Eye, EyeOff } from 'lucide-react';
import styles from './ui.module.css';

export interface AppFieldProps {
  label?: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
}

export function AppField({
  label,
  htmlFor,
  required,
  hint,
  error,
  className,
  children,
}: AppFieldProps) {
  return (
    <div className={`${styles.field} ${className ?? ''}`.trim()}>
      {label && (
        <label htmlFor={htmlFor} className={styles.fieldLabel}>
          <span>{label}</span>
          {required && (
            <span className={styles.requiredMark} aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <p className={styles.fieldError} role="alert">
          {error}
        </p>
      ) : hint ? (
        <span className={styles.fieldHint}>{hint}</span>
      ) : null}
    </div>
  );
}

export interface AppPasswordInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  error?: boolean;
  toggleClassName?: string;
}

export function AppPasswordInput({
  id,
  className,
  error,
  disabled,
  toggleClassName,
  ...rest
}: AppPasswordInputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.inputWrap}>
      <input
        id={inputId}
        type={visible ? 'text' : 'password'}
        className={`${styles.input} ${styles.inputWithToggle} ${className ?? ''}`.trim()}
        aria-invalid={error ? 'true' : undefined}
        disabled={disabled}
        {...rest}
      />
      <button
        type="button"
        className={`${styles.passwordToggleBtn} ${toggleClassName ?? ''}`.trim()}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        aria-controls={inputId}
        disabled={disabled}
        onClick={() => setVisible((prev) => !prev)}
      >
        {visible ? (
          <EyeOff size={16} aria-hidden="true" />
        ) : (
          <Eye size={16} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
