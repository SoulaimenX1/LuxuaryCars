'use client';

import {
    FormEvent,
    useState,
    useCallback,
    useEffect,
} from 'react';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EmailVerificationNotice } from '@/components/email-verification-notice';
import { pageToReturnTo } from '@/lib/last-page';
import { notifyAuthChanged } from '@/components/site-chrome';
import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { AppAlert, AppPasswordInput } from '@/components/ui';
import { extractErrorMessage } from '@/lib/error-messages';
import { defaultDashboardForRole, sanitizeRedirectPath } from '@/lib/deep-links';
import styles from '../auth.module.css';

function resolvePostLoginTarget(role?: string | null): string {
    return pageToReturnTo(role) ?? defaultDashboardForRole(role);
}

/** The signed-in customer, if any, and whether their email is confirmed. */
async function readCustomer(): Promise<{ emailVerified?: boolean } | null> {
    try {
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        const { user } = (await response.json()) as { user?: { role?: string; emailVerified?: boolean } | null };
        return user?.role === 'customer' ? user : null;
    } catch {
        return null;
    }
}

// ==========================================================
// TYPE DE LA RÉPONSE LOGIN
// ==========================================================

interface LoginResponse {
    user?: {
        id?: string;
        email?: string;
        firstName?: string;
        lastName?: string;
        role?: string;
        status?: string;
    };

    mfaRequired?: boolean;
    preAuthToken?: string;
    expiresIn?: number;

    message?:
    | string
    | string[];
}

// ==========================================================
// PAGE LOGIN
// ==========================================================

export default function LoginPage() {
    const router =
        useRouter();


    // --------------------------------------------------------
    // CHAMPS DU FORMULAIRE
    // --------------------------------------------------------

    const [
        email,
        setEmail,
    ] = useState('');

    const [
        password,
        setPassword,
    ] = useState('');

    // --------------------------------------------------------
    // ÉTAT DE L'INTERFACE
    // --------------------------------------------------------

    const [
        loading,
        setLoading,
    ] = useState(false);

    const [
        error,
        setError,
    ] = useState('');

    // Signed in, but the email still has to be confirmed.
    const [awaitingEmail, setAwaitingEmail] = useState(false);

    const goBack = useCallback(() => {
        router.replace(resolvePostLoginTarget('customer'));
        router.refresh();
    }, [router]);

    // Already signed in, for example just after creating the account.
    useEffect(() => {
        let active = true;
        void readCustomer().then((customer) => {
            if (!active || !customer) return;
            if (customer.emailVerified === false) setAwaitingEmail(true);
            else goBack();
        });
        return () => {
            active = false;
        };
    }, [goBack]);

    async function continueAfterSignIn(role?: string) {
        notifyAuthChanged();
        if (role === 'customer' && (await readCustomer())?.emailVerified === false) {
            setAwaitingEmail(true);
            return;
        }
        router.replace(resolvePostLoginTarget(role));
        router.refresh();
    }

    // ========================================================
    // SOUMISSION DU LOGIN
    // ========================================================

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError('');
        setLoading(true);

        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email,
                    password,
                }),
            });

            const data: LoginResponse = await response.json();

            if (!response.ok) {
                const failure = extractErrorMessage(data, {
                    status: response.status,
                    fallback: 'Invalid email address or password. Please try again.',
                });
                setError(failure);
                return;
            }

            if (data.mfaRequired && data.preAuthToken) {
                if (typeof window !== 'undefined') {
                    sessionStorage.setItem('lux_mfa_pre_auth', data.preAuthToken);
                    if (data.user) {
                        sessionStorage.setItem('lux_mfa_user', JSON.stringify(data.user));
                    }
                    const params = new URLSearchParams(window.location.search);
                    const safeRedirect = sanitizeRedirectPath(
                        params.get('redirect') || params.get('returnUrl'),
                        data.user?.role,
                    );
                    if (safeRedirect) {
                        sessionStorage.setItem('lux_post_login_redirect', safeRedirect);
                    } else {
                        sessionStorage.removeItem('lux_post_login_redirect');
                    }
                }

                router.push('/mfa/verify');
                return;
            }

            if (
                data.user?.role === 'admin' ||
                data.user?.role === 'staff' ||
                data.user?.role === 'customer'
            ) {
                await continueAfterSignIn(data.user.role);
                return;
            }

            const failure = 'This account role is not supported.';
            setError(failure);
            return;
        } catch {
            const failure = 'The authentication service is currently unavailable.';
            setError(failure);
        } finally {
            setLoading(false);
        }
    }

    return (
        <main
            className={
                styles.page
            }
            suppressHydrationWarning
        >

            {/* ============================================= */}
            {/* PARTIE VISUELLE */}
            {/* ============================================= */}

            <section
                className={
                    styles.visualSection
                }
            >

                <div
                    className={
                        styles.visualContent
                    }
                >
                    <h1>
                        Welcome{' '}
                        <span>
                            back
                        </span>
                    </h1>
                </div>

            </section>

            {/* ============================================= */}
            {/* FORMULAIRE */}
            {/* ============================================= */}

            <section
                className={
                    styles.formSection
                }
            >

                <div
                    className={
                        styles.formContainer
                    }
                >

                    <div
                        className={
                            styles.formNav
                        }
                    >
                        <Link
                            href="/"
                            className={
                                styles.backLink
                            }
                        >
                            <svg
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                            >
                                <line x1="19" y1="12" x2="5" y2="12" />
                                <polyline points="12 19 5 12 12 5" />
                            </svg>
                            <span>
                                Back to home
                            </span>
                        </Link>
                    </div>

                    {awaitingEmail ? (
                        <>
                            <h2>One last step</h2>
                            <EmailVerificationNotice stacked onVerified={goBack} />
                            <p className={styles.switchText}>
                                <button type="button" className={styles.linkButton} onClick={goBack}>
                                    Do this later
                                </button>
                            </p>
                        </>
                    ) : (
                    <>
                    <h2>
                        Access your account
                    </h2>

                    <form
                        className={
                            styles.form
                        }
                        onSubmit={
                            handleSubmit
                        }
                    >

                        {/* ======================================= */}
                        {/* EMAIL */}
                        {/* ======================================= */}

                        <div
                            className={
                                styles.field
                            }
                        >

                            <label
                                htmlFor="email"
                            >
                                Email address
                            </label>

                            <input
                                id="email"
                                name="email"
                                type="email"
                                autoComplete="email"
                                placeholder="name@example.com"
                                required
                                value={email}
                                onChange={(
                                    event,
                                ) =>
                                    setEmail(
                                        event.target.value,
                                    )
                                }
                            />

                        </div>

                        {/* ======================================= */}
                        {/* PASSWORD */}
                        {/* ======================================= */}

                        <div
                            className={
                                styles.field
                            }
                        >

                            <label
                                htmlFor="password"
                            >
                                Password
                            </label>

                            <AppPasswordInput
                                id="password"
                                name="password"
                                className={styles.passwordInput}
                                autoComplete="current-password"
                                placeholder="Enter your password"
                                required
                                value={password}
                                error={Boolean(error)}
                                onChange={(
                                    event,
                                ) =>
                                    setPassword(
                                        event.target.value,
                                    )
                                }
                            />

                        </div>

                        {/* ======================================= */}
                        {/* MESSAGE D'ERREUR */}
                        {/* ======================================= */}

                        {error && (
                            <AppAlert tone="error" title="Sign in failed">
                                {error}
                            </AppAlert>
                        )}

                        {/* ======================================= */}
                        {/* BOUTON LOGIN */}
                        {/* ======================================= */}

                        <button
                            className={
                                styles.submitButton
                            }
                            type="submit"
                            disabled={
                                loading
                            }
                        >
                            {loading
                                ? 'Signing in...'
                                : 'Sign in'}
                        </button>

                        <div
                            className={
                                styles.authDivider
                            }
                        >
                            <span
                                className={
                                    styles.dividerLine
                                }
                            />
                            <span
                                className={
                                    styles.dividerText
                                }
                            >
                                or continue with
                            </span>
                            <span
                                className={
                                    styles.dividerLine
                                }
                            />
                        </div>

                        <GoogleSignInButton />

                    </form>

                    <div
                        className={
                            styles.authLinks
                        }
                    >
                        <p
                            className={
                                styles.switchText
                            }
                        >
                            <Link href="/forgot-password">
                                Forgot your password?
                            </Link>
                            <span
                                className={
                                    styles.linkDot
                                }
                            >
                                ·
                            </span>
                            <Link href="/verify-email">
                                Verify email
                            </Link>
                        </p>

                        <p
                            className={
                                styles.switchTextSecondary
                            }
                        >
                            New customer?{' '}
                            <Link
                                href="/register"
                            >
                                Create an account
                            </Link>
                        </p>
                    </div>

                    </>
                    )}
                </div>

            </section>

        </main>
    );
}
