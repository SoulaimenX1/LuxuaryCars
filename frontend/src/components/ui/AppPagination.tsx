import { ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './ui.module.css';

export interface AppPaginationProps {
  page: number;
  totalPages: number;
  totalItems?: number;
  startIndex?: number;
  endIndex?: number;
  itemLabel?: string;
  ariaLabel?: string;
  onPageChange: (nextPage: number) => void;
}

export function AppPagination({
  page,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  itemLabel = 'entries',
  ariaLabel = 'Pagination',
  onPageChange,
}: AppPaginationProps) {
  if (totalPages <= 1) {
    return null;
  }

  const hasRange =
    typeof totalItems === 'number' &&
    typeof startIndex === 'number' &&
    typeof endIndex === 'number';

  return (
    <nav className={styles.paginationBar} aria-label={ariaLabel}>
      <span className={styles.paginationInfo}>
        {hasRange
          ? `Showing ${startIndex}–${endIndex} of ${totalItems} ${itemLabel}`
          : `Page ${page} of ${Math.max(1, totalPages)}`}
      </span>

      <div className={styles.paginationControls}>
        <button
          type="button"
          className={styles.paginationBtn}
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} aria-hidden="true" />
          <span>Previous</span>
        </button>

        <span className={styles.paginationPage}>
          {page} / {Math.max(1, totalPages)}
        </span>

        <button
          type="button"
          className={styles.paginationBtn}
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Next page"
        >
          <span>Next</span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
