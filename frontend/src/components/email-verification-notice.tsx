'use client';

import { useEffect, useState, type FormEvent } from 'react';

import { readApiError } from '@/lib/error-messages';

import styles from './email-verification-notice.module.css';

const CHECK_EVERY_MS = 2000;

/** Asks a signed-in customer to confirm their email, and shows it as soon as it is done. */
export function EmailVerificationNotice({
    stacked = false,
    onVerified,
}: {
    /** One column, for narrow places such as the sign-in page. */
    stacked?: boolean;
    onVerified?: () => void;
}) {
    const layout = stacked ? `${styles.notice} ${styles.stacked}` : styles.notice;
    const [email, setEmail] = useState('');
    const [verified, setVerified] = useState(false);
    const [checking, setChecking] = useState(false);
    const [sending, setSending] = useState(false);
    const [message, setMessage] = useState('');

    useEffect(() => {
        let active = true;
        let waiting = false;
        let timer: number | undefined;

        // The link may be opened on a phone: keep looking until the email is verified.
        async function check() {
            window.clearTimeout(timer);
            try {
                const response = await fetch('/api/auth/session', { cache: 'no-store' });
                const { user } = (await response.json()) as { user?: { email?: string; emailVerified?: boolean } | null };
                if (!active) return;
                if (user?.emailVerified === false) {
                    waiting = true;
                    setEmail(user.email ?? '');
                } else if (user?.emailVerified && (waiting || onVerified)) {
                    waiting = false;
                    setVerified(true);
                }
            } catch {
                // Non-blocking: the booking page checks the email again.
            }
            window.clearTimeout(timer);
            if (active && waiting && !document.hidden) timer = window.setTimeout(check, CHECK_EVERY_MS);
        }
        const onVisible = () => {
            if (!document.hidden) void check();
        };

        void check();
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            active = false;
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [onVerified]);

    useEffect(() => {
        if (!verified || !onVerified) return;
        // Long enough to read the confirmation.
        const timer = window.setTimeout(onVerified, 900);
        return () => window.clearTimeout(timer);
    }, [verified, onVerified]);

    async function confirmCode(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const code = new FormData(event.currentTarget).get('code');
        setChecking(true);
        setMessage('');
        try {
            const response = await fetch('/api/auth/verify-email/code', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code }),
            });
            if (response.ok) setVerified(true);
            else setMessage((await readApiError(response, 'The code could not be checked. Please try again.')).message);
        } catch {
            setMessage('The code could not be checked. Please try again.');
        } finally {
            setChecking(false);
        }
    }

    async function resend() {
        setSending(true);
        setMessage('');
        try {
            const response = await fetch('/api/auth/verify-email/request', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });
            setMessage(
                response.ok
                    ? 'A new email is on its way.'
                    : response.status === 429
                      ? 'Please wait a moment before asking again.'
                      : 'The email could not be sent. Please try again.',
            );
        } catch {
            setMessage('The email could not be sent. Please try again.');
        } finally {
            setSending(false);
        }
    }

    if (verified) {
        return (
            <section className={layout} role="status">
                <strong>Your email is verified ✓</strong>
            </section>
        );
    }

    if (!email) return null;

    return (
        <section className={layout} aria-label="Email verification">
            <div>
                <strong>Verify your email</strong>
                <p>
                    Enter the 6-digit code we sent to {email}. It is valid for 5 minutes. Check your spam folder too.
                </p>
                <p role="status">{message}</p>
            </div>
            <form className={styles.form} onSubmit={confirmCode}>
                <label htmlFor="email-code">Code from the email</label>
                <div>
                    <input
                        id="email-code"
                        name="code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="\s*[0-9]{3}\s*[0-9]{3}\s*"
                        title="6 digits"
                        maxLength={9}
                        placeholder="000 000"
                        required
                    />
                    <button type="submit" className={styles.confirm} disabled={checking}>
                        {checking ? 'Checking…' : 'Verify'}
                    </button>
                </div>
                <button type="button" className={styles.resend} onClick={resend} disabled={sending}>
                    {sending ? 'Sending…' : 'Send the email again'}
                </button>
            </form>
        </section>
    );
}
