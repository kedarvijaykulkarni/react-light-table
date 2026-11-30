import { useState, useCallback, useMemo, useEffect, useRef } from 'react';

interface UsePaginationResult<T> {
  currentPage: number;
  totalPages: number;
  paginatedData: T[];
  startIndex: number;
  endIndex: number;
  totalItems: number;
  goToPage: (page: number) => void;
  goToNextPage: () => void;
  goToPrevPage: () => void;
  pageNumbers: number[];
}

/**
 * Normalize a page size to a finite positive integer (fractional values are floored).
 * Returns 0 (paging disabled) for undefined, NaN, Infinity or values below 1.
 */
export function normalizePageSize(pageSize: number | undefined): number {
  if (pageSize === undefined || !Number.isFinite(pageSize)) return 0;
  const size = Math.floor(pageSize);
  return size >= 1 ? size : 0;
}

/** Normalize a requested page to an integer: NaN becomes 1, fractional values are floored. */
function normalizePage(page: number): number {
  return Number.isNaN(page) ? 1 : Math.floor(page);
}

/**
 * Client-side pagination, as used inside `<Table>`.
 *
 * @param data - All rows; the hook slices out the current page.
 * @param pageSize - Rows per page; fractions are floored. `undefined`, `NaN`, infinite or a value
 *   below 1 disables paging (one page with all rows).
 * @param onPageChange - Called with the new 1-based page.
 * @param controlledPage - Controlled 1-based page; when not `undefined` the hook is controlled.
 * @returns `currentPage`, `totalPages`, `paginatedData`, `startIndex`/`endIndex`
 *   (1-based, inclusive; `startIndex` is `0` when empty or when paging is disabled), `totalItems`, `goToPage`, `goToNextPage`,
 *   `goToPrevPage` and `pageNumbers` (up to 5 page numbers around the current page).
 *
 * @remarks
 * Requested pages are floored and clamped to `1..totalPages` (`NaN` becomes 1). When the
 * effective page is clamped (for example a filter shrinks `totalPages`), the clamped page is
 * stored: internal state when uncontrolled, one `onPageChange` call when controlled (skipped
 * while there are 0 rows or no `onPageChange` is set; a handler added later still gets it).
 *
 * @example
 * ```ts
 * const { paginatedData, currentPage, totalPages, goToNextPage } = usePagination(rows, 20);
 * ```
 */
export function usePagination<T>(
  data: T[],
  pageSize?: number,
  onPageChange?: (page: number) => void,
  /** Controlled current page (1-based). When provided the hook is page-controlled. */
  controlledPage?: number,
): UsePaginationResult<T> {
  // 0 means paging is disabled; otherwise a finite positive integer.
  const size = normalizePageSize(pageSize);
  const isControlled = controlledPage !== undefined;
  const [internalPage, setInternalPage] = useState<number>(1);

  const totalItems = data.length;

  const totalPages = useMemo(() => {
    if (!size) return 1;
    return Math.max(1, Math.ceil(totalItems / size));
  }, [totalItems, size]);

  // Effective page: controlled value takes precedence, then clamp to valid range
  const rawPage = isControlled ? controlledPage : internalPage;
  const safePage = useMemo(() => {
    return Math.min(Math.max(1, normalizePage(rawPage)), totalPages);
  }, [rawPage, totalPages]);

  // When the effective page is clamped (e.g. a filter shrinks totalPages), store it.
  // Uncontrolled: always write internal state (idempotent, so it cannot loop).
  // Controlled: call onPageChange once per (rawPage, safePage) clamp, so a parent that
  // ignores the callback cannot loop. A clamp counts as delivered only when a handler
  // exists, and it is skipped while there are no rows, so an empty (e.g. still-loading)
  // dataset does not reset a page restored from the URL.
  const onPageChangeRef = useRef(onPageChange);
  onPageChangeRef.current = onPageChange;
  const hasPageHandler = onPageChange !== undefined;
  const lastClampRef = useRef('');
  useEffect(() => {
    if (rawPage === safePage) {
      lastClampRef.current = '';
      return;
    }
    if (!isControlled) {
      setInternalPage(safePage);
      return;
    }
    if (totalItems === 0 || !hasPageHandler) return;
    const clamp = `${rawPage}:${safePage}`;
    if (lastClampRef.current === clamp) return;
    lastClampRef.current = clamp;
    onPageChangeRef.current?.(safePage);
  }, [rawPage, safePage, totalItems, isControlled, hasPageHandler]);

  const paginatedData = useMemo(() => {
    if (!size) return data;
    const start = (safePage - 1) * size;
    const end = start + size;
    return data.slice(start, end);
  }, [data, safePage, size]);

  const startIndex = useMemo(() => {
    if (!size || totalItems === 0) return 0;
    return (safePage - 1) * size + 1;
  }, [safePage, size, totalItems]);

  const endIndex = useMemo(() => {
    if (!size) return totalItems;
    return Math.min(safePage * size, totalItems);
  }, [safePage, size, totalItems]);

  const goToPage = useCallback(
    (page: number) => {
      const target = Math.max(1, Math.min(normalizePage(page), totalPages));
      if (!isControlled) setInternalPage(target);
      if (onPageChange) onPageChange(target);
    },
    [totalPages, onPageChange, isControlled]
  );

  const goToNextPage = useCallback(() => {
    goToPage(safePage + 1);
  }, [safePage, goToPage]);

  const goToPrevPage = useCallback(() => {
    goToPage(safePage - 1);
  }, [safePage, goToPage]);

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    const maxVisible = 5;
    let start = Math.max(1, safePage - Math.floor(maxVisible / 2));
    const end = Math.min(totalPages, start + maxVisible - 1);
    start = Math.max(1, end - maxVisible + 1);

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }, [safePage, totalPages]);

  return {
    currentPage: safePage,
    totalPages,
    paginatedData,
    startIndex,
    endIndex,
    totalItems,
    goToPage,
    goToNextPage,
    goToPrevPage,
    pageNumbers,
  };
}
