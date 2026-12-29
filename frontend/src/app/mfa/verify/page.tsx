'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { startAuthentication } from '@simplewebauthn/browser';
import { notifyAuthChanged } from '@/components/site-chrome';
import { useToast } from '@/components/toast';
import { defaultDashboardForRole, sanitizeRedirectPath } from '@/lib/deep-links';
import styles from './mfa.module.css';

interface ChallengeMetadata {
    user: {
        id: string;
        email: string;
        firstName?: string;
        lastName?: string;
        role: string;
    };
    hasPasskey: boolean;
    passkeyCount: number;
    hasRecoveryCodes: boolean;
    unusedRecoveryCodesCount: number;
    setupRequired: boolean;
    availableMethods: {
        passkey: boolean;
        recoveryCode: boolean;
        setupRequired: boolean;
    };
    adminState: 'ADMIN_READ_ONLY' | 'ADMIN_SECURITY_SETUP_REQUIRED';
    canSkip: boolean;
}

function consumePostMfaTarget(role?: string | null): string {
    if (typeof window !== 'undefined') {
        const saved = sessionStorage.getItem('lux_post_login_redirect');
        sessionStorage.removeItem('lux_post_login_redirect');
        const safe = sanitizeRedirectPath(saved, role);
        if (safe) return safe;
    }
    return defaultDashboardForRole(role);
}

export default function MfaVerifyPage() {
    const router = useRouter();
    const toast = useToast();

    const [preAuthToken] = useState<string | null>(() => {
        if (typeof window === 'undefined') return null;
        return sessionStorage.getItem('lux_mfa_pre_auth');
    });

    const [fallbackUser] = useState<{ email: string; role: string }>(() => {
        if (typeof window === 'undefined') return { email: '', role: '' };
        const userJson = sessionStorage.getItem('lux_mfa_user');
        if (userJson) {
            try {
                const parsed = JSON.parse(userJson) as { email?: string; role?: string };
                return {
                    email: parsed.email || '',
                    role: parsed.role || '',
                };
            } catch {
                return { email: '', role: '' };
            }
        }
        return { email: '', role: '' };
    });

    const [challenge, setChallenge] = useState<ChallengeMetadata | null>(null);
    const [challengeLoading, setChallengeLoading] = useState(true);
    const [showRecovery, setShowRecovery] = useState(false);
    const [recoveryCode, setRecoveryCode] = useState('');
    const [showEnroll, setShowEnroll] = useState(false);
    const [enrollmentToken, setEnrollmentToken] = useState('');
    const [provisionedCodes, setProvisionedCodes] = useState<string[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [skipLoading, setSkipLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const token = sessionStorage.getItem('lux_mfa_pre_auth');
        if (!token) {
            router.replace('/login');
            return;
        }

        let cancelled = false;
        async function loadChallenge() {
            setChallengeLoading(true);
            try {
                const res = await fetch('/api/auth/mfa/challenge', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ preAuthToken: token }),
                    cache: 'no-store',
                });
                const data = (await res.json().catch(() => null)) as
                    | ChallengeMetadata
                    | { message?: string }
                    | null;
                if (cancelled) return;
                if (!res.ok || !data || !('availableMethods' in data)) {
                    setError(
                        (data as { message?: string } | null)?.message ||
                            'Verification session expired. Please sign in again.',
                    );
                    if (res.status === 401) {
                        sessionStorage.removeItem('lux_mfa_pre_auth');
                        sessionStorage.removeItem('lux_mfa_user');
                        setTimeout(() => router.replace('/login'), 1200);
                    }
                    return;
                }
                setChallenge(data);
                if (!data.availableMethods.passkey && data.availableMethods.recoveryCode) {
                    setShowRecovery(true);
                }
            } catch {
                if (!cancelled) {
                    setError('Unable to reach security verification service.');
                }
            } finally {
                if (!cancelled) {
                    setChallengeLoading(false);
                }
            }
        }
        void loadChallenge();
        return () => {
            cancelled = true;
        };
    }, [router]);

    const userEmail = challenge?.user?.email || fallbackUser.email;
    const userRole = challenge?.user?.role || fallbackUser.role;

    function completeRedirect(message: string) {
        sessionStorage.removeItem('lux_mfa_pre_auth');
        sessionStorage.removeItem('lux_mfa_user');
        notifyAuthChanged();
        toast.success(message);
        const target = consumePostMfaTarget(userRole);
        router.replace(target);
        router.refresh();
    }

    async function handlePasskeyMfa() {
        if (!preAuthToken) return;
        setLoading(true);
        setError(null);

        try {
            const optRes = await fetch('/api/auth/passkeys/authenticate/options', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: userEmail || undefined }),
            });

            if (!optRes.ok) {
                throw new Error('Unable to generate WebAuthn challenge.');
            }

            const options = await optRes.json();
            const assertion = await startAuthentication({ optionsJSON: options });

            const verifyRes = await fetch('/api/auth/mfa/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    preAuthToken,
                    method: 'passkey',
                    response: assertion,
                }),
            });

            const verifyData = (await verifyRes.json().catch(() => null)) as {
                message?: string;
            } | null;
            if (!verifyRes.ok) {
                throw new Error(verifyData?.message || 'Passkey verification failed.');
            }

            completeRedirect('Administrator identity verified.');
        } catch (err: unknown) {
            const errorObj = err instanceof Error ? err : new Error(String(err));
            if (errorObj.name === 'NotAllowedError') {
                setError('Biometric authentication was cancelled.');
            } else {
                setError(errorObj.message || 'Passkey verification failed.');
            }
        } finally {
            setLoading(false);
        }
    }

    async function handleRecoverySubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!preAuthToken || !recoveryCode.trim()) return;

        setLoading(true);
        setError(null);

        try {
            const verifyRes = await fetch('/api/auth/mfa/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    preAuthToken,
                    method: 'recovery',
                    code: recoveryCode.trim().toUpperCase(),
                }),
            });

            const verifyData = (await verifyRes.json().catch(() => null)) as {
                message?: string;
            } | null;
            if (!verifyRes.ok) {
                throw new Error(verifyData?.message || 'Invalid emergency recovery code.');
            }

            completeRedirect('Emergency recovery code verified.');
        } catch (err: unknown) {
            const errorObj = err instanceof Error ? err : new Error(String(err));
            setError(errorObj.message || 'Recovery verification failed.');
        } finally {
            setLoading(false);
        }
    }

    async function handleSkipToDashboard() {
        if (!preAuthToken) return;
        setSkipLoading(true);
        setError(null);

        try {
            const res = await fetch('/api/auth/mfa/skip', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ preAuthToken }),
            });
            const data = (await res.json().catch(() => null)) as {
                message?: string;
            } | null;
            if (!res.ok) {
                throw new Error(data?.message || 'Unable to enter read-only mode.');
            }

            completeRedirect(
                'Entered read-only administrator mode. Verify your identity anytime to make changes.',
            );
        } catch (err: unknown) {
            const errorObj = err instanceof Error ? err : new Error(String(err));
            setError(errorObj.message || 'Unable to skip verification right now.');
        } finally {
            setSkipLoading(false);
        }
    }

    async function handleEnrollmentRedeem(e: React.FormEvent) {
        e.preventDefault();
        if (!preAuthToken || !enrollmentToken.trim()) return;

        setLoading(true);
        setError(null);

        try {
            const res = await fetch('/api/auth/mfa/enroll', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    preAuthToken,
                    token: enrollmentToken.trim(),
                }),
            });
            const data = (await res.json().catch(() => null)) as {
                message?: string;
                recoveryCodes?: string[];
            } | null;
            if (!res.ok) {
                throw new Error(
                    data?.message || 'Invalid or expired security enrollment token.',
                );
            }

            sessionStorage.removeItem('lux_mfa_pre_auth');
            sessionStorage.removeItem('lux_mfa_user');
            notifyAuthChanged();
            setProvisionedCodes(data?.recoveryCodes ?? []);
            toast.success('Security enrollment completed. Save your recovery codes now.');
        } catch (err: unknown) {
            const errorObj = err instanceof Error ? err : new Error(String(err));
            setError(errorObj.message || 'Security enrollment failed.');
        } finally {
            setLoading(false);
        }
    }

    function handleCopyProvisionedCodes() {
        if (!provisionedCodes?.length) return;
        void navigator.clipboard.writeText(provisionedCodes.join('\n'));
        toast.success('Recovery codes copied to clipboard.');
    }

    function handleDownloadProvisionedCodes() {
        if (!provisionedCodes?.length) return;
        const text = [
            'LUXURYCARS — EMERGENCY RECOVERY CODES',
            `Account: ${userEmail}`,
            `Generated: ${new Date().toISOString()}`,
            '',
            ...provisionedCodes.map((c, idx) => `${idx + 1}. ${c}`),
            '',
            'Each code works exactly once. Store securely offline.',
        ].join('\n');
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'luxurycars-recovery-codes.txt';
        anchor.click();
        URL.revokeObjectURL(url);
    }

    if (provisionedCodes) {
        return (
            <main className={styles.page}>
                <section className={styles.card} aria-labelledby="enroll-complete-title">
                    <div className={styles.header}>
                        <span className={styles.badge}>Setup Complete</span>
                    </div>
                    <h1 id="enroll-complete-title" className={styles.title}>
                        Save Your Emergency Recovery Codes
                    </h1>
                    <p className={styles.subtitle}>
                        Store these single-use recovery codes in a secure offline location. They are displayed only once. You can also register your Windows Hello / Passkey now inside Security Settings.
                    </p>
                    <div className={styles.codeGrid}>
                        {provisionedCodes.map((code) => (
                            <code key={code} className={styles.codeItem}>
                                {code}
                            </code>
                        ))}
                    </div>
                    <div className={styles.actionSection}>
                        <div className={styles.inlineBtnRow}>
                            <button
                                type="button"
                                onClick={handleCopyProvisionedCodes}
                                className={styles.secondaryBtn}
                            >
                                Copy codes
                            </button>
                            <button
                                type="button"
                                onClick={handleDownloadProvisionedCodes}
                                className={styles.secondaryBtn}
                            >
                                Download .txt
                            </button>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                const target = consumePostMfaTarget(userRole);
                                router.replace(target);
                                router.refresh();
                            }}
                            className={styles.passkeyBtn}
                        >
                            Continue to Admin Dashboard
                        </button>
                    </div>
                </section>
            </main>
        );
    }

    return (
        <main className={styles.page}>
            <section className={styles.card} aria-labelledby="mfa-title">
                <div className={styles.header}>
                    <Link href="/login" className={styles.backLink}>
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
                        <span>Back to login</span>
                    </Link>
                    <span className={styles.badge}>Admin Verification</span>
                </div>

                <h1 id="mfa-title" className={styles.title}>
                    Administrator Security Check
                </h1>

                <p className={styles.subtitle}>
                    {challenge?.canSkip === false
                        ? 'Confirm your identity to open the administration.'
                        : 'Verify your identity to unlock administrative changes, or skip verification to view the dashboard in read-only mode.'}
                </p>

                {userEmail && (
                    <div className={styles.userNotice}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                            <circle cx="12" cy="7" r="4" />
                        </svg>
                        <span>
                            Authenticated account: <strong>{userEmail}</strong>
                        </span>
                    </div>
                )}

                {error && <div className={styles.error} role="alert">{error}</div>}

                {challengeLoading ? (
                    <div className={styles.subtleNote}>Loading available verification methods...</div>
                ) : (
                    <div className={styles.actionSection}>
                        {challenge?.availableMethods.setupRequired ? (
                            <div className={styles.setupCard}>
                                <strong className={styles.setupTitle}>
                                    Security Verification Setup Required
                                </strong>
                                <p className={styles.setupText}>
                                    This administrator account does not yet have a registered Passkey or unused Emergency Recovery Codes.{' '}
                                    {challenge?.canSkip === false
                                        ? 'Enter the one-time Enrollment Token to activate it.'
                                        : 'You can browse the dashboard in read-only mode now, or redeem a one-time Administrator Enrollment Token issued after out-of-band identity verification.'}
                                </p>

                                {!showEnroll ? (
                                    <button
                                        type="button"
                                        onClick={() => setShowEnroll(true)}
                                        className={styles.passkeyBtn}
                                    >
                                        Enter Security Enrollment Token
                                    </button>
                                ) : (
                                    <form onSubmit={handleEnrollmentRedeem} className={styles.recoveryForm}>
                                        <div className={styles.field}>
                                            <label htmlFor="enrollment-token">
                                                Enrollment Token
                                            </label>
                                            <input
                                                id="enrollment-token"
                                                type="text"
                                                placeholder="LUX-ENROLL-..."
                                                value={enrollmentToken}
                                                onChange={(e) => setEnrollmentToken(e.target.value)}
                                                autoComplete="one-time-code"
                                                spellCheck={false}
                                                required
                                                autoFocus
                                            />
                                        </div>
                                        <button
                                            type="submit"
                                            disabled={loading || enrollmentToken.trim().length < 10}
                                            className={styles.passkeyBtn}
                                        >
                                            {loading ? 'Activating security...' : 'Complete Initial Setup'}
                                        </button>
                                    </form>
                                )}
                            </div>
                        ) : !showRecovery ? (
                            <>
                                {challenge?.availableMethods.passkey && (
                                    <button
                                        type="button"
                                        onClick={handlePasskeyMfa}
                                        disabled={loading || skipLoading}
                                        className={styles.passkeyBtn}
                                    >
                                        {loading ? (
                                            <>
                                                <svg className={styles.spinner} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                    <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                                                    <path d="M12 2a10 10 0 0 1 10 10" />
                                                </svg>
                                                <span>Waiting for Windows Hello...</span>
                                            </>
                                        ) : (
                                            <>
                                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                    <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 3" />
                                                    <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
                                                    <path d="M2 12a10 10 0 0 1 18-6" />
                                                    <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
                                                </svg>
                                                <span>Verify with Passkey</span>
                                            </>
                                        )}
                                    </button>
                                )}

                                {challenge?.availableMethods.passkey &&
                                    challenge?.availableMethods.recoveryCode && (
                                        <div className={styles.divider}>
                                            <span className={styles.dividerLine} />
                                            <span className={styles.dividerText}>or</span>
                                            <span className={styles.dividerLine} />
                                        </div>
                                    )}

                                {challenge?.availableMethods.recoveryCode && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowRecovery(true);
                                            setError(null);
                                        }}
                                        disabled={loading || skipLoading}
                                        className={styles.secondaryBtn}
                                    >
                                        Use Emergency Recovery Code ({challenge.unusedRecoveryCodesCount} remaining)
                                    </button>
                                )}
                            </>
                        ) : (
                            <form onSubmit={handleRecoverySubmit} className={styles.recoveryForm}>
                                <div className={styles.field}>
                                    <label htmlFor="recovery-code">
                                        Emergency Recovery Code ({challenge?.unusedRecoveryCodesCount ?? 0} unused)
                                    </label>
                                    <input
                                        id="recovery-code"
                                        type="text"
                                        placeholder="XXXX-XXXX-XXXX-XXXX"
                                        maxLength={24}
                                        value={recoveryCode}
                                        onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                                        autoComplete="one-time-code"
                                        spellCheck={false}
                                        required
                                        autoFocus
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading || skipLoading || recoveryCode.trim().length < 8}
                                    className={styles.passkeyBtn}
                                >
                                    {loading ? 'Verifying code...' : 'Verify recovery code'}
                                </button>

                                {challenge?.availableMethods.passkey && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowRecovery(false);
                                            setError(null);
                                        }}
                                        disabled={loading || skipLoading}
                                        className={styles.secondaryBtn}
                                    >
                                        ← Use Passkey instead
                                    </button>
                                )}
                            </form>
                        )}

                        {challenge?.canSkip !== false && (
                            <button
                                type="button"
                                onClick={handleSkipToDashboard}
                                disabled={loading || skipLoading}
                                className={styles.skipBtn}
                            >
                                {skipLoading
                                    ? 'Opening read-only dashboard...'
                                    : 'Skip for now — View dashboard only'}
                            </button>
                        )}
                    </div>
                )}
            </section>
        </main>
    );
}
