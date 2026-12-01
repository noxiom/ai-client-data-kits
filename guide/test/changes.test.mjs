// The change log is published three ways: the "What changed" page, an Atom
// feed and a monthly LinkedIn draft. These tests hold the rules for all three:
// every change is well formed and tagged, price changes stay out (see
// LEFT_OUT_FIELDS), the feed is valid Atom with ids that never change, and the
// page and the feed show exactly the same changes.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { render, loadData, HUB_SLUG } from "../src/render.mjs";
import {
  changes, stamp, linkedinDraft, shown, entryId, CHANGES_SLUG, FEED_FILE, LEFT_OUT_FIELDS, PRICE_WORDS, KINDS, FIELD_TAGS, LINKEDIN_MAX,
} from "../src/changes.mjs";

const data = loadData();
const DASHES = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const semver = (v) => SEMVER.exec(v).slice(1).map(Number);
const newer = (a, b) => {
  const [x, y] = [semver(a), semver(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};
const allItems = data.changelog.flatMap((c) => c.items.map((i) => ({ ...i, entry: c })));

let out;
let page;
let feed;
before(() => {
  out = mkdtempSync(join(tmpdir(), "ai-accounts-changes-"));
  render(out, data);
  page = readFileSync(join(out, `${CHANGES_SLUG}.html`), "utf8");
  feed = readFileSync(join(out, FEED_FILE), "utf8");
});
after(() => rmSync(out, { recursive: true, force: true }));

// A small XML well-formedness check (Node has no XML parser): every tag
// closes in order, attributes are quoted, and every < and & is markup or an
// entity.
function assertWellFormed(xml) {
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>\n'), "XML declaration first");
  const body = xml.slice(xml.indexOf("?>") + 2);
  const stack = [];
  const re = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"<&]*(?:&(?:amp|lt|gt|quot|apos);[^"<&]*)*")*)\s*(\/?)>|<|&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/gi;
  let m;
  while ((m = re.exec(body))) {
    assert.ok(m[2], `stray "${m[0]}" at ${m.index}: ${body.slice(Math.max(0, m.index - 40), m.index + 40)}`);
    if (m[1]) assert.equal(stack.pop(), m[2], `</${m[2]}> closes the wrong element`);
    else if (!m[4]) stack.push(m[2]);
  }
  assert.deepEqual(stack, [], "unclosed elements");
}

const unescape = (s) => s.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&apos;", "'").replaceAll("&amp;", "&");
const feedEntries = () => [...feed.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1]);
const tag = (xml, name) => (xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`)) || [])[1];

test("every change log entry has a version, kind, title and tagged items", () => {
  const toolIds = new Set(data.tools.map((t) => t.id));
  const planTool = new Map(data.tools.flatMap((t) => t.plans.map((p) => [p.id, t.id])));
  const fieldIds = new Set(data.fields.map((f) => f.id));
  for (const id of fieldIds) assert.ok(FIELD_TAGS[id], `no tag label for field ${id}`);
  for (const c of data.changelog) {
    assert.match(c.version, SEMVER, `${c.date}: version`);
    assert.ok(KINDS[c.kind], `${c.version}: unknown kind ${c.kind}`);
    assert.ok(c.title && c.title.length <= 80 && !/\.$/.test(c.title), `${c.version}: a title of at most 80 characters, no full stop`);
    assert.ok(Array.isArray(c.items) && c.items.length > 0, `${c.version}: no items`);
    for (const i of c.items) {
      assert.deepEqual(Object.keys(i).filter((k) => !["tools", "fields", "plan", "text", "highlight"].includes(k)), [], `${c.version}: unknown item key`);
      assert.ok(i.text.length >= 10 && i.text.length <= 300, `${c.version}: item text length ${i.text.length}`);
      assert.match(i.text, /[.]$/, `${c.version}: an item is one sentence ending in a full stop: ${i.text}`);
      assert.ok(/^[A-Z"]/.test(i.text), `${c.version}: an item starts with a capital: ${i.text}`);
      for (const t of i.tools) assert.ok(toolIds.has(t), `${c.version}: unknown tool ${t}`);
      for (const f of i.fields) assert.ok(fieldIds.has(f), `${c.version}: unknown field ${f}`);
      if (i.plan) assert.ok(i.tools.length === 1 && planTool.get(i.plan) === i.tools[0], `${c.version}: plan ${i.plan} must belong to the item's one tool`);
      if ("highlight" in i) assert.equal(i.highlight, true, `${c.version}: highlight is true or absent`);
    }
  }
});

test("versions are unique, newest first, and the newest is the dataset's version", () => {
  const versions = data.changelog.map((c) => c.version);
  assert.equal(new Set(versions).size, versions.length, "duplicate version in the change log");
  for (let i = 1; i < versions.length; i++) assert.ok(newer(versions[i - 1], versions[i]), `${versions[i - 1]} should be newer than ${versions[i]}`);
  assert.equal(versions[0], data.version, "the newest entry's version is the dataset's version");
  assert.equal(new Set(data.changelog.map(entryId)).size, versions.length, "entry anchors are unique");
});

test("an item that talks about money is tagged as price, so it stays out", () => {
  assert.deepEqual(LEFT_OUT_FIELDS, ["price"], "price changes stay out of what is announced");
  for (const i of allItems) {
    if (PRICE_WORDS.test(i.text)) assert.ok(i.fields.includes("price"), `${i.entry.version}: mentions money but isn't tagged price: ${i.text}`);
  }
  // The guard catches what it is meant to catch.
  for (const t of ["Claude Enterprise is billed annually.", "Prices are for a one-year commitment.", "Keeps data in Europe at no additional cost.", "A pay-as-you-go agent.", "Pro costs €12 a month."]) assert.match(t, PRICE_WORDS);
  for (const t of ["Free, Pro and Max train on what you type.", "Chats sent as feedback can be used for training."]) assert.doesNotMatch(t, PRICE_WORDS);
});

test("the feed is well-formed Atom with the required elements", () => {
  assertWellFormed(feed);
  assert.match(feed, /^<\?xml version="1\.0" encoding="utf-8"\?>\n<feed xmlns="http:\/\/www\.w3\.org\/2005\/Atom" xml:lang="en">/);
  const head = feed.slice(0, feed.indexOf("<entry>"));
  assert.equal(tag(head, "id"), `tag:noxiom.com,2026:${CHANGES_SLUG}`);
  assert.ok(tag(head, "title"));
  assert.ok(head.includes(`<link rel="self" type="application/atom+xml" href="https://noxiom.com/${FEED_FILE}"/>`));
  assert.ok(head.includes(`<link rel="alternate" type="text/html" href="https://noxiom.com/${CHANGES_SLUG}"/>`));
  assert.ok(tag(head, "name"), "a feed-level author covers every entry");
  const list = changes(data);
  assert.equal(tag(head, "updated"), stamp(data, list[0]), "the feed's updated is its newest entry");
  const entries = feedEntries();
  assert.equal(entries.length, list.length);
  const ids = entries.map((e) => tag(e, "id"));
  assert.equal(new Set(ids).size, ids.length, "entry ids are unique");
  const times = entries.map((e) => tag(e, "updated"));
  assert.equal(new Set(times).size, times.length, "no two entries share a timestamp (the W3C validator warns)");
  assert.deepEqual(times, [...times].sort().reverse(), "entries newest first");
  entries.forEach((e, n) => {
    const c = list[n];
    // Ids are keyed on the version and must never change once published.
    assert.equal(tag(e, "id"), `tag:noxiom.com,2026:${CHANGES_SLUG}/${c.version}`);
    assert.equal(unescape(tag(e, "title")), c.title);
    for (const el of ["published", "updated"]) assert.match(tag(e, el), new RegExp(`^${c.date}T12:\\d{2}:00Z$`));
    assert.ok(e.includes(`<link rel="alternate" type="text/html" href="https://noxiom.com/${CHANGES_SLUG}#${c.id}"/>`));
    assert.match(e, /<content type="html">/);
  });
});

test("the feed's links are absolute, and point at pages this guide renders", () => {
  const paths = new Set([`/${HUB_SLUG}`, `/${CHANGES_SLUG}`, ...data.tools.map((t) => `/${t.slug}`)]);
  for (const e of feedEntries()) {
    const html = unescape(tag(e, "content"));
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
      assert.match(href, /^https:\/\/noxiom\.com\//, `relative link in the feed: ${href}`);
      const path = href.replace("https://noxiom.com", "").split("#")[0];
      assert.ok(paths.has(path), `feed links to ${path}`);
    }
  }
});

test("price changes stay out of the page, the feed and the LinkedIn draft", () => {
  const hidden = allItems.filter((i) => !shown(i));
  assert.ok(hidden.length > 0, "the data has price changes, so this test checks something");
  const draft = linkedinDraft(data, { since: "2026-01-01" }).text;
  for (const i of hidden) {
    const probe = i.text.slice(0, 40);
    assert.ok(!page.includes(probe), `price change on the page: ${i.text}`);
    assert.ok(!unescape(feed).includes(probe), `price change in the feed: ${i.text}`);
    assert.ok(!draft.includes(probe), `price change in the LinkedIn draft: ${i.text}`);
  }
  for (const e of feedEntries()) assert.doesNotMatch(unescape(tag(e, "content")).replace(/<[^>]+>/g, " "), PRICE_WORDS, "money wording in a feed entry");
  assert.doesNotMatch(draft, PRICE_WORDS, "money wording in the LinkedIn draft");
  assert.match(page, /Price changes aren't listed/, "the page says prices are left out");
});

test("the page and the feed show the same changes", () => {
  for (const c of changes(data)) {
    assert.ok(page.includes(`id="${c.id}"`), `page is missing entry ${c.id}`);
    for (const i of c.items) {
      const probe = i.text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").slice(0, 50);
      assert.ok(page.includes(probe), `page is missing: ${i.text}`);
      assert.ok(unescape(feed).includes(i.text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").slice(0, 50)), `feed is missing: ${i.text}`);
    }
  }
});

test("on and off are bold on the page and in the feed, as everywhere else", () => {
  assert.ok(page.includes("unless the setting is <strong>off</strong>"));
  assert.ok(unescape(feed).includes("unless the setting is <strong>off</strong>"));
});

test("the guide's pages point at the changes page and advertise the feed", () => {
  const discovery = `<link rel="alternate" type="application/atom+xml" title="What changed: AI tools and your business data" href="/${FEED_FILE}" />`;
  for (const file of [`${HUB_SLUG}.html`, `${CHANGES_SLUG}.html`, ...data.tools.map((t) => `${t.slug}.html`)]) {
    const html = readFileSync(join(out, file), "utf8");
    assert.ok(html.includes(discovery), `${file}: no feed autodiscovery link`);
    if (file !== `${CHANGES_SLUG}.html`) assert.ok(html.includes(`href="/${CHANGES_SLUG}"`), `${file}: no link to the changes page`);
  }
  assert.ok(page.includes(`href="/${FEED_FILE}"`), "the page links its feed");
  for (const file of [`${HUB_SLUG}.html`, `${CHANGES_SLUG}.html`, ...data.tools.map((t) => `${t.slug}.html`)]) {
    assert.ok(readFileSync(join(out, file), "utf8").includes('<main id="main"'), `${file}: the header's skip link needs <main id="main">`);
  }
});

test("the LinkedIn draft follows the calendar's rules", () => {
  const d = linkedinDraft(data, { since: "2026-11-01" });
  assert.ok(d.post.length <= 3000, `LinkedIn allows 3,000 characters; the draft has ${d.post.length}`);
  assert.doesNotMatch(d.post, /https?:\/\/|noxiom\.com/, "no link in the post: it goes in the first comment");
  assert.match(d.comment, new RegExp(`https://noxiom\\.com/${CHANGES_SLUG}$`));
  assert.doesNotMatch(d.text, DASHES);
  assert.doesNotMatch(d.post, /\*\*|<\/?\w/, "plain text: LinkedIn shows no markdown or HTML");
  assert.match(d.post.trim(), /\?$/, "ends on a question");
  const highlights = changes(data).filter((c) => c.date >= "2026-11-01").flatMap((c) => c.items).filter((i) => i.highlight);
  const used = highlights.filter((i) => d.post.includes(i.text));
  assert.equal(used.length, Math.min(LINKEDIN_MAX, highlights.length));
  for (const para of d.post.split("\n\n")) assert.ok(para.length <= 300, `one sentence per paragraph, short: ${para}`);
  assert.throws(() => linkedinDraft(data, { since: "2099-01-01" }), /no changes since/);
});

test("nothing published here has an en or em dash", () => {
  assert.doesNotMatch(page, DASHES);
  assert.doesNotMatch(feed, DASHES);
});
