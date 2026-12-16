// Tests for kit 4, "A colleague wants to use a new AI tool": the ten
// questions, the page and its check, the record and the blank checklist.
//   node --test 'test/*.test.mjs'
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import vm from "node:vm";
import { ROOT, loadGuide } from "../src/render.mjs";
import { BLANK_PATH, CTA_TAGS_4, TONE_LABELS, EXAMPLE, loadKit4, allSources4, checkData, renderCheckPage, renderToolCheck, blankBlocks, exampleBlocks } from "../src/toolcheck.mjs";
import { DASHES, BANNED, strings, unzip, wellFormed, xmlText } from "./helpers.mjs";

const kit = loadKit4();
const data = loadGuide();
const K = checkData(kit, data);
const html = renderCheckPage(kit, data);
const NOW = new Date(2026, 11, 1, 10, 0);
const sourceIds = new Set(allSources4(kit, data).map((s) => s.id));

// The logic as the browser runs it: in its own context, without Node.
const L = (() => {
  const ctx = { module: { exports: {} } };
  vm.runInNewContext(readFileSync(join(ROOT, "templates", "toolcheck-logic.js"), "utf8"), ctx);
  return ctx.module.exports;
})();
const plain = (x) => JSON.parse(JSON.stringify(x));
const texts = (blocks) => blocks.flatMap((b) => (b.items ? b.items : [b.text]));
const allAnswers = (pick) => Object.fromEntries(kit.questions.map((q) => [q.id, pick(q).id]));

// ---------------------------------------------------------------- the data

test("data: ten questions, each with where to look and answers that each mean something", () => {
  assert.equal(kit.questions.length, 10);
  const ids = kit.questions.map((q) => q.id);
  assert.equal(new Set(ids).size, ids.length, "question ids are unique");
  const guideFields = new Set(data.fields.map((f) => f.id));
  const allIds = new Set([...data.sources, ...kit.sources].map((x) => x.id));
  for (const q of kit.questions) {
    assert.match(q.q, /\?$/, `${q.id}: a question ends with a question mark`);
    assert.ok(q.why.length > 20 && q.look.length > 20, `${q.id}: why and where to look`);
    assert.ok(q.options.length >= 3 && q.options.length <= 4, `${q.id}: three or four answers`);
    const optIds = q.options.map((o) => o.id);
    assert.equal(new Set(optIds).size, optIds.length, `${q.id}: answer ids are unique`);
    for (const o of q.options) {
      assert.ok(Object.keys(TONE_LABELS).includes(o.tone), `${q.id}.${o.id}: tone must be good, warning, critical or unknown`);
      assert.ok(o.label.length > 1 && o.reading.length > 15, `${q.id}.${o.id}: label and reading`);
    }
    assert.ok(q.options.some((o) => o.tone === "good"), `${q.id}: at least one answer in your favour`);
    assert.ok(q.options.some((o) => o.tone !== "good"), `${q.id}: at least one answer that isn't`);
    if (q.id !== "account") assert.ok(q.options.some((o) => o.tone === "unknown"), `${q.id}: "the vendor doesn't say" is an answer`);
    if (q.maps_to !== null) assert.ok(guideFields.has(q.maps_to), `${q.id}: maps to unknown guide field ${q.maps_to}`);
    // Where to look, as steps someone can follow, and what each answer
    // looks like on a vendor's page; quoted examples cite their source.
    assert.ok(Array.isArray(q.steps) && q.steps.length >= 2, `${q.id}: at least two steps`);
    for (const step of q.steps) assert.ok(step.length >= 20 && /[.:]$/.test(step), `${q.id}: a step is a sentence: ${step}`);
    for (const o of q.options) {
      assert.ok(typeof o.looks_like === "string" && o.looks_like.length > 20, `${q.id}.${o.id}: what this answer looks like`);
      if (/"[^"]{20,}"/.test(o.looks_like)) assert.ok((o.sources || []).length > 0, `${q.id}.${o.id}: quoted vendor wording needs its source`);
      for (const id of o.sources || []) assert.ok(allIds.has(id), `${q.id}.${o.id}: unknown source ${id}`);
    }
  }
  // The questions cover every fact the guide records, except the price.
  const mapped = new Set(kit.questions.map((q) => q.maps_to).filter(Boolean));
  for (const f of data.fields) if (f.id !== "price") assert.ok(mapped.has(f.id), `no question for the guide's ${f.id}`);
});

test("data: no score, no safety or compliance claims, no dashes", () => {
  for (const [path, s] of strings(kit)) {
    assert.ok(!DASHES.test(s), `${path}: en or em dash`);
    for (const re of BANNED) assert.ok(!re.test(s), `${path}: banned wording ${re}`);
    assert.ok(!/\b(score|points|rating|ranked)\b/i.test(s) || path.includes("faq"), `${path}: a score or rating`);
  }
  for (const f of kit.page.faq) for (const id of f.sources) assert.ok(sourceIds.has(id), `${f.q}: unknown source ${id}`);
  for (const id of kit.page.answer_sources) assert.ok(sourceIds.has(id), `answer: unknown source ${id}`);
  assert.equal(kit.license.name, "CC BY 4.0");
  assert.match(kit.version, /^\d+\.\d+\.\d+$/);
  assert.ok(kit.next_review > kit.checked);
});

// ---------------------------------------------------------------- the logic

test("logic: answers are grouped by what they mean, never added up", () => {
  const worst = L.summarize(K, { answers: allAnswers((q) => q.options.find((o) => o.tone === "critical") || q.options.at(-1)) });
  const best = L.summarize(K, { answers: allAnswers((q) => q.options.find((o) => o.tone === "good")) });
  assert.equal(best.good.length, 10);
  assert.equal(best.answered, 10);
  assert.ok(worst.critical.length >= 6);
  assert.equal(L.summarize(K, {}).open.length, 10);
  for (const s of [worst, best]) assert.ok(!("score" in s) && !("total" in s));
});

test("logic: one problem answer is enough to say keep client data out", () => {
  const answers = allAnswers((q) => q.options.find((o) => o.tone === "good"));
  answers.contract = "no";
  const m = plain(L.meaning(K, { answers }));
  assert.equal(m.lines[0].tone, "critical");
  assert.equal(m.lines[0].note, kit.summary.critical_note);
  assert.ok(!m.lines.some((l) => l.note === kit.summary.clear), "never 'nothing rules it out' next to a problem");
  const clear = plain(L.meaning(K, { answers: allAnswers((q) => q.options.find((o) => o.tone === "good")) }));
  assert.equal(clear.lines.at(-1).note, kit.summary.clear);
  // An unanswered question keeps the all-clear away too.
  const partial = allAnswers((q) => q.options.find((o) => o.tone === "good"));
  delete partial.access;
  assert.ok(!plain(L.meaning(K, { answers: partial })).lines.some((l) => l.note === kit.summary.clear));
});

test("logic: the record says what was found, where, and what the firm decided", () => {
  const blocks = plain(L.recordBlocks(K, EXAMPLE, NOW));
  const all = texts(blocks).join("\n");
  assert.equal(blocks[0].type, "title");
  assert.ok(blocks[0].text.includes(EXAMPLE.fields.tool));
  assert.ok(all.includes("1 December 2026"));
  for (const q of kit.questions) assert.ok(blocks.some((b) => b.type === "h2" && b.text.endsWith(q.q)), `record lacks ${q.id}`);
  assert.ok(all.includes(EXAMPLE.where.contract));
  assert.ok(all.includes(kit.decision.options.find(([id]) => id === EXAMPLE.decision)[1]));
  assert.ok(all.includes(EXAMPLE.note));
  assert.ok(blocks.at(-1).type === "small" && blocks.at(-1).text.includes(kit.version));
  // An empty check still makes a record, with every question open.
  const empty = texts(plain(L.recordBlocks(K, {}, NOW))).join("\n");
  assert.equal((empty.match(new RegExp(kit.record.not_answered, "g")) || []).length, 10);
  assert.ok(empty.includes(kit.record.no_decision));
  assert.ok(!/undefined|null|\[object/.test(empty));
  const text = L.blocksToText(L.recordBlocks(K, EXAMPLE, NOW));
  assert.ok(!text.includes("**"));
});

test("logic: a tool the guide covers is recognised by the names people type", () => {
  for (const t of data.tools) assert.equal(L.guideMatch(K, t.name).id, t.id, t.name);
  assert.equal(L.guideMatch(K, "copilot").id, "copilot");
  assert.equal(L.guideMatch(K, "ChatGPT Plus").id, "chatgpt");
  for (const other of ["", "ai", "Otter.ai", "Fireflies", "Canva"]) assert.equal(L.guideMatch(K, other), null, `false match for "${other}"`);
});

test("logic: knows when there is something to lose", () => {
  assert.equal(L.hasAnswers({}), false);
  assert.equal(L.hasAnswers({ fields: { tool: "  " } }), false);
  assert.equal(L.hasAnswers({ answers: { training: "no" } }), true);
  assert.equal(L.hasAnswers({ note: "x" }), true);
});

// ---------------------------------------------------------------- the page

test("page: the site's partials, one h1, title, description and canonical", () => {
  for (const partial of ["head-meta", "header", "footer", `res-${kit.page.slug}-top`, `res-${kit.page.slug}-more`]) {
    assert.ok(html.includes(`<!-- include: ${partial} -->`), `missing ${partial}`);
  }
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
  assert.ok(html.includes(`<link rel="canonical" href="https://noxiom.com/${kit.page.slug}" />`));
  const title = html.match(/<title>(.*?)<\/title>/)[1];
  assert.ok(title.length <= 75, `title is ${title.length} chars`);
  const desc = html.match(/<meta name="description" content="(.*?)"/)[1];
  assert.ok(desc.length >= 110 && desc.length <= 160, `description is ${desc.length} chars`);
  assert.ok(!/\{\{\w+\}\}/.test(html) && !html.includes("[[cite:") && !html.includes("<!-- sources-list -->"));
  assert.ok(!DASHES.test(html));
});

test("page: JSON-LD parses, with the founder as author", () => {
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  assert.deepEqual(ld.map((b) => b["@type"]).sort(), ["Article", "FAQPage"]);
  assert.equal(ld.find((b) => b["@type"] === "Article").author["@id"], "https://noxiom.com/about#founder");
});

test("page: citations are numbered 1..n and all listed", () => {
  const cited = new Set([...html.matchAll(/href="#src-(\d+)"/g)].map((m) => Number(m[1])));
  const listed = [...html.matchAll(/<li id="src-(\d+)">/g)].map((m) => Number(m[1]));
  assert.ok(listed.length > 0);
  assert.deepEqual([...cited].sort((a, b) => a - b), listed);
  assert.deepEqual(listed, listed.map((_, i) => i + 1));
});

test("page: internal links resolve, and every tool in the guide is linked", () => {
  const known = new Set(["/", "/about", "/contact", "/sample-report", "/ai-accounts", BLANK_PATH, ...data.tools.map((t) => `/${t.slug}`)]);
  const markup = html.replace(/<script[\s\S]*?<\/script>/g, "");
  for (const [, href] of markup.matchAll(/href="(\/[^"#]*)(#[^"]*)?"/g)) {
    if (/\.(css|png|ico|svg)$/.test(href)) continue;
    assert.ok(known.has(href), `unknown internal link ${href}`);
  }
  const anchors = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  for (const [, id] of markup.matchAll(/href="#([^"]+)"/g)) assert.ok(anchors.has(id), `missing anchor #${id}`);
  for (const t of data.tools) assert.ok(markup.includes(`href="/${t.slug}"`), `no link to ${t.slug}`);
});

test("page: sends and stores nothing", () => {
  assert.ok(!/<form[\s>]/i.test(html), "no form element: Enter in a field must never submit anything");
  assert.ok(!/<select[\s>]/.test(html), "no native dropdowns");
  const scripts = [...html.matchAll(/<script(?![^>]*application\/(?:ld\+)?json)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
  for (const bad of ["fetch(", "XMLHttpRequest", "localStorage", "sessionStorage", "indexedDB", "document.cookie", "sendBeacon", "WebSocket", "EventSource", "import(", "postMessage", "geolocation", "serviceWorker"]) {
    assert.ok(!scripts.includes(bad), `script uses ${bad}`);
  }
  assert.deepEqual([...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]), ["scripts.js"]);
  for (const [tag] of html.matchAll(/<(input|textarea|select)\b[^>]*>/g)) assert.ok(tag.includes('autocomplete="off"'), `autocomplete on: ${tag.slice(0, 80)}`);
});

test("page: on and off are bold where they describe a setting, in the page and in live text", () => {
  assert.ok(html.includes("root.NoxStates = api"), "the state-word helper is inlined for the live preview");
  assert.ok(html.includes("NoxStates.watch("), "the page keeps live text painted");
  assert.ok(/switches it <strong>off<\/strong>/.test(html), "a setting's state is bold in the page");
  assert.ok(!/autocomplete="<strong>/.test(html), "attributes are never touched");
});

test("page: call-to-action tags are registered and used, and the check's buttons carry none", () => {
  const used = [...html.matchAll(/data-cta="([^"]+)"/g)].map((m) => m[1]);
  for (const tag of used) assert.ok(CTA_TAGS_4.includes(tag), `unregistered ${tag}`);
  for (const tag of CTA_TAGS_4) assert.ok(used.includes(tag), `unused ${tag}`);
  assert.ok(!/<button[^>]*data-cta/.test(html));
});

test("page: every question and answer is in the check and in the readable list", () => {
  for (const q of kit.questions) {
    assert.ok(html.includes(`id="q-${q.id}"`), `${q.id}: not in the check`);
    assert.ok(html.includes(`data-reading="${q.id}"`) && html.includes(`data-where="${q.id}"`));
    for (const o of q.options) assert.ok(html.includes(`name="q-${q.id}" value="${o.id}"`), `${q.id}.${o.id}: no control`);
  }
  const list = html.slice(html.indexOf('<ol class="tc-static">'));
  for (const q of kit.questions) for (const o of q.options) assert.ok(list.includes(xmlText(o.reading)), `${q.id}.${o.id}: reading not in the list`);
  const parsed = JSON.parse(html.match(/<script type="application\/json" id="kit-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(parsed.questions.length, 10);
  assert.equal(parsed.guideTools.length, data.tools.length);
});

// ---------------------------------------------------------------- files

test("files: the blank checklist is a valid Word file with every question and answer", () => {
  const out = mkdtempSync(join(tmpdir(), "kit4-"));
  try {
    renderToolCheck(out);
    const files = unzip(readFileSync(join(out, BLANK_PATH)));
    for (const part of ["word/document.xml", "word/styles.xml", "[Content_Types].xml"]) wellFormed(files[part], part);
    const doc = files["word/document.xml"];
    for (const q of kit.questions) {
      assert.ok(doc.includes(xmlText(q.q)), q.q);
      for (const o of q.options) assert.ok(doc.includes(xmlText(o.label)), o.label);
    }
    assert.ok(!DASHES.test(doc));
    assert.ok(doc.includes('<w:b/></w:rPr><w:t xml:space="preserve">off</w:t>'), "a setting's state (off) is bold in the Word file");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
  const md = readFileSync(join(ROOT, "kits", "new-tool-check", "ten-questions.md"), "utf8");
  assert.equal((md.match(/^- \[ \] /gm) || []).length, kit.questions.reduce((n, q) => n + q.options.length, 0) + kit.decision.options.length);
  assert.equal(blankBlocks(kit).filter((b) => b.type === "h1").length, 11);
  const example = texts(exampleBlocks(kit, data)).join("\n");
  assert.ok(example.includes("an invented"), "the example says it is invented");
});

test("the page gives the header's skip link its target", () => {
  assert.equal((html.match(/<main id="main"[ >]/g) || []).length, 1);
});

// The page says which version it is, never when the next check will be: a
// date like that needs a person to keep it. next_review stays in the data as
// a working note only.
test("page: nothing says when the next check will be", () => {
  assert.ok(!/next check|next review/i.test(html), "the page promises a next check");
});
