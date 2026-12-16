#!/usr/bin/env node
// Renders kit 5, "AI tool request":
//   site/free/ai-tools/request-a-tool.html   the page: the employee's request
//                                            and, opened from its link, the
//                                            decision page
//
// The texts live in data/tool-request.json. The facts come from the AI
// accounts guide's dataset, read in place: only the slice the page needs
// (each plan's short values, tones, dates and sources, the verdict's
// "depends on" text, the switch-off steps and the tool's admin checks) is
// written into the page, never the whole dataset.
//
//   node src/toolrequest.mjs [outDir]

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, GUIDE_DIR, tpl, guideTpl, loadGuide, articleLd, choiceList, resKey } from "./render.mjs";

const guide = await import(pathToFileURL(join(GUIDE_DIR, "src", "render.mjs")).href);
const { esc, humanDate, fill, jsonLd, faqLd, faqHtml, TONES, SITE_ORIGIN, HUB_SLUG, states } = guide;

export const loadKit5 = () => JSON.parse(readFileSync(join(ROOT, "data", "tool-request.json"), "utf8"));
// The facts a request shows, in the guide's order; the price is shown apart.
export const FACT_FIELDS = ["training", "retention", "human_review", "location", "contract", "admin"];
// Gzip budget for the whole page (proposal, 11 Dec 2026: under 25 KB).
export const BUDGET_GZIP = 25 * 1024;

const mark = (s) => states.markText(s);

// An admin check written for one plan of a tool ("Enterprise only: ...",
// "Enterprise: ...") applies to the plans with that name; the others apply
// to every plan of the tool.
export function checkScope(tool, text) {
  const m = /^([A-Z][\w ]*?)(?: only)?:/.exec(text);
  if (!m) return null;
  const plans = tool.plans.filter((p) => p.short_name.split(/,\s*/).includes(m[1]));
  return plans.length ? plans.map((p) => p.id) : null;
}

// The slice of the guide the page carries, with short keys. Sources are not
// in it: each plan links to its card on the guide's tool page, which has the
// full text, every source and its date (and keeps the page within budget).
export function presets(data) {
  const tools = data.tools.map((t) => ({
    i: t.id,
    n: t.name,
    v: t.vendor,
    s: `/${t.slug}`,
    k: t.admin_checks.map((c) => [mark(c), checkScope(t, c)]),
    p: t.plans.map((p) => ({
      i: p.id,
      n: p.short_name,
      a: p.account,
      f: Object.fromEntries(FACT_FIELDS.map((id) => {
        const f = p.fields[id];
        return [id, [mark(f.short), f.tone, f.checked]];
      })),
      pr: [p.fields.price.short, p.fields.price.checked],
      vs: p.verdict.status,
      vt: mark(p.verdict.text),
      so: p.switch_off && p.switch_off.steps.length ? p.switch_off.steps.map(mark) : [],
    })),
  }));
  return tools;
}

// The page's script reads only some of the texts (the rest are in the HTML):
// ship those, found by name in the two scripts.
export function scriptTexts(texts) {
  const js = tpl("toolrequest-logic.js") + tpl("toolrequest.js");
  const used = new Set([...js.matchAll(/\bT\.(\w+)/g)].map((m) => m[1]));
  const out = Object.fromEntries(Object.entries(texts).filter(([k]) => used.has(k)));
  // The long labels of what goes in are in the HTML; the script needs the
  // short words for the text.
  out.data = texts.data.map(([id, , short]) => [id, short]);
  return out;
}

// Full-line comments out of an inlined script: they are for the repository.
export const stripComments = (js) => js.replace(/^[ \t]*\/\/.*\n/gm, "").replace(/^[ \t]+/gm, "").trim();

export function pageData(kit, data, lang = "en") {
  const tools = presets(data);
  return {
    v: kit.version,
    g: data.version,
    gc: data.checked,
    nr: data.next_review,
    ch: data.changelog.map((c) => [c.version, c.date]),
    fields: FACT_FIELDS,
    tones: Object.fromEntries(Object.entries(TONES).filter(([k]) => k !== "neutral").map(([k, t]) => [k, [t.icon, t.sr]])),
    notRecord: kit.page.not_a_record,
    T: scriptTexts(kit[lang]),
    tools,
  };
}

// ---------------------------------------------------------------- CSS
// guide.css and kit.css style every kit; this page uses a part of them. Keep
// a rule when one of its selectors names only classes and ids the page or
// its script uses, so the page carries only the CSS it needs.
export function pruneCss(css, used) {
  const keepSelector = (sel) => [...sel.matchAll(/[.#](-?[A-Za-z_][\w-]*)/g)].every((m) => used.has(m[1]));
  const walk = (text) => {
    let out = "";
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open === -1) break;
      const head = text.slice(i, open).trim();
      // Find the matching close brace.
      let depth = 1;
      let j = open + 1;
      while (j < text.length && depth) {
        if (text[j] === "{") depth++;
        else if (text[j] === "}") depth--;
        j++;
      }
      const body = text.slice(open + 1, j - 1);
      if (head.startsWith("@media") || head.startsWith("@supports")) {
        const inner = walk(body);
        if (inner.trim()) out += `${head} {\n${inner}}\n`;
      } else if (head.startsWith("@")) {
        out += `${head} {${body}}\n`;
      } else if (head.split(",").some(keepSelector)) {
        out += `${head} {${body.trim()}}\n`;
      }
      i = j;
    }
    return out;
  };
  return walk(css.replace(/\/\*[\s\S]*?\*\//g, ""));
}

// ---------------------------------------------------------------- the page

const input = (attrs, max = 200) => `<input type="text" class="kit-input" autocomplete="off" spellcheck="false" maxlength="${max}" ${attrs} />`;

export function renderRequestPage(kit, data, lang = "en") {
  const p = kit.page;
  const t = kit[lang];
  const url = `${SITE_ORIGIN}/${p.path}`;
  const ld = [articleLd(kit, data, { headline: p.title, description: p.meta_description, url }), faqLd(p.faq)];
  const field = (key, ph, id = "") => input(`data-f="${key}"${id ? ` id="${id}"` : ""} placeholder="${esc(ph)}"`);
  const slots = {
    res_key: resKey(p.path),
    seo_title: esc(p.seo_title),
    meta_description: esc(p.meta_description),
    canonical: url,
    title: esc(p.title),
    lead: esc(p.lead),
    jsonld: jsonLd(ld),
    checked_iso: kit.checked,
    checked_human: humanDate(kit.checked),
    guide_url: `/${HUB_SLUG}`,
    guide_version: esc(data.version),
    guide_checked_iso: data.checked,
    guide_checked_human: humanDate(data.checked),
    version: esc(kit.version),
    privacy: esc(p.privacy),
    link_note: esc(p.link_note),
    not_a_record: esc(p.not_a_record),
    audit_line: esc(p.audit_line),
    tool_chips: choiceList("tr-tool", "radio", [...data.tools.map((x) => [x.id, x.name]), ["other", t.other]], false),
    other_fields: [
      [t.other_tool, field("ot", "")],
      [t.other_vendor, field("ov", "")],
      [t.other_plan, field("op", "")],
    ].map(([l, i]) => `<label class="kit-field"><span class="kit-hint">${esc(l)}</span>${i}</label>`).join(""),
    for_input: field("f", t.for_placeholder),
    data_rows: choiceList("tr-data", "checkbox", t.data.map(([id, label]) => [id, label]), true),
    who_chips: choiceList("tr-who", "radio", t.who, false),
    team_input: input(`data-f="n" id="tr-team" placeholder="${esc(t.team_placeholder)}" aria-label="${esc(t.team_placeholder)}" hidden`),
    seats_input: input(`data-f="s" inputmode="numeric" placeholder="5"`, 5),
    paid_chips: choiceList("tr-paid", "radio", t.paid, false),
    quote_input: field("q", ""),
    instead_input: field("i", t.instead_placeholder),
    using_chips: choiceList("tr-using", "radio", t.using, false),
    from_input: field("fr", t.from_placeholder),
    to_input: field("to", t.to_placeholder),
    decision_rows: choiceList("tr-decision", "radio", t.decisions, true),
    extra_input: input(`id="tr-d-extra"`, 300),
    may_input: input(`id="tr-d-may"`, 400),
    never_input: input(`id="tr-d-never"`, 400),
    review_input: `<input type="date" class="kit-input" autocomplete="off" id="tr-d-review" />`,
    by_input: input(`id="tr-d-by" placeholder="${esc(t.by_placeholder)}"`),
    faq: faqHtml(p.faq),
    changelog: `<ul class="report-list">\n${kit.changelog.map((c) => `<li><strong>${humanDate(c.date)}:</strong> ${esc(c.change)}</li>`).join("\n")}\n</ul>`,
    kit_data: JSON.stringify(pageData(kit, data, lang)).replaceAll("</", "<\\/"),
    logic_js: stripComments(tpl("toolrequest-logic.js")),
    docx_js: stripComments(tpl("docx-core.js")),
    page_js: stripComments(tpl("toolrequest.js")),
  };
  // Every other slot is a label from the language's texts.
  const page = tpl("toolrequest.html");
  for (const [, name] of page.matchAll(/\{\{(\w+)\}\}/g)) if (!(name in slots) && name !== "css" && typeof t[name] === "string") slots[name] = esc(t[name]);
  const draft = fill(page, { ...slots, css: "" });
  const used = new Set(draft.replace(/<style>[\s\S]*?<\/style>/, "").match(/[A-Za-z_][\w-]*/g));
  // Classes the script builds from parts: "pill-" + tone.
  for (const tone of Object.keys(TONES)) used.add(`pill-${tone}`);
  const css = pruneCss([guideTpl("guide.css"), tpl("kit.css"), tpl("toolrequest.css")].join("\n"), used);
  // Indentation is for the template; the page goes out without it.
  return fill(page, { ...slots, css: css.trim() }).replace(/^[ \t]+/gm, "");
}

export function renderToolRequest(outDir = join(ROOT, "site"), kit = loadKit5(), data = loadGuide()) {
  const file = join(outDir, `${kit.page.path}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, renderRequestPage(kit, data));
  return [{ file: `${kit.page.path}.html`, path: `/${kit.page.path}` }];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pages = renderToolRequest(process.argv[2] || join(ROOT, "site"));
  console.log(`Rendered ${pages.map((p) => p.path).join(", ")}`);
}
