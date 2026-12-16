// Tests for kit 5, "AI tool request": the presets from the guide, the
// request and its link, the decision page's logic, the register row and the
// page itself.
//   node --test 'test/*.test.mjs'
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import vm from "node:vm";
import { ROOT, loadGuide } from "../src/render.mjs";
import { loadKit5, pageData, presets, checkScope, pruneCss, renderRequestPage, FACT_FIELDS, BUDGET_GZIP } from "../src/toolrequest.mjs";
import { DASHES, BANNED, strings, wellFormed } from "./helpers.mjs";

const kit = loadKit5();
const data = loadGuide();
const html = renderRequestPage(kit, data);
const K = pageData(kit, data);
const T = kit.en;
const NOW = new Date(2026, 11, 11, 10, 0);

// The logic and the Word writer as the browser runs them: in their own
// context, without Node.
const load = (file) => {
  const ctx = { module: { exports: {} } };
  vm.runInNewContext(readFileSync(join(ROOT, "templates", file), "utf8"), ctx);
  return ctx.module.exports;
};
const L = load("toolrequest-logic.js");
const D = load("docx-core.js");
const plain = (x) => JSON.parse(JSON.stringify(x));

// A filled-in request, as the mock shows it.
const REQ = {
  p: "chatgpt-business",
  f: "Draft client emails and proposals",
  d: ["internal", "client"],
  w: "team",
  n: "Account managers",
  s: "5",
  b: "firm",
  i: "Nothing we have does this",
  u: "no",
  fr: "J. de Vries, account manager",
  to: "Office manager",
  t: "2026-12-11",
  g: data.version,
};
const req = L.sanitizeRequest(K, REQ);
const LINK = "https://noxiom.com/free/ai-tools/request-a-tool#" + L.encode(req, null);

// Words the page never uses (Sam, 11 Dec 2026, and the contract clause from
// 5 Jan 2027): this is a request, not a business case, and it has no money
// beyond the guide's published price and the seat count.
const NO_MONEY = [/business case/i, /\bROI\b/, /return on investment/i, /payback/i, /time saved/i, /\bsavings?\b/i, /\bsav(e|es|ed|ing) (you |your )?(money|time)\b/i, /\btotal\b/i, /optimi[sz]/i, /\bcost/i];

// ---------------------------------------------------------------- data

test("data: no dashes, no safety claims, no business case or money wording", () => {
  for (const [path, s] of strings(kit)) {
    assert.ok(!DASHES.test(s), `${path}: en or em dash`);
    for (const re of [...BANNED, ...NO_MONEY]) assert.ok(!re.test(s), `${path}: ${re}`);
  }
  for (const f of ["toolrequest.html", "toolrequest.js", "toolrequest-logic.js", "toolrequest.css"]) {
    const text = readFileSync(join(ROOT, "templates", f), "utf8");
    assert.ok(!DASHES.test(text), `dash in templates/${f}`);
    for (const re of NO_MONEY.slice(0, 5)) assert.ok(!re.test(text), `templates/${f}: ${re}`);
  }
  assert.match(kit.version, /^\d+\.\d+\.\d+$/);
  assert.equal(kit.license.name, "CC BY 4.0");
  assert.ok(kit.next_review > kit.checked);
});

test("data: the decision is the firm's, in the ten-question check's four options reworded", () => {
  assert.deepEqual(T.decisions.map(([id]) => id), ["allowed", "no-client-data", "not-now", "not-allowed"]);
  assert.match(kit.page.not_a_record, /not a signature or an audit trail/i);
  assert.match(kit.page.not_a_record, /Word file is the record/);
  for (const [, label] of T.decisions) assert.ok(!/recommend|safe|approved by noxiom/i.test(label));
});

test("data: the register row has the 12 columns of the guide's register, in order", () => {
  const header = readFileSync(join(ROOT, "guide", "downloads", "ai-accounts-register.csv"), "utf8").split(/\r?\n/)[0];
  assert.deepEqual(T.register, header.split(","));
  assert.equal(T.register.length, 12);
});

// ---------------------------------------------------------------- presets

test("presets: all 9 tools and 22 plans, each with its six facts, price, verdict and checks", () => {
  const tools = presets(data);
  assert.equal(tools.length, data.tools.length);
  assert.equal(tools.length, 9);
  assert.equal(tools.flatMap((t) => t.p).length, 22);
  for (const t of data.tools) {
    const s = tools.find((x) => x.i === t.id);
    assert.equal(s.n, t.name);
    assert.equal(s.v, t.vendor);
    assert.equal(s.s, `/${t.slug}`);
    assert.equal(s.k.length, t.admin_checks.length, `${t.id}: every admin check`);
    for (const p of t.plans) {
      const q = s.p.find((x) => x.i === p.id);
      assert.equal(q.a, p.account);
      assert.equal(q.n, p.short_name);
      for (const id of FACT_FIELDS) {
        assert.equal(q.f[id][0].replace(/\*\*/g, ""), p.fields[id].short, `${p.id}.${id}: the guide's short value`);
        assert.equal(q.f[id][1], p.fields[id].tone);
        assert.equal(q.f[id][2], p.fields[id].checked);
      }
      assert.deepEqual(q.pr, [p.fields.price.short, p.fields.price.checked]);
      assert.equal(q.vs, p.verdict.status);
      assert.equal(q.vt.replace(/\*\*/g, ""), p.verdict.text);
      assert.equal(q.so.length, p.switch_off ? p.switch_off.steps.length : 0);
    }
  }
});

test("presets: a check written for one plan applies to that plan only", () => {
  const chatgpt = data.tools.find((t) => t.id === "chatgpt");
  assert.deepEqual(checkScope(chatgpt, "Enterprise only: set a retention period."), ["chatgpt-enterprise"]);
  assert.equal(checkScope(chatgpt, "Sign OpenAI's Data Processing Addendum: OpenAI asks"), null);
  const biz = L.find(K, "chatgpt-business").plan;
  const conds = L.conditions(K, biz);
  assert.equal(conds.length, chatgpt.admin_checks.length, "Business needs nothing switched off");
  assert.ok(conds.filter((c) => /^Enterprise only/.test(c.text)).every((c) => !c.on), "Enterprise only starts unticked");
  assert.ok(conds.filter((c) => !/^Enterprise only/.test(c.text)).every((c) => c.on));
  // A personal plan: switching training off first, ticked; the firm's admin
  // checks unticked, since the firm can't manage the account.
  const personal = L.conditions(K, L.find(K, "chatgpt-personal").plan);
  assert.ok(personal[0].on && personal[0].text.startsWith("Switch training off"));
  assert.ok(personal.slice(1).every((c) => !c.on));
});

test("presets: only a slice of the guide goes into the page, and the page stays within budget", () => {
  const slice = JSON.stringify(K);
  assert.ok(gzipSync(slice).length < 8 * 1024, `preset slice ${gzipSync(slice).length} bytes gzip`);
  assert.ok(!slice.includes('"sources"') && !slice.includes('"how_to_tell"') && !slice.includes('"faq"'), "not the whole dataset");
  const gz = gzipSync(html, { level: 6 }).length;
  assert.ok(gz < BUDGET_GZIP, `page is ${gz} bytes gzip, budget ${BUDGET_GZIP}`);
});

// ---------------------------------------------------------------- the link

test("link: a request survives the round trip, in any script, and only after the #", () => {
  const odd = L.sanitizeRequest(K, { ...REQ, f: "Résumés, Ünïcode, 中文 and 🙂", fr: "Zoë" });
  const back = L.decode(K, L.encode(odd, null));
  assert.deepEqual(plain(back.req), plain(odd));
  assert.equal(back.dec, null);
  assert.match(L.encode(odd, null), /^r=[A-Za-z0-9_-]+$/, "base64url only: safe in any link");
  assert.ok(!LINK.includes("?"), "nothing in the query string, which servers log");
  const dec = L.sanitizeDecision(K, { c: "allowed", k: [0, 1], x: ["Only for internal drafts"], m: "Client names", nv: "BSN", r: "2027-03-11", by: "M. Bakker", dt: "2026-12-12" }, L.find(K, req.p).plan);
  const both = L.decode(K, L.encode(req, dec));
  assert.deepEqual(plain(both.dec), plain(dec));
});

test("link: anything a link carries is checked, and nonsense opens the form", () => {
  for (const bad of ["", "r=", "r=!!!", "r=" + L.b64("not json"), "x=1", "r=" + L.b64("[]")]) {
    const got = L.decode(K, bad);
    assert.ok(got === null || (got.req.p === "" && got.req.f === ""), `"${bad}"`);
  }
  const evil = L.sanitizeRequest(K, { p: "chatgpt-business", d: ["client", "<script>", "hacked"], w: "boss", b: 7, u: "maybe", s: "12a<b>", f: "x".repeat(5000), t: "yesterday", g: "<1>" });
  assert.deepEqual(plain(evil.d), ["client"]);
  assert.equal(evil.w, "");
  assert.equal(evil.b, "");
  assert.equal(evil.u, "");
  assert.equal(evil.s, "12");
  assert.equal(evil.f.length, 200);
  assert.equal(evil.t, "");
  assert.equal(evil.g, "");
  const gone = L.sanitizeRequest(K, { p: "chatgpt-team-2025" });
  assert.equal(gone.p, "gone:chatgpt-team-2025", "a plan the guide no longer has is named, not guessed");
  const dec = L.sanitizeDecision(K, { c: "approved-by-noxiom", k: [0, 99, -1, 1.5, "2"], r: "soon" }, L.find(K, "chatgpt-business").plan);
  assert.equal(dec.c, "");
  assert.deepEqual(plain(dec.k), [0]);
  assert.equal(dec.r, "");
});

// ---------------------------------------------------------------- the text

test("request text: one label a line, the guide's values, no sentences or markup", () => {
  const text = L.requestText(K, req, LINK, NOW);
  const lines = text.trim().split("\n");
  assert.equal(lines[0], "AI TOOL REQUEST, 11 Dec 2026");
  const labels = lines.slice(1).map((l) => l.split(":")[0]);
  assert.deepEqual(labels, ["Tool", "For", "Data", "Who", "Price", "Instead", "Using", "Facts", "Decide", "From", "To"]);
  assert.ok(text.includes("Tool:    ChatGPT Business (OpenAI), work account"));
  assert.ok(text.includes("Data:    internal documents, client names, project details. Not: client personal data, health data, BSN, financial records, passwords, keys"));
  assert.ok(text.includes("Who:     Account managers, 5 seats, firm pays"));
  const biz = data.tools[0].plans.find((p) => p.id === "chatgpt-business");
  assert.ok(text.includes(`Price:   ${biz.fields.price.short} (guide, 1 Dec 2026)`));
  for (const id of FACT_FIELDS) assert.ok(text.includes(biz.fields[id].short), `facts line has ${id}`);
  assert.ok(text.includes(`Decide:  ${LINK}`));
  assert.ok(!text.includes("**") && !/undefined|null|\[object/.test(text));
  for (const re of NO_MONEY) assert.ok(!re.test(text), `${re}`);
  // An empty request still makes a text, with nothing invented.
  const empty = L.requestText(K, L.sanitizeRequest(K, {}), "", NOW);
  assert.equal(empty, "AI TOOL REQUEST, 11 Dec 2026\n\n");
});

test("email: the request fits a mailto link; a long decision falls back to a count", () => {
  const url = L.mailto("AI tool request: ChatGPT Business", L.requestText(K, req, LINK, NOW));
  assert.ok(url && url.length <= L.MAIL_MAX && url.startsWith("mailto:?subject="));
  assert.ok(!url.includes("@"), "no address: the visitor's own mail program picks one");
  assert.equal(L.mailto("x", "y".repeat(3000)), null);
  const plan = L.find(K, req.p).plan;
  const dec = L.sanitizeDecision(K, { c: "allowed", k: L.conditions(K, plan).map((_, i) => i), by: "M. Bakker" }, plan);
  const link = LINK + "&" + L.encode(req, dec).split("&")[1];
  const short = L.decisionText(K, req, dec, link, NOW, true);
  assert.ok(short.includes("listed on the page the link opens"));
  assert.ok(L.mailto("AI tool decision", short), "the short decision fits");
});

test("personal plans: the guide's line and a work plan to ask for instead", () => {
  for (const t of data.tools) {
    for (const p of t.plans.filter((x) => x.account === "personal")) {
      const alt = L.workPlan(K, p.id);
      const work = t.plans.find((x) => x.account === "work");
      assert.equal(alt ? alt.i : null, work ? work.id : null, p.id);
    }
  }
  assert.equal(L.workPlan(K, "chatgpt-business"), null);
});

test("things to settle: each fact with a catch, worst first; nothing with a catch, nothing listed", () => {
  const s = L.settle(K, L.find(K, "deepseek-app").plan);
  assert.ok(s.length >= 5);
  assert.equal(s[0].tone, "critical");
  assert.ok(s.every((f) => f.tone !== "good"));
  assert.deepEqual(plain(L.settle(K, L.find(K, "gemini-workspace").plan)), []);
});

test("review date: three months on, whatever the day", () => {
  assert.equal(L.reviewDefault(new Date(2026, 11, 11, 12)), "2027-03-11");
  assert.equal(L.reviewDefault(new Date(2026, 10, 30, 12)), "2027-02-28", "end of month");
  // It never depends on a date someone has to keep: long after the guide's
  // last check it is still three months from the day of the decision.
  assert.equal(L.reviewDefault(new Date(2027, 5, 1, 12)), "2027-09-01");
});

test("guide changed since the request: the newest change is named", () => {
  assert.equal(L.changedSince(K, data.version), null);
  const older = data.changelog.find((c) => c.version !== data.version).version;
  const got = plain(L.changedSince(K, older));
  assert.equal(got.version, data.version);
  assert.equal(got.date, data.changelog[0].date);
});

// ---------------------------------------------------------------- register and record

test("register row: 12 tab-separated values, from the request, the guide and the decision", () => {
  const plan = L.find(K, req.p).plan;
  const dec = L.sanitizeDecision(K, { c: "allowed", k: [0, 1], m: "Client names and project details", nv: "Health data, BSN, passwords", r: "2027-03-11", by: "M. Bakker, owner", dt: "2026-12-12" }, plan);
  const row = plain(L.registerRow(K, req, dec));
  assert.equal(row.length, 12);
  assert.deepEqual(row.slice(0, 7), ["ChatGPT", "Work", "Business (5 seats)", "Account managers", "Draft client emails and proposals", "Client names and project details", "Health data, BSN, passwords"]);
  assert.equal(row[7], "Guide: No, by default (checked 2026-12-02)");
  assert.equal(row[8], "Not yet: a condition", "signing the DPA is a ticked condition");
  assert.equal(row[9], "Allowed");
  assert.equal(row[10], "2027-03-11");
  assert.ok(row[11].includes("Requested 2026-12-11 by J. de Vries, account manager; decided by M. Bakker, owner"));
  assert.ok(!row[11].includes(".;"));
  const tsv = L.rowTsv(row);
  assert.equal(tsv.split("\t").length, 12);
  assert.ok(!/[\r\n]/.test(tsv));
  // A personal plan paid by the employee, as the register's own example.
  const own = L.registerRow(K, L.sanitizeRequest(K, { p: "chatgpt-personal", w: "me", b: "me", fr: "Designer" }), L.emptyDecision());
  assert.equal(own[1], "Personal");
  assert.equal(own[2], "Free, Go, Plus, Pro (1 seat, paid by the employee)");
  assert.equal(own[3], "Designer");
  assert.equal(own[9], "", "no decision, no decision column");
});

test("record: a valid Word file with the request, the facts, the decision and the register row", () => {
  const plan = L.find(K, req.p).plan;
  const dec = L.sanitizeDecision(K, { c: "no-client-data", k: [0], by: "M. Bakker", r: "2027-03-11", dt: "2026-12-12" }, plan);
  const blocks = plain(L.recordBlocks(K, req, dec, NOW));
  const all = blocks.flatMap((b) => b.items || [b.text]).join("\n");
  assert.equal(blocks[0].text, "AI tool request: ChatGPT Business");
  for (const s of [T.request_title, T.settle_title, T.decision_title, T.row_title, "Allowed, no client or personal data", "decided by M. Bakker", kit.page.not_a_record, T.not_in_guide]) assert.ok(all.includes(s), s);
  for (const h of T.register) assert.ok(all.includes(`**${h}:**`), h);
  assert.ok(!/undefined|null|\[object/.test(all));
  for (const re of NO_MONEY) assert.ok(!re.test(all), `${re}`);
  const parts = D.parts(blocks, { title: blocks[0].text, date: "2026-12-11", lang: "en-GB" });
  for (const p of parts) if (p.name.endsWith(".xml") || p.name.endsWith(".rels")) wellFormed(p.data, p.name);
  // The employee's own record: no decision part.
  const ask = plain(L.recordBlocks(K, req, null, NOW));
  assert.ok(!ask.some((b) => b.text === T.decision_title));
  // A tool the guide doesn't have: no facts, a pointer to the check.
  const other = plain(L.recordBlocks(K, L.sanitizeRequest(K, { p: "other", ot: "Otter.ai", op: "Business" }), null, NOW));
  assert.equal(other[0].text, "AI tool request: Otter.ai Business");
  assert.ok(other.some((b) => b.text === T.other_note));
});

// ---------------------------------------------------------------- the page

test("page: the site's partials, one h1, title, description and canonical at its path", () => {
  const key = kit.page.path.replaceAll("/", "-");
  for (const partial of ["head-meta", "header", "footer", `res-${key}-top`, `res-${key}-more`]) assert.ok(html.includes(`<!-- include: ${partial} -->`), partial);
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
  assert.ok(html.includes(`<link rel="canonical" href="https://noxiom.com/${kit.page.path}" />`));
  const title = html.match(/<title>(.*?)<\/title>/)[1];
  assert.ok(title.length <= 70, `title is ${title.length} chars`);
  const desc = html.match(/<meta name="description" content="(.*?)"/)[1];
  assert.ok(desc.length >= 110 && desc.length <= 160, `description is ${desc.length} chars`);
  assert.ok(!/\{\{\w+\}\}/.test(html));
  assert.ok(!DASHES.test(html));
  assert.equal((html.match(/<main id="main"[ >]/g) || []).length, 1);
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  assert.deepEqual(ld.map((b) => b["@type"]).sort(), ["Article", "FAQPage"]);
});

test("page: says what it is: not a signature, the Word file is the record, the audit in one quiet line", () => {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ");
  assert.ok(text.includes("Not a signature or an audit trail"));
  assert.ok(text.includes("never send to a website"), "the link's # part, said plainly");
  assert.equal((text.match(/href="\/services#audit"/g) || []).length, 1);
  // The service by its name, as on every other kit page; no call to book.
  assert.ok(text.includes("there is the AI usage audit."));
  assert.ok(text.includes(">The AI usage audit <"));
  assert.ok(!/AI usage review|30-minute|intake call/i.test(text));
  assert.ok(!/data-cta=/.test(html), "no counted buttons");
  for (const re of [...BANNED, ...NO_MONEY]) assert.ok(!re.test(text.replace(/<[^>]+>/g, " ")), `${re}`);
});

// The page says when the guide's facts were checked, never when the next
// check will be: a date like that needs a person to keep it. So the guide's
// next_review is not in the page's data either, and nothing on the page is
// measured against it. "Next check" stays as what it is in the AI accounts
// register: the name of the firm's own column, in the register row.
test("page: nothing says when the next check will be", () => {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ");
  assert.ok(!/next check|next review/i.test(text), "the page promises a next check");
  assert.ok(!/every month|monthly/i.test(text), "the page promises a rhythm");
  assert.ok(!html.includes("next_review"), "carries next_review in its data");
  assert.ok(!("nr" in K), "the guide's next check date is in the page's data");
  assert.ok(!html.includes(data.next_review), "the guide's next check date is on the page");
  assert.ok(!html.includes(kit.next_review), "the kit's next check date is on the page");
  const mentions = JSON.stringify(K).match(/next check/gi) || [];
  assert.deepEqual(mentions, ["Next check"], "only the register's column name");
  assert.equal(T.register[10], "Next check");
});

test("page: internal links resolve", () => {
  const known = new Set(["/ai-accounts", "/ai-tool-check", "/services", ...data.tools.map((t) => `/${t.slug}`)]);
  const markup = html.replace(/<script[\s\S]*?<\/script>/g, "");
  for (const [, href] of markup.matchAll(/href="(\/[^"#]*)(#[^"]*)?"/g)) assert.ok(known.has(href), `unknown internal link ${href}`);
  const anchors = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  for (const [, id] of markup.matchAll(/href="#([^"]+)"/g)) assert.ok(anchors.has(id), `missing anchor #${id}`);
  for (const t of K.tools) assert.ok(known.has(t.s), `${t.s}: a guide page`);
});

test("page: sends and stores nothing, and writes text only as text", () => {
  assert.ok(!/<form[\s>]/i.test(html), "no form element: Enter in a field must never submit anything");
  assert.ok(!/<select[\s>]/.test(html), "tick lists, not dropdowns");
  const scripts = [...html.matchAll(/<script(?![^>]*application\/(?:ld\+)?json)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
  for (const bad of ["fetch(", "XMLHttpRequest", "localStorage", "sessionStorage", "indexedDB", "document.cookie", "sendBeacon", "WebSocket", "EventSource", "import(", "postMessage", "geolocation", "serviceWorker", "innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function", "location.search"]) {
    assert.ok(!scripts.includes(bad), `script uses ${bad}`);
  }
  assert.deepEqual([...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]), ["/scripts.js"]);
  for (const [tag] of html.matchAll(/<(input|textarea)\b[^>]*>/g)) assert.ok(tag.includes('autocomplete="off"'), `autocomplete on: ${tag.slice(0, 80)}`);
  assert.ok(!/<img|<iframe|<link rel="(?!canonical)/.test(html), "nothing from another host");
});

test("page: every tool, every data kind and every decision has its control", () => {
  for (const t of data.tools) assert.ok(html.includes(`name="tr-tool" value="${t.id}"`), t.id);
  assert.ok(html.includes('name="tr-tool" value="other"'));
  for (const [id] of T.data) assert.ok(html.includes(`name="tr-data" value="${id}"`), id);
  for (const [id] of T.decisions) assert.ok(html.includes(`name="tr-decision" value="${id}"`), id);
  const parsed = JSON.parse(html.match(/<script type="application\/json" id="kit-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(parsed.tools.flatMap((t) => t.p).length, 22);
  // The script's texts: only what it reads, every one it reads present.
  const js = readFileSync(join(ROOT, "templates", "toolrequest.js"), "utf8") + readFileSync(join(ROOT, "templates", "toolrequest-logic.js"), "utf8");
  for (const [, k] of js.matchAll(/\bT\.(\w+)/g)) assert.ok(k in parsed.T, `T.${k} missing from the page`);
});

test("css: only rules the page uses, and nothing it needs is dropped", () => {
  const css = pruneCss(".a { x: 1 }\n.b, .c { y: 2 }\n@media (max-width: 600px) { .a { z: 3 } .d { w: 4 } }\n@media print { .d { v: 5 } }\nbody { u: 6 }", new Set(["a", "c"]));
  assert.ok(css.includes(".a {x: 1}") && css.includes(".b, .c {y: 2}") && css.includes("body {u: 6}"));
  assert.ok(css.includes("@media (max-width: 600px)") && css.includes(".a {z: 3}"));
  assert.ok(!css.includes(".d") && !css.includes("@media print"));
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  for (const sel of [".kit-btn", ".kit-row", ".pill-good", ".pill-critical", ".pill-warning", ".pill-unknown", "#print-record", ".tr-app[hidden]", ".visually-hidden"]) assert.ok(style.includes(sel), sel);
});
