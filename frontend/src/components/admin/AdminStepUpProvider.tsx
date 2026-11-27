'use client';

import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import Link from 'next/link';
import { startAuthentication } from '@simplewebauthn/browser';
import { Fingerprint, KeyRound, ShieldCheck } from 'lucide-react';
import { AppAlert, AppButton, AppField, AppModal } from '@/components/ui';
import {
    ADMIN_VERIFICATION_TTL_SECONDS,
    computeVerificationRemainingSeconds,
    formatVerificationCountdown,
    resolveVerificationDeadlineMs,
} from '@/lib/admin-verification';
import { extractErrorMessage } from '@/lib/error-messages';
import styles from './AdminStepUpModal.module.css';

export { ADMIN_VERIFICATION_TTL_SECONDS };

export type AdminSessionState =
    | 'ADMIN_READ_ONLY'
    | 'ADMIN_VERIFIED'
    | 'ADMIN_SECURITY_SETUP_REQUIRED';

export interface ServerElevationState {
    elevated: boolean;
    method: 'webauthn' | 'recovery_code' | null;
    grantedAt: string | null;
    lastActivityAt?: string | null;
    expiresAt: string | null;
    remainingSeconds: number;
    maxDurationSeconds: number;
    idleTimeoutSeconds?: number;
}

export interface MfaStatusSnapshot {
    adminSessionState?: AdminSessionState;
    hasPasskey: boolean;
    passkeyCount: number;
    hasRecoveryCodes?: boolean;
    remainingRecoveryCodes: number;
    lastRecoveryRegeneratedAt: string | null;
    setupRequired?: boolean;
    availableMethods?: {
        passkey: boolean;
        recoveryCode: boolean;
        setupRequired: boolean;
    };
    elevation: ServerElevationState;
}

export interface StepUpRequestOptions {
    passkeyOnly?: boolean;
    reasonMessage?: string;
    actionLabel?: string;
    capabilitiesOverride?: Partial<MfaStatusSnapshot>;
}

interface AdminStepUpContextValue {
    status: MfaStatusSnapshot | null;
    adminSessionState: AdminSessionState;
    remainingSeconds: number;
    refreshStatus: () => Promise<MfaStatusSnapshot | null>;
    promptStepUp: (options?: StepUpRequestOptions) => Promise<boolean>;
    ensureVerified: (options?: StepUpRequestOptions) => Promise<boolean>;
    revokeElevation: () => Promise<void>;
    isVerifying: boolean;
}

const DEFAULT_ELEVATION: ServerElevationState = {
    elevated: false,
    method: null,
    grantedAt: null,
    lastActivityAt: null,
    expiresAt: null,
    remainingSeconds: 0,
    maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
    idleTimeoutSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
};

const READ_ONLY_MODAL_DESCRIPTION =
    'Your administrator session is in read-only mode. Verify your identity to make changes.';

const AdminStepUpContext = createContext<AdminStepUpContextValue | null>(null);

export function useAdminStepUp() {
    const ctx = useContext(AdminStepUpContext);
    if (!ctx) {
        return {
            status: null,
            adminSessionState: 'ADMIN_READ_ONLY' as AdminSessionState,
            remainingSeconds: 0,
            refreshStatus: async () => null,
            promptStepUp: async () => false,
            ensureVerified: async () => false,
            revokeElevation: async () => undefined,
            isVerifying: false,
        };
    }
    return ctx;
}

const SAFE_READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function extractRequestPathname(input: RequestInfo | URL): string {
    try {
        if (typeof input === 'string') {
            if (input.startsWith('/')) {
                return input.split('?')[0] ?? '/';
            }
            return new URL(input, window.location.origin).pathname;
        }
        if (input instanceof URL) {
            return input.pathname;
        }
        return new URL(input.url, window.location.origin).pathname;
    } catch {
        return '';
    }
}

function describeAdminMutation(method: string, pathname: string): string {
    const clean = pathname.toLowerCase();
    if (clean.includes('/mfa/recovery-codes')) return 'Regenerate emergency recovery codes';
    if (clean.includes('/auth/passkeys')) {
        return method === 'DELETE' ? 'Remove registered Passkey' : 'Register hardware Passkey';
    }
    if (clean.includes('/admin/settings')) return 'Update platform configuration settings';
    if (clean.includes('/admin/pricing')) return 'Modify pricing or yield rules';
    if (clean.includes('/reservations')) return 'Modify reservation status or details';
    if (clean.includes('/vehicles')) return 'Create, update, or remove fleet records';
    if (clean.includes('/availability')) return 'Update fleet availability blocks';
    if (clean.includes('/maintenance')) return 'Record or complete vehicle maintenance';
    if (clean.includes('/customers')) return 'Update customer account status';
    if (clean.includes('/finance') || clean.includes('/agency-payments')) {
        return 'Process financial payment or deposit adjustment';
    }
    if (clean.includes('/returns')) return 'Complete vehicle return or settlement';
    if (clean.includes('/operations-risk')) return 'Execute risk resolution workflow';
    return 'Save administrative changes';
}

function shouldInterceptAdminMutation(
    input: RequestInfo | URL,
    init?: RequestInit,
): boolean {
    const method = (
        init?.method ??
        (input instanceof Request ? input.method : 'GET')
    ).toUpperCase();
    if (SAFE_READ_METHODS.has(method)) {
        return false;
    }

    const pathname = extractRequestPathname(input);
    return (
        pathname.startsWith('/api/admin/') ||
        pathname.startsWith('/api/auth/passkeys/register/') ||
        pathname === '/api/auth/passkeys' ||
        pathname.startsWith('/api/auth/mfa/recovery-codes') ||
        (pathname === '/api/auth/mfa/enroll' && method === 'PUT')
    );
}

export function AdminStepUpProvider({
    userEmail,
    children,
}: {
    userEmail: string;
    children: React.ReactNode;
}) {
    const [status, setStatus] = useState<MfaStatusSnapshot | null>(null);
    const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

    // Modal state
    const [modalOpen, setModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState<'choice' | 'recovery' | 'enroll' | 'codes'>('choice');
    const [passkeyOnly, setPasskeyOnly] = useState(false);
    const [modalMessage, setModalMessage] = useState(READ_ONLY_MODAL_DESCRIPTION);
    const [triggeredActionLabel, setTriggeredActionLabel] = useState<string | null>(null);
    const [recoveryCode, setRecoveryCode] = useState('');
    const [enrollmentToken, setEnrollmentToken] = useState('');
    const [enrolledCodes, setEnrolledCodes] = useState<string[] | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [loadingAction, setLoadingAction] = useState<'passkey' | 'recovery' | 'enroll' | null>(null);

    const pendingPromiseRef = useRef<Promise<boolean> | null>(null);
    const pendingResolverRef = useRef<((verified: boolean) => void) | null>(null);
    const originalFetchRef = useRef<typeof window.fetch | null>(null);
    const lastClientActivityRef = useRef<number>(0);
    const elevationDeadlineRef = useRef<{ expiresAtIso: string; deadlineMs: number } | null>(null);

    const fetchWithRaw = useCallback(
        (input: RequestInfo | URL, init?: RequestInit) => {
            const fn = originalFetchRef.current ?? window.fetch.bind(window);
            return fn(input, init);
        },
        [],
    );

    const syncElevationTiming = useCallback((elevation?: ServerElevationState | null) => {
        if (!elevation?.elevated) {
            elevationDeadlineRef.current = null;
            setRemainingSeconds(0);
            return;
        }
        const now = Date.now();
        const deadlineMs = resolveVerificationDeadlineMs({
            expiresAtIso: elevation.expiresAt,
            serverRemainingSeconds: elevation.remainingSeconds,
            nowMs: now,
        });
        if (!deadlineMs) {
            elevationDeadlineRef.current = null;
            setRemainingSeconds(0);
            return;
        }
        if (elevation.expiresAt) {
            elevationDeadlineRef.current = {
                expiresAtIso: elevation.expiresAt,
                deadlineMs,
            };
        }
        const initialRemaining = computeVerificationRemainingSeconds({
            deadlineMs,
            maxDurationSeconds: elevation.maxDurationSeconds ?? ADMIN_VERIFICATION_TTL_SECONDS,
            idleTimeoutSeconds: elevation.idleTimeoutSeconds ?? ADMIN_VERIFICATION_TTL_SECONDS,
            lastActivityMs: lastClientActivityRef.current || now,
            nowMs: now,
        });
        setRemainingSeconds(initialRemaining);
    }, []);

    const refreshStatus = useCallback(async (): Promise<MfaStatusSnapshot | null> => {
        try {
            const res = await fetchWithRaw('/api/auth/mfa/status', {
                method: 'GET',
                cache: 'no-store',
                credentials: 'same-origin',
            });
            if (!res.ok) return null;
            const data = (await res.json()) as MfaStatusSnapshot;
            setStatus(data);
            syncElevationTiming(data.elevation);
            return data;
        } catch {
            return null;
        }
    }, [fetchWithRaw, syncElevationTiming]);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void refreshStatus();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [refreshStatus]);

    useEffect(() => {
        if (!status?.elevation?.elevated) {
            return;
        }
        const onVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                void refreshStatus();
            }
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => {
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, [status?.elevation?.elevated, refreshStatus]);

    useEffect(() => {
        if (!status?.elevation?.elevated) {
            return;
        }
        lastClientActivityRef.current = Date.now();
        const touch = () => {
            lastClientActivityRef.current = Date.now();
        };
        window.addEventListener('pointerdown', touch, { passive: true });
        window.addEventListener('keydown', touch, { passive: true });
        return () => {
            window.removeEventListener('pointerdown', touch);
            window.removeEventListener('keydown', touch);
        };
    }, [status?.elevation?.elevated, status?.elevation?.grantedAt]);

    useEffect(() => {
        const expiresAtIso = status?.elevation?.elevated ? status.elevation.expiresAt : null;
        if (!expiresAtIso) {
            return;
        }
        const maxDurationSec =
            status?.elevation?.maxDurationSeconds ?? ADMIN_VERIFICATION_TTL_SECONDS;
        const idleTimeoutSec =
            status?.elevation?.idleTimeoutSeconds ?? ADMIN_VERIFICATION_TTL_SECONDS;

        const deadlineMs =
            elevationDeadlineRef.current?.expiresAtIso === expiresAtIso
                ? elevationDeadlineRef.current.deadlineMs
                : (resolveVerificationDeadlineMs({
                      expiresAtIso,
                      serverRemainingSeconds: status?.elevation?.remainingSeconds,
                  }) ?? new Date(expiresAtIso).getTime());

        if (elevationDeadlineRef.current?.expiresAtIso !== expiresAtIso) {
            elevationDeadlineRef.current = { expiresAtIso, deadlineMs };
        }

        const updateTick = () => {
            const diffSec = computeVerificationRemainingSeconds({
                deadlineMs,
                maxDurationSeconds: maxDurationSec,
                idleTimeoutSeconds: idleTimeoutSec,
                lastActivityMs: lastClientActivityRef.current || Date.now(),
            });
            setRemainingSeconds(diffSec);
            if (diffSec === 0) {
                elevationDeadlineRef.current = null;
                setStatus((prev) =>
                    prev
                        ? {
                              ...prev,
                              adminSessionState: prev.setupRequired
                                  ? 'ADMIN_SECURITY_SETUP_REQUIRED'
                                  : 'ADMIN_READ_ONLY',
                              elevation: { ...DEFAULT_ELEVATION },
                          }
                        : prev,
                );
                window.dispatchEvent(new CustomEvent('luxuar:admin-mfa-updated'));
            }
        };

        const initTimer = window.setTimeout(updateTick, 0);
        const timer = window.setInterval(updateTick, 500);
        return () => {
            window.clearTimeout(initTimer);
            window.clearInterval(timer);
        };
    }, [
        status?.elevation?.elevated,
        status?.elevation?.expiresAt,
        status?.elevation?.maxDurationSeconds,
        status?.elevation?.idleTimeoutSeconds,
        status?.elevation?.remainingSeconds,
    ]);

    const adminSessionState: AdminSessionState = useMemo(() => {
        if (status?.elevation?.elevated && remainingSeconds > 0) {
            return 'ADMIN_VERIFIED';
        }
        if (status?.adminSessionState === 'ADMIN_SECURITY_SETUP_REQUIRED' || status?.setupRequired) {
            return 'ADMIN_SECURITY_SETUP_REQUIRED';
        }
        return 'ADMIN_READ_ONLY';
    }, [status, remainingSeconds]);

    const closeWithResult = useCallback((verified: boolean) => {
        setModalOpen(false);
        setModalMode('choice');
        setTriggeredActionLabel(null);
        setRecoveryCode('');
        setEnrollmentToken('');
        setEnrolledCodes(null);
        setErrorMsg(null);
        setLoadingAction(null);
        const resolver = pendingResolverRef.current;
        pendingResolverRef.current = null;
        pendingPromiseRef.current = null;
        resolver?.(verified);
    }, []);

    const promptStepUp = useCallback(
        (options?: StepUpRequestOptions): Promise<boolean> => {
            if (pendingPromiseRef.current) {
                return pendingPromiseRef.current;
            }

            if (options?.capabilitiesOverride) {
                const isSessionStillVerified =
                    options.capabilitiesOverride.adminSessionState === 'ADMIN_VERIFIED';
                if (!isSessionStillVerified) {
                    elevationDeadlineRef.current = null;
                    setRemainingSeconds(0);
                }
                setStatus((prev) => ({
                    hasPasskey:
                        options.capabilitiesOverride?.hasPasskey ??
                        prev?.hasPasskey ??
                        false,
                    passkeyCount:
                        options.capabilitiesOverride?.passkeyCount ??
                        prev?.passkeyCount ??
                        0,
                    hasRecoveryCodes:
                        options.capabilitiesOverride?.hasRecoveryCodes ??
                        prev?.hasRecoveryCodes,
                    remainingRecoveryCodes:
                        options.capabilitiesOverride?.remainingRecoveryCodes ??
                        prev?.remainingRecoveryCodes ??
                        0,
                    lastRecoveryRegeneratedAt:
                        prev?.lastRecoveryRegeneratedAt ?? null,
                    setupRequired:
                        options.capabilitiesOverride?.setupRequired ??
                        prev?.setupRequired,
                    adminSessionState:
                        options.capabilitiesOverride?.adminSessionState ??
                        prev?.adminSessionState,
                    availableMethods:
                        options.capabilitiesOverride?.availableMethods ??
                        prev?.availableMethods,
                    elevation: isSessionStillVerified
                        ? (prev?.elevation ?? { ...DEFAULT_ELEVATION })
                        : { ...DEFAULT_ELEVATION },
                }));
            } else {
                void refreshStatus();
            }

            setPasskeyOnly(Boolean(options?.passkeyOnly));
            setTriggeredActionLabel(options?.actionLabel ?? null);
            setModalMode('choice');
            setRecoveryCode('');
            setEnrollmentToken('');
            setEnrolledCodes(null);
            setErrorMsg(null);
            setModalMessage(
                options?.reasonMessage ||
                    (options?.passkeyOnly
                        ? 'Please verify with a registered Passkey to authorize this security-sensitive action.'
                        : READ_ONLY_MODAL_DESCRIPTION),
            );
            setModalOpen(true);

            const promise = new Promise<boolean>((resolve) => {
                pendingResolverRef.current = resolve;
            });
            pendingPromiseRef.current = promise;
            return promise;
        },
        [refreshStatus],
    );

    const ensureVerified = useCallback(
        async (options?: StepUpRequestOptions): Promise<boolean> => {
            if (
                !options?.passkeyOnly &&
                status?.elevation?.elevated &&
                remainingSeconds > 0
            ) {
                lastClientActivityRef.current = Date.now();
                return true;
            }
            const fresh = await refreshStatus();
            if (
                !options?.passkeyOnly &&
                fresh?.elevation?.elevated &&
                Number(fresh.elevation.remainingSeconds ?? 0) > 0
            ) {
                lastClientActivityRef.current = Date.now();
                return true;
            }
            return promptStepUp(options);
        },
        [status?.elevation?.elevated, remainingSeconds, refreshStatus, promptStepUp],
    );

    const revokeElevation = useCallback(async () => {
        elevationDeadlineRef.current = null;
        setRemainingSeconds(0);
        setStatus((prev) =>
            prev
                ? {
                      ...prev,
                      adminSessionState: prev.setupRequired
                          ? 'ADMIN_SECURITY_SETUP_REQUIRED'
                          : 'ADMIN_READ_ONLY',
                      elevation: { ...DEFAULT_ELEVATION },
                  }
                : prev,
        );
        await fetchWithRaw('/api/auth/mfa/step-up', {
            method: 'DELETE',
            credentials: 'same-origin',
        }).catch(() => undefined);
        await refreshStatus();
        window.dispatchEvent(new CustomEvent('luxuar:admin-mfa-updated'));
    }, [fetchWithRaw, refreshStatus]);

    useEffect(() => {
        const nativeFetch = window.fetch.bind(window);
        originalFetchRef.current = nativeFetch;

        const wrappedFetch: typeof window.fetch = async (input, init) => {
            if (!shouldInterceptAdminMutation(input, init)) {
                return nativeFetch(input, init);
            }

            const clonedForRetry = input instanceof Request ? input.clone() : null;
            const firstResponse = await nativeFetch(input, init);

            if (firstResponse.status !== 403) {
                return firstResponse;
            }

            const clonedResp = firstResponse.clone();
            const errBody = (await clonedResp.json().catch(() => null)) as {
                code?: string;
                stepUpRequired?: boolean;
                passkeyStepUpRequired?: boolean;
                adminSessionState?: AdminSessionState;
                capabilities?: Partial<MfaStatusSnapshot>;
                message?: string;
            } | null;

            const isStepUpChallenge =
                errBody?.stepUpRequired === true ||
                errBody?.code === 'ADMIN_MFA_STEP_UP_REQUIRED' ||
                errBody?.code === 'FRESH_PASSKEY_REQUIRED';

            if (!isStepUpChallenge) {
                return firstResponse;
            }

            const method = (
                init?.method ??
                (input instanceof Request ? input.method : 'POST')
            ).toUpperCase();
            const pathname = extractRequestPathname(input);

            const isFreshPasskey =
                errBody?.code === 'FRESH_PASSKEY_REQUIRED' ||
                errBody?.passkeyStepUpRequired === true;

            const verified = await promptStepUp({
                passkeyOnly: isFreshPasskey,
                actionLabel: describeAdminMutation(method, pathname),
                capabilitiesOverride: errBody?.capabilities
                    ? {
                          ...errBody.capabilities,
                          adminSessionState: errBody.adminSessionState,
                      }
                    : undefined,
                reasonMessage: isFreshPasskey
                    ? 'Fresh Passkey verification (within 2 minutes) is required to authorize this sensitive change.'
                    : errBody?.message && errBody.message.trim().length > 0
                      ? errBody.message
                      : READ_ONLY_MODAL_DESCRIPTION,
            });

            if (!verified) {
                return firstResponse;
            }

            lastClientActivityRef.current = Date.now();
            return nativeFetch(clonedForRetry ?? input, init);
        };

        window.fetch = wrappedFetch;
        return () => {
            window.fetch = nativeFetch;
            originalFetchRef.current = null;
        };
    }, [promptStepUp]);

    const finalizeStepUpVerification = useCallback(
        async (fallback?: {
            elevation?: ServerElevationState | null;
            remainingUnusedCount?: number;
        }) => {
            lastClientActivityRef.current = Date.now();
            const fresh = await refreshStatus();
            if (!fresh && fallback?.elevation?.elevated) {
                const fallbackElevation = fallback.elevation;
                setStatus((prev) => ({
                    hasPasskey: prev?.hasPasskey ?? fallbackElevation.method === 'webauthn',
                    passkeyCount: prev?.passkeyCount ?? (fallbackElevation.method === 'webauthn' ? 1 : 0),
                    hasRecoveryCodes:
                        prev?.hasRecoveryCodes ?? fallbackElevation.method === 'recovery_code',
                    remainingRecoveryCodes:
                        typeof fallback.remainingUnusedCount === 'number'
                            ? fallback.remainingUnusedCount
                            : (prev?.remainingRecoveryCodes ?? 0),
                    lastRecoveryRegeneratedAt: prev?.lastRecoveryRegeneratedAt ?? null,
                    setupRequired: false,
                    adminSessionState: 'ADMIN_VERIFIED',
                    availableMethods: prev?.availableMethods,
                    elevation: fallbackElevation,
                }));
                syncElevationTiming(fallbackElevation);
            }
            window.dispatchEvent(new CustomEvent('luxuar:admin-mfa-updated'));
        },
        [refreshStatus, syncElevationTiming],
    );

    const handleVerifyWithPasskey = async () => {
        setErrorMsg(null);
        setLoadingAction('passkey');
        try {
            const optRes = await fetchWithRaw('/api/auth/passkeys/authenticate/options', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: userEmail }),
                credentials: 'same-origin',
            });

            const options = await optRes.json().catch(() => null);
            if (!optRes.ok || !options) {
                throw new Error(
                    extractErrorMessage(options, {
                        status: optRes.status,
                        fallback: 'Unable to start Passkey verification.',
                    }),
                );
            }

            const assertion = await startAuthentication({ optionsJSON: options });

            const verifyRes = await fetchWithRaw('/api/auth/mfa/step-up', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ method: 'passkey', response: assertion }),
                credentials: 'same-origin',
            });

            const verifyData = await verifyRes.json().catch(() => null);
            if (!verifyRes.ok) {
                throw new Error(
                    extractErrorMessage(verifyData, {
                        status: verifyRes.status,
                        fallback: 'Passkey verification could not be completed.',
                    }),
                );
            }

            await finalizeStepUpVerification({ elevation: verifyData?.elevation });
            closeWithResult(true);
        } catch (err: unknown) {
            const msg =
                err instanceof Error && err.name === 'NotAllowedError'
                    ? 'Passkey verification was cancelled. You can retry or cancel to remain in read-only mode.'
                    : extractErrorMessage(err, {
                          fallback: 'Unable to verify your Passkey. Please try again.',
                      });
            setErrorMsg(msg);
            setLoadingAction(null);
        }
    };

    const handleVerifyRecoveryCode = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setLoadingAction('recovery');
        try {
            const res = await fetchWithRaw('/api/auth/mfa/step-up', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    method: 'recovery',
                    code: recoveryCode.trim().toUpperCase(),
                }),
                credentials: 'same-origin',
            });

            const data = await res.json().catch(() => null);
            if (!res.ok) {
                throw new Error(
                    extractErrorMessage(data, {
                        status: res.status,
                        fallback: 'This recovery code is invalid or has already been used.',
                    }),
                );
            }

            await finalizeStepUpVerification({
                elevation: data?.elevation,
                remainingUnusedCount: data?.remainingUnusedCount,
            });
            closeWithResult(true);
        } catch (err: unknown) {
            setErrorMsg(
                extractErrorMessage(err, {
                    fallback: 'Verification failed. Check your recovery code and try again.',
                }),
            );
            setLoadingAction(null);
        }
    };

    const handleRedeemEnrollment = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setLoadingAction('enroll');
        try {
            const res = await fetchWithRaw('/api/auth/mfa/enroll', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: enrollmentToken.trim() }),
                credentials: 'same-origin',
            });
            const data = (await res.json().catch(() => null)) as {
                message?: string;
                recoveryCodes?: string[];
                elevation?: ServerElevationState | null;
            } | null;
            if (!res.ok) {
                throw new Error(
                    extractErrorMessage(data, {
                        status: res.status,
                        fallback: 'Invalid or expired security enrollment token.',
                    }),
                );
            }

            await finalizeStepUpVerification({
                elevation: data?.elevation,
                remainingUnusedCount: data?.recoveryCodes?.length,
            });
            if (data?.recoveryCodes?.length) {
                setEnrolledCodes(data.recoveryCodes);
                setModalMode('codes');
                setLoadingAction(null);
                return;
            }
            closeWithResult(true);
        } catch (err: unknown) {
            setErrorMsg(
                extractErrorMessage(err, {
                    fallback: 'Security enrollment failed. Check your token and try again.',
                }),
            );
            setLoadingAction(null);
        }
    };

    const [copiedCodes, setCopiedCodes] = useState(false);

    const hasPasskey = Boolean(status?.hasPasskey && (status?.passkeyCount ?? 0) > 0);
    const hasRecoveryCodes = Number(status?.remainingRecoveryCodes ?? 0) > 0;
    const isSetupRequired = Boolean(status) && !hasPasskey && !hasRecoveryCodes;

    function downloadRecoveryCodesFile(codes: string[]) {
        const content = [
            'Luxury Cars — Administrator Emergency Recovery Codes',
            `Generated: ${new Date().toISOString()}`,
            '',
            ...codes,
            '',
            'Each code may be used only once. Store offline in a secure vault.',
        ].join('\n');
        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'luxury-cars-admin-recovery-codes.txt';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    const contextValue = useMemo<AdminStepUpContextValue>(
        () => ({
            status,
            adminSessionState,
            remainingSeconds,
            refreshStatus,
            promptStepUp,
            ensureVerified,
            revokeElevation,
            isVerifying: modalOpen,
        }),
        [
            status,
            adminSessionState,
            remainingSeconds,
            refreshStatus,
            promptStepUp,
            ensureVerified,
            revokeElevation,
            modalOpen,
        ],
    );

    return (
        <AdminStepUpContext.Provider value={contextValue}>
            {children}

            <AppModal
                open={modalOpen}
                onClose={() => closeWithResult(modalMode === 'codes')}
                size={modalMode === 'codes' ? 'md' : 'sm'}
                accent="gold"
                eyebrow="Admin Security"
                title={
                    modalMode === 'codes'
                        ? 'Save recovery codes'
                        : 'Verify identity'
                }
                description={
                    modalMode === 'codes'
                        ? 'Save single-use recovery codes offline.'
                        : isSetupRequired && modalMode !== 'enroll'
                          ? 'Register a Passkey or recovery code to edit.'
                          : modalMessage
                }
                dismissDisabled={loadingAction !== null}
            >
                {triggeredActionLabel && modalMode !== 'codes' && (
                    <div className={styles.actionContextBox}>
                        <span className={styles.actionContextLabel}>Requested Action</span>
                        <span className={styles.actionContextValue}>{triggeredActionLabel}</span>
                    </div>
                )}

                {errorMsg && (
                    <div style={{ marginBottom: 14 }}>
                        <AppAlert tone="error" title="Verification failed">
                            {errorMsg}
                        </AppAlert>
                    </div>
                )}

                {modalMode === 'codes' && enrolledCodes ? (
                    <div className={styles.actionsStack}>
                        <div className={styles.modalCodeGrid}>
                            {enrolledCodes.map((code) => (
                                <code key={code} className={styles.modalCodeItem}>
                                    {code}
                                </code>
                            ))}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <AppButton
                                variant="secondary"
                                fullWidth
                                onClick={() => {
                                    void navigator.clipboard
                                        ?.writeText(enrolledCodes.join('\n'))
                                        .then(() => {
                                            setCopiedCodes(true);
                                            window.setTimeout(() => setCopiedCodes(false), 2000);
                                        })
                                        .catch(() => undefined);
                                }}
                            >
                                {copiedCodes ? 'Copied!' : 'Copy recovery codes'}
                            </AppButton>
                            <AppButton
                                variant="secondary"
                                fullWidth
                                onClick={() => downloadRecoveryCodesFile(enrolledCodes)}
                            >
                                Download .txt
                            </AppButton>
                        </div>
                        <AppButton
                            variant="primary"
                            fullWidth
                            onClick={() => closeWithResult(true)}
                        >
                            Continue verified session
                        </AppButton>
                    </div>
                ) : modalMode === 'enroll' || (isSetupRequired && modalMode === 'choice') ? (
                    <form className={styles.form} onSubmit={handleRedeemEnrollment}>
                        <p className={styles.methodHint}>
                            Enter the single-use Administrator Enrollment Token issued after out-of-band identity verification (CLI or fresh-Passkey Admin).
                        </p>
                        <AppField label="Security Enrollment Token" htmlFor="stepup-enroll-token" required>
                            <input
                                id="stepup-enroll-token"
                                type="text"
                                className={styles.codeInput}
                                placeholder="LUX-ENROLL-..."
                                value={enrollmentToken}
                                onChange={(e) => setEnrollmentToken(e.target.value)}
                                autoComplete="one-time-code"
                                spellCheck={false}
                                required
                                disabled={loadingAction !== null}
                            />
                        </AppField>
                        <AppButton
                            type="submit"
                            variant="primary"
                            fullWidth
                            isLoading={loadingAction === 'enroll'}
                            loadingLabel="Activating security…"
                            disabled={enrollmentToken.trim().length < 10}
                        >
                            Complete security setup
                        </AppButton>
                        <AppButton
                            variant="ghost"
                            fullWidth
                            disabled={loadingAction !== null}
                            onClick={() => closeWithResult(false)}
                        >
                            Cancel
                        </AppButton>
                    </form>
                ) : modalMode === 'choice' ? (
                    <div className={styles.actionsStack}>
                        {hasPasskey && (
                            <AppButton
                                variant="primary"
                                size="lg"
                                fullWidth
                                isLoading={loadingAction === 'passkey'}
                                loadingLabel="Waiting for Windows Hello / Passkey…"
                                disabled={loadingAction !== null}
                                onClick={handleVerifyWithPasskey}
                            >
                                <Fingerprint size={17} aria-hidden="true" />
                                <span>Verify with Passkey</span>
                            </AppButton>
                        )}

                        {!passkeyOnly && hasRecoveryCodes && (
                            <AppButton
                                variant={hasPasskey ? 'secondary' : 'primary'}
                                size="lg"
                                fullWidth
                                disabled={loadingAction !== null}
                                onClick={() => {
                                    setErrorMsg(null);
                                    setModalMode('recovery');
                                }}
                            >
                                <KeyRound size={16} aria-hidden="true" />
                                <span>
                                    Use Emergency Recovery Code ({status?.remainingRecoveryCodes ?? 0} unused)
                                </span>
                            </AppButton>
                        )}

                        <AppButton
                            variant="ghost"
                            fullWidth
                            disabled={loadingAction !== null}
                            onClick={() => closeWithResult(false)}
                        >
                            Cancel
                        </AppButton>
                    </div>
                ) : (
                    <form className={styles.form} onSubmit={handleVerifyRecoveryCode}>
                        <AppField
                            label={`Emergency Recovery Code (${status?.remainingRecoveryCodes ?? 0} unused)`}
                            htmlFor="stepup-recovery-code-input"
                            hint="Each recovery code can be redeemed once."
                            required
                        >
                            <input
                                id="stepup-recovery-code-input"
                                type="text"
                                className={styles.codeInput}
                                placeholder="XXXX-XXXX-XXXX-XXXX"
                                value={recoveryCode}
                                onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                                maxLength={24}
                                autoComplete="one-time-code"
                                spellCheck={false}
                                required
                                disabled={loadingAction !== null}
                            />
                        </AppField>

                        <AppButton
                            type="submit"
                            variant="primary"
                            size="lg"
                            fullWidth
                            isLoading={loadingAction === 'recovery'}
                            loadingLabel="Verifying code…"
                            disabled={recoveryCode.trim().length < 8}
                        >
                            Verify recovery code
                        </AppButton>

                        {hasPasskey && (
                            <AppButton
                                variant="secondary"
                                fullWidth
                                disabled={loadingAction !== null}
                                onClick={() => {
                                    setErrorMsg(null);
                                    setModalMode('choice');
                                }}
                            >
                                Back to Passkey verification
                            </AppButton>
                        )}

                        <AppButton
                            variant="ghost"
                            fullWidth
                            disabled={loadingAction !== null}
                            onClick={() => closeWithResult(false)}
                        >
                            Cancel
                        </AppButton>
                    </form>
                )}
            </AppModal>
        </AdminStepUpContext.Provider>
    );
}

export function AdminElevationBadge() {
    const {
        status,
        adminSessionState,
        remainingSeconds,
        promptStepUp,
        revokeElevation,
    } = useAdminStepUp();

    const elevated = adminSessionState === 'ADMIN_VERIFIED' && remainingSeconds > 0;
    const formatted = formatVerificationCountdown(remainingSeconds);
    const statusTitle = elevated
        ? `Verified (${status?.elevation?.method === 'webauthn' ? 'Passkey' : 'Recovery Code'})`
        : adminSessionState === 'ADMIN_SECURITY_SETUP_REQUIRED'
          ? 'Security setup required — Read-only access'
          : 'Read-only access — Verify your identity to enable administrative changes.';

    return (
        <div className={styles.elevationControl}>
            <div
                className={`${styles.statusPillBar} ${!elevated ? styles.statusPillLocked : ''}`}
                title={statusTitle}
            >
                <ShieldCheck size={14} aria-hidden="true" className={styles.statusIcon} />
                <span className={styles.statusText}>
                    {elevated
                        ? `Verified · ${formatted}`
                        : adminSessionState === 'ADMIN_SECURITY_SETUP_REQUIRED'
                          ? 'Setup Required · Read-Only'
                          : 'Read-only access'}
                </span>
            </div>
            {elevated ? (
                <button
                    type="button"
                    className={`${styles.pillActionBtn} ${styles.pillActionVerified}`}
                    onClick={() => void revokeElevation()}
                >
                    Lock
                </button>
            ) : (
                <button
                    type="button"
                    className={`${styles.pillActionBtn} ${styles.pillActionLocked}`}
                    onClick={() =>
                        void promptStepUp({
                            actionLabel: 'Unlock administrative editing',
                        })
                    }
                >
                    Verify
                </button>
            )}
        </div>
    );
}

export function AdminReadOnlyBanner() {
    const { adminSessionState, promptStepUp } = useAdminStepUp();

    if (adminSessionState === 'ADMIN_VERIFIED') {
        return null;
    }

    const isSetup = adminSessionState === 'ADMIN_SECURITY_SETUP_REQUIRED';

    return (
        <div
            className={isSetup ? styles.setupBanner : styles.readOnlyBanner}
            role="status"
            aria-live="polite"
        >
            <div className={styles.bannerCopy}>
                <strong>
                    {isSetup
                        ? 'Security setup required · Read-only access'
                        : 'Read-only access'}
                </strong>
                <span>
                    {isSetup
                        ? 'Enroll Passkey or Recovery Code to unlock writes.'
                        : 'Verify identity to unlock writes.'}
                </span>
            </div>
            <div className={styles.bannerActions}>
                <AppButton
                    variant="primary"
                    size="sm"
                    onClick={() =>
                        void promptStepUp({
                            actionLabel: isSetup
                                ? 'Complete administrator security setup'
                                : 'Unlock administrative changes',
                        })
                    }
                >
                    {isSetup ? 'Complete setup' : 'Verify identity'}
                </AppButton>
                <Link href="/admin/security" className={styles.bannerLinkBtn}>
                    Security settings
                </Link>
            </div>
        </div>
    );
}
