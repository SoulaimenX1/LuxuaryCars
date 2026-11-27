'use client';

import Link from 'next/link';
import { PasskeyManager } from '@/components/passkeys/PasskeyManager';
import { AdminSecurityActivity } from '@/components/admin/AdminSecurityActivity';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import {
    formatVerificationCountdown,
} from '@/lib/admin-verification';
import { AppBadge, AppButton } from '@/components/ui';
import styles from '../admin.module.css';

export default function AdminSecurityPage() {
    const { adminSessionState, remainingSeconds, promptStepUp, revokeElevation } =
        useAdminStepUp();

    const formatted = formatVerificationCountdown(remainingSeconds);

    const badgeTone =
        adminSessionState === 'ADMIN_VERIFIED'
            ? 'success'
            : adminSessionState === 'ADMIN_SECURITY_SETUP_REQUIRED'
              ? 'danger'
              : 'warning';

    const stateLabel =
        adminSessionState === 'ADMIN_VERIFIED'
            ? `Verified · ${formatted}`
            : adminSessionState === 'ADMIN_SECURITY_SETUP_REQUIRED'
              ? 'Setup required'
              : 'Read-only';

    return (
        <main className={styles.executiveWorkspace}>
            <header className={styles.executiveHeader}>
                <div className={styles.headerTitleBlock}>
                    <div className={styles.headerEyebrowRow}>
                        <span className={styles.headerEyebrow}>
                            <Link href="/admin">DASHBOARD</Link> ·{' '}
                            <Link href="/admin/settings">SETTINGS</Link> · SECURITY
                        </span>
                    </div>
                    <h1 className={styles.executiveTitle}>
                        Security &amp; <em>MFA</em>
                    </h1>
                </div>

                <div className={styles.headerActionPills}>
                    <AppBadge tone={badgeTone} dot>
                        {stateLabel}
                    </AppBadge>
                    {adminSessionState === 'ADMIN_VERIFIED' ? (
                        <AppButton
                            variant="outline"
                            size="sm"
                            onClick={() => void revokeElevation()}
                        >
                            Lock
                        </AppButton>
                    ) : (
                        <AppButton
                            variant="primary"
                            size="sm"
                            onClick={() =>
                                void promptStepUp({
                                    actionLabel: 'Unlock MFA',
                                })
                            }
                        >
                            {adminSessionState === 'ADMIN_SECURITY_SETUP_REQUIRED'
                                ? 'Setup'
                                : 'Verify'}
                        </AppButton>
                    )}
                </div>
            </header>

            <section aria-label="Passkeys and Emergency Recovery Codes">
                <PasskeyManager variant="admin" />
            </section>

            <AdminSecurityActivity />
        </main>
    );
}
