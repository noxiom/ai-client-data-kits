#!/usr/bin/env node
// The guide's change log as a page (/ai-accounts-changes), an Atom feed
// (/ai-accounts-changes.xml) and a monthly LinkedIn draft. All three come
// from data.changelog: each entry has a date, version, kind, title, the full
// `change` text (shown on the hub) and one-sentence `items`, each tagged with
// the tools and fields it is about.
//
//   node src/changes.mjs linkedin [--since YYYY-MM-DD]   print the LinkedIn draft
//
// render.mjs writes the page and the feed with everything else.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  ROOT, SITE_ORIGIN, HUB_SLUG, esc, humanDate, fill, jsonLd, publisher, founder, boldStates, listJoin, lastChanged, laterChecks, loadData, resKey,
} from "./render.mjs";

export const CHANGES_SLUG = "ai-accounts-changes";
export const FEED_FILE = `${CHANGES_SLUG}.xml`;
export const FEED_TITLE = "What changed: AI tools and your business data";
// The day the page and the feed were first published (guide 2.0.1).
export const CHANGES_PUBLISHED = "2026-12-01";

// Changes about these fields stay off the page, the feed and the LinkedIn
// draft. Price: these follow what tools do with data, not what they cost; a
// price is shown, with its source, on its tool page. The hub's change log, the
// open data and the repository keep the full record.
export const LEFT_OUT_FIELDS = ["price"];

// Wording that is about money. An item that uses it must be tagged with the
// price field, so it can't reach the feed by accident.
export const PRICE_WORDS = /\b(prices?|priced|pricing|costs?|billed|billing|pay-as-you-go|fees?|discounts?|cheaper|per (user|seat|member|month|year))\b|[€$£]/i;

export const KINDS = {
  first: "First version",
  check: "Full check",
  correction: "Corrections",
  added: "Tools added",
  editorial: "No vendor facts changed",
};

// Short labels for the guide's fields, as tags on each change.
export const FIELD_TAGS = {
  training: "Training",
  retention: "Retention",
  human_review: "People reading it",
  location: "Storage",
  contract: "Contract",
  admin: "Admin control",
  price: "Price",
};

export const entryId = (c) => `v${c.version.replaceAll(".", "-")}`;
export const shown = (item) => !item.fields.some((f) => LEFT_OUT_FIELDS.includes(f));

// The entries as published: left-out items removed, and entries with nothing
// left dropped. Newest first, like the data.
export function changes(data) {
  return data.changelog
    .map((c) => ({ ...c, id: entryId(c), items: c.items.filter(shown) }))
    .filter((c) => c.items.length);
}

const leftOut = (data) => data.changelog.flatMap((c) => c.items).filter((i) => !shown(i)).length;

// Where a change links: the plan on its tool page, or the tool page. A
// change to the guide as a whole links nowhere.
function itemLinks(data, item) {
  const byId = new Map(data.tools.map((t) => [t.id, t]));
  return item.tools.map((id) => {
    const t = byId.get(id);
    const href = item.plan && item.tools.length === 1 ? `/${t.slug}#plan-${item.plan}` : `/${t.slug}`;
    return { name: t.name.replace(/^Microsoft /, ""), href };
  });
}

// An entry's timestamp: noon UTC on its date, so it reads as the same day
// almost everywhere. A second entry on the same day is a minute later, so no
// two entries share one; counting only older entries keeps it stable when
// newer ones are added.
export function stamp(data, c) {
  const older = data.changelog.slice(data.changelog.findIndex((o) => o.version === c.version) + 1).filter((o) => o.date === c.date).length;
  return `${c.date}T12:${String(older).padStart(2, "0")}:00Z`;
}

// ---------------------------------------------------------------- page

function itemHtml(data, item) {
  const tools = itemLinks(data, item).map((l) => `<a class="change-tool" href="${l.href}">${esc(l.name)}</a>`);
  const fields = item.fields.map((f) => `<span class="change-field">${esc(FIELD_TAGS[f])}</span>`);
  const tags = tools.length || fields.length ? `<span class="change-tags">${[...tools, ...fields].join("")}</span>` : "";
  return `<li>${tags}<span class="change-text">${esc(item.text)}</span></li>`;
}

function entriesHtml(data) {
  return `<ol class="changes-list">\n${changes(data)
    .map(
      (c) => `<li class="change-entry" id="${c.id}">
  <p class="change-date"><time datetime="${c.date}">${humanDate(c.date)}</time><span class="change-kind change-kind-${c.kind}">${esc(KINDS[c.kind])}</span><span class="change-version">Version ${esc(c.version)}</span></p>
  <h2>${esc(c.title)}</h2>
  <ul class="change-items">
    ${c.items.map((i) => itemHtml(data, i)).join("\n    ")}
  </ul>
</li>`,
    )
    .join("\n")}\n</ol>`;
}

export function renderChangesPage(data) {
  const list = changes(data);
  const url = `${SITE_ORIGIN}/${CHANGES_SLUG}`;
  const title = FEED_TITLE;
  const description =
    "What changed in what ChatGPT, Copilot, Gemini, Claude, DeepL and other AI tools do with business data, month by month, from the vendors' own pages.";
  const first = data.changelog[data.changelog.length - 1].date;
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: title,
      description,
      url,
      mainEntityOfPage: url,
      inLanguage: "en",
      datePublished: CHANGES_PUBLISHED,
      dateModified: list[0].date,
      author: founder(data),
      publisher: publisher(data),
      isAccessibleForFree: true,
      isPartOf: { "@type": "WebPage", url: `${SITE_ORIGIN}/${HUB_SLUG}` },
    },
  ];
  const n = leftOut(data);
  const html = fill(readFileSync(join(ROOT, "templates", "changes.html"), "utf8"), {
    res_key: resKey(CHANGES_SLUG),
    seo_title: "AI tools' privacy terms: what changed for business data",
    meta_description: esc(description),
    canonical: url,
    title: esc(title),
    feed_title: esc(FEED_TITLE),
    feed_url: `/${FEED_FILE}`,
    feed_abs: `${SITE_ORIGIN}/${FEED_FILE}`,
    jsonld: jsonLd(ld),
    guide_css: readFileSync(join(ROOT, "templates", "guide.css"), "utf8").trim(),
    changes_css: readFileSync(join(ROOT, "templates", "changes.css"), "utf8").trim(),
    hub_url: `/${HUB_SLUG}`,
    checked_iso: lastChanged(data),
    checked_human: humanDate(lastChanged(data)),
    added_note: laterChecks(data)
      .map((c) => `<span>${esc(listJoin(c.names))} added <strong><time datetime="${c.date}">${humanDate(c.date)}</time></strong></span>`)
      .join("\n              "),
    next_review_iso: data.next_review,
    next_review_human: humanDate(data.next_review),
    entry_count: String(list.length),
    first_iso: first,
    first_human: humanDate(first),
    latest_iso: list[0].date,
    latest_human: humanDate(list[0].date),
    entries: entriesHtml(data),
    left_out_note: n
      ? " Price changes aren't listed; each tool page shows its plans' current list prices with their sources."
      : "",
  });
  return boldStates(html);
}

// ---------------------------------------------------------------- feed

// An Atom 1.0 feed (RFC 4287). Ids are tag URIs keyed on the guide version,
// so they never change when the page moves; timestamps are the entry dates,
// so a rebuild doesn't make readers show old entries as new.
export function renderFeed(data) {
  const list = changes(data);
  const page = `${SITE_ORIGIN}/${CHANGES_SLUG}`;
  const x = esc;
  const entries = list.map((c) => {
    const body = boldStates(
      `<p>${esc(KINDS[c.kind])}. Version ${esc(c.version)} of the AI accounts guide.</p>\n<ul>\n${c.items
        .map((i) => {
          const links = itemLinks(data, i).map((l) => `<a href="${SITE_ORIGIN}${l.href}">${esc(l.name)}</a>`);
          return `<li>${links.length ? `${links.join(", ")}: ` : ""}${esc(i.text)}</li>`;
        })
        .join("\n")}\n</ul>\n<p><a href="${page}#${c.id}">All changes</a></p>`,
    );
    return `  <entry>
    <id>tag:noxiom.com,2026:${CHANGES_SLUG}/${c.version}</id>
    <title>${x(c.title)}</title>
    <link rel="alternate" type="text/html" href="${page}#${c.id}"/>
    <published>${stamp(data, c)}</published>
    <updated>${stamp(data, c)}</updated>
    <category term="${c.kind}" label="${x(KINDS[c.kind])}"/>
    <content type="html">${x(body)}</content>
  </entry>`;
  });
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en">
  <id>tag:noxiom.com,2026:${CHANGES_SLUG}</id>
  <title>${x(FEED_TITLE)}</title>
  <subtitle>Changes to Noxiom's guide to what AI tools do with business data, per account: training, retention, people reading it, storage, contracts and admin control. Checked monthly against the vendors' own pages.</subtitle>
  <link rel="self" type="application/atom+xml" href="${SITE_ORIGIN}/${FEED_FILE}"/>
  <link rel="alternate" type="text/html" href="${page}"/>
  <updated>${stamp(data, list[0])}</updated>
  <author>
    <name>${x(data.author.name)}</name>
    <uri>${x(data.author.url)}</uri>
  </author>
  <rights>${x(`${data.license.name}, ${data.publisher.name}`)}</rights>
  <icon>${SITE_ORIGIN}/favicon.png</icon>
  <logo>${SITE_ORIGIN}/img/logo.png</logo>
${entries.join("\n")}
</feed>
`;
}

// ---------------------------------------------------------------- LinkedIn

// A ready-to-post draft for the Noxiom page, in the voice of the LinkedIn
// calendar: a concrete first line, one sentence per paragraph, no link in the
// post (it goes in the first comment), a question to close, no prices or
// costs. Plain text: LinkedIn shows no bold, so "on" and "off" stay plain.
export const LINKEDIN_MAX = 5;

export function linkedinDraft(data, { since } = {}) {
  const list = changes(data);
  const from = since || shiftDays(list[0].date, -30);
  const recent = list.filter((c) => c.date >= from);
  if (!recent.length) throw new Error(`no changes since ${from}`);
  const picks = recent.flatMap((c) => c.items).filter((i) => i.highlight).slice(0, LINKEDIN_MAX);
  if (!picks.length) throw new Error(`no highlighted changes since ${from}: mark the newsworthy ones with "highlight": true`);
  const [lead, ...others] = picks;
  const post = [
    lead.text,
    `That's one of the changes in my free guide to AI accounts since ${humanDate(recent.at(-1).date)}. The guide is checked against the vendors' own pages every month.`,
    ...(others.length ? ["Others that stood out:", ...others.map((i) => i.text)] : []),
    "The rest are on one page, each linked to the tool it is about.",
    "The same tool can do very different things with your data, depending on the account someone is signed in to.",
    "Which of these tools does your team use, and on which account?",
  ].join("\n\n");
  const comment = `Every change, by date, with a feed you can follow: ${SITE_ORIGIN}/${CHANGES_SLUG}`;
  return { since: from, post, comment, text: `## LinkedIn\n\n${post}\n\n## First comment\n\n${comment}\n` };
}

function shiftDays(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd !== "linkedin") {
    console.error("usage: node src/changes.mjs linkedin [--since YYYY-MM-DD]");
    process.exit(2);
  }
  const i = rest.indexOf("--since");
  const since = i >= 0 ? rest[i + 1] : undefined;
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
    console.error("--since takes a date, YYYY-MM-DD");
    process.exit(2);
  }
  process.stdout.write(linkedinDraft(loadData(), { since }).text);
}
