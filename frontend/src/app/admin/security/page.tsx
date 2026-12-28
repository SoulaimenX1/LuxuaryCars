'use client';

import { PasskeyManager } from '@/components/passkeys/PasskeyManager';
import { AdminSecurityActivity } from '@/components/admin/AdminSecurityActivity';
import styles from '../admin.module.css';

export default function AdminSecurityPage() {
    return (
        <main className={styles.executiveWorkspace}>
            <header className={styles.executiveHeader}>
                <div className={styles.headerTitleBlock}>
                    <h1 className={styles.executiveTitle}>
                        Security
                    </h1>
                </div>
            </header>

            <section aria-label="Passkeys and Emergency Recovery Codes">
                <PasskeyManager variant="admin" />
            </section>

            <AdminSecurityActivity />
        </main>
    );
}
