import Link from 'next/link';

import styles from '@/components/message-page.module.css';

export default function NotFound() {
  return (
    <main className={styles.page}>
      <p className={styles.mark} aria-hidden="true">404</p>
      <h1>This page doesn&apos;t exist</h1>
      <p className={styles.text}>It may have moved, or the address has a typo. Our cars are still one click away.</p>
      <div className={styles.actions}>
        <Link href="/vehicles">See the fleet</Link>
        <Link href="/">Back to home</Link>
      </div>
    </main>
  );
}
