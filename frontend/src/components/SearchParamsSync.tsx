'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

function InnerSearchObserver({ onQueryChange }: { onQueryChange: (query: string) => void }) {
  const searchParams = useSearchParams();
  const query = searchParams.toString();

  useEffect(() => {
    onQueryChange(query);
  }, [query, onQueryChange]);

  return null;
}

export function SearchParamsSync({
  onQueryChange,
}: {
  onQueryChange: (query: string) => void;
}) {
  return (
    <Suspense fallback={null}>
      <InnerSearchObserver onQueryChange={onQueryChange} />
    </Suspense>
  );
}

export function useSyncedSearchQuery(): string {
  const [query, setQuery] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return window.location.search.replace(/^\?/, '');
  });

  useEffect(() => {
    const syncFromWindow = () => {
      setQuery(window.location.search.replace(/^\?/, ''));
    };
    window.addEventListener('popstate', syncFromWindow);
    return () => window.removeEventListener('popstate', syncFromWindow);
  }, []);

  return query;
}
