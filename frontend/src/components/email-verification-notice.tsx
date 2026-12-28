'use client';

import { useEffect, useState } from 'react';

import styles from './email-verification-notice.module.css';

/** Asks a signed-in customer to confirm their email. Hidden once it is done. */
export function EmailVerificationNotice() {
    const [email, setEmail] = useState('');
    const [sending, setSending] = useState(false);
    const [message, setMessage] = useState('');

    useEffect(() => {
        let active = true;
        async function check() {
            try {
                const response = await fetch('/api/auth/session', { cache: 'no-store' });
                const { user } = (await response.json()) as { user?: { email?: string; emailVerified?: boolean } | null };
                if (active) setEmail(user?.emailVerified === false ? (user.email ?? '') : '');
            } catch {
                // Non-blocking: the booking page checks the email again.
            }
        }
        void check();
        // The link usually opens in another tab: look again when this one comes back.
        window.addEventListener('focus', check);
        return () => {
            active = false;
            window.removeEventListener('focus', check);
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
