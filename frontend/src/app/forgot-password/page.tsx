'use client';

import {
    Suspense,
    useState,
    type FormEvent,
} from 'react';
import Link from 'next/link';
import {
    useRouter,
    useSearchParams,
} from 'next/navigation';
import { useToast } from '@/components/toast';
import { AppAlert, AppPasswordInput } from '@/components/ui';
import { extractErrorMessage } from '@/lib/error-messages';
import styles from '../auth.module.css';

const TITLE = 'Password reset';

function ForgotPasswordContent() {
    const router = useRouter();
    const toast = useToast();
    // The link in the email carries the one-time code: nothing to copy by hand.
    const token = useSearchParams().get('token')?.trim() ?? '';

    const [newLink, setNewLink] = useState(!token);
    const [email, setEmail] = useState('');
    const [sentTo, setSentTo] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [done, setDone] = useState(false);
    const [loading, setLoading] = useState(false);

    const mismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

    /** Returns true when the server accepted the request. */
    async function send(path: 'request' | 'confirm', body: object): Promise<boolean> {
        setError('');
        setLoading(true);
        try {
            const response = await fetch(`/api/auth/password-reset/${path}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (response.ok) return true;
            const data = await response.json().catch(() => null);
            setError(
                extractErrorMessage(data, {
                    status: response.status,
                    fallback: 'Unable to complete the request. Please try again.',
                }),
            );
        } catch {
            setError('Unable to reach the server. Please try again.');
        } finally {
            setLoading(false);
        }
        return false;
    }

    async function handleRequest(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const address = email.trim();
        if (await send('request', { email: address })) setSentTo(address);
    }

    async function handleConfirm(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (newPassword !== confirmPassword) {
            setError('The two passwords do not match.');
            return;
        }
        if (!(await send('confirm', { token, newPassword }))) return;
        setDone(true);
        toast.success('Your password is changed. You can sign in now.', TITLE);
        window.setTimeout(() => router.push('/login'), 1400);
    }

    const heading = sentTo
        ? 'Check your inbox'
        : newLink
          ? 'Forgot your password?'
          : 'Choose a new password';

    return (
        <main className={styles.page}>
            <section className={styles.visualSection}>
                <Link href="/" className={styles.logo}>
                    <span className={styles.logoMark}>L</span>
                    <span className={styles.logoText}>
                        <strong>LUXURY</strong>
                        <span>CAR RENTAL</span>
                    </span>
                </Link>

                <div className={styles.visualContent}>
                    <span className={styles.visualLabel}>
                        ACCOUNT SECURITY
                    </span>

                    <h1>
                        Restore
                        <span>access</span>
                    </h1>

                    <p>
                        A new password in two steps.
                    </p>
                </div>

                <span className={styles.visualFooter}>
                    ENCRYPTED CREDENTIALS · SESSION PROTECTION
                </span>
            </section>

            <section className={styles.formSection}>
                <div className={styles.formContainer}>
                    <div className={styles.formNav}>
                        <Link href="/login" className={styles.backLink}>
                            ← Back to sign in
                        </Link>
                    </div>

                    <span className={styles.formLabel}>
                        PASSWORD RECOVERY
                    </span>

                    <h2>{heading}</h2>

                    {sentTo ? (
                        <div className={styles.form}>
                            <AppAlert tone="success" title="Email sent">
                                If {sentTo} has an account, it will receive a link to choose a new
                                password. Look in your spam folder too.
                            </AppAlert>
                            <button
                                className={styles.submitButton}
                                type="button"
                                onClick={() => setSentTo('')}
                            >
                                Send it again
                            </button>
                        </div>
                    ) : newLink ? (
                        <form className={styles.form} onSubmit={handleRequest}>
                            <p className={styles.formSubtitle}>
                                Enter your email. We will send you a link to choose a new password.
                            </p>
                            <div className={styles.field}>
                                <label htmlFor="reset-email">Email address</label>
                                <input
                                    id="reset-email"
                                    type="email"
                                    autoComplete="email"
                                    placeholder="name@example.com"
                                    required
                                    value={email}
                                    onChange={(event) => setEmail(event.target.value)}
                                />
                            </div>

                            {error && (
                                <AppAlert tone="error" title={TITLE}>
                                    {error}
                                </AppAlert>
                            )}

                            <button className={styles.submitButton} type="submit" disabled={loading}>
                                {loading ? 'Sending...' : 'Send me the link'}
                            </button>
                        </form>
                    ) : (
                        <form className={styles.form} onSubmit={handleConfirm}>
                            <div className={styles.field}>
                                <label htmlFor="new-password">New password</label>
                                <AppPasswordInput
                                    id="new-password"
                                    className={styles.passwordInput}
                                    autoComplete="new-password"
                                    placeholder="Minimum 12 characters"
                                    minLength={12}
                                    maxLength={128}
                                    required
                                    value={newPassword}
                                    onChange={(event) => setNewPassword(event.target.value)}
                                />
                                <span className={styles.passwordHint}>At least 12 characters.</span>
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="confirm-new-password">Confirm new password</label>
                                <AppPasswordInput
                                    id="confirm-new-password"
                                    className={styles.passwordInput}
                                    autoComplete="new-password"
                                    placeholder="Repeat your new password"
                                    required
                                    value={confirmPassword}
                                    error={mismatch}
                                    onChange={(event) => setConfirmPassword(event.target.value)}
                                />
                                {mismatch && (
                                    <span className={styles.passwordHint} style={{ color: 'var(--danger-text)' }}>
                                        Passwords do not match.
                                    </span>
                                )}
                            </div>

                            {error && (
                                <AppAlert tone="error" title="Unable to reset password">
                                    {error}
                                </AppAlert>
                            )}
                            {done && (
                                <AppAlert tone="success" title="Password changed">
                                    Taking you to the sign-in page...
                                </AppAlert>
                            )}

                            <button className={styles.submitButton} type="submit" disabled={loading || done}>
                                {loading ? 'Saving...' : 'Save new password'}
                            </button>

                            <p className={styles.switchText}>
                                Link expired?{' '}
                                <a
                                    href="#new-link"
                                    onClick={(event) => {
                                        event.preventDefault();
                                        setError('');
                                        setNewLink(true);
                                    }}
                                >
                                    Get a new one
                                </a>
                            </p>
                        </form>
                    )}

                    <p className={styles.switchText}>
                        Remembered your password?{' '}
                        <Link href="/login">Sign in</Link>
                    </p>
                </div>
            </section>
        </main>
    );
}

export default function ForgotPasswordPage() {
    return (
        <Suspense fallback={null}>
            <ForgotPasswordContent />
        </Suspense>
    );
}
