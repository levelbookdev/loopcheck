# 127 — Bug fixes from the second UI audit

Status: DONE (2026-12-06 — four capture forms, `rotation.html`, `calibrations.html`, `notice_batch.html` and `check.html` date handling, `docs/index.html`, browser check 7)
Milestone: M2 Shutdown Runbooks + Punch List (v0.10.0), maintainer-requested interstitial
Depends on: 125, 126

## Context

A second, independent UI audit of the built pages (2026-12-06) found four
real bugs that the task 125 pass did not cover. Each was confirmed in the
source before fixing.

## Scope

Touch: `pb_public/check.html`, `calibration.html`, `rotation_check.html`,
`notice_batch.html` (dates only), `rotation.html`, `calibrations.html`,
`docs/index.html`, `scripts/browser/field_path.mjs`, `CHANGELOG.md`. Found
by the independent check of this task: the notice-batch date display and the
check form's `calOverdue` (same UTC root cause).

Leave alone: full timestamps sent as UTC (`performed_at`, `signed_at`,
`closed_at`), which PocketBase stores in UTC by design; the remaining audit
items on wording ("append-only", "Is PocketBase running?") and contrast,
which wait for the cross-repo decisions.

## Specification

1. Date-only form defaults use the browser's local date, not
   `toISOString().slice(0, 10)`. Calendar dates stored at UTC midnight are
   displayed with `timeZone: 'UTC'` (`notice_batch.html`) and compared as
   date strings against the local date (`check.html` `calOverdue`).
2. `rotation.html`: one `<tbody>` per system directly inside the table (no
   nested `<tbody>`), the table scrolls inside `.board-wrap` on a phone and
   prints whole, the log / re-test link is the second column (44 px target,
   hidden in print), Print and Export CSV sit below the board at their natural
   width, zero hardware/software/incomplete counts are hidden, and the
   software-conflict count text uses `#8a5a00` (the shade its chip uses).
3. `calibrations.html`: the last/next line renders under `x-if`, and zero
   summary counts are hidden.
4. `docs/index.html`: the garbled dash, the `ol.questions strong` rule leaking
   into the severity legend, and the internal contract-decision note.

## Acceptance criteria

- At 5:30 PM Pacific on Dec 6, the check, calibration and rotation-check forms
  default to 2026-12-06 (browser check 7 covers calibration and rotation
  check and fails on the old code).
- Rotation board: no nested `<tbody>`, 7 cells per equipment row, page width
  390 at 390 px, no console errors.
- Calibrations list: no console errors on the seeded demo.
- `scripts/smoke_test.sh` 124/124; `scripts/browser_test.sh` 11/11.

## Guardrails

No schema or API change.
