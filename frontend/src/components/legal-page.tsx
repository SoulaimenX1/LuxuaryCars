import type { ReactNode } from 'react';
import styles from './legal-page.module.css';

export default function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <main className={styles.page}>
      <div className={styles.inner}>
        <h1>{title}</h1>
        <p className={styles.updated}>Last updated: {updated}</p>
        {children}
      </div>
    </main>
  );
}
