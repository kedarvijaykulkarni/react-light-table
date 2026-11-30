# @kedman1234/react-light-table

[![npm version](https://img.shields.io/npm/v/@kedman1234/react-light-table.svg)](https://www.npmjs.com/package/@kedman1234/react-light-table)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue.svg)](https://www.typescriptlang.org/)

Lightweight, zero-dependency, accessible React & TypeScript table component with sorting, search, pinning, virtualization, and CSV export.

> Using an AI coding assistant? Point it at [`llms.txt`](llms.txt) (also shipped in the npm package as `@kedman1234/react-light-table/llms.txt`). [`llms-full.txt`](llms-full.txt) adds this README and the full type declarations.

## Features

- **Real-time search** - filter rows instantly across all visible columns
- **Column sorting** - click to sort ascending/descending on any column
- **Row selection** - individual and select-all with callback support
- **Pagination** - built-in page navigation with customizable page size
- **Column visibility** - toggle columns on/off via dropdown menu
- **Column pinning** - pin any column to the left or right edge via sticky positioning
- **Row virtualization** - render thousands of rows efficiently (only visible rows in DOM)
- **Controlled props** - take full ownership of search, sort, page, and selection state
- **Custom cell render** - return any JSX per cell with the `render` prop
- **Theming** - full CSS custom properties for easy customization
- **Accessible** - ARIA roles, labels, and keyboard navigation
- **Lightweight** - small bundle, zero runtime dependencies
- **TypeScript** - full type safety with generics support
- **Dual data source** - works with local arrays or remote URLs

## Installation

```bash
npm install @kedman1234/react-light-table
```

**Note:** `react` (>=18.0.0) and `react-dom` (>=18.0.0) are required as peer dependencies.

## What's New in 2.3.0

- **Works in Next.js App Router** without a wrapper: both bundles start with `"use client"`.
- **`interface` row types compile** (`interface User { ... }` no longer hits TS2344).
- **`exports` map** with an ESM build for bundlers, plus a `styles.css` alias for the stylesheet.
- **Safer `url` fetching:** the 30 s timeout covers the whole request, the 10 MB limit is counted in bytes while streaming, and requests are aborted on unmount, `url` change or switching to `data`.
- **Safer CSV export:** negative numbers such as `-125` are kept, and more formula-injection forms are blocked.
- **Pagination fixes:** clearing a search no longer jumps back to a stale page, and `emptyMessage` shows when a search matches nothing.
- **AI-assistant docs:** [`llms.txt`](llms.txt) and JSDoc on the whole public API (shown in IDE hovers).
- **Auditable package:** readable, unminified bundles with sourcemaps that include the original source, and no test files in the tarball.

### Upgrading from 2.2.x

No API was removed, but check these behaviour changes:

| Area | 2.2.x | 2.3.0 |
|---|---|---|
| Deep imports | Any `dist/...` path resolved | The root import, `dist/index`, explicit files such as `dist/table.css`, and `styles.css` resolve; other extensionless or directory imports (for example `dist/Table`) do not |
| CSV cells | Some characters were deleted, so `-125` became `125` | Values are kept; risky cells get a `'` prefix and fields with `" , ; CR LF` are quoted |
| Row keys in `<Table>` | `null` or object keys were stringified (`"null"`) | `null`, object, inherited, over-long (>512 chars) or NUL-prefixed keys fall back to an internal index key. Give every row a real unique `rowKey` |
| Sorting | Mixed number/text columns had no consistent order | Numbers sort before text; `null`/`undefined` always last |
| Controlled `page` | An out-of-range page was clamped silently | The clamped page is also reported once through `onPageChange` |
| `emptyMessage` | Shown only when the data is empty | Also shown when a search matches nothing |
| `url` size limit | 10,000,000 characters, checked after download | 10,000,000 bytes, checked while streaming |

Standalone `useSelection` keeps its 2.x keys. See the [CHANGELOG](CHANGELOG.md) for the full list.

## LLM & Developer Guardrails (Common Pitfalls)

These rules come from the source code. Code that breaks them compiles but misbehaves.

1. **Import the CSS once.** Use `import "@kedman1234/react-light-table/dist/table.css"` (or the alias `@kedman1234/react-light-table/styles.css`). Without it the table is unstyled. There is no `dist/index.css`.
2. **Use named imports.** `import { Table } from "@kedman1234/react-light-table"`. The package has no default export.
3. **`path` is a flat key.** Cells read `row[path]`. Dot paths such as `"user.name"` render empty, are not searched, and cannot be sorted. Flatten your data, or read nested values in `render`. Sortable paths must match `/^\w+$/`.
4. **`url` is strict.** It needs an absolute `http(s)` URL that returns a top-level JSON array, with `Content-Type: application/json`, at most 10,000,000 bytes, completing within 30 s, with a 2xx status. It sends no custom headers. Anything else shows the error state. Otherwise fetch the data yourself and pass `data` + `loading`.
5. **Everything is client-side.** Search, sort and pagination run over the rows the table holds. Controlled props hand the *state* to you. They do not turn on a server-side mode. For server-side paging, pass one page as `data`, omit `pageSize`, and render your own pager.
6. **Controlled vs. uncontrolled.** A dimension is controlled when its value prop (`searchValue`, `sortState`, `page`, `selectedRows`) is not `undefined`. You must update it from the paired callback, or the UI won't change. "Unsorted" is `{ key: "", direction: "none" }`.
7. **Give rows a unique `rowKey`** (default `"id"`) when using selection or pagination. A key must be an own primitive of at most 512 characters that does not start with a NUL character; otherwise the row falls back to an internal index-based key, which never collides with real keys but changes after a sort or filter. `onSelectionChange` only receives selected rows that match the current search.
8. **Keep `columns` stable.** Define them at module scope or wrap them in `useMemo`. A new array on every render resets the column-visibility toggles.
9. **Row types:** both `interface Row { ... }` and `type Row = { ... }` work. `path` and `rowKey` are type-checked against `Row`'s keys.
10. **Next.js App Router:** the bundles ship with `"use client"`, so you can import `<Table>` straight into a Server Component page.
11. **The column-visibility menu needs `isSearchable`.** The menu lives in the search toolbar.

## Quick Start

### With Local Data

```tsx
import { Table, type ColumnDef } from "@kedman1234/react-light-table";
import "@kedman1234/react-light-table/dist/table.css";

type User = {
  id: number;
  name: string;
  email: string;
  age: number;
};

const columns: ColumnDef<User>[] = [
  { key: "name", path: "name", label: "Name", sortable: true },
  { key: "email", path: "email", label: "Email", sortable: true },
  { key: "age", path: "age", label: "Age", sortable: true },
];

const data: User[] = [
  { id: 1, name: "Alice", email: "alice@example.com", age: 30 },
  { id: 2, name: "Bob", email: "bob@example.com", age: 25 },
];

function App() {
  return (
    <Table<User>
      columns={columns}
      data={data}
      rowKey="id"
      isSearchable
      isSelectable
      pageSize={10}
      bordered
      striped
    />
  );
}
```

### With Remote URL

```tsx
<Table<User>
  columns={columns}
  url="https://jsonplaceholder.typicode.com/users"
  rowKey="id"
  isSearchable
  emptyMessage="No users found"
  errorMessage="Failed to load users"
/>
```

The built-in fetch is deliberately constrained. If any of these do not hold it renders the error state instead of data:

- must be an absolute URL; relative paths such as `/api/users` are rejected
- scheme must be `http:` or `https:` (SSRF guard)
- 30-second timeout for the whole request, body included (`AbortController`); the request is also aborted on unmount or `url` change
- response status must be 2xx
- response `Content-Type` must include `application/json`
- response body must be at most 10,000,000 bytes: rejected up front when `Content-Length` is larger, otherwise counted while streaming and aborted at the limit
- parsed JSON must be a top-level array

For authenticated APIs, relative URLs, proxies, or non-array payloads, fetch in your app and pass `data` instead.

## API Reference

### `<Table>` Props

| Prop | Type | Default | Description |
|---|---|---|---|
| `columns` | `ColumnDef<T>[]` | _required_ | Column definitions array |
| `data` | `T[]` | - | Local data array (takes priority over `url`) |
| `url` | `string` | - | Remote data URL (triggers fetch) |
| `rowKey` | `keyof T & string` | `'id'` | Field to use as unique row identifier |
| `className` | `string` | `''` | Additional CSS class(es) for the `<table>` element |
| `isSearchable` | `boolean` | `false` | Show the toolbar with the search input and column-visibility menu |
| `isSelectable` | `boolean` | `false` | Show selection checkboxes |
| `searchableFields` | `string[]` | all visible columns | Which column paths to search |
| `pageSize` | `number` | - | Rows per page (omit to show all). Fractions are floored; `NaN`, infinite or below 1 disables paging |
| `loading` | `boolean` | `false` | External loading state control |
| `emptyMessage` | `string \| ReactNode` | `'No data available'` | Shown when there are no rows, including when a search matches nothing |
| `errorMessage` | `string \| ReactNode` | `'Failed to load data'` | Error state message |
| `stickyHeader` | `boolean` | `false` | Sticky table header |
| `striped` | `boolean` | `false` | Striped row styling |
| `bordered` | `boolean` | `false` | Bordered table styling |
| `virtualized` | `boolean` | `false` | Enable row virtualization (only visible rows rendered) |
| `expandable` | `{ render: (row) => ReactNode; expandedByDefault?: boolean }` | - | Render expandable sub-rows spanning the full table width |
| `exportCsv` | `boolean` | `false` | Show an Export CSV button for the current filtered+sorted dataset |
| `onSelectionChange` | `(rows: T[]) => void` | - | Callback when selection changes |
| `onSort` | `(column, direction) => void` | - | Callback when sort changes |
| `onPageChange` | `(page: number) => void` | - | Callback when page changes |

**Controlled props** - when provided, the component defers state management to the parent:

| Prop | Type | Paired callback | Description |
|---|---|---|---|
| `searchValue` | `string` | `onSearchChange` | Controlled search text |
| `onSearchChange` | `(text: string) => void` | - | Called on every search input change |
| `sortState` | `SortState` | `onSortChange` | Controlled sort state |
| `onSortChange` | `(state: SortState) => void` | - | Called when user clicks a sort button |
| `page` | `number` | `onPageChange` | Controlled current page (1-based). Fractions are floored and out-of-range pages are clamped; a clamped page is reported once through `onPageChange` (not while there are 0 rows) |
| `selectedRows` | `T[]` | `onSelectionChange` | Controlled selected rows |

### Column Definition (`ColumnDef<T>`)

| Property | Type | Required | Description |
|---|---|---|---|
| `key` | `string` | Yes | Unique column identifier |
| `path` | `keyof T & string` | Yes | Top-level row property to display (`row[path]`; no dot paths) |
| `label` | `string` | Yes | Column header text |
| `sortable` | `boolean` | No | Enable sorting for this column |
| `isVisible` | `boolean` | No | Initial visibility (default: `true`) |
| `className` | `string` | No | CSS class(es) for the column's header and body cells |
| `pin` | `'left' \| 'right'` | No | Pin column to the left or right edge |
| `formatter` | `(value, row) => ReactNode` | No | Simple cell transform (string/number output) |
| `render` | `(value, row) => ReactNode` | No | Full JSX cell renderer - takes precedence over `formatter` |

> **Sort order:** numeric values (including numeric strings) compare as numbers, other values as case-insensitive strings, numbers come before text, and `null`/`undefined` always sort last. Plain objects compare as empty strings (a `Date` compares by its timestamp).

> **Sortable columns:** `path` is used as a flat `row[path]` lookup and must match `/^\w+$/` (word characters only, no dots, dashes or spaces), must not start with `__`, and must not be `constructor` or `prototype`. A `path` that fails this check logs a warning and the column simply does not sort — it never throws. For a derived or nested sort value, map your data to a flat key before passing it to the table.

### `SortState` type

```ts
interface SortState {
  key: string;
  direction: 'asc' | 'desc' | 'none';
}
```

## Examples

### Custom Cell Renderer (`render` prop)

Use `render` when you need full JSX control over a cell - badges, links, buttons, icons:

```tsx
const columns = [
  {
    key: "status",
    path: "status",
    label: "Status",
    render: (value, row) => (
      <span style={{ color: value === "active" ? "green" : "red", fontWeight: 600 }}>
        {String(value).toUpperCase()}
      </span>
    ),
  },
];
```

Use `formatter` for simple string transforms (value -> string):

```tsx
{
  key: "salary",
  path: "salary",
  label: "Salary",
  formatter: (value) => `$${Number(value).toLocaleString()}`,
}
```

### Column Pinning

Pin columns to the left or right so they remain visible during horizontal scroll:

```tsx
const columns = [
  { key: "id", path: "id", label: "ID", pin: "left" },
  { key: "name", path: "name", label: "Name", pin: "left" },
  // ... scrollable middle columns ...
  { key: "status", path: "status", label: "Status", pin: "right" },
];

<Table
  columns={columns}
  data={data}
  rowKey="id"
  bordered
/>
```

Use the CSS custom properties to adjust pinned-column appearance:

```css
:root {
  --rlt-pin-cell-bg: #fff;         /* pinned body cell background */
  --rlt-pin-header-bg: #f8f9fa;    /* pinned header cell background */
  --rlt-pin-shadow-left: 2px 0 6px rgba(0, 0, 0, 0.15);
  --rlt-pin-shadow-right: -2px 0 6px rgba(0, 0, 0, 0.15);
}
```

### Row Virtualization

Render large datasets efficiently - only visible rows (+ 10 buffer rows) are in the DOM:

```tsx
<Table
  columns={columns}
  data={largeDataset}   // e.g. 10 000 rows
  rowKey="id"
  virtualized
  stickyHeader
/>
```

Control the visible container height via CSS:

```css
:root {
  --rlt-virtual-height: 600px;   /* default: 400px */
}
```

### Controlled Props

Take full ownership of search, sort, page, and selection. This is useful for URL-synced state or for persisting state. The table still filters, sorts and paginates the `data` you pass, client-side:

```tsx
import { useState } from "react";
import { Table } from "@kedman1234/react-light-table";
import type { SortState } from "@kedman1234/react-light-table";

function MyTable() {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortState>({ key: "", direction: "none" });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<User[]>([]);

  return (
    <Table<User>
      columns={columns}
      data={data}
      rowKey="id"
      isSelectable
      pageSize={20}
      searchValue={search}
      onSearchChange={setSearch}
      sortState={sort}
      onSortChange={setSort}
      page={page}
      onPageChange={setPage}
      selectedRows={selected}
      onSelectionChange={setSelected}
    />
  );
}
```

Each controlled dimension is independent - you can control just `searchValue` and leave the rest uncontrolled.

### Complete Example (sort, search, pagination, pinning, `render`, controlled state)

```tsx
import { useMemo, useState } from "react";
import { Table, type ColumnDef, type SortState } from "@kedman1234/react-light-table";
import "@kedman1234/react-light-table/dist/table.css";

type Employee = {
  id: number;
  name: string;
  department: string;
  salary: number;
  status: "active" | "inactive";
};

const columns: ColumnDef<Employee>[] = [
  { key: "id", path: "id", label: "ID", sortable: true, pin: "left" },
  { key: "name", path: "name", label: "Name", sortable: true, pin: "left" },
  { key: "department", path: "department", label: "Department", sortable: true },
  {
    key: "salary",
    path: "salary",
    label: "Salary",
    sortable: true, // sorts on the raw number, not the formatted text
    formatter: (value) => `$${Number(value).toLocaleString()}`,
  },
  {
    key: "status",
    path: "status",
    label: "Status",
    pin: "right",
    render: (value) => (
      <span style={{ color: value === "active" ? "green" : "gray", fontWeight: 600 }}>
        {String(value)}
      </span>
    ),
  },
];

export function EmployeeTable({ employees }: { employees: Employee[] }) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortState>({ key: "name", direction: "asc" });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Employee[]>([]);

  // Go back to page 1 when the query changes
  const handleSearch = (text: string) => {
    setSearch(text);
    setPage(1);
  };

  // Note: onSelectionChange only receives selected rows that match the current search.
  const payroll = useMemo(() => selected.reduce((sum, e) => sum + e.salary, 0), [selected]);

  return (
    <>
      <p>
        {selected.length} selected, payroll ${payroll.toLocaleString()}
      </p>
      <Table<Employee>
        columns={columns}
        data={employees}
        rowKey="id"
        isSearchable
        isSelectable
        pageSize={20}
        bordered
        striped
        stickyHeader
        searchValue={search}
        onSearchChange={handleSearch}
        sortState={sort}
        onSortChange={setSort}
        page={page}
        onPageChange={setPage}
        selectedRows={selected}
        onSelectionChange={setSelected}
        emptyMessage="No employees"
      />
    </>
  );
}
```

### Row Expansion

```tsx
<Table<User>
  columns={columns}
  data={data}
  rowKey="id"
  expandable={{
    render: (row) => <div>{row.email}</div>,
    expandedByDefault: false,
  }}
/>
```

### CSV Export

```tsx
<Table<User>
  columns={columns}
  data={data}
  isSearchable
  exportCsv
/>
```

The CSV export uses the current filtered and sorted dataset, not the raw input array. To prevent spreadsheet formula injection (OWASP), cells that start with a tab or a CR, or with `=`, `+`, `-`, `@` (or their fullwidth forms `＝＋－＠`) after optional whitespace, are prefixed with `'`. Plain numbers such as `-125` are exported unchanged. Fields containing `"`, `,`, `;` or a line break are quoted. The file is comma-delimited; spreadsheets that import it with a different delimiter (such as `;` in some locales) are not covered by this guard.

### Column Resizing And Keyboard Navigation

Column resize handles are available on every visible column header. The grid follows the [ARIA APG grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/): `Tab` enters the grid at a single cell (roving tabindex), then arrow keys move focus between neighboring cells. The roving cell resets to the first header whenever the grid changes shape (sort, search, page, column visibility). The column visibility menu traps `Tab` focus while open and closes with `Escape`.
### Selection Callback

```tsx
<Table
  columns={columns}
  data={data}
  isSelectable
  onSelectionChange={(selected) => {
    console.log("Selected rows:", selected);
  }}
/>
```

### Pagination

```tsx
<Table
  columns={columns}
  data={data}
  pageSize={25}
  onPageChange={(page) => {
    console.log("Current page:", page);
  }}
/>
```

When a search or new data leaves the current page out of range, the table moves to the last valid page. A controlled `page` gets that page through `onPageChange` once, not while the table has 0 rows, so a page restored from the URL survives a fetch that starts empty. A fractional `pageSize` is rounded down; `NaN`, `Infinity` or a value below 1 turns paging off.

## Theming with CSS Variables

Customize the entire look using CSS custom properties:

```css
:root {
  --rlt-font-family: "Inter", sans-serif;
  --rlt-header-bg: #1a1a2e;
  --rlt-header-color: #eee;
  --rlt-row-hover-bg: #f0f4ff;
  --rlt-row-selected-bg: #d4edff;
  --rlt-border-color: #e0e0e0;
  --rlt-sort-icon-color: #999;
  --rlt-sort-active-color: #1a73e8;
  --rlt-search-border-color: #ccc;
  --rlt-search-focus-border: #1a73e8;
  --rlt-pagination-active-bg: #1a73e8;
  --rlt-pagination-active-color: #fff;
  --rlt-cell-padding: 10px 14px;
}
```

### Available CSS Variables

| Variable | Default | Description |
|---|---|---|
| `--rlt-font-family` | `inherit` | Font family |
| `--rlt-font-size` | `14px` | Base font size |
| `--rlt-header-bg` | `#f8f9fa` | Header background |
| `--rlt-header-color` | `#333` | Header text color |
| `--rlt-header-font-weight` | `600` | Header font weight |
| `--rlt-row-hover-bg` | `#f5f5f5` | Row hover background |
| `--rlt-row-selected-bg` | `#e3f2fd` | Selected row background |
| `--rlt-row-striped-bg` | `#fafafa` | Striped row background |
| `--rlt-border-color` | `#dee2e6` | Border color |
| `--rlt-sort-icon-color` | `#666` | Sort icon color |
| `--rlt-sort-active-color` | `#333` | Active sort icon color |
| `--rlt-search-border-color` | `#ccc` | Search input border |
| `--rlt-search-focus-border` | `#4a90d9` | Search input focus border |
| `--rlt-search-bg` | `#fff` | Search input background |
| `--rlt-control-bg` | `#fff` | Background for control chrome (column menu, pagination / export / expand buttons) — override for dark themes |
| `--rlt-checkbox-size` | `24px` | Row-select checkbox size (WCAG 2.5.8 minimum is 24px) |
| `--rlt-cell-padding` | `12px 15px` | Cell padding |
| `--rlt-pagination-padding` | `12px 16px` | Pagination bar padding (horizontal inset aligns it with cell padding) |
| `--rlt-pagination-active-bg` | `#4a90d9` | Active page button bg |
| `--rlt-pagination-active-color` | `#fff` | Active page button color |
| `--rlt-virtual-height` | `400px` | Virtualized scroll container height |
| `--rlt-pin-cell-bg` | `inherit` | Pinned body cell background |
| `--rlt-pin-header-bg` | `#f8f9fa` | Pinned header cell background |
| `--rlt-pin-shadow-left` | `2px 0 5px rgba(0,0,0,0.12)` | Pinned left column shadow |
| `--rlt-pin-shadow-right` | `-2px 0 5px rgba(0,0,0,0.12)` | Pinned right column shadow |

> **Dark mode:** override `--rlt-control-bg` (and the other background tokens) under your dark selector — the control chrome reads that token rather than a hardcoded `#fff`.
>
> **Hover affordances:** if you render your own row-action controls inside cells, give their hover state a tint distinct from `--rlt-row-hover-bg` (and don't derive both from the same base color) so an action's hover stays visible over an already-hovered row.

## Exported Hooks

The library also exports the internal hooks for advanced use cases:

- `useSort<T>(data, onSort?, sortState?, onSortChange?)` - Sort state management; also returns `sortSkipped` (true when a dataset larger than 100,000 rows is left unsorted)
- `useSearch<T>(data, searchableFields?, searchValue?, onSearchChange?)` - Search/filter logic; also returns `searchTruncated` (true when a query over 200 chars is ignored). `<Table>` renders a visible notice for both cases.
- `useSelection<T>(data, rowKey, onSelectionChange?, selectedRows?)` - Selection management. A row without a usable key is addressed as `String(index)` (as in 2.2.x); `<Table>` uses its own collision-free keys
- `usePagination<T>(data, pageSize?, onPageChange?, page?)` - Pagination logic

Each hook supports the same controlled/uncontrolled pattern as the `<Table>` component.

## Browser Support

- Chrome (last 2 versions)
- Firefox (last 2 versions)
- Safari (last 2 versions)
- Edge (last 2 versions)

## Contributing

1. Fork the repository
2. Create your feature branch: `git checkout -b feature/my-feature`
3. Install dependencies: `npm install`
4. Run the demo: `npm run dev`
5. Check your change: `npm run lint && npm test && npm run build && npm run check:dist && npm run check:consumer`
6. If you changed public behaviour, update the README, `llms.txt` and the JSDoc, then run `npm run docs:llms`. Add the change under `## Unreleased` in `CHANGELOG.md` (don't bump the version)
7. Commit your changes: `git commit -m 'Add my feature'`
8. Push to the branch: `git push origin feature/my-feature`
9. Open a Pull Request

Contributor details (architecture, security invariants that must stay, the per-issue workflow) are in [`CLAUDE.md`](CLAUDE.md) and [`AGENTS.md`](AGENTS.md).

## License

[MIT](LICENSE) (c) Kedar Vijay Kulkarni
