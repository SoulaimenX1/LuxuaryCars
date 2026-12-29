'use client';

import { useEffect, useState } from 'react';

import styles from './email-verification-notice.module.css';

const CHECK_EVERY_MS = 2000;

/** Asks a signed-in customer to confirm their email, and shows it as soon as it is done. */
export function EmailVerificationNotice() {
    const [email, setEmail] = useState('');
    const [verified, setVerified] = useState(false);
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
                } else if (user?.emailVerified && waiting) {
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
    }, []);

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

    if (!email) return null;

    if (verified) {
        return (
            <section className={styles.notice} role="status">
                <strong>Your email is verified ✓</strong>
            </section>
        );
    }

    return (
        <section className={styles.notice} aria-label="Email verification">
            <div>
                <strong>Verify your email</strong>
                <p>
                    We sent a link to {email}. It is valid for 5 minutes. Check your spam folder too.
                </p>
                <p role="status">{message}</p>
            </div>
            <button type="button" onClick={resend} disabled={sending}>
                {sending ? 'Sending…' : 'Send the email again'}
            </button>
        </section>
    );
}
