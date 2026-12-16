// Tests for kit 2's third document: one page of AI rules for staff, written
// from the same firm AI facts as the statement and the letter.
//   node --test 'test/*.test.mjs'
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import vm from "node:vm";
import { ROOT, loadGuide } from "../src/render.mjs";
import { RULES_EXAMPLE_PATH, EXAMPLE_FACTS, loadKit2, loadFacts, statementData, renderStatementPage, renderStatement, exampleBlocks } from "../src/statement.mjs";
import { DASHES, BANNED, strings, unzip, wellFormed } from "./helpers.mjs";

const kit = loadKit2();
const facts = loadFacts();
const data = loadGuide();
const K = statementData(kit, facts, data);
const NOW = new Date(2026, 11, 2, 10, 0);
const LANGS = ["en", "nl"];

const L = (() => {
  const ctx = { module: { exports: {} } };
  vm.runInNewContext(readFileSync(join(ROOT, "templates", "statement-logic.js"), "utf8"), ctx);
  return ctx.module.exports;
})();
const plain = (x) => JSON.parse(JSON.stringify(x));

const fields = facts.sections.flatMap((s) => s.fields);
const GROUPS = Object.keys(facts.staff_lines);
const R = (lang) => kit.documents.rules[lang];
const blocks = (state) => L.rulesBlocks(K, state, NOW);
const texts = (bs) => bs.flatMap((b) => (b.items ? b.items : [b.text]));
const RULE_BUCKETS = ["own", "data", "client", "wrong"];
const MONTHS = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  nl: ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"],
};
const human = (iso, lang) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[lang][m - 1]} ${y}`;
};

// What the firm itself says in the rules: everything except the vendor's
// labelled lines, the numbered sources and the footer.
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// "What {vendor} states about training on this account: {text}", any vendor.
const vendorLine = (lang) => {
  const [a, rest] = R(lang).vendor_says.split("{vendor}");
  return new RegExp("^" + escRe(a) + ".+" + escRe(rest.split("{text}")[0]));
};
function firmTexts(state) {
  const lang = state.language === "nl" ? "nl" : "en";
  const footer = R(lang).footer.split("{guide_date}")[0];
  return plain(texts(blocks(state)).filter((t) => !vendorLine(lang).test(t) && !/^\d+\. /.test(t) && !t.startsWith(footer)));
}
// The text of a Word document, without its markup.
const docText = (xml) => xml.replace(/<w:tab\/>/g, "\t").replace(/<[^>]+>/g, "").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&amp;", "&");

// A setting described as off, in either language. ("Ga je uit van" and "signs
// it off" are not settings, so the bare words "uit" and "off" don't count.)
const OFF = /switched off|turned off|\bis off\b|\boff:|uitgezet|staat uit|uitgeschakeld|zet (het|de instelling) uit/i;

// ---------------------------------------------------------------- wording

test("rules wording: every answer of each staff question has a rule or an open point, in English and Dutch", () => {
  for (const group of GROUPS) {
    const f = fields.find((x) => x.id === group);
    assert.ok(f && f.options, `${group} is a question with answers`);
    const lines = facts.staff_lines[group];
    assert.ok(lines.missing && lines.missing.check, `${group}: no answer must be an open point`);
    for (const [v] of f.options) {
      assert.ok(lines[v], `${group}: no staff line for ${v}`);
      assert.ok(lines[v].en && lines[v].nl, `${group}.${v}: both languages`);
    }
    for (const key of Object.keys(lines)) assert.ok(key === "missing" || f.options.some(([v]) => v === key), `${group}: line for unknown answer ${key}`);
  }
  const unsure = ["unsure", "unknown", "no_rule", "undecided", "depends", "no"];
  for (const group of GROUPS) for (const [v, line] of Object.entries(facts.staff_lines[group])) if (unsure.includes(v)) assert.ok(line.check, `${group}.${v} must be an open point`);
  const training = facts.staff_tool_lines.training;
  const q = facts.tool_questions.find((x) => x.id === "training");
  for (const [v] of q.options) assert.ok(training[v] && training[v].en && training[v].nl, `training.${v}`);
  for (const v of ["default", "unsure"]) assert.ok(training[v].check, `training.${v} must be an open point`);
  for (const lang of LANGS) for (const [path, s] of strings(R(lang))) assert.ok(typeof s === "string" && s.length, path);
  assert.deepEqual(Object.keys(R("en")).sort(), Object.keys(R("nl")).sort(), "the same keys in both languages");
});

// ---------------------------------------------------------------- the four rules Sam asked for

test("a training setting reads as off only when the firm answered that it checked it", () => {
  const q = facts.tool_questions.find((x) => x.id === "training");
  for (const p of K.plans) {
    for (const [answer] of q.options) {
      for (const lang of LANGS) {
        const state = { language: lang, tools: [p.id], tool_facts: { [p.id]: { training: answer } } };
        const entry = L.rulesCollect(K, state, lang).tools[0];
        const said = firmTexts(state).filter((t) => OFF.test(t));
        if (answer === "off_checked") {
          assert.equal(entry.lines.length, 1, `${p.id} ${lang}: one line for the checked setting`);
          assert.ok(OFF.test(entry.lines[0]), `${p.id} ${lang}: says it is off`);
          assert.ok(/checked the setting|heeft de instelling gecontroleerd/.test(entry.lines[0]), `${p.id} ${lang}: says the firm checked it`);
        } else {
          assert.deepEqual(said, [], `${p.id} ${lang} training=${answer} must not say the setting is off`);
        }
      }
    }
  }
});

test("'vendor default, not checked' never becomes a rule that the setting is off, even where the vendor says no training", () => {
  let vendorNo = 0;
  for (const p of K.plans) {
    for (const lang of LANGS) {
      const state = { language: lang, tools: [p.id], tool_facts: { [p.id]: { training: "default" } } };
      const c = L.rulesCollect(K, state, lang);
      assert.deepEqual(plain(c.tools[0].lines), [], `${p.id} ${lang}: no rule from an unchecked setting`);
      const all = firmTexts(state).join("\n");
      assert.ok(!OFF.test(all), `${p.id} ${lang}: nothing reads as off`);
      assert.ok(!/not used (for|to) train|no training|niet gebruikt om te trainen|geen training/i.test(all), `${p.id} ${lang}: no 'no training' claim of the firm's own`);
      const open = c.open.find((t) => t.startsWith(lang === "nl" ? "De trainingsinstelling in" : "The training setting in"));
      assert.ok(open && /nobody has checked|nog niemand gecontroleerd/.test(open), `${p.id} ${lang}: the unchecked setting is an open point`);
      assert.ok(c.tools[0].vendor && vendorLine(lang).test(c.tools[0].vendor.text), `${p.id} ${lang}: the vendor's statement is labelled as the vendor's`);
      if (p.facts.training.short.startsWith("No")) vendorNo++;
    }
  }
  assert.ok(vendorNo >= 10, `work accounts where the vendor says no training are covered (${vendorNo})`);
});

test("every unanswered item is an open point, never a rule", () => {
  for (const lang of LANGS) {
    // Nothing answered at all.
    const c = L.rulesCollect(K, { language: lang }, lang);
    for (const b of RULE_BUCKETS) assert.deepEqual(plain(c[b]), [], `${lang}: no ${b} rules without answers`);
    assert.equal(c.tools.length, 0);
    const want = [R(lang).tools_empty, ...GROUPS.map((g) => facts.staff_lines[g].missing[lang]), R(lang).contact_open];
    for (const w of want) assert.ok(c.open.includes(w), `${lang}: open point missing: ${w}`);
    assert.equal(c.open.length, want.length, `${lang}: nothing else is open`);
    // Accounts ticked, nothing else answered: each account's setting is open too.
    const ticked = L.rulesCollect(K, { language: lang, tools: ["chatgpt-business", "gemini-personal", "other-work"] }, lang);
    for (const t of ticked.tools) assert.deepEqual(plain(t.lines), [], `${lang} ${t.id}: no rule`);
    for (const id of ["chatgpt-business", "gemini-personal", "other-work"]) {
      const name = L.rulesCollect(K, { language: lang, tools: [id] }, lang).tools[0].name;
      assert.ok(ticked.open.includes(facts.staff_tool_lines.training.unsure[lang].replace("{tool}", name)), `${lang} ${id}: open training point`);
    }
  }
  // Each "not sure" kind of answer lands in the open list and in no rule section.
  for (const group of GROUPS) {
    for (const [v, line] of Object.entries(facts.staff_lines[group])) {
      if (v === "missing") continue;
      for (const lang of LANGS) {
        const c = L.rulesCollect(K, { language: lang, tools: ["chatgpt-business"], [group]: v }, lang);
        const ruled = RULE_BUCKETS.flatMap((b) => c[b]);
        if (line.check) {
          assert.ok(c.open.includes(line[lang]), `${group}=${v} ${lang}: open point`);
          assert.ok(!ruled.includes(line[lang]), `${group}=${v} ${lang}: not a rule`);
        } else {
          assert.ok(ruled.includes(line[lang]), `${group}=${v} ${lang}: a rule`);
          assert.ok(!c.open.includes(line[lang]), `${group}=${v} ${lang}: not open`);
        }
      }
    }
  }
});

test("each vendor fact carries its source and the date it was read", () => {
  const sourceDates = Object.fromEntries(data.sources.map((s) => [s.id, s.checked]));
  for (const p of K.plans) {
    for (const lang of LANGS) {
      const bs = blocks({ language: lang, tools: [p.id] });
      const all = texts(bs);
      const vendorLines = all.filter((t) => vendorLine(lang).test(t));
      assert.equal(vendorLines.length, 1, `${p.id} ${lang}: one vendor line`);
      const nums = vendorLines[0].match(/\[(\d+(?:, \d+)*)\]$/);
      assert.ok(nums, `${p.id} ${lang}: the vendor line cites its sources`);
      const sourceLines = all.filter((t) => /^\d+\. /.test(t));
      assert.equal(sourceLines.length, p.facts.training.sources.length, `${p.id} ${lang}: one numbered source per citation`);
      nums[1].split(", ").map(Number).forEach((n, i) => {
        const id = p.facts.training.sources[i];
        const line = sourceLines[n - 1];
        assert.ok(line.startsWith(`${n}. `), `${p.id}: source ${n} is numbered`);
        assert.ok(line.includes(K.sources[id].url) && /https:\/\//.test(line), `${p.id}: source ${n} has its address`);
        const word = lang === "nl" ? "gecontroleerd" : "checked";
        assert.ok(line.endsWith(`(${word} ${human(sourceDates[id], lang)})`), `${p.id} ${lang}: source ${n} shows the date it was read: ${line}`);
      });
    }
  }
  // The other tool has no vendor statement, so nothing is cited for it.
  const other = blocks({ tools: ["other-work"], tool_facts: { "other-work": { name: "Acme Notes", training: "off_checked" } } });
  assert.ok(!texts(other).some((t) => /^\d+\. /.test(t)));
});

// ---------------------------------------------------------------- the rest of the document

test("each rule appears only for the answer that allows it", () => {
  for (const group of GROUPS) {
    const f = fields.find((x) => x.id === group);
    for (const [v] of f.options) {
      const line = facts.staff_lines[group][v];
      const all = texts(blocks({ tools: ["chatgpt-business"], [group]: v }));
      assert.ok(all.includes(line.en), `${group}=${v}: ${line.en}`);
      for (const [w] of f.options) {
        const other = facts.staff_lines[group][w];
        if (w !== v && other.en !== line.en) assert.ok(!all.includes(other.en), `${group}=${v} must not say: ${other.en}`);
      }
    }
  }
});

test("no AI tools: the rules say so, keep the personal-account rule and the mistake procedure, and ask nothing about tools", () => {
  const all = texts(blocks({ tools: ["none"], personal: "not_allowed", incidents: "procedure", contact: "the office manager" }));
  assert.ok(all.includes(R("en").tools_none));
  assert.ok(all.includes(facts.staff_lines.personal.not_allowed.en));
  assert.ok(all.includes(facts.staff_lines.incidents.procedure.en));
  for (const g of ["client_data", "special", "review", "opt_out"]) assert.ok(!all.includes(facts.staff_lines[g].missing.en), `${g} is not asked without tools`);
  assert.ok(all.includes(R("en").open_none), "nothing left open");
});

test("the contact person: named in the rules and in 'Not decided yet', or an open point", () => {
  const named = texts(blocks({ tools: ["chatgpt-business"], contact: "Anna, office manager" }));
  assert.ok(named.some((t) => t.endsWith(". Questions: Anna, office manager.")), "named under the title");
  assert.ok(named.includes("Until a point is decided, ask before you go ahead: Anna, office manager."));
  const none = L.rulesCollect(K, { tools: ["chatgpt-business"] }, "en");
  assert.ok(none.open.includes(R("en").contact_open));
  assert.ok(texts(blocks({ tools: ["chatgpt-business"] })).includes(R("en").open_intro_empty));
});

test("Dutch rules: Dutch throughout, informal to staff, and they say AI wrote the Dutch", () => {
  const { state } = L.normalizeFacts(K, { ...EXAMPLE_FACTS, language: "nl" });
  const t = L.blocksToText(blocks(state));
  assert.ok(t.startsWith("ONZE AI-REGELS"));
  assert.ok(t.includes("2 december 2026"));
  assert.ok(t.includes("geschreven met hulp van AI"));
  assert.ok(/\bje\b/.test(t), "staff are addressed as je");
  assert.ok(!/\bu\b|\buw\b/.test(t), "not formal");
  for (const en of ["Not decided yet", "work account", "What OpenAI states", "checked 1", "Questions:"]) assert.ok(!t.includes(en), `English left: ${en}`);
});

test("rules text: no dashes, and no safety or compliance claims", () => {
  for (const obj of [facts.staff_lines, facts.staff_tool_lines, kit.documents.rules]) {
    for (const [path, s] of strings(obj)) {
      assert.ok(!DASHES.test(s), `dash at ${path}`);
      for (const re of BANNED) assert.ok(!re.test(s), `"${s.slice(0, 60)}" at ${path} matches ${re}`);
    }
  }
});

// ---------------------------------------------------------------- the page and the files

test("page: a staff rules tab, a Word button without a click tag, and the example", () => {
  const html = renderStatementPage(kit, facts, data);
  assert.ok(html.includes('id="tab-rules"'));
  assert.ok(/<button type="button" id="ru-download" class="kit-btn kit-btn-primary">Staff rules \(Word\)<\/button>/.test(html));
  assert.ok(html.includes(`href="${RULES_EXAMPLE_PATH}" download`));
  assert.ok(html.includes("rulesBlocks"), "the logic is inlined");
});

test("page: without Word, the document on show saves as a text file, shares as text, and ?doc=rules opens on the rules", () => {
  const html = renderStatementPage(kit, facts, data);
  // The group that needs no Word: share, text file, print, copy, in that order.
  const any = html.slice(html.indexOf('class="kit-save-group kit-save-any"'));
  const order = ["st-share", "st-text", "st-print", "st-copy"].map((id) => any.indexOf(`id="${id}"`));
  assert.ok(order.every((n, i) => n > -1 && (i === 0 || n > order[i - 1])), "share, text file, print, copy");
  assert.ok(/id="st-share" class="kit-btn" hidden>Share as text</.test(html), "share stays hidden until the browser can share");
  assert.ok(html.includes('text/plain;charset=utf-8') && html.includes('".txt"'), "the text file is plain text");
  assert.ok(html.includes("navigator.share({ title: TITLES[showing][lang()], text: L.blocksToText(currentBlocks(showing)) })"), "share sends text, no file");
  assert.ok(!html.includes("new File("), "no Word file goes through the share sheet");
  assert.ok(html.includes("[?&]doc=(letter|rules)"), "a link can open on the rules");
  assert.ok(/<p class="guide-note" id="rules-note" hidden>/.test(html), "the note for rules visitors is hidden by default");
  // On a phone the group without Word comes first.
  assert.ok(/@media \(max-width: 600px\) and \(pointer: coarse\) \{[^@]*#save-card \.kit-save-any \{ order: -1;/.test(html));
});

test("the example rules (Word) and rules made in the browser are valid Word files", () => {
  const out = mkdtempSync(join(tmpdir(), "kit2-rules-"));
  renderStatement(out);
  const files = unzip(readFileSync(join(out, RULES_EXAMPLE_PATH)));
  for (const [name, xml] of Object.entries(files)) wellFormed(xml, name);
  for (const t of ["Our AI rules", "Not decided yet", "Example Payroll BV (an invented firm)", "Training on what you enter: switched off. The firm checked the setting."]) {
    assert.ok(docText(files["word/document.xml"]).includes(t), t);
  }
  assert.ok(!DASHES.test(files["word/document.xml"]));

  const ctx = { module: { exports: {} }, TextEncoder };
  vm.runInNewContext(readFileSync(join(ROOT, "templates", "docx-core.js"), "utf8"), ctx);
  const core = ctx.module.exports;
  for (const lang of LANGS) {
    const { state } = L.normalizeFacts(K, { ...EXAMPLE_FACTS, language: lang });
    const made = unzip(Buffer.from(core.zipStored(core.parts(blocks(state), { title: R(lang).title, date: "2026-12-02", lang: lang === "nl" ? "nl-NL" : "en-GB" }), "2026-12-02")));
    for (const [name, xml] of Object.entries(made)) wellFormed(xml, name);
    assert.ok(docText(made["word/document.xml"]).includes(R(lang).title));
    assert.ok(!DASHES.test(made["word/document.xml"]));
  }
});

test("the example rules match the example statement's firm", () => {
  const ex = exampleBlocks(kit, facts, data, "en");
  const st = texts(ex.statement).join("\n");
  const ru = texts(ex.rules).join("\n");
  // Copilot's setting was checked; ChatGPT Business's wasn't: the same in both.
  assert.ok(st.includes("switched off. We checked the setting") && ru.includes("switched off. The firm checked the setting"));
  assert.ok(st.includes("The training setting in ChatGPT Business") && ru.includes("The training setting in ChatGPT Business: nobody has checked it yet"));
});
