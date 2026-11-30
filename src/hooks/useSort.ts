import { useState, useCallback, useMemo } from 'react';
import type { SortState } from '../Table/Table.types';
import { toComparableString, toNumberOrNaN, getOwnValue } from '../utils/helpers';

interface UseSortResult<T> {
  sortState: SortState;
  sortedData: T[];
  handleSort: (key: string) => void;
  resetSort: () => void;
  /** True when an active sort was skipped because the dataset exceeds MAX_SORTABLE_ROWS. */
  sortSkipped: boolean;
}

const INITIAL_SORT_STATE: SortState = { key: '', direction: 'none' };

/** Only allow word-character sort keys; also rejects double-underscore names like __proto__ (CWE-1321) */
const SAFE_SORT_KEY_PATTERN = /^\w+$/;

/** Denylist of dangerous prototype-access key prefixes (CWE-1321) */
const SORT_KEY_DENYLIST = /^(__|prototype$|constructor$)/;

/** True when a sort key may be used for a flat own-property row lookup. */
function isSafeSortKey(key: string): boolean {
  return SAFE_SORT_KEY_PATTERN.test(key) && !SORT_KEY_DENYLIST.test(key);
}

/** Maximum dataset size before sort is skipped to prevent UI freeze (DoS guard - CWE-400) */
export const MAX_SORTABLE_ROWS = 100_000;

/**
 * Sort state and sorted rows, as used inside `<Table>`. Usable on its own for custom tables.
 *
 * @param data - Rows to sort. Not mutated; a sorted copy is returned.
 * @param onSort - Optional `(column, direction)` callback fired on every sort change.
 * @param controlledState - Controlled {@link SortState}; when not `undefined` the hook is controlled.
 * @param onSortChange - Called with the next {@link SortState}.
 * @returns `sortState`, `sortedData`, `handleSort(key)`, `resetSort()` and `sortSkipped`.
 *
 * @remarks
 * - `handleSort(key)` cycles `asc` then `desc`. Keys must match `/^\w+$/`, must not start
 *   with `__` and must not be `constructor`/`prototype`; other keys log a warning and are
 *   ignored. A controlled `sortState` with such a key leaves the data unsorted.
 * - Only own row properties are compared (inherited ones read as missing).
 * - Values are compared numerically when both are numeric, otherwise as
 *   case-insensitive strings; numeric values order before text; `null`/`undefined` sort
 *   last and compare equal to each other; objects compare as `''`; symbols, throwing
 *   conversions and throwing getters never throw.
 * - Above {@link MAX_SORTABLE_ROWS} (100,000) rows the data is returned unsorted and
 *   `sortSkipped` is `true`.
 *
 * @example
 * ```ts
 * const { sortedData, sortState, handleSort } = useSort(rows);
 * handleSort('name'); // asc, call again for desc
 * ```
 */
export function useSort<T extends object>(
  data: T[],
  onSort?: (column: string, direction: 'asc' | 'desc') => void,
  /** Controlled sort state. When provided the hook is sort-controlled. */
  controlledState?: SortState,
  /** Called with the new SortState whenever the user changes the sort. */
  onSortChange?: (state: SortState) => void,
): UseSortResult<T> {
  const isControlled = controlledState !== undefined;
  const [internalState, setInternalState] = useState<SortState>(INITIAL_SORT_STATE);

  // Effective sort state: controlled value takes precedence over internal state
  const sortState = isControlled ? controlledState : internalState;

  const handleSort = useCallback(
    (key: string) => {
      // Key sanitisation - reject non-word keys AND dangerous __ prefixed names (prevents __proto__ pollution).
      // A rejected key is ignored (warn + no-op) rather than thrown: an onClick handler that throws
      // would surface as an unhandled error in the consuming app.
      if (!isSafeSortKey(key)) {
        console.warn(
          `[useSort] Ignoring unsupported sort key "${key}". Sort keys must match ${String(SAFE_SORT_KEY_PATTERN)} ` +
            `and must not be prototype-access names; the column path is used for a flat row[key] lookup.`
        );
        return;
      }

      if (isControlled) {
        // In controlled mode: compute next state from controlled value, fire callbacks only
        const newDirection: 'asc' | 'desc' =
          controlledState!.key === key && controlledState!.direction === 'asc' ? 'desc' : 'asc';
        const newState: SortState = { key, direction: newDirection };
        if (onSort) onSort(key, newDirection);
        if (onSortChange) onSortChange(newState);
      } else {
        // In uncontrolled mode: update internal state and fire callbacks
        setInternalState((prev) => {
          let newDirection: 'asc' | 'desc';
          if (prev.key === key && prev.direction === 'asc') {
            newDirection = 'desc';
          } else {
            newDirection = 'asc';
          }
          if (onSort) onSort(key, newDirection);
          if (onSortChange) onSortChange({ key, direction: newDirection });
          return { key, direction: newDirection };
        });
      }
    },
    [isControlled, controlledState, onSort, onSortChange]
  );

  const resetSort = useCallback(() => {
    if (isControlled) {
      if (onSortChange) onSortChange(INITIAL_SORT_STATE);
    } else {
      setInternalState(INITIAL_SORT_STATE);
    }
  }, [isControlled, onSortChange]);

  const sortedData = useMemo(() => {
    if (sortState.direction === 'none' || !sortState.key) {
      return data;
    }

    // Data size guard - skip sort on adversarial payloads to prevent UI thread freeze
    if (data.length > MAX_SORTABLE_ROWS) {
      console.warn(
        `[useSort] Dataset has ${data.length} rows which exceeds the ${MAX_SORTABLE_ROWS}-row sort limit. Returning unsorted data.`
      );
      return data;
    }

    const key = sortState.key;
    const direction = sortState.direction;

    // Re-validate here: a controlled sortState never passes through handleSort (CWE-1321).
    if (!isSafeSortKey(key)) {
      console.warn(`[useSort] Ignoring unsupported sort key "${key}"; returning unsorted data.`);
      return data;
    }

    return [...data].sort((a, b) => {
      // Own properties only: inherited values (constructor, toString, ...) read as missing.
      const valA = getOwnValue(a, key);
      const valB = getOwnValue(b, key);

      // Handle null/undefined - push them to the end in both directions; two nullish
      // values compare equal so the comparator stays antisymmetric.
      const nullA = valA === null || valA === undefined;
      const nullB = valB === null || valB === undefined;
      if (nullA || nullB) return nullA === nullB ? 0 : nullA ? 1 : -1;

      // Numeric comparison
      // Convert once: a value's primitive conversion may differ (or throw) on a second call.
      const numA = toNumberOrNaN(valA);
      const numB = toNumberOrNaN(valB);
      const isNumA = !isNaN(numA);
      const isNumB = !isNaN(numB);
      if (isNumA && isNumB) {
        const diff = numA - numB;
        return direction === 'asc' ? diff : -diff;
      }
      // Mixed numeric and text: numbers order before text, so the comparator stays
      // transitive ('2' < '10' < '1a' instead of a cycle).
      if (isNumA !== isNumB) {
        const order = isNumA ? -1 : 1;
        return direction === 'asc' ? order : -order;
      }

      // String comparison
      const strA = toComparableString(valA);
      const strB = toComparableString(valB);
      const comparison = strA.localeCompare(strB);
      return direction === 'asc' ? comparison : -comparison;
    });
  }, [data, sortState]);

  const sortSkipped =
    sortState.direction !== 'none' &&
    isSafeSortKey(sortState.key) &&
    data.length > MAX_SORTABLE_ROWS;

  return { sortState, sortedData, handleSort, resetSort, sortSkipped };
}
