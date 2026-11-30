# TODOS — work tracker

This file is the single source of truth for in-flight work, read by Claude Code and Codex.
Update it **in the same PR** as each issue (see "Per-issue workflow" in `CLAUDE.md` / `AGENTS.md`).

Status legend: `todo` · `in-progress` · `pr-open` · `done` · `blocked`

## Active epic

**#11 — epic: v2.3 hardening — Codex deep-review findings + roadmap completion**
https://github.com/kedarvijaykulkarni/react-light-table/issues/11

## ▶ Next up

**#17 — fix(selection): row selection identity breaks across pagination, filtering and sorting** (P1)

After #17 the next is #18. #17 pairs with the deferred #12 item [40] (`getRowId`). Always take the first `todo` row in the table below.

## Issues (priority order)

| Order | Issue | Title | Pri | Status | Branch | PR | Updated |
|---|---|---|---|---|---|---|---|
| 1 | #12 | Types and packaging (TS2344, TS2882, exports map) | P1 | pr-open | fix/12-public-types | #31 | 2026-11-29 |
| 2 | #13 | `'use client'` boundary (roadmap #10) | P1 | pr-open | docs/llm-discovery | #31 | 2026-11-29 |
| 3 | #14 | Fetch timeout / abort / 10MB cap | P1 | pr-open | fix/14-fetch-invariants | #31 | 2026-11-29 |
| 4 | #15 | Sort-key / selection-key / className invariants | P1 | pr-open | fix/15-21-invariants-pagination | #31 | 2026-11-29 |
| 5 | #16 | CSV sanitizer corrupts negatives / injection | P1 | pr-open | docs/llm-discovery | #31 | 2026-11-29 |
| 6 | #17 | Selection identity across page / filter / sort | P1 | todo | | | |
| 7 | #18 | StrictMode double callbacks, controlled transitions | P1 | todo | | | |
| 8 | #19 | Sticky header + pinned columns CSS | P1 | todo | | | |
| 9 | #24 | CI: PR gate, pinned actions, deploy, publish | P1 | todo | | | |
| 10 | #20 | Virtualization correctness | P2 | todo | | | |
| 11 | #21 | Pagination normalization, empty state, comparator | P2 | pr-open | fix/15-21-invariants-pagination | #31 | 2026-11-29 |
| 12 | #22 | a11y grid focus model (roadmap #8) | P2 | todo | | | |
| 13 | #23 | Column visibility + resize (roadmap #6) | P2 | todo | | | |
| 14 | #25 | Strengthen tests, ≥90% coverage | P2 | todo | | | |
| 15 | #26 | Repo hygiene + docs drift | P3 | pr-open | docs/llm-discovery | #31 | 2026-11-29 |
| 16 | #27 | `theme` prop (roadmap #12) | P3 | todo | | | |
| 17 | #28 | Storybook (roadmap #9) | P3 | todo | | | |
| 18 | #29 | Quick wins: TSDoc, data-testid, skeleton | P3 | todo | | | |

## Unreleased changes (shipped to master, not yet published)

_None yet. Each merged issue adds one line here. Cleared when a version is published._

## Log

- 2026-11-30 - Codex per-issue deep reviews of #14, #15, #21 (run one at a time: low RAM), then four re-review rounds to MERGE-READY. Fixed a #15 P1 (keyless row key colliding with a real "0" id), plus abort-listener build-up, error-body deadline, duplicate expansion ids, the pagination clamp guard, mixed-type sort order, and a standalone `useSelection` semver break. 206 tests. README gained "What's New in 2.3.0" and "Upgrading from 2.2.x"; contributor guides refreshed.
- 2026-11-29 - #14, #15, #21 added to release PR #31 (parallel agents; scoped gstack cso on #14 and #15: no supported findings).
- 2026-11-29 - #12, #13, #16, #26 folded into the v2.3.0 release PR #31 (gstack cso found a ';' CSV bypass, fixed). #12 item [40] (rowKey object values / getRowId) deferred.
- 2026-11-29 - v2.2.2 published. v2.3.0 release PR (docs/llm-discovery): llms.txt / llms-full.txt, public-API JSDoc, README guardrails, `exports` map (overlaps part of #12: exports only, not TS2344/TS2882). Untracked `.env` and `dist/index.js`.
- 2026-11-07 — Epic #11 and sub-issues #12–#29 filed from the Codex deep review (58 findings) and the roadmap audit. Tracker created.
