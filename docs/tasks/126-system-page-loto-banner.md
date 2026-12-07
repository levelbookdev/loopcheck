# 126 — System page LOTO banner

Status: DONE (2026-12-06 — `pb_public/system.html`, browser check 6, D29)
Milestone: M2 Shutdown Runbooks + Punch List (v0.10.0), maintainer-requested interstitial
Depends on: 125

## Context

The task 125 screenshot review found the system page lists tags with punch
counts but no lock state: PMP-1002 had two active locks and its row read only
"A 1". A crew picking equipment from that list could not see the lockout until
they opened the tag. The maintainer chose a system-level banner over per-row
markers (D29): a red marker on one row would make every unmarked row read as
clear, the failure ADR 0007 designs against.

## Scope

Touch: `pb_public/system.html`, `scripts/browser/field_path.mjs`,
`docs/DECISIONS.md` (D29), `ARCHITECTURE.md`, `CLAUDE.md`, `docs/USER_GUIDE.md`,
`CHANGELOG.md`.

Leave alone: `loto_events` schema and rules, the tag page banner, the LOTO
board, and the tag rows on the system page (no lock markers, by decision).

## Specification

1. Read the project's full `loto_events` ledger, paged (as `loto.html` does,
   filtering on the denormalized `project`), and keep events for this system's
   tags. A lock is active while its apply has no release pointing at it.
2. Banner at the top of `main`, in the tag page's states:
   - Unknown (never read): amber "LOTO status unknown", verify line, Try again.
   - Stale (last read over 10 minutes ago): amber "Status may be stale", last
     synced time, verify line, Refresh. Shown alongside the locked banner.
   - Locked: red "Locked out — N tags, M active locks"; one linked block per
     locked tag (tag number, description, lock count, oldest lock age,
     holders), oldest first; "As of {time}. Verify physically before any work."
   - None (fresh, no active locks): neutral "No locks recorded on this system
     as of {time}." plus "The app records; it does not authorize. Verify
     physically before any work." Never green, never "clear".
3. The LOTO read is separate from the page load: its failure shows Unknown and
   never takes the page down. The page's own error view also shows Unknown.
4. `now` ticks every 30 s; the ledger re-reads every 4 minutes.

## Acceptance criteria

- Seeded demo: system 10 shows "Locked out — 1 tag, 2 active locks" naming
  PMP-1002; every other system shows "No locks recorded on this system as of".
- LOTO fetch blocked from the start: Unknown, never "No locks recorded".
- Server lost after a good load, clock advanced 11 minutes: Stale shown, never
  "No locks recorded".
- `scripts/smoke_test.sh` 124/124; `scripts/browser_test.sh` 9/9.

## Guardrails

No schema or API change. No lock marker on tag rows. No green state.

## Definition of done

Acceptance criteria met, D29 recorded, ARCHITECTURE/CLAUDE/USER_GUIDE/CHANGELOG
updated.
