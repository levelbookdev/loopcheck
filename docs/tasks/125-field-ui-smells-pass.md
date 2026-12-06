# 125 — Field UI pass: headings, contrast, targets, copy

Status: DONE (2026-12-06 — `app.css`, `tag.html`, `index.html`, `punchlist.html`, `cutover.html`, `readiness.html`, `system.html`, `project.html`, `login.html`, landing shots; instrument tag fix and browser check 5)
Milestone: M2 Shutdown Runbooks + Punch List (v0.10.0), maintainer-requested interstitial
Depends on: none

## Context

The maintainer ran an independent screenshot review of eight screens (home,
system, tag, LOTO, punch list, readiness, cutover, login) at phone (390px) and
desktop (1440px) widths against a UI checklist: decoration and copy must serve
the person's task, badges and color mark state, targets fit a gloved thumb,
nothing scrolls sideways on a phone. The findings that this task fixes are
below. Re-shooting the tag page for the landing image also exposed a load
failure on every instrument tag (see Fixed).

## Scope

Touch: `pb_public/app.css`, `tag.html`, `index.html`, `punchlist.html`,
`cutover.html`, `readiness.html`, `system.html`, `project.html`, `login.html`,
`docs/img/landing-tag.png`, `docs/img/landing-system.png`, `docs/index.html`
(alt text), `scripts/browser/field_path.mjs`, `CHANGELOG.md`.

Leave alone: the LOTO banner, its wording, freshness line, and colors (ADR
0007); the severity color language; schema, API, and every other page.

## Specification

1. `h2.section`: 16px, weight 800, full ink. Headings are the landmarks on a
   long phone page.
2. Punch rows: text in ink; severity stays on the left bar, chip, and group
   header. LOTO history APPLY rows keep red text (`.loto-apply`).
3. `button.link` and `a.more`: min-height 44px.
4. Punch list: print and CSV buttons share one row.
5. Home: project list first; new project plus the three tools as quieter rows
   under "Office setup". The orange accent stays on the form's submit.
6. Tag page: drop the "Flag a punch item" heading (the button follows the open
   list); "Log a check" heading becomes "Checks"; plain hints ("Once signed, it
   can't be edited"; "If only one runs backward, it's a VFD setting: do NOT swap
   leads", per ADR 0008's table).
7. Cutover under 600px: station and stale warning under the address, size and
   warning columns hidden, tighter phase strip. No sideways scroll at 390px.
8. Copy: readiness legend keeps only the completion-date line; system and
   project cards say "and CSV"; login says to ask the foreman or project
   engineer. Tier rules themselves are unchanged (ADR 0003).
9. Fix: the calibration read builds its own filter (it used `tf`, scoped to the
   signed-in block since `c2279b4`).

Deferred to the maintainer: a lock marker on system tag rows (any LOTO status
display must carry freshness and "Verify physically", and marking only locked
rows implies the rest are clear, ADR 0007); readiness's two TRAINING columns and
legend gaps; cutover legend glyphs vs letters.

## Acceptance criteria

- `scripts/smoke_test.sh`: 124 passed, 0 failed.
- `scripts/browser_test.sh`: 8 passed, 0 failed; check 5 fails on the old code.
- Every reviewed screen renders 390px wide on a 390px viewport.

## Guardrails

No schema, API, or LOTO-wording changes. No new dependencies.

## Definition of done

Tests above pass, landing shots and alt text match the UI, CHANGELOG updated.
