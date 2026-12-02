#!/usr/bin/env node
// Renders kit 4, "A colleague wants to use a new AI tool":
//   site/ai-tool-check.html            the page, with the ten-question check
//   site/downloads/ai-tool-check.docx  the same questions as a blank checklist
//   kits/new-tool-check/*.md           the checklist and an example record
//
// The questions and readings live in data/new-tool-check.json. The page
// links to the AI accounts guide's tool pages (read in place), so a tool the
// guide already covers is answered there, with sources.
//
//   node src/toolcheck.mjs [outDir]

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { docx, markdown } from "./docx.mjs";
import { ROOT, GUIDE_DIR, writeIfChanged, tpl, guideTpl, loadGuide, articleLd, choiceList, resKey } from "./render.mjs";

const guide = await import(pathToFileURL(join(GUIDE_DIR, "src", "render.mjs")).href);
const { esc, pill, humanDate, fill, resolveCitations, jsonLd, faqLd, faqHtml, cite, TONES, SITE_ORIGIN, HUB_SLUG, boldStates, statesJs } = guide;

export const KIT4_DIR = join(ROOT, "kits", "new-tool-check");
export const BLANK_PATH = "/downloads/ai-tool-check.docx";
// Every data-cta tag on this page; each must be registered in the website's
// counter config before release. The check's own buttons carry none.
export const CTA_TAGS_4 = ["toolcheck-blank", "toolcheck-sample", "toolcheck-intake"];
// What each tone means, as the guide's legend says it.
export const TONE_LABELS = { good: "In your favour", warning: "Has a catch", critical: "A problem for client data", unknown: "The vendor doesn't say" };

export const loadKit4 = () => JSON.parse(readFileSync(join(ROOT, "data", "new-tool-check.json"), "utf8"));

export function allSources4(kit, data) {
  const ids = new Set(data.sources.map((s) => s.id));
  for (const s of kit.sources) if (ids.has(s.id)) throw new Error(`kit source id collides with the guide: ${s.id}`);
  return [...data.sources, ...kit.sources];
}

// The guide's tools, with the names people type, for "already in the guide".
export function guideTools(data) {
  return data.tools.map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    names: [...new Set([t.name, t.name.replace(/^Microsoft /, ""), t.name.replace(/ AI$/, "")])],
  }));
}

export function checkData(kit, data) {
  return {
    id: kit.id,
    version: kit.version,
    guideTools: guideTools(data),
    fields: kit.record_fields.map(({ id, label }) => ({ id, label })),
    questions: kit.questions.map(({ id, q, options }) => ({ id, q, options })),
    decision: kit.decision,
    summary: kit.summary,
    record: kit.record,
    tones: TONES,
    toneLabels: TONE_LABELS,
  };
}

// ---------------------------------------------------------------- the form

const input = (attrs) => `<input type="text" class="kit-input" autocomplete="off" spellcheck="false" maxlength="200" ${attrs} />`;

function recordFieldsHtml(kit) {
  return kit.record_fields
    .map((f) => {
      const opt = f.optional ? ' <span class="kit-optional">optional</span>' : "";
      const match = f.id === "tool" ? '<span class="tc-guide-match" id="guide-match" role="status" hidden></span>' : "";
      return `<label class="kit-field"><span class="kit-label">${esc(f.label)}${opt}</span><span class="kit-hint">${esc(f.hint)}</span>${input(`data-record-field="${esc(f.id)}" placeholder="${esc(f.placeholder)}"`)}${match}</label>`;
    })
    .join("\n");
}

// Where to look, as numbered steps, and what each answer looks like on a
// vendor's page (quoted from vendors' own pages, with sources).
function howToCheck(q) {
  const steps = (q.steps || []).map((t) => `<li>${esc(t)}</li>`).join("");
  const tell = q.options
    .filter((o) => o.looks_like)
    .map((o) => `<li><strong>${esc(o.label)}:</strong> ${esc(o.looks_like)}${cite(o.sources || [])}</li>`)
    .join("\n");
  return `<p class="tc-look"><strong>Where to look:</strong> ${esc(q.look)}</p>
    <ol class="tc-steps">${steps}</ol>
    <p class="tc-tell-head"><strong>How to tell which answer it is</strong></p>
    <ul class="tc-tell">
${tell}
    </ul>`;
}

// When the quoted vendor wording in "How to tell" was last read on the
// vendors' live pages: from the check dates of the sources it cites.
function examplesChecked(kit, data) {
  const byId = new Map(allSources4(kit, data).map((s) => [s.id, s]));
  const ids = [...new Set(kit.questions.flatMap((q) => q.options.flatMap((o) => o.sources || [])))];
  const dates = [...new Set(ids.map((id) => byId.get(id).checked))].sort();
  if (!dates.length) return "";
  const t = (d) => `<strong><time datetime="${d}">${humanDate(d)}</time></strong>`;
  const when = dates.length === 1 ? `on ${t(dates[0])}` : `between ${t(dates[0])} and ${t(dates.at(-1))}`;
  return `<p class="guide-checked">The vendor wording quoted under "How to tell" was checked and confirmed against the vendors' live pages ${when}.</p>`;
}

function questionsFormHtml(kit) {
  const n = kit.questions.length;
  return kit.questions
    .map(
      (q, i) => `<fieldset class="kit-section" id="q-${q.id}">
  <legend>Question ${i + 1} of ${n}</legend>
  <div class="kit-group"><div class="kit-field" role="radiogroup" aria-labelledby="l-${q.id}">
    <span class="kit-label" id="l-${q.id}">${esc(q.q)}</span>
    <span class="kit-hint">${esc(q.why)}</span>
    ${howToCheck(q)}
    ${choiceList(`q-${q.id}`, "radio", q.options.map((o) => [o.id, o.label]), true)}
    <p class="tc-reading" data-reading="${q.id}" hidden></p>
    <label class="kit-field"><span class="kit-hint">Where it says so (page or link)</span>${input(`data-where="${q.id}" placeholder="https://..."`)}</label>
  </div></div>
</fieldset>`,
    )
    .join("\n");
}

function decisionFormHtml(kit) {
  const d = kit.decision;
  return `<div class="kit-field" role="radiogroup" aria-labelledby="l-decision"><span class="kit-label" id="l-decision">${esc(d.label)}</span><span class="kit-hint">${esc(d.hint)}</span>${choiceList("f-decision", "radio", d.options, true)}</div>
<label class="kit-field"><span class="kit-label">${esc(d.note_label)} <span class="kit-optional">optional</span></span><textarea class="kit-input" id="f-note" rows="3" autocomplete="off" spellcheck="false" maxlength="600" placeholder="${esc(d.note_placeholder)}"></textarea></label>`;
}

// The questions as a readable list, for readers without JavaScript, for
// printing, and for search engines and assistants.
function staticQuestions(kit) {
  return `<ol class="tc-static">
${kit.questions
  .map(
    (q) => `<li><h3>${esc(q.q)}</h3><p>${esc(q.why)}</p>${howToCheck(q)}<p class="tc-tell-head"><strong>What each answer means</strong></p><ul>
${q.options.map((o) => `<li>${pill(o.label, o.tone)}<span>${esc(o.reading)}</span></li>`).join("\n")}
</ul></li>`,
  )
  .join("\n")}
</ol>`;
}

function guideToolLinks(data) {
  return `<nav class="guide-chips" aria-label="Tools in the AI accounts guide">\n${data.tools
    .map((t) => `<a href="/${t.slug}">${esc(t.name)} &rarr;</a>`)
    .join("\n")}\n</nav>`;
}

function changelog(kit) {
  return `<ul class="report-list">\n${kit.changelog.map((c) => `<li><strong>${humanDate(c.date)}:</strong> ${esc(c.change)}</li>`).join("\n")}\n</ul>`;
}

export function renderCheckPage(kit, data) {
  const p = kit.page;
  const url = `${SITE_ORIGIN}/${p.slug}`;
  // The breadcrumb comes from the website's free-resources index (res_key).
  const ld = [articleLd(kit, data, { headline: p.title, description: p.meta_description, url }), faqLd(p.faq)];
  const html = fill(tpl("toolcheck.html"), {
    res_key: resKey(p.slug),
    guide_css: guideTpl("guide.css"),
    kit_css: tpl("kit.css").trim(),
    check_css: tpl("toolcheck.css").trim(),
    seo_title: esc(p.seo_title),
    meta_description: esc(p.meta_description),
    canonical: url,
    title: esc(p.title),
    lead: esc(p.lead),
    jsonld: jsonLd(ld),
    checked_iso: kit.checked,
    examples_checked: examplesChecked(kit, data),
    checked_human: humanDate(kit.checked),
    next_review_human: humanDate(kit.next_review),
    version: esc(kit.version),
    answer: `${esc(p.answer)}${cite(p.answer_sources)}`,
    guide_url: `/${HUB_SLUG}`,
    guide_tool_links: guideToolLinks(data),
    steps: p.steps.map((s, i) => `<div class="step-card"><span class="step-num" aria-hidden="true">${i + 1}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div>`).join("\n"),
    record_fields: recordFieldsHtml(kit),
    questions_form: questionsFormHtml(kit),
    decision_form: decisionFormHtml(kit),
    static_questions: staticQuestions(kit),
    blank_url: BLANK_PATH,
    gap_title: esc(p.gap_title),
    gap_text: esc(p.gap_text),
    faq: faqHtml(p.faq),
    changelog: changelog(kit),
    kit_data: JSON.stringify(checkData(kit, data)).replaceAll("</", "<\\/"),
    logic_js: tpl("toolcheck-logic.js").trim(),
    states_js: statesJs(),
    docx_js: tpl("docx-core.js").trim(),
    check_js: tpl("toolcheck.js").trim(),
  });
  return boldStates(resolveCitations(html, { sources: allSources4(kit, data) }));
}

// ---------------------------------------------------------------- documents

export function blankBlocks(kit) {
  const b = kit.blank;
  return [
    { type: "title", text: b.title },
    { type: "p", text: b.intro },
    ...kit.record_fields.map((f) => ({ type: "field", label: f.label })),
    { type: "field", label: "Date" },
    ...kit.questions.flatMap((q, i) => [
      { type: "h1", text: `${i + 1}. ${q.q}` },
      { type: "p", text: q.why },
      { type: "p", text: `**Where to look:** ${q.look}` },
      ...(q.steps || []).map((t, j) => ({ type: "p", text: `${j + 1}. ${t}` })),
      { type: "p", text: "**How to tell which answer it is:**" },
      ...q.options.filter((o) => o.looks_like).map((o) => ({ type: "p", text: `**${o.label}:** ${o.looks_like}` })),
      { type: "checks", items: q.options.map((o) => `**${o.label}.** ${TONE_LABELS[o.tone]}: ${o.reading}`) },
      { type: "field", label: b.where },
    ]),
    { type: "h1", text: kit.decision.label },
    { type: "p", text: kit.decision.hint },
    { type: "checks", items: kit.decision.options.map(([, label]) => label) },
    { type: "field", label: kit.decision.note_label, lines: 2 },
    { type: "small", text: `From noxiom.com/${kit.page.slug}, version ${kit.version}, ${humanDate(kit.checked)}. CC BY 4.0. Not legal advice.` },
  ];
}

const logic = createRequire(import.meta.url)("../templates/toolcheck-logic.js");

// An example record for an invented tool, so the repository shows what the
// check produces. Dated with the kit, so a rebuild gives the same bytes.
export const EXAMPLE = {
  fields: { tool: "Quillnote (an invented meeting note-taker)", vendor: "Quillnote Ltd., Team plan", use: "Summaries of internal team meetings", by: "Office manager" },
  answers: { account: "work", training: "no", retention: "until-deleted", human_review: "feedback", location: "outside-safeguards", contract: "yes", admin: "yes", subprocessors: "listed-only", access: "connected-admin", deletion: "self" },
  where: { training: "Privacy policy, section 4 (example)", contract: "Team terms, annex 2 (example)" },
  decision: "no-client-data",
  note: "Internal meetings only, never client calls, until the vendor says what its AI provider may do with recordings.",
};

export function exampleBlocks(kit, data) {
  const [y, m, d] = kit.checked.split("-").map(Number);
  return logic.recordBlocks(checkData(kit, data), EXAMPLE, new Date(y, m - 1, d, 12, 0));
}

export function renderToolCheck(outDir = join(ROOT, "site"), kit = loadKit4(), data = loadGuide()) {
  mkdirSync(join(outDir, "downloads"), { recursive: true });
  mkdirSync(KIT4_DIR, { recursive: true });
  writeFileSync(join(outDir, `${kit.page.slug}.html`), renderCheckPage(kit, data));
  const blank = blankBlocks(kit);
  writeFileSync(join(outDir, BLANK_PATH), docx(blank, { title: kit.blank.title, date: kit.checked }));
  const generated = "<!-- Generated from data/new-tool-check.json by src/toolcheck.mjs. Edit the data, not this file. -->\n\n";
  writeIfChanged(join(KIT4_DIR, "ten-questions.md"), generated + markdown(blank));
  writeIfChanged(join(KIT4_DIR, "example-record.md"), generated.replace("by src/toolcheck.mjs", "by src/toolcheck.mjs, for an invented tool") + markdown(exampleBlocks(kit, data)));
  return [{ file: `${kit.page.slug}.html`, path: `/${kit.page.slug}` }];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pages = renderToolCheck(process.argv[2] || join(ROOT, "site"));
  console.log(`Rendered ${pages.map((p) => p.path).join(", ")}, a blank Word checklist and 2 Markdown files`);
}
