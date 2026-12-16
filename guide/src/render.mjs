#!/usr/bin/env node
// Renders the "Personal or work account?" guide from data/ai-accounts.json.
//
// Output goes to site/ and mirrors the website's src/ layout, so publishing is
// a copy: site/*.html -> website/src/, site/data/ -> website/src/data/,
// site/downloads/ -> website/src/downloads/. The pages use the website's own
// <!-- include: --> partials and its styles.css; build.mjs in the website repo
// resolves them. Zero dependencies, like the website.
//
// Layout principle: the answer and the comparison come first and are visual
// (status pills you can filter and sort); the wording, sources and longer
// guidance sit one click away in <details> sections or on the tool pages.
//
//   node src/render.mjs            render into ./site
//   node src/render.mjs <outDir>   render somewhere else (the tests do this)

import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { xlsx, parseCsv } from "./xlsx.mjs";
import { CHANGES_SLUG, FEED_FILE, FEED_TITLE, renderChangesPage, renderFeed } from "./changes.mjs";

// "on" and "off" in bold where text describes a setting's state. The kits
// use the same file for their pages, Word records and live previews.
export const states = createRequire(import.meta.url)("./states.cjs");
export const boldStates = (html) => states.boldHtml(html);
export const statesJs = () => readFileSync(new URL("./states.cjs", import.meta.url), "utf8").trim();

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SITE_ORIGIN = "https://noxiom.com";

// data-cta tags used on these pages. The website's visit counter only accepts
// tags listed in counter/src/config.js, so these go there when publishing.
export const CTA_TAGS = ["guide-sample", "guide-intake", "guide-register", "guide-data"];

// Pages that already exist on noxiom.com, which these pages may link to.
export const EXISTING_PAGES = ["/", "/about", "/services", "/pricing", "/sample-report", "/contact", "/privacy", "/nl/", "/nl/ai-gebruiksmeting", "/nl/ai-tools-bedrijfsgegevens", "/ai-data-incident", "/pasted-company-data-into-ai", "/ai-tool-check"];

export const HUB_SLUG = "ai-accounts";
// The Dutch counterpart is the site's own article under /nl/ (same research,
// published separately), so this renderer makes no Dutch page of its own.
export const NL_ARTICLE = "/nl/ai-tools-bedrijfsgegevens";

// What a fact means for a firm putting client data in. Every field carries one.
export const TONES = {
  good: { icon: "✓", sr: "In your favour" },
  warning: { icon: "!", sr: "Has a catch" },
  critical: { icon: "✕", sr: "A problem for client data" },
  unknown: { icon: "?", sr: "The vendor doesn't say" },
  neutral: { icon: "", sr: "" },
};
const TONE_RANK = { good: 0, warning: 1, unknown: 2, critical: 3, neutral: 1 };

// Columns of the hub's comparison grid, in order.
const MATRIX_FIELDS = ["training", "contract", "admin", "location"];
const MATRIX_LABELS = {
  training: "Trains on what you type?",
  contract: "Processor agreement with your firm",
  admin: "Your firm controls it",
  location: "Where it's stored",
};

export function loadData(path = join(ROOT, "data", "ai-accounts.json")) {
  return JSON.parse(readFileSync(path, "utf8"));
}

// The last day any fact changed: the last full check, or a correction made
// between checks (data.corrected), whichever is later.
export const lastChanged = (data) => [data.checked, data.corrected].filter(Boolean).sort().pop();

// A tool added after the last full check carries its own check date
// (tool.checked) until the next full check covers it. These say which date
// applies where.
export const toolChecked = (data, tool) => (tool.checked && tool.checked > lastChanged(data) ? tool.checked : null);
export const latestCheck = (data) => [lastChanged(data), ...data.tools.map((t) => toolChecked(data, t))].filter(Boolean).sort().pop();

// Tools checked later than the rest, grouped by date: [{ date, names }].
export function laterChecks(data) {
  const by = new Map();
  for (const t of data.tools) {
    const d = toolChecked(data, t);
    if (d) by.set(d, [...(by.get(d) || []), t.name]);
  }
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, names]) => ({ date, names }));
}

export function listJoin(items, lang = "en") {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${lang === "nl" ? "en" : "and"} ${items.at(-1)}`;
}

// "29 November 2026", or "29 November 2026; DeepL and Grammarly on
// 1 December 2026" when some tools were checked later. For sentences that
// say when the guide's facts were checked.
export function checkedPhrase(data, lang = "en") {
  const later = laterChecks(data).map((c) => `${listJoin(c.names, lang)} ${lang === "nl" ? "op" : "on"} ${humanDate(c.date, lang)}`);
  return [humanDate(lastChanged(data), lang), ...later].join("; ");
}

// ---------------------------------------------------------------- helpers

export function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_NL = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

export function humanDate(iso, lang = "en") {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${(lang === "nl" ? MONTHS_NL : MONTHS_EN)[m - 1]} ${y}`;
}

// Citation tokens are written inline as [[cite:id]] and numbered per page in
// order of first appearance, after the whole page has been assembled.
export const cite = (ids = []) => ids.map((id) => `[[cite:${id}]]`).join("");

export function fill(template, slots) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    if (!(name in slots)) throw new Error(`template slot {{${name}}} has no value`);
    return slots[name];
  });
}

export function resolveCitations(html, data, lang = "en") {
  const byId = new Map(data.sources.map((s) => [s.id, s]));
  const order = [];
  const number = (id) => {
    if (!byId.has(id)) throw new Error(`unknown source id: ${id}`);
    let i = order.indexOf(id);
    if (i === -1) i = order.push(id) - 1;
    return i + 1;
  };
  const label = lang === "nl" ? "Bron" : "Source";
  const body = html.replace(/(?:\[\[cite:[\w-]+\]\])+/g, (run) => {
    const ids = [...run.matchAll(/\[\[cite:([\w-]+)\]\]/g)].map((m) => m[1]);
    const links = ids.map((id) => {
      const n = number(id);
      return `<a href="#src-${n}" aria-label="${label} ${n}">${n}</a>`;
    });
    return `<sup class="cite">${links.join(", ")}</sup>`;
  });
  const items = order.map((id, i) => {
    const s = byId.get(id);
    const dated = s.page_date
      ? lang === "nl" ? ` Pagina gedateerd ${humanDate(s.page_date, "nl")}.` : ` Page dated ${humanDate(s.page_date)}.`
      : "";
    const checked = lang === "nl" ? `Gecontroleerd ${humanDate(s.checked, "nl")}.` : `Checked ${humanDate(s.checked)}.`;
    return `<li id="src-${i + 1}"><a href="${esc(s.url)}" rel="noopener">${esc(s.publisher)}: ${esc(s.title)}</a>.${dated} ${checked}</li>`;
  });
  return body.replace("<!-- sources-list -->", `<ol class="guide-sources">\n${items.join("\n")}\n</ol>`);
}

const accountTag = (account, lang = "en") =>
  account === "work"
    ? `<span class="tag tag-work">${lang === "nl" ? "Zakelijk" : "Work"}</span>`
    : `<span class="tag tag-personal">${lang === "nl" ? "Persoonlijk" : "Personal"}</span>`;

// A status pill: icon (colour) + label (text). Never colour alone.
export function pill(text, tone) {
  const t = TONES[tone];
  if (!t) throw new Error(`unknown tone: ${tone}`);
  const icon = t.icon ? `<span class="pill-icon" aria-hidden="true">${t.icon}</span>` : "";
  const sr = t.sr ? `<span class="visually-hidden">${t.sr}: </span>` : "";
  return `<span class="pill pill-${tone}">${icon}${sr}${esc(text)}</span>`;
}

const verdictTone = (status) => (status === "conditional" ? "good" : "critical");
const verdictLabel = (status) => (status === "conditional" ? "With conditions" : "Keep it out");
const verdictPill = (status) => pill(verdictLabel(status), verdictTone(status));

const allPlans = (data) => data.tools.flatMap((t) => t.plans.map((p) => ({ tool: t, plan: p })));
const planHref = (tool, plan) => `/${tool.slug}#plan-${plan.id}`;
const shortTitle = (tool) => tool.page_title.split(":")[0];

export function jsonLd(objects) {
  return objects
    .map((o) => `<script type="application/ld+json">\n${JSON.stringify(o, null, 2).replaceAll("</", "<\\/")}\n</script>`)
    .join("\n");
}

export const publisher = (data) => ({
  "@type": "Organization",
  name: data.publisher.name,
  url: data.publisher.url,
  logo: { "@type": "ImageObject", url: `${SITE_ORIGIN}/img/logo.png` },
});

// The founder, as the same entity the site's structured data declares.
export const founder = (data) => ({ "@type": "Person", "@id": data.author.id, name: data.author.name, url: data.author.url });

export function faqLd(items) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

function articleLd(data, { headline, description, url, lang = "en" }) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline,
    description,
    url,
    mainEntityOfPage: url,
    inLanguage: lang,
    datePublished: data.changelog[data.changelog.length - 1].date,
    dateModified: [latestCheck(data), data.changelog[0].date].sort().pop(),
    author: founder(data),
    publisher: publisher(data),
    isAccessibleForFree: true,
  };
}

// Questions as click-to-open items; the text stays in the page for search
// engines and assistants.
export function faqHtml(items) {
  return `<div class="guide-accordion">\n${items
    .map((f) => `<details class="guide-faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}${cite(f.sources)}</p></details>`)
    .join("\n")}\n</div>`;
}

const legend = () => `<p class="guide-legend">
  ${pill("In your favour", "good")}
  ${pill("Has a catch", "warning")}
  ${pill("A problem for client data", "critical")}
  ${pill("The vendor doesn't say", "unknown")}
</p>`;

// ---------------------------------------------------------------- hub blocks

function matrix(data) {
  const rows = allPlans(data).map(({ tool, plan }, i) => {
    const cells = MATRIX_FIELDS.map((id) => {
      const f = plan.fields[id];
      return `  <td data-label="${esc(MATRIX_LABELS[id])}" data-sort="${TONE_RANK[f.tone]}">${pill(f.short, f.tone)}</td>`;
    });
    return `<tr data-account="${plan.account}" data-tool="${tool.id}" data-order="${i}">
  <td data-label="Account" data-sort="${i}"><span class="matrix-account">${accountTag(plan.account)}<a href="${planHref(tool, plan)}">${esc(plan.name)}</a></span></td>
${cells.join("\n")}
  <td data-label="Client data in it?" data-sort="${TONE_RANK[verdictTone(plan.verdict.status)]}">${verdictPill(plan.verdict.status)}</td>
</tr>`;
  });
  const sortHead = (label, col) =>
    `<th scope="col" class="sortable" aria-sort="none"><button type="button" class="sort" data-col="${col}">${esc(label)}<span class="sort-mark" aria-hidden="true"></span></button></th>`;
  const heads = [
    sortHead("Account", 0),
    ...MATRIX_FIELDS.map((id, i) => sortHead(MATRIX_LABELS[id], i + 1)),
    sortHead("Client data in it?", MATRIX_FIELDS.length + 1),
  ];
  const toolChips = data.tools
    .map((t) => `<button type="button" data-tool="${t.id}" aria-pressed="false">${esc(t.name.replace("Microsoft ", ""))}</button>`)
    .join("\n    ");
  return `<div class="guide-controls" id="matrixControls" hidden>
  <div class="guide-filter" role="group" aria-label="Account type">
    <button type="button" data-account="all" aria-pressed="true">All accounts</button>
    <button type="button" data-account="personal" aria-pressed="false">Personal</button>
    <button type="button" data-account="work" aria-pressed="false">Work</button>
  </div>
  <div class="guide-filter" role="group" aria-label="Tool">
    <button type="button" data-tool="all" aria-pressed="true">All tools</button>
    ${toolChips}
  </div>
</div>
<div class="report-table-wrap">
<table class="report-table guide-matrix" id="matrix">
<caption class="visually-hidden">AI account types compared. Select a column heading to sort.</caption>
<thead><tr>${heads.join("")}</tr></thead>
<tbody>
${rows.join("\n")}
</tbody>
</table>
</div>
${legend()}`;
}

function toolLinks(data, current) {
  return `<nav class="guide-chips" aria-label="Tool pages">\n${data.tools
    .filter((t) => !current || t.id !== current.id)
    .map((t) => `<a href="/${t.slug}">${esc(shortTitle(t))} &rarr;</a>`)
    .join("\n")}\n</nav>`;
}

// ---------------------------------------------------------------- tool blocks

const CARD_FIELDS = ["training", "contract", "admin", "location", "retention", "human_review"];

function planCards(data, tool) {
  const label = Object.fromEntries(data.fields.map((f) => [f.id, f.label]));
  return `<div class="guide-plans guide-plans-${tool.plans.length}">\n${tool.plans
    .map((p) => {
      const rows = CARD_FIELDS.map((id) => {
        const f = p.fields[id];
        return `    <div class="plan-row"><dt>${esc(label[id])}</dt><dd>${pill(f.short, f.tone)}</dd></div>`;
      });
      return `<article class="plan-card plan-${p.account}" id="plan-${p.id}">
  <div class="plan-head">${accountTag(p.account)}<h3>${esc(p.name)}</h3></div>
  <p class="plan-verdict"><span class="plan-verdict-label">Client data in it?</span> ${verdictPill(p.verdict.status)}</p>
  <p class="plan-why">${esc(p.verdict.text)}${cite(p.verdict.sources || [])}</p>
  <dl class="plan-rows">
${rows.join("\n")}
  </dl>
  <p class="plan-price"><span>Price</span> ${esc(p.fields.price.short)}</p>
</article>`;
    })
    .join("\n")}\n</div>
${legend()}`;
}

// A cell's first sentence, and the rest. Abbreviations don't end a sentence.
export function firstSentence(text) {
  const end = /[.!?](?=\s+[A-Z0-9"\u201c(])/g;
  let m;
  while ((m = end.exec(text))) {
    const head = text.slice(0, m.index + 1);
    if (/\b(?:e\.g|i\.e|etc|vs|approx|incl|U\.S|No)\.$/i.test(head)) continue;
    return [head, text.slice(m.index + 1).trim()];
  }
  return [text, ""];
}

// The comparison at a glance: each cell shows its verdict and first sentence;
// the rest of the cell and its sources open per row, from "Details and
// sources" in the row heading (a <details>: no script, and the stylesheet
// shows the rest of that row's cells while it is open). The training row is
// marked data-open-on-arrival: the website opens it when someone lands on the
// comparison from a link (home page, search, free resources), so its click
// path shows at once; browsing the page, every row starts at a glance.
const OPEN_ON_ARRIVAL = new Set(["training"]);

function sideBySide(data, tool) {
  const head = tool.plans
    .map((p) => `<th scope="col">${accountTag(p.account)} ${esc(p.short_name)}</th>`)
    .join("");
  const rows = data.fields.map((field) => {
    let folded = false;
    const cells = tool.plans.map((p) => {
      const v = p.fields[field.id];
      const [lead, rest] = firstSentence(v.text);
      if (rest) folded = true;
      const tail = rest ? ` <span class="cell-rest">${esc(rest)}${cite(v.sources)}</span>` : cite(v.sources);
      return `<td data-label="${esc(p.short_name)}">${pill(v.short, v.tone)} <span class="cell-lead">${esc(lead)}</span>${tail}</td>`;
    });
    const more = folded
      ? `<details class="row-more"${OPEN_ON_ARRIVAL.has(field.id) ? " data-open-on-arrival" : ""}><summary>Details<span class="visually-hidden"> and sources: ${esc(field.label)}</span></summary></details>`
      : "";
    return `<tr id="compare-${field.id}"><th scope="row"><span class="row-label">${esc(field.label)}</span>${more}</th>${cells.join("")}</tr>`;
  });
  return `<div class="report-table-wrap">
<table class="report-table guide-compare guide-cols-${tool.plans.length}">
<thead><tr><th scope="col"><span class="visually-hidden">Question</span></th>${head}</tr></thead>
<tbody>
${rows.join("\n")}
</tbody>
</table>
</div>`;
}

const list = (items) => `<ul class="report-list">\n${items.map((i) => `<li>${esc(i)}</li>`).join("\n")}\n</ul>`;

// How to switch training off, per plan: the default, who can switch it,
// the vendor's own clicks, and what to do where there is no switch.
function switchOff(data, tool) {
  const cards = tool.plans.map((p) => {
    const sw = p.switch_off;
    const f = p.fields.training;
    const steps = sw.steps.length ? `\n  <ol class="switch-steps">${sw.steps.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>` : "";
    const note = sw.note ? `\n  <p class="switch-note">${esc(sw.note)}</p>` : "";
    return `<article class="switch-card plan-${p.account}" id="switch-${p.id}">
  <div class="plan-head">${accountTag(p.account)}<h3>${esc(p.name)}</h3></div>
  <p class="switch-summary">${pill(f.short, f.tone)} <span>${esc(sw.summary)}${cite(sw.sources)}</span></p>${steps}${note}
</article>`;
  });
  return `<div class="switch-plans">\n${cards.join("\n")}\n</div>`;
}

// The dates this page's facts were last read on the vendor's live pages:
// one date, or the general date plus what was re-read later.
function checkedLine(data, tool) {
  const label = Object.fromEntries(data.fields.map((f) => [f.id, f.label]));
  const by = new Map();
  const add = (date, what) => by.set(date, new Set([...(by.get(date) || []), what]));
  for (const p of tool.plans) {
    for (const [id, f] of Object.entries(p.fields)) add(f.checked, `"${label[id]}"`);
    if (p.switch_off) add(p.switch_off.checked, "the switch-off steps");
  }
  const dates = [...by.keys()].sort();
  const t = (d) => `<time datetime="${d}">${humanDate(d)}</time>`;
  const first = `Checked and confirmed against ${esc(tool.vendor)}'s live pages on <strong>${t(dates[0])}</strong>`;
  const later = dates.slice(1).map((d) => `${esc(listJoin([...by.get(d)]))} on <strong>${t(d)}</strong>`);
  return `<p class="guide-checked">${[first, ...later].join("; ")}.</p>`;
}

// What the vendor doesn't state for this tool: every fact marked unknown,
// linked to its row in the full comparison, plus the known gaps tagged
// with this tool, linked to the hub's list.
function notKnown(data, tool) {
  const label = Object.fromEntries(data.fields.map((f) => [f.id, f.label]));
  const facts = data.fields
    .filter((field) => field.id !== "price")
    .flatMap((field) => {
      const plans = tool.plans.filter((p) => p.fields[field.id].tone === "unknown");
      if (!plans.length) return [];
      return [`<li><a href="#compare-${field.id}">${esc(label[field.id])}</a>: ${esc(plans.map((p) => p.short_name).join("; "))}</li>`];
    });
  const gaps = data.known_gaps
    .filter((g) => g.tools.includes(tool.id))
    .map((g) => `<li>${esc(g.text)} <a href="/${HUB_SLUG}#gaps">All gaps &rarr;</a></li>`);
  const items = [...facts, ...gaps];
  if (!items.length) return `<p class="guide-unknown-none">Not known yet: nothing. ${esc(tool.vendor)}'s pages state every point this page covers.</p>`;
  return `<div class="guide-unknown" id="not-known">
  <p class="guide-unknown-head"><strong>Not known yet</strong> <span>${esc(tool.vendor)}'s pages don't state these, so we say "not stated" rather than guess:</span></p>
  <ul>
${items.join("\n")}
  </ul>
</div>`;
}

// The hub's version of both: the dates across all tools, and how many
// points each tool's vendor leaves open, linked to that tool's list.
function hubCheckedLine(data) {
  const label = Object.fromEntries(data.fields.map((f) => [f.id, f.label]));
  const by = new Map();
  const add = (date, what) => by.set(date, new Set([...(by.get(date) || []), what]));
  for (const t of data.tools)
    for (const p of t.plans) {
      for (const [id, f] of Object.entries(p.fields)) add(f.checked, `"${label[id]}"`);
      if (p.switch_off) add(p.switch_off.checked, "the switch-off steps");
    }
  const dates = [...by.keys()].sort();
  const t = (d) => `<time datetime="${d}">${humanDate(d)}</time>`;
  const first = `Checked and confirmed against the vendors' live pages on <strong>${t(dates[0])}</strong>`;
  const later = dates.slice(1).map((d) => `${esc(listJoin([...by.get(d)]))} on <strong>${t(d)}</strong>`);
  return `<p class="guide-checked">${[first, ...later].join("; ")}, for all ${data.tools.length} tools.</p>`;
}

function hubNotKnown(data) {
  const counts = data.tools
    .map((t) => {
      const facts = data.fields
        .filter((f) => f.id !== "price")
        .filter((f) => t.plans.some((p) => p.fields[f.id].tone === "unknown")).length;
      const gaps = data.known_gaps.filter((g) => g.tools.includes(t.id)).length;
      return { t, n: facts + gaps };
    })
    .filter((x) => x.n > 0);
  const links = counts.map(({ t, n }) => `<a href="/${t.slug}#not-known">${esc(t.name)} (${n})</a>`);
  return `<p class="guide-unknown-head"><strong>Not known yet</strong> <span>Points the vendors don't state, listed near the top of each tool page: ${listJoin(links)}. <a href="#gaps">What we couldn't confirm</a>.</span></p>`;
}

// Which account is this? What a user can see on screen, what the vendor
// says about sharing one login, and whether the training setting follows
// the account to every device. Every line cites the vendor's page.
function accountBlock(data, tool) {
  const a = tool.account;
  const signs = a.signs.map((x) => `<li>${esc(x.text)}${cite(x.sources)}</li>`).join("\n");
  return `<h3 id="signs">What you see on screen</h3>
<ul class="report-list">
${signs}
</ul>
<h3 id="sharing">One login for everyone?</h3>
<p>${esc(a.sharing.text)}${cite(a.sharing.sources)}</p>
<h3 id="devices">Does the setting follow you to every device?</h3>
<p>${esc(a.devices.text)}${cite(a.devices.sources)}</p>`;
}

// The hub's chips to each tool's "how to tell" section.
function tellLinks(data) {
  return `<nav class="guide-chips" aria-label="How to tell, per tool">\n${data.tools
    .map((t) => `<a href="/${t.slug}#tell">${esc(t.name)} &rarr;</a>`)
    .join("\n")}\n</nav>`;
}

function changelogHtml(data) {
  return `<ul class="report-list">\n${data.changelog
    .map((c) => `<li><strong>${humanDate(c.date)}:</strong> ${esc(c.change)}</li>`)
    .join("\n")}\n</ul>`;
}

// ---------------------------------------------------------------- pages

// The name of a page's generated include on the website (breadcrumb at the
// top, "More in this topic" at the end): its path with "/" as "-". The
// website's free-resources index writes src/partials/res-<key>-top.html and
// res-<key>-more.html for every page it lists.
export const resKey = (slug) => slug.replace(/^\//, "").replaceAll("/", "-");

function common(data) {
  const plans = allPlans(data);
  return {
    guide_css: readFileSync(join(ROOT, "templates", "guide.css"), "utf8").trim(),
    guide_js: readFileSync(join(ROOT, "templates", "guide.js"), "utf8").trim(),
    checked_human: humanDate(data.checked),
    checked_iso: data.checked,
    // A correction between full checks shows next to the check date.
    corrected_note:
      lastChanged(data) > data.checked
        ? `<span>Corrected <strong><time datetime="${data.corrected}">${humanDate(data.corrected)}</time></strong></span>`
        : "",
    // Tools added after the last full check, with the day they were checked.
    added_note: laterChecks(data)
      .map((c) => `<span>${esc(listJoin(c.names))} added <strong><time datetime="${c.date}">${humanDate(c.date)}</time></strong></span>`)
      .join("\n              "),
    tool_count: String(data.tools.length),
    plan_count: String(plans.length),
    hub_url: `/${HUB_SLUG}`,
    nl_url: NL_ARTICLE,
    changes_url: `/${CHANGES_SLUG}`,
    feed_url: `/${FEED_FILE}`,
    feed_title: esc(FEED_TITLE),
  };
}

// The personal-account card says to keep client data out. A personal plan
// whose verdict says otherwise is named under it, so the card never
// contradicts the comparison.
function personalException(data) {
  const out = data.tools.flatMap((t) =>
    t.plans
      .filter((p) => p.account === "personal" && p.verdict.status !== "not-for-client-data")
      .map((p) => `<a href="/${t.slug}#plan-${p.id}">${esc(p.name)}</a> (${verdictLabel(p.verdict.status).toLowerCase()})`),
  );
  if (!out.length) return "";
  return `<span class="versus-except">${out.length === 1 ? "The exception" : "Exceptions"}: ${listJoin(out)}</span>`;
}

function renderHub(data) {
  const url = `${SITE_ORIGIN}/${HUB_SLUG}`;
  const description =
    "ChatGPT, Copilot, DeepL, Grammarly, Notion AI and more handle business data differently per account. A sourced, dated guide for small firms.";
  const ld = [
    articleLd(data, { headline: data.title, description, url }),
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      name: "AI accounts and business data",
      description: data.description,
      url,
      license: data.license.url,
      isAccessibleForFree: true,
      creator: publisher(data),
      dateModified: latestCheck(data),
      version: data.version,
      keywords: ["ChatGPT", "Microsoft Copilot", "Gemini", "Claude", "DeepSeek", "DeepL", "Grammarly", "Notion AI", "Perplexity", "GDPR", "data processing agreement", "model training", "data retention"],
      distribution: [{ "@type": "DataDownload", encodingFormat: "application/json", contentUrl: data.urls.data }],
    },
    faqLd(data.hub_faq),
  ];
  const html = fill(readFileSync(join(ROOT, "templates", "hub.html"), "utf8"), {
    res_key: resKey(HUB_SLUG),
    ...common(data),
    seo_title: "Personal vs work AI accounts: your business data",
    meta_description: description,
    canonical: url,
    title: esc(data.title),
    jsonld: jsonLd(ld),
    matrix: matrix(data),
    tool_links: toolLinks(data),
    personal_exception: personalException(data),
    faq: faqHtml(data.hub_faq),
    known_gaps: list(data.known_gaps.map((g) => g.text)),
    hub_checked_line: hubCheckedLine(data),
    tell_links: tellLinks(data),
    hub_not_known: hubNotKnown(data),
    changelog: changelogHtml(data),
    data_url: "/data/ai-accounts.json",
    register_url: "/downloads/ai-accounts-register.xlsx",
  });
  return boldStates(resolveCitations(html, data));
}

function renderTool(data, tool) {
  const url = `${SITE_ORIGIN}/${tool.slug}`;
  const ld = [
    articleLd(data, { headline: tool.page_title, description: tool.meta_description, url }),
    faqLd(tool.faq),
    // The breadcrumb (visible and BreadcrumbList) comes from the website's
    // free-resources index, through the res-<page>-top include.
  ];
  const work = tool.plans.some((p) => p.account === "work");
  const own = toolChecked(data, tool);
  const html = fill(readFileSync(join(ROOT, "templates", "tool.html"), "utf8"), {
    res_key: resKey(tool.slug),
    ...common(data),
    // A tool added after the last full check shows its own check date.
    ...(own ? { checked_human: humanDate(own), checked_iso: own, corrected_note: "" } : {}),
    seo_title: esc(tool.seo_title),
    meta_description: esc(tool.meta_description),
    canonical: url,
    title: esc(tool.page_title),
    vendor: esc(tool.vendor),
    tool_name: esc(tool.name),
    summary: esc(tool.summary),
    jsonld: jsonLd(ld),
    plan_cards: planCards(data, tool),
    switch_off: switchOff(data, tool),
    checked_line: checkedLine(data, tool),
    not_known: notKnown(data, tool),
    side_by_side: sideBySide(data, tool),
    how_to_tell: list(tool.how_to_tell),
    account_block: accountBlock(data, tool),
    admin_heading: work ? "What an admin should check" : "What to decide",
    admin_checks: list(tool.admin_checks),
    incident_note: `${esc(tool.incident_note)}${cite(tool.incident_sources)}`,
    faq: faqHtml(tool.faq),
    other_tools: toolLinks(data, tool),
  });
  return boldStates(resolveCitations(html, data));
}

// The accounts register as a spreadsheet, from the CSV template (the source).
export function registerXlsx(data) {
  const rows = parseCsv(readFileSync(join(ROOT, "downloads", "ai-accounts-register.csv"), "utf8"));
  return xlsx(rows, {
    sheet: "AI accounts register",
    title: "AI accounts register",
    date: data.checked,
    widths: [22, 14, 26, 22, 30, 32, 30, 30, 26, 26, 14, 30],
    examples: 4,
  });
}

// Every page this renderer produces, as { file, path } pairs. The changes
// page cites no sources itself: each change links to its tool page.
export function pageList(data) {
  return [
    { file: `${HUB_SLUG}.html`, path: `/${HUB_SLUG}` },
    ...data.tools.map((t) => ({ file: `${t.slug}.html`, path: `/${t.slug}` })),
    { file: `${CHANGES_SLUG}.html`, path: `/${CHANGES_SLUG}`, cites: false },
  ];
}

// The dataset as published at /data/ai-accounts.json: the source file, to the
// letter, without the line that says when the next check is due. That date is
// a working note for whoever runs the check (src/stale.mjs reads it); the
// published file and the pages state only the dates things were checked.
export function publishedData(text) {
  const line = /^[ \t]*"next_review":[ \t]*"\d{4}-\d{2}-\d{2}",[ \t]*\r?\n/gm;
  const found = text.match(line) || [];
  if (found.length !== 1) throw new Error(`expected one top-level next_review line in the dataset, found ${found.length}`);
  const out = text.replace(line, "");
  if ("next_review" in JSON.parse(out)) throw new Error("next_review is still in the published dataset");
  return out;
}

export function render(outDir = join(ROOT, "site"), data = loadData()) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, "data"), { recursive: true });
  mkdirSync(join(outDir, "downloads"), { recursive: true });

  writeFileSync(join(outDir, `${HUB_SLUG}.html`), renderHub(data));
  for (const tool of data.tools) writeFileSync(join(outDir, `${tool.slug}.html`), renderTool(data, tool));
  writeFileSync(join(outDir, `${CHANGES_SLUG}.html`), renderChangesPage(data));
  writeFileSync(join(outDir, FEED_FILE), renderFeed(data));

  writeFileSync(join(outDir, "data", "ai-accounts.json"), publishedData(readFileSync(join(ROOT, "data", "ai-accounts.json"), "utf8")));
  // The CSV stays at its old address for anyone who saved the link; pages link the Excel file.
  copyFileSync(join(ROOT, "downloads", "ai-accounts-register.csv"), join(outDir, "downloads", "ai-accounts-register.csv"));
  writeFileSync(join(outDir, "downloads", "ai-accounts-register.xlsx"), registerXlsx(data));
  return pageList(data);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2] || join(ROOT, "site");
  const pages = render(out);
  console.log(`Rendered ${pages.length} pages into ${out}`);
  for (const p of pages) console.log(`  ${p.path}`);
}
