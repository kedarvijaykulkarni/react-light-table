# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

`@kedman1234/react-light-table` is a zero-dependency React table component library (TypeScript-first) published to npm. It supports search, sorting, pagination, row selection, column visibility toggling, remote data fetching, row virtualization, column pinning, controlled props, custom cell rendering, row expansion, column resizing, CSV export, and keyboard grid navigation. The library has strong security hardening built in (SSRF, ReDoS, prototype pollution, CSS injection protections).

Published package name: `@kedman1234/react-light-table` (scoped). The unscoped `react-light-table` on npm belongs to a different author; never reference it.

Current package metadata:
- `package.json` name: `@kedman1234/react-light-table`
- Current version: `2.3.0`
- Peer dependencies: `react >=18.0.0`, `react-dom >=18.0.0`
- Local dev/test stack currently uses React 19, TypeScript 6, Rollup 4, Vite 6, and Vitest 4.

## Consumer Usage Rules vs. Contributor Rules

This file is for **contributors** changing the library. Rules for **consumers** (and LLMs generating usage code) live in `llms.txt` and the README's "LLM & Developer Guardrails" section. When you change public behavior (props, defaults, limits, the `url` fetch rules, CSS path, exports), update `llms.txt`, the README guardrails and the JSDoc in `Table.types.ts`/hooks in the same PR, then run `npm run build && npm run docs:llms`.

`guide/` holds internal publishing notes and agent prompts. It is stale (wrong package names, `dist/index.css`) and is deliberately **not** included in `llms-full.txt`.

## Work Tracking (read before starting any issue)

Active work is tracked in **`TODOS.md`**: the active epic (currently #11), "▶ Next up", and every sub-issue's status (`todo` / `in-progress` / `pr-open` / `done` / `blocked`) with its branch and PR. `AGENTS.md` has the same workflow for Codex.

Per-issue workflow, one issue per PR:
1. **Sync.** `git checkout master && git pull`. For each `pr-open` row, check `gh pr view <PR> --json state`. Mark merged ones `done` and add them to "Unreleased changes".
2. **Pick** the first `todo` row (it matches "▶ Next up"). Read it with `gh issue view <N>`.
3. **Branch** `<type>/<issue#>-<slug>` (e.g. `fix/12-public-types`). Set the row to `in-progress` with the branch and date.
4. **Implement** each issue checkbox test-first: write a failing test, then the fix. Preserve the Security Constraints below.
5. **Verify** with `npm run lint && npm run test && npm run build && npm run check:dist && npm run check:consumer`. Update the test count in this file if it changed.
6. **Update `TODOS.md` in the same PR:** set the row to `pr-open` with the PR number, move "▶ Next up" to the next `todo` row, and add a Log line.
7. **Open the PR** from `.github/PULL_REQUEST_TEMPLATE.md` with `Closes #N`, the issue's labels, and assignee `kedarvijaykulkarni`. Don't merge it yourself.

Use the installed skills at the matching step:
- **`karpathy-guidelines`** for every coding task: think first, keep it simple, make surgical changes, verify against goals.
- **gstack:**
  - `investigate` for a bug whose root cause isn't clear
  - `verify` before claiming green
  - `review` to self-review the diff before opening the PR
  - `cso` for `security`-labelled issues (#14, #15, #16, #24)
  - `qa` / `design-review` for UI-visible changes, against `npm run dev`
  - `ship` to open the PR, **without bumping the version**; add the change under `## Unreleased` in CHANGELOG.md instead, since versions are bumped only in a release PR
- **Codex review:** when the user asks for a review, delegate it to the `codex-reviewer` agent.

## Commands

```bash
npm run dev           # Run the demo app (Vite dev server at demo/)
npm run build         # Bundle with Rollup -> dist/ (CJS + ESM + .d.ts)
npm run test          # Run tests once (Vitest)
npm run test:watch    # Run tests in watch mode
npm run test:coverage # Generate coverage report (v8)
npm run lint          # Type-check the library, type-level tests and demo/ (tsc --noEmit)
npm run clean         # Remove dist/
npm run docs:llms     # Regenerate llms-full.txt + demo/public copies (needs a prior build)
npm run check:dist    # After build: 'use client' first, bundles unminified, sourcemaps carry source, no test artifacts
npm run check:consumer # npm pack + strict consumer tsc (bundler, NodeNext, no-CSS-decl)
npm run build:demo    # Vite demo -> demo/dist (what Vercel deploys)
```

Pre-publish: `npm run lint && npm run test && npm run build && npm run check:dist && npm run check:consumer && npm run docs:llms` runs automatically via `prepublishOnly`. Stress tests can exceed the default 5 s timeout on a loaded machine; use `npx vitest run --testTimeout=30000` locally.

## Architecture

### Source (`src/`)

- **`Table/Table.tsx`** - Core component. All UI rendering: header, body, toolbar, pagination controls, column visibility menu, loading/error states, virtual scroll wrapper, pinned-column offset calculation.
- **`Table/Table.types.ts`** - All TypeScript types (`ColumnDef<T>`, `TableProps<T>`, `SortState`, `InternalColumn<T>`). Start here when understanding the API.
- **`hooks/`** - Four standalone hooks, each independently exported and tested:
  - `useSort` - sort state, controlled via `sortState` + `onSortChange`
  - `useSearch` - filter logic, controlled via `searchValue` + `onSearchChange`
  - `useSelection` - row selection, controlled via `selectedRows` + `onSelectionChange`
  - `usePagination` - page state, controlled via `page` + `onPageChange`
- **`utils/helpers.ts`** - Shared utilities (safe className validation, string comparison, numeric guards).
- **`Table/table.css`** - Stylesheet using CSS custom properties. Extracted (not minified) by Rollup at build time.
- **`globals.d.ts`** - Ambient `declare module '*.css'` declaration required by TypeScript 6 `bundler` moduleResolution.
- **`index.ts`** - Public package entrypoint. Exports `Table`, `TableProps`, `ColumnDef`, `SortState`, and the four standalone hooks.
- **`Table/index.ts`** - Component sub-entrypoint used by the demo; exports `Table`, `TableProps`, and `ColumnDef`.

### Demo (`demo/`)

The Vite demo is a real consumer-style playground, not just a smoke test. It has tabs for:
- Local array data with search, sort, pagination, and row selection
- Remote URL loading from `jsonplaceholder.typicode.com/users`
- `render` and `formatter` cell examples
- Left/right pinned columns
- A 5,000-row virtualized table
- Fully controlled search, sort, page, and selected row state

`demo/main.tsx` renders the demo in `React.StrictMode`. `demo/index.html` is the Vite HTML entrypoint.

### Project Config And Docs

- **`README.md`** documents the full public API, examples for the Priority 1 features, CSS variables, exported hooks, and browser support.
- **`guide/NPM_PUBLISH.md`** is the manual npm publishing checklist (current: `2.3.0`), including `npm pack --dry-run`, `npm login`, `npm whoami`, tagging, and `npm publish --access public`.
- **`vercel.json`** deploy config runs `npm run build:demo` and serves `demo/dist` (the Vite demo, including `llms.txt`).
- **`llms.txt`** is hand-written; **`llms-full.txt`** and the `demo/public/` copies are generated by `npm run docs:llms`.
- **`consumer-fixture/`** is the strict consumer project used by `npm run check:consumer`.
- **`vitest.config.ts`** uses jsdom, global test APIs, `src/setupTests.ts`, CSS support, and v8 coverage.
- **`rollup.config.mjs`** builds readable (unminified) CJS and ESM bundles with sourcemaps that embed the original source (`inlineSources`), extracts `table.css`, externalizes React/ReactDOM/JSX runtime, and uses peer-dependency externalization.

### Key Props Added (branch: feature/row-virtualization)

- **`virtualized?: boolean`** - enables DOM windowing (only visible rows + 10 buffer rows rendered). Container height via `--rlt-virtual-height` CSS variable (default 400px).
- **`render?: (value, row) => ReactNode`** on `ColumnDef<T>` - full JSX cell renderer; takes precedence over `formatter` when both are present.
- **`pin?: 'left' | 'right'`** on `ColumnDef<T>` - sticky-positions a column. Offsets computed by `useLayoutEffect` measuring rendered `<th>` widths. CSS classes: `rlt-th--pin-left/right`, `rlt-td--pin-left/right`.
- **Controlled props** - each hook accepts a controlled value + change callback. Component falls back to internal state when the controlled prop is `undefined`.

### Build Output (`dist/`)

Rollup produces:
- `dist/index.js` - CommonJS bundle
- `dist/index.esm.js` - ES Module bundle
- `dist/table.css` - Extracted CSS (must be imported separately by consumers)
- `dist/index.d.ts` - TypeScript declarations (CSS imports stripped, so consumers don't hit TS2882)

Both bundles start with `'use client'` (Rollup `output.banner`). Bundles are not minified, and `npm run build` cleans `dist/` first, so stale files never ship. `check:dist` asserts the directive, readable bundles, sourcemaps with `sourcesContent`, and no `dist/setupTests.d.ts`. Keep it that way for supply-chain scanners such as Socket (minified code is flagged). `package.json` `exports` maps `.` to `types`, `module` (ESM) and `default` (CJS).

React and ReactDOM are externalized (peer dependencies).

### Testing

Tests live in `src/Table/Table.test.tsx`. Uses Vitest 4.x + jsdom + `@testing-library/react`. Global test APIs are enabled (no explicit imports needed). Setup file: `src/setupTests.ts` (adds `@testing-library/jest-dom` matchers). Coverage via `@vitest/coverage-v8` (separate package required by vitest 4.x).

Current major test suites cover rendering, sorting, searching, selection, column visibility, pagination, accessibility, edge cases, `ColumnDef.render`, column pinning, controlled search/sort/page/selection, Priority 2 expansion/resizing/export/keyboard a11y, security hardening, stress/performance checks, and robustness.

To run a single test by name:
```bash
npx vitest run --reporter=verbose -t "test name substring"
```

Current test count: **206 tests**, all passing. Type-level tests live in `src/types.test-d.tsx` (checked by `npm run lint`).

### Security Constraints to Preserve

Several security invariants are intentionally enforced in the source - do not remove them:
- **URL validation** in remote data fetch: only `http`/`https` allowed (SSRF protection)
- **Search length cap** (200 chars) and cell value cap (10,000 UTF-16 code units) in `useSearch` (ReDoS/memory protection)
- **Sort key sanitization** and `hasOwnProperty` checks in `useSort` (prototype pollution protection)
- **className validation** regex in `helpers.ts` (CSS injection protection)
- **30-second AbortController timeout** on fetch requests
- **Max dataset size guard** (100K rows for sort, 10,000,000 bytes for the fetch response)
- **Row-key guard** in `utils/helpers.ts` (`readRowKey`/`getSafeRowKey`: own primitive, max 512 chars, no leading NUL; Table's index fallback uses the disjoint `fallbackRowKey` namespace; standalone `useSelection` keeps the 2.x `String(index)` fallback via `getLegacyRowKey`), shared by `Table` and `useSelection` (prototype pollution protection)
- **Sort-key check in `sortedData`** too, so a controlled `sortState` cannot bypass it; sorting reads own properties only (`getOwnValue`)
- **10,000,000-byte fetch cap** enforced from `Content-Length` and while streaming; the 30 s timeout covers the body, and cleanup aborts the request

### TypeScript Configuration

- `"moduleResolution": "bundler"` - required for TypeScript 6 (replaces deprecated `"node"`)
- `src/globals.d.ts` declares `module '*.css'` to satisfy bundler resolution for CSS side-effect imports
- `"allowSyntheticDefaultImports": true` - needed for React JSX transform interop

### CSS Z-Index Layering (Pinned Columns)

| Layer | z-index | Element |
|---|---|---|
| Pinned body cells | 2 | `.rlt-td--pin-left/right` |
| Pinned header cells | 3 | `.rlt-th--pin-left/right` |
| Regular sticky header | 10 | `.rlt-table--sticky thead th` |
| Pinned sticky header | 11 | `.rlt-table--sticky .rlt-th--pin-left/right` |
