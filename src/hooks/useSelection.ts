import { useState, useCallback, useMemo } from 'react';
import { getLegacyRowKey, readRowKey, MAX_ROW_KEY_LENGTH } from '../utils/helpers';

interface UseSelectionResult<T> {
  selectedKeys: Set<string>;
  isAllSelected: boolean;
  isRowSelected: (key: string) => boolean;
  handleSelect: (key: string) => void;
  handleSelectAll: (allKeys: string[]) => void;
  clearSelection: () => void;
  selectedRows: T[];
}

/** Maximum length for a valid row-key string (prototype-pollution guard - CWE-1321) */
const MAX_KEY_LENGTH = MAX_ROW_KEY_LENGTH;

/**
 * Row selection keyed by `rowKey`, as used inside `<Table>`.
 *
 * @param data - Selectable rows.
 * @param rowKey - Row property that uniquely identifies a row. Rows without it fall back to their index.
 * @param onSelectionChange - Called with the selected row objects after each change.
 * @param controlledSelectedRows - Controlled selected rows; when not `undefined` the hook is controlled.
 * @param getKey - Internal (used by `<Table>`): overrides how a row's key is computed.
 * @returns `selectedKeys`, `selectedRows`, `isAllSelected`, `isRowSelected(key)`,
 *   `handleSelect(key)`, `handleSelectAll(keys)` and `clearSelection()`.
 *
 * @remarks
 * A row key is its own `rowKey` value when that is a string, number, bigint or boolean of
 * at most 512 characters (compared as a string); otherwise `String(index)` is used, as
 * earlier 2.x releases did for rows without the property (2.3.0 also treats `null`,
 * object and over-long values as keyless). A keyless row's index can equal another row's
 * real key, so give every row a real key. `<Table>` passes its own collision-free keys. Controlled
 * `selectedRows` entries without a usable key are matched to `data` by object
 * reference. `handleSelectAll`
 * toggles: when every given key is already selected it clears the selection, and it
 * ignores keys longer than 512 characters.
 *
 * @example
 * ```ts
 * const { isRowSelected, handleSelect, selectedRows } = useSelection(rows, 'id', setSelected);
 * handleSelect(String(rows[0].id));
 * ```
 */
export function useSelection<T extends object>(
  data: T[],
  rowKey: string,
  onSelectionChange?: (selectedRows: T[]) => void,
  /** Controlled selected rows. When provided the hook is selection-controlled. */
  controlledSelectedRows?: T[],
  /** @internal Row-key function supplied by `<Table>`; must be referentially stable. */
  getKey?: (item: T, index: number) => string,
): UseSelectionResult<T> {
  const isControlled = controlledSelectedRows !== undefined;
  const legacyKey = useCallback((item: T, index: number) => getLegacyRowKey(item, rowKey, index), [rowKey]);
  const keyOf = getKey ?? legacyKey;
  // Same key policy as keyOf: <Table> rejects NUL-prefixed keys, the standalone hook does not.
  const rejectLeadingNul = getKey !== undefined;
  const [internalKeys, setInternalKeys] = useState<Set<string>>(new Set());

  // Derive a Set<string> from the controlled T[] (own-property, length-checked keys).
  // Entries without a usable key are matched to `data` by reference, so rows that use an
  // index fallback stay selected after a parent stores the emitted rows.
  const controlledKeys = useMemo<Set<string>>(() => {
    if (!isControlled || !controlledSelectedRows) return new Set();
    const keys = new Set<string>();
    const keyless = new Set<T>();
    for (const item of controlledSelectedRows) {
      const key = readRowKey(item, rowKey, rejectLeadingNul);
      if (key !== undefined) keys.add(key);
      else keyless.add(item);
    }
    if (keyless.size > 0) {
      data.forEach((item, idx) => {
        if (keyless.has(item)) keys.add(keyOf(item, idx));
      });
    }
    return keys;
  }, [isControlled, controlledSelectedRows, rowKey, data, keyOf, rejectLeadingNul]);

  // Effective selected keys: controlled value takes precedence over internal state
  const selectedKeys = isControlled ? controlledKeys : internalKeys;

  const handleSelect = useCallback(
    (key: string) => {
      if (isControlled) {
        // In controlled mode: compute next selection and fire callback only
        const next = new Set(controlledKeys);
        if (next.has(key)) {
          next.delete(key);
        } else {
          next.add(key);
        }
        if (onSelectionChange) {
          const selected = data.filter((item, idx) => next.has(keyOf(item, idx)));
          onSelectionChange(selected);
        }
      } else {
        setInternalKeys((prev) => {
          const next = new Set(prev);
          if (next.has(key)) {
            next.delete(key);
          } else {
            next.add(key);
          }
          if (onSelectionChange) {
            const selected = data.filter((item, idx) => next.has(keyOf(item, idx)));
            onSelectionChange(selected);
          }
          return next;
        });
      }
    },
    [isControlled, controlledKeys, data, keyOf, onSelectionChange]
  );

  const handleSelectAll = useCallback(
    (allKeys: string[]) => {
      // Validate allKeys: must be an array; filter out entries exceeding MAX_KEY_LENGTH
      const validKeys = Array.isArray(allKeys)
        ? allKeys.filter((k) => typeof k === 'string' && k.length <= MAX_KEY_LENGTH)
        : [];

      if (isControlled) {
        const allSelected = validKeys.length > 0 && validKeys.every((k) => controlledKeys.has(k));
        const next = allSelected ? new Set<string>() : new Set(validKeys);
        if (onSelectionChange) {
          const selected = allSelected
            ? []
            : data.filter((item, idx) => next.has(keyOf(item, idx)));
          onSelectionChange(selected);
        }
      } else {
        setInternalKeys((prev) => {
          const allSelected = validKeys.length > 0 && validKeys.every((k) => prev.has(k));
          const next = allSelected ? new Set<string>() : new Set(validKeys);
          if (onSelectionChange) {
            const selected = allSelected
              ? []
              : data.filter((item, idx) => next.has(keyOf(item, idx)));
            onSelectionChange(selected);
          }
          return next;
        });
      }
    },
    [isControlled, controlledKeys, data, keyOf, onSelectionChange]
  );

  const clearSelection = useCallback(() => {
    if (isControlled) {
      if (onSelectionChange) onSelectionChange([]);
    } else {
      setInternalKeys(new Set());
      if (onSelectionChange) onSelectionChange([]);
    }
  }, [isControlled, onSelectionChange]);

  const isRowSelected = useCallback(
    (key: string) => selectedKeys.has(key),
    [selectedKeys]
  );

  const isAllSelected = useMemo(() => {
    if (data.length === 0) return false;
    return data.every((item, idx) => selectedKeys.has(keyOf(item, idx)));
  }, [data, selectedKeys, keyOf]);

  const selectedRows = useMemo(
    () => data.filter((item, idx) => selectedKeys.has(keyOf(item, idx))),
    [data, selectedKeys, keyOf]
  );

  return {
    selectedKeys,
    isAllSelected,
    isRowSelected,
    handleSelect,
    handleSelectAll,
    clearSelection,
    selectedRows,
  };
}
