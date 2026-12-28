'use client';

/** Last resort: shown when the page frame itself cannot load. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui, sans-serif', color: '#151412', background: '#faf8f4' }}>
        <main style={{ padding: 24, textAlign: 'center' }}>
          <h1>Something went wrong</h1>
          <p>The site could not load. Please try again in a moment.</p>
          <button type="button" onClick={reset} style={{ padding: '14px 26px', color: '#fff', background: '#151412', border: 0, borderRadius: 6, fontSize: 16, cursor: 'pointer' }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
