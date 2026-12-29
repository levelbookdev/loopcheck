// LoopCheck field-path browser smoke (task 040, DECISIONS.md D16).
//
// Four assertions covering what a person with a phone and no account actually
// does. The REST suite (scripts/smoke_test.sh) cannot see any of this: it would
// stay green while a broken Alpine binding served an empty shell.
//
// Run via ../browser_test.sh, which boots and seeds a throwaway instance.
// LC_BASE points at it.
//
// ALPINE NOTE (this cost an hour once -- see the task file): synthetic `input`
// events do NOT reliably drive Alpine's x-model. Set state through
// Alpine.$data(root) and call the component's own method instead of typing into
// fields and dispatching events.

import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.LC_BASE;
if (!BASE) {
  console.error("FATAL: LC_BASE is not set. Run scripts/browser_test.sh instead.");
  process.exit(2);
}

let pass = 0, fail = 0;
const ok  = (m) => { pass++; console.log(`  PASS  ${m}`); };
const bad = (m) => { fail++; console.log(`  FAIL  ${m}`); };

// Assert on RENDERED CONTENT, never on HTTP status. A page that 200s with an
// empty shell is the exact failure this suite exists to catch -- the same
// "confident absence" trap that let a stale deployment look protected.
const seen = (haystack, needle, label) => {
  if (haystack.includes(needle)) return ok(label);
  // On failure, show what DID render. Without this you cannot tell a missing
  // element from a page that never finished loading -- they look identical.
  bad(`${label} -- not found. Rendered ${haystack.length} chars, starts: ` +
      JSON.stringify(haystack.trim().slice(0, 220)));
};

const api = async (path) => {
  const r = await fetch(`${BASE}${path}`);
  if (!r.ok) throw new Error(`${path} -> HTTP ${r.status}`);
  return r.json();
};

// Open a tag page and wait until its Alpine component reports state='ready'.
//
// `networkidle` is NOT sufficient here and quietly produced four false failures
// while building this: tag.html's load() runs several sequential fetches, so the
// page briefly renders a real-looking partial (header + LOTO heading, no
// standing, no honesty line). Waiting on the component's own state is the only
// honest "finished" signal.
//
// Returns the WHOLE page text, not <main> -- the tag number lives in
// <header class="bar">, outside main. Reading only main was the other false
// failure.
const openTag = async (url) => {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const root = document.querySelector('[x-data="tagPage()"]');
    const c = root && window.Alpine?.$data(root);
    return !!c && c.state !== "loading";
  }, { timeout: 20000 });
  const state = await page.evaluate(() =>
    window.Alpine.$data(document.querySelector('[x-data="tagPage()"]')).state);
  if (state !== "ready") bad(`tag page settled in state='${state}', expected 'ready'`);
  return page.innerText("body");
};

const browser = await chromium.launch();
const page = await browser.newPage();
page.on("pageerror", (e) => bad(`uncaught page error: ${e.message}`));

try {
  // Pick a real seeded tag rather than hardcoding, so the suite survives seed
  // edits -- but pick one whose tag_type actually HAS a checklist template.
  // Not every type does (the first tag alphabetically was an 'analyzer', which
  // has none), and a tag with no template cannot exercise the check flow.
  const tplList = await api(
    "/api/collections/checklist_templates/records?perPage=200" +
    `&filter=${encodeURIComponent("subject_kind='tag'")}&fields=id,tag_type,phase`);
  const templated = new Set(tplList.items.map((t) => t.tag_type).filter(Boolean));
  const tagList = await api("/api/collections/tags/records?perPage=200&sort=tag_number");
  const tag = tagList.items.find((t) => templated.has(t.tag_type)) || tagList.items[0];
  if (!tag) { console.error("FATAL: seed produced no tags."); process.exit(2); }
  const tpl = tplList.items.find((t) => t.tag_type === tag.tag_type);
  console.log(`    (subject: ${tag.tag_number}, tag_type=${tag.tag_type})`);
  const TAG_URL = `${BASE}/t/${encodeURIComponent(tag.tag_number)}`;

  // ---- 1. the clean QR route renders a real tag page ------------------------
  // This is the promise printed on every label. It must serve tag.html AND that
  // page must actually populate -- an empty shell here is a dead field tier.
  console.log("==> 1. /t/{tag_number} renders (the printed-QR promise)");
  let body = await openTag(TAG_URL);
  seen(body, tag.tag_number, `tag number "${tag.tag_number}" rendered`);
  if (/CHECKOUT STANDING/i.test(body)) ok("checkout standing section rendered");
  else bad("checkout standing section missing");
  if (body.trim().length > 200) ok(`page has real content (${body.trim().length} chars)`);
  else bad(`page rendered an empty shell (${body.trim().length} chars)`);

  // ---- 2. LOTO honesty invariant (ADR 0007) --------------------------------
  // Non-negotiable and safety-relevant: every LOTO display carries its data
  // freshness and the physical-verification line. Its absence is a safety
  // regression, not a cosmetic one -- so it is asserted on the rendered page,
  // where a broken binding would remove it silently.
  console.log("==> 2. LOTO banner keeps its honesty line (ADR 0007)");
  seen(body, "Verify physically before any work.", "LOTO physical-verification line present");
  if (/\b(Last synced|As of)\b/i.test(body)) ok("LOTO data-freshness timestamp present");
  else bad("LOTO freshness timestamp missing -- stale status could read as current");

  // ---- 3. flag a punch item, accountless ------------------------------------
  // The one write hard constraint #1 names explicitly. Driven through the page's
  // own Alpine component, so a broken form binding fails here.
  console.log("==> 3. flag a punch item with no account");
  const marker = `browser-smoke defect ${Date.now()}`;
  const flagged = await page.evaluate(async (desc) => {
    const root = document.querySelector('[x-data="tagPage()"]');
    if (!root) return "no tagPage root";
    const c = window.Alpine?.$data(root);
    if (!c) return "Alpine.$data unavailable";
    c.showFlag = true;
    c.flagDesc = desc;
    c.flagSev = "C";              // cosmetic -- must not block the demo project
    c.flagBy = "Browser Smoke";
    await c.flag();
    return c.flagError || "";
  }, marker);
  if (flagged) { bad(`punch flag rejected: ${flagged}`); }
  else {
    body = await openTag(TAG_URL);
    seen(body, marker, "flagged punch item reads back on the tag page");
  }

  // ---- 4. log a check and read it back --------------------------------------
  // The core append-and-read-back promise: log a check, see it in the ledger.
  // Uses a template that matches this tag's type, the same way the UI picks one.
  console.log("==> 4. log a check and read it back from the ledger");
  if (!tpl) {
    bad(`no checklist template for tag_type='${tag.tag_type}' -- cannot log a check`);
  } else {
    const who = `Browser Smoke ${Date.now()}`;
    await page.goto(`${BASE}/check.html?tag=${tag.id}&template=${tpl.id}`,
                    { waitUntil: "networkidle" });
    await page.waitForSelector('[x-data="checkPage()"]', { timeout: 15000 });
    const err = await page.evaluate(async (name) => {
      const root = document.querySelector('[x-data="checkPage()"]');
      const c = window.Alpine?.$data(root);
      if (!c) return "Alpine.$data unavailable";
      if (!c.template) return "template did not load";
      // Answer every pass/fail/N-A line PASS; other response types may stay
      // blank (they record as skipped, which is a legal check result).
      for (const it of c.items) {
        if (it.response_type === "pass_fail_na") c.ans[it.id].result = "pass";
      }
      c.performedBy = name;
      if (c.template.witness_required) c.witnessedBy = name;
      await c.submit();
      return c.submitError || "";
    }, who);

    if (err) { bad(`check submit rejected: ${err}`); }
    else {
      body = await openTag(TAG_URL);
      seen(body, who, "logged check appears in the tag's check history");
    }
  }

  // ---- 5. an instrument tag renders, accountless ---------------------------
  // Instrument tags take a second load path (the calibration ledger, ADR 0016)
  // that the pump picked above never exercises. A variable scoped to the
  // signed-in block once leaked into that path and every FIT/LIT/PIT page
  // threw "Could not reach the server" -- a dead field tier the first four
  // checks could not see.
  console.log("==> 5. an instrument tag renders with no account");
  const inst = tagList.items.find((t) => /^instrument_/.test(t.tag_type || ""));
  if (!inst) bad("seed has no instrument tag to exercise the calibration path");
  else {
    body = await openTag(`${BASE}/t/${encodeURIComponent(inst.tag_number)}`);
    seen(body, "INSTRUMENT CALIBRATION", `instrument tag ${inst.tag_number} renders its calibration section`);
  }

  // ---- 6. the system page's LOTO banner keeps its honesty line (D29) ------
  // The system page names locked tags in a banner; like every LOTO display it
  // must carry the verify-physically line in every state.
  console.log("==> 6. system page LOTO banner keeps its honesty line (ADR 0007, D29)");
  if (!tag.system) bad(`subject tag ${tag.tag_number} has no system to open`);
  else {
    await page.goto(`${BASE}/system.html?id=${tag.system}`, { waitUntil: "networkidle" });
    seen(await page.innerText("body"), "Verify physically before any work.",
      "system page LOTO banner carries the verify line");
  }

  // ---- 7. capture forms default to the LOCAL date, not UTC ----------------
  // At 5:30 PM Pacific it is already tomorrow in UTC. The forms took their
  // default from toISOString() and stamped tomorrow's date on an append-only
  // record. A phone clock pinned to that hour catches it.
  console.log("==> 7. capture forms default to the local date late in the day");
  const pump = tagList.items.find((t) => /pump/.test(t.tag_type || ""));
  for (const [name, subject] of [["calibration", inst], ["rotation_check", pump]]) {
    if (!subject) { bad(`seed has no tag to open ${name}.html`); continue; }
    const ctx = await browser.newContext({ timezoneId: "America/Los_Angeles" });
    const late = await ctx.newPage();
    await late.clock.setFixedTime(new Date("2026-12-07T01:30:00Z")); // 5:30 PM Dec 6 Pacific
    await late.goto(`${BASE}/${name}.html?tag=${subject.id}`, { waitUntil: "networkidle" });
    const d = await late.$eval('input[type=date]', (e) => e.value).catch(() => "(no date field)");
    if (d === "2026-12-06") ok(`${name} date at 5:30 PM Pacific defaults to that day`);
    else bad(`${name} date at 5:30 PM Pacific defaulted to ${d}, expected 2026-12-06`);
    await ctx.close();
  }

  // ---- 8. CSV exports never hand a spreadsheet a formula -------------------
  // Punch items and checks can be written with no account, and all three
  // exports are opened in Excel. Made-up values go straight into each page's
  // state, then the real download is read back.
  console.log("==> 8. CSV exports neutralize formula cells");
  const risky = ["=1+1", "+1+1", "-1+1", "@SUM(A1)", "\tx", "\rx"];
  const probes = [...risky, "-12.5", "plain\r=1+1"];
  const csvFrom = async (url, component, method, fill) => {
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForFunction((c) =>
      window.Alpine?.$data(document.querySelector(`[x-data="${c}"]`))?.state === "ready",
      component, { timeout: 20000 });
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      page.evaluate(([c, m, f, values]) => {
        const d = window.Alpine.$data(document.querySelector(`[x-data="${c}"]`));
        new Function("d", "values", f)(d, values);
        return d[m]();
      }, [component, method, fill, probes]),
    ]);
    return readFileSync(await dl.path(), "utf8");
  };
  const exports = [
    ["punch list", `${BASE}/punchlist.html?project=${tag.project}`, "punchList()", "exportCsv",
      `d.items = values.map((v, i) => ({ id: "x" + i, severity: "A", status: "open", description: v, expand: {} }));`],
    ["check ledger", TAG_URL, "tagPage()", "exportLedger",
      `d.checks = values.map((v, i) => ({ id: "x" + i, phase: "p", performed_by: v }));`],
    ["rotation", `${BASE}/rotation.html?project=${tag.project}`, "rotationBoard()", "exportCsv",
      `const t = d.tags[0]; d.tags = values.map((v, i) => ({ ...t, id: "x" + i, tag_number: "X-" + i, description: v }));`],
  ];
  for (const [name, url, component, method, fill] of exports) {
    const csv = await csvFrom(url, component, method, fill);
    // A risky value is safe only if the apostrophe sits right in front of it.
    const open = risky.filter((v) => !csv.includes("'" + v));
    if (!open.length) ok(`${name} CSV neutralizes formula cells`);
    else bad(`${name} CSV leaves formulas live: ${JSON.stringify(open)}`);
    if (csv.includes("-12.5") && !csv.includes("'-12.5")) ok(`${name} CSV keeps -12.5 a number`);
    else bad(`${name} CSV altered a plain negative number`);
    if (csv.includes(`"plain\r=1+1"`)) ok(`${name} CSV quotes a carriage return`);
    else bad(`${name} CSV leaves a carriage return unquoted`);
  }

  // ---- 9. punch list: age, missing owner, and more than 1000 items ---------
  // The bulk sections write ~2000 records, so only into the throwaway database.
  if (process.env.LC_THROWAWAY) {
  console.log("==> 9. punch list shows age and owner, and every item past 1000");
  const post = async (i) => {
    const r = await fetch(`${BASE}/api/collections/punch_items/records`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project: tag.project, system: tag.system, tag: tag.id,
        severity: "C", status: "open", description: `made-up bulk item ${i}`, created_by: "Browser Smoke" }),
    });
    if (!r.ok) throw new Error(`bulk punch create -> HTTP ${r.status} ${await r.text()}`);
  };
  for (let i = 0; i < 1005; i++) await post(i);
  const scopeQ = encodeURIComponent(`project='${tag.project}' && status='open'`);
  const want = (await api(`/api/collections/punch_items/records?perPage=1&filter=${scopeQ}`)).totalItems;
  await page.goto(`${BASE}/punchlist.html?project=${tag.project}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".punch", { timeout: 30000 });
  const shown = await page.locator(".punch").count();
  if (want > 1000 && shown === want) ok(`all ${want} open items shown`);
  else bad(`${shown} of ${want} open items shown`);
  const row = await page.locator(".punch", { hasText: "made-up bulk item 1004" }).innerText();
  seen(row, "No owner", "unassigned item says No owner");
  seen(row, "0 days old", "open item shows its age");

  // ---- 10. the check ledger export holds every check and item -------------
  console.log("==> 10. check ledger export past 1000 items");
  const create = async (coll, body) => {
    const r = await fetch(`${BASE}/api/collections/${coll}/records`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`${coll} create -> HTTP ${r.status} ${await r.text()}`);
    return r.json();
  };
  const quiet = tagList.items.find((t) => t.id !== tag.id && templated.has(t.tag_type));
  const quietTpl = tplList.items.find((t) => t.tag_type === quiet.tag_type);
  for (let c = 0; c < 205; c++) {
    const chk = await create("checks", { tag: quiet.id, template: quietTpl.id, phase: quietTpl.phase,
      result: "pass", performed_by: "Browser Smoke", performed_at: "2026-12-01 00:00:00" });
    for (let i = 0; i < 5; i++)
      await create("check_items", { check: chk.id, prompt: `bulk line ${c}.${i}`, result: "pass" });
  }
  await openTag(`${BASE}/t/${encodeURIComponent(quiet.tag_number)}`);
  const [ledger] = await Promise.all([
    page.waitForEvent("download", { timeout: 60000 }),
    page.evaluate(() => window.Alpine.$data(document.querySelector('[x-data="tagPage()"]')).exportLedger()),
  ]);
  const lines = (readFileSync(await ledger.path(), "utf8").match(/"bulk line /g) || []).length;
  if (lines === 1025) ok("ledger CSV holds all 1025 check items");
  else bad(`ledger CSV holds ${lines} of 1025 check items`);
  }

  // ---- 11. the printed pages still load ------------------------------------
  console.log("==> 11. printed pages load");
  const oneCheck = (await api("/api/collections/checks/records?perPage=1")).items[0];
  const pageState = async () => {
    await page.waitForFunction(() => {
      const el = document.querySelector("div[x-data]");
      const d = el && window.Alpine?.$data(el);
      return d?.state === "ready" || d?.state === "error";
    }, null, { timeout: 20000 }).catch(() => {});
    return page.evaluate(() => window.Alpine?.$data(document.querySelector("div[x-data]"))?.state);
  };
  for (const [name, path] of [["turnover", `turnover.html?project=${tag.project}`], ["check record", `check_view.html?id=${oneCheck.id}`]]) {
    await page.goto(`${BASE}/${path}`, { waitUntil: "networkidle" });
    const state = await pageState();
    if (state === "ready") ok(`${name} page loads`);
    else bad(`${name} page state '${state}'`);
  }
  await page.goto(`${BASE}/labels.html`, { waitUntil: "networkidle" });
  await page.selectOption("#project", tag.project);
  await page.waitForSelector(`#system option[value="${tag.system}"]`, { state: "attached" });
  await page.evaluate(() => generate());
  if (await page.locator("#sheet .label").count()) ok("labels sheet generates");
  else bad("labels sheet is empty");
  if (process.env.LC_THROWAWAY) {
    const auth = await (await fetch(`${BASE}/api/collections/users/auth-with-password`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identity: "browser-demo@example.com", password: "browserdemo-123456" }),
    })).json();
    await page.evaluate((a) => { localStorage.setItem("lc_token", a.token);
      localStorage.setItem("lc_user", JSON.stringify(a.record)); }, auth);
    // Both are office pages: a guest is sent to sign in.
    for (const [name, path] of [["closeout package", "closeout-package"], ["readiness", "readiness"]]) {
      await page.goto(`${BASE}/${path}.html?project=${tag.project}`, { waitUntil: "networkidle" });
      const state = await pageState();
      if (state === "ready") ok(`${name} page loads`);
      else bad(`${name} page state '${state}'`);
    }
  }
} catch (e) {
  bad(`unexpected failure: ${e.message}`);
} finally {
  await browser.close();
}

console.log("");
console.log("-------------------------------------------------------------");
console.log(`browser smoke: ${pass} passed, ${fail} failed`);
console.log("-------------------------------------------------------------");
if (fail > 0) {
  console.error("FIELD PATH REGRESSED -- do not land this until green.");
  process.exit(1);
}
console.log("OK -- the critical field path renders and accepts field writes.");
