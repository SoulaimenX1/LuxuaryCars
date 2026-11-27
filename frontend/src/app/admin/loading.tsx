import { AppSkeleton } from '@/components/ui';
import styles from './admin.module.css';

export default function AdminDashboardLoading() {
  return (
    <main className={styles.executiveWorkspace} aria-busy="true" aria-label="Loading Executive Console">
      <div className={styles.loadingShell}>
        <AppSkeleton height={76} />
        <div className={styles.loadingKpiGrid}>
          <AppSkeleton height={118} />
          <AppSkeleton height={118} />
          <AppSkeleton height={118} />
          <AppSkeleton height={118} />
        </div>
        <div className={styles.loadingMainGrid}>
          <AppSkeleton height={340} />
          <AppSkeleton height={340} />
        </div>
      </div>
    </main>
  );
}
