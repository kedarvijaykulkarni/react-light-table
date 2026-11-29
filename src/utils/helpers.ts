/** Pattern allowing only word chars, spaces, and hyphens (CSS injection guard) */
const SAFE_CLASS_PATTERN = /^[\w\s\-]*$/;

/** True when a className contains only word chars, spaces and hyphens (CSS injection guard). */
export function isSafeClassName(className: string | undefined): className is string {
  return !!className && SAFE_CLASS_PATTERN.test(className);
}

/**
 * Get the first class name from a space-separated class string.
 * Returns empty string if className is undefined/empty or contains unsafe characters
 * (prevents CSS-injection via column className props - CWE-79).
 */
export function getDefaultClassName(className: string | undefined): string {
  if (!className) return '';
  // Reject any className containing characters outside [\w\s\-]
  if (!SAFE_CLASS_PATTERN.test(className)) return '';
  return className.includes(' ') ? className.split(' ')[0] : className;
}

/** Maximum string length (UTF-16 code units) before truncation (prevents excessive memory - CWE-770) */
const MAX_COMPARABLE_LENGTH = 10_000;

/**
 * Safely convert a value to a comparable string.
 * Handles null, undefined, objects, numbers, and strings.
 * Truncates at 10,000 UTF-16 code units (not bytes) to prevent excessive memory allocation.
 */
export function toComparableString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return '';
  const str = String(value);
  return (str.length > MAX_COMPARABLE_LENGTH ? str.slice(0, MAX_COMPARABLE_LENGTH) : str).toUpperCase();
}

/**
 * Check if a value is numeric.
 */
export function isNumericValue(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false;
  // Number() throws on symbols and on objects without a primitive conversion.
  if (typeof value === 'symbol') return false;
  try {
    return !isNaN(Number(value));
  } catch {
    return false;
  }
}

/**
 * Get a value from an item by key, returning undefined if not found.
 * Accepts any object row type (including interfaces without an index signature).
 * A plain property read: callers keep their own hasOwnProperty / key guards.
 */
export function getItemValue<T extends object>(
  item: T,
  key: string
): unknown {
  return (item as Record<string, unknown>)[key];
}

/**
 * Read an own property of a row; inherited properties read as undefined (CWE-1321).
 */
export function getOwnValue<T extends object>(item: T, key: string): unknown {
  return Object.prototype.hasOwnProperty.call(item, key) ? getItemValue(item, key) : undefined;
}

/** Maximum length for a row-key string (prototype-pollution / memory guard - CWE-1321) */
export const MAX_ROW_KEY_LENGTH = 512;

/**
 * Read a row's key as a string: an own, primitive (string/number/bigint/boolean),
 * non-null value of at most MAX_ROW_KEY_LENGTH characters. Returns undefined otherwise.
 */
export function readRowKey<T extends object>(item: T, rowKey: string): string | undefined {
  const value = getOwnValue(item, rowKey);
  const type = typeof value;
  if (type !== 'string' && type !== 'number' && type !== 'bigint' && type !== 'boolean') return undefined;
  const key = String(value);
  return key.length <= MAX_ROW_KEY_LENGTH ? key : undefined;
}

/** Row key via readRowKey, falling back to String(index) when the key is unusable. */
export function getSafeRowKey<T extends object>(item: T, rowKey: string, index: number): string {
  return readRowKey(item, rowKey) ?? String(index);
}
