'use client';

import { useEffect } from 'react';
import Link from 'next/link';

import styles from '@/components/message-page.module.css';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className={styles.page}>
      <h1>Something went wrong</h1>
      <p className={styles.text}>This page could not load. Your bookings and payments are not affected. Please try again.</p>
      <div className={styles.actions}>
        <button type="button" onClick={reset}>Try again</button>
        <Link href="/contact">Contact us</Link>
      </div>
    </main>
  );
}
