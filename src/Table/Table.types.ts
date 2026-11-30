import type React from 'react';

/**
 * Definition of one table column.
 *
 * @remarks
 * `path` is read as a **flat, top-level** property: the cell value is `row[path]`.
 * Dot paths such as `"user.name"` are not resolved (the cell renders empty, search
 * ignores it and sorting is refused). Flatten nested data before passing it in, or
 * read nested values inside `render`.
 *
 * Sorting, search and CSV export always use the raw `row[path]` value, never the
 * output of `render` / `formatter`.
 *
 * @example
 * ```tsx
 * const columns: ColumnDef<User>[] = [
 *   { key: 'name', path: 'name', label: 'Name', sortable: true, pin: 'left' },
 *   { key: 'role', path: 'role', label: 'Role', render: (v) => <b>{String(v)}</b> },
 * ];
 * ```
 */
export interface ColumnDef<T = Record<string, unknown>> {
  /** Unique, stable identifier for the column (used for React keys and pin offsets). */
  key: string;
  /**
   * Top-level property of the row object to display (`row[path]`).
   *
   * @remarks
   * For a `sortable` column it must match `/^\w+$/` and must not be a
   * prototype-access name: it must not start with `__` or be `constructor` / `prototype`. A path that
   * fails the check logs a console warning and the column does not sort; it never throws.
   */
  path: keyof T & string;
  /** Header text. Also used as the CSV header and the column-visibility menu label. */
  label: string;
  /**
   * CSS class(es) applied to the column's header and body cells.
   *
   * @remarks
   * The first class also produces a derived `rlt-th-<class>` / `rlt-td-<class>` class.
   * A value containing characters outside `[\w\s-]` is ignored entirely (CSS-injection guard).
   */
  className?: string;
  /**
   * Show a sort button in the header for this column.
   * @default false
   */
  sortable?: boolean;
  /**
   * Initial visibility. Users can toggle it from the column-visibility menu.
   * @default true
   */
  isVisible?: boolean;
  /** Pin the column to the left or right edge with sticky positioning. */
  pin?: 'left' | 'right';
  /**
   * Transform the raw value for display. Ignored when `render` is also set.
   * @example formatter: (value) => `$${Number(value).toLocaleString()}`
   */
  formatter?: (value: unknown, row: T) => React.ReactNode;
  /**
   * Full JSX cell renderer. Takes precedence over `formatter` when both are present.
   * @example render: (value, row) => <a href={`/users/${row.id}`}>{String(value)}</a>
   */
  render?: (value: unknown, row: T) => React.ReactNode;
}

/**
 * Props for `<Table>`.
 *
 * @remarks
 * **All processing is client-side.** Search, sort and pagination always run over
 * the full row array the table holds (`data`, or the array fetched from `url`).
 * Controlled props let the parent own the *state*; they do not switch the table
 * into a server-side mode. For server-side paging, pass only the current page's
 * rows as `data`, omit `pageSize`, and render your own pager.
 *
 * Controlled vs. uncontrolled: each of search (`searchValue`), sort (`sortState`),
 * page (`page`) and selection (`selectedRows`) is controlled when its value prop is
 * not `undefined`. A controlled dimension only changes when the parent updates the
 * value from the paired callback.
 */
export interface TableProps<T = Record<string, unknown>> {
  /**
   * Column definitions.
   *
   * @remarks
   * Define them at module scope or memoize them. A new array reference resets
   * column state, including the user's visibility toggles.
   */
  columns: ColumnDef<T>[];
  /**
   * Local row array. When provided (even an empty array), `url` is not fetched.
   *
   * @remarks
   * Switching from `url` to `data` aborts any in-flight request and clears a stale
   * fetch error or loading state, so the data shows.
   *
   * @remarks
   * Rows must be flat objects. Pass a stable reference (state or `useMemo`):
   * a new array on every render re-runs search and sort.
   */
  data?: T[];
  /**
   * Remote JSON endpoint, fetched when `data` is undefined and again whenever `url` changes.
   *
   * @remarks
   * Deliberately constrained; when any rule fails the error state is shown:
   * - must be an absolute URL (`https://...`); relative paths like `/api/users` are rejected
   * - scheme must be `http:` or `https:`
   * - plain `GET` with no custom headers or options (browser defaults apply, e.g. same-origin cookies)
   * - response status must be 2xx
   * - 30-second timeout for the whole request, body included; aborted on unmount or `url` change
   * - `Content-Type` must include `application/json`
   * - body must be at most 10,000,000 bytes (rejected from `Content-Length`, else enforced while streaming)
   * - parsed JSON must be a top-level array (not `{ data: [...] }`); elements are not validated
   *
   * For auth headers, envelopes, relative URLs or server-side paging,
   * fetch in your app and pass `data` (plus `loading` while in flight).
   */
  url?: string;
  /**
   * Row property used as the unique row identity (selection, React keys).
   * The key must be an own string, number, bigint or boolean of at most 512 characters
   * that does not start with NUL. Rows without a usable key fall back to an internal key
   * built from their index in the filtered and sorted rows (page offset included). It never
   * equals a real key, but it is not a stable identity (it changes with sort and filter).
   * Always provide a real unique key when using selection.
   * @default 'id'
   */
  rowKey?: keyof T & string;
  /**
   * Extra CSS class(es) added to the `<table>` element.
   * @default ''
   */
  className?: string;
  /**
   * Show the toolbar with the search input. The column-visibility menu is part
   * of this toolbar, so it only appears when `isSearchable` is true.
   * @default false
   */
  isSearchable?: boolean;
  /**
   * Show row-selection checkboxes (per row and select-all).
   * @default false
   */
  isSelectable?: boolean;
  /**
   * Row properties to search. Only string and number values match
   * (case-insensitive substring).
   * @default the `path` of every visible column
   *
   * @remarks
   * Typed `string[]` for 2.x compatibility; unknown names simply never match.
   */
  searchableFields?: string[];
  /**
   * Rows per page. Omit (or pass `0`) to show all rows without pagination.
   * Fractions are floored; `NaN`, infinite or a value below 1 also disables paging.
   */
  pageSize?: number;
  /**
   * Called with the selected row objects whenever the selection changes. Pairs with `selectedRows`.
   *
   * @remarks
   * The payload only contains selected rows that match the current search. A selection
   * hidden by an active search is dropped from the payload (and, when controlled, from
   * your state) on the next selection change.
   */
  onSelectionChange?: (selectedRows: T[]) => void;
  /** Called with the column path and new direction when the user sorts. See also `onSortChange`. */
  onSort?: (column: string, direction: 'asc' | 'desc') => void;
  /** Called with the new 1-based page number. Pairs with `page`. */
  onPageChange?: (page: number) => void;
  /**
   * Force the loading state (e.g. while your own fetch is in flight).
   * @default false
   */
  loading?: boolean;
  /**
   * Content shown when there are no rows to display: the source data is empty or the
   * current search matches nothing.
   * @default 'No data available'
   */
  emptyMessage?: string | React.ReactNode;
  /**
   * Content shown when the `url` fetch fails.
   * @default 'Failed to load data'
   */
  errorMessage?: string | React.ReactNode;
  /**
   * Keep the header visible while the table scrolls.
   * @default false
   */
  stickyHeader?: boolean;
  /**
   * Alternate row background colors.
   * @default false
   */
  striped?: boolean;
  /**
   * Draw cell borders.
   * @default false
   */
  bordered?: boolean;
  /**
   * Render only the visible rows plus a 10-row buffer inside a scroll container.
   *
   * @remarks
   * The container height comes from the `--rlt-virtual-height` CSS variable (default `400px`).
   * @default false
   */
  virtualized?: boolean;
  /**
   * Make rows expandable; `render` returns the content of a full-width sub-row.
   * @example expandable={{ render: (row) => <Details user={row} />, expandedByDefault: false }}
   */
  expandable?: {
    render: (row: T) => React.ReactNode;
    expandedByDefault?: boolean;
  };
  /**
   * Show an "Export CSV" button that downloads the current filtered and sorted
   * rows (all pages, visible columns).
   *
   * @remarks
   * Exports `row[path]`, not `render`/`formatter` output. Values are sanitized against
   * spreadsheet formula injection (OWASP): cells starting with a tab or CR, or with `=`, `+`,
   * `-`, `@` (or fullwidth forms) after optional whitespace, get a `'` prefix; newlines become
   * spaces. Plain numbers such as `-5` are exported unchanged. Only the comma delimiter is covered.
   * @default false
   */
  exportCsv?: boolean;

  // Controlled search
  /** Controlled search text. When not `undefined`, search is controlled; update it from `onSearchChange`. */
  searchValue?: string;
  /** Called with the new text on every search input change (controlled and uncontrolled). */
  onSearchChange?: (text: string) => void;

  // Controlled sort
  /**
   * Controlled sort state. When not `undefined`, sort is controlled; update it from `onSortChange`.
   * Use `{ key: '', direction: 'none' }` for "unsorted".
   */
  sortState?: SortState;
  /** Called with the new {@link SortState} whenever the user clicks a sort button. */
  onSortChange?: (state: SortState) => void;

  // Controlled page
  /**
   * Controlled current page (1-based). When not `undefined`, paging is controlled; update it from `onPageChange`.
   * Values outside `1..totalPages` are clamped, where `totalPages` is computed from the rows the table holds,
   * and the clamped page is reported once through `onPageChange` (skipped while there are 0 rows, so a
   * page restored from the URL survives an initially empty fetch). Fractions are floored; `NaN` becomes 1.
   */
  page?: number;
  // onPageChange already exists and doubles as the controlled change handler.

  // Controlled selection
  /**
   * Controlled selected rows, matched to table rows by `rowKey`. When not `undefined`,
   * selection is controlled; update it from `onSelectionChange`.
   */
  selectedRows?: T[];
  // onSelectionChange already exists and doubles as the controlled change handler.
}

/**
 * Sort state used by `sortState` / `onSortChange` and `useSort`.
 *
 * @example
 * ```ts
 * const unsorted: SortState = { key: '', direction: 'none' };
 * const byName: SortState = { key: 'name', direction: 'asc' };
 * ```
 */
export interface SortState {
  /** Column `path` being sorted, or `''` when unsorted. */
  key: string;
  /** Sort direction. `'none'` means unsorted. */
  direction: 'asc' | 'desc' | 'none';
}

export interface InternalColumn<T = Record<string, unknown>> extends ColumnDef<T> {
  isVisible: boolean;
}
