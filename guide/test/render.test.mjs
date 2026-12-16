// Renders the pages into a temporary folder and checks what a publisher would
// check by hand: every slot filled, every citation resolved, one h1, sane
// titles and descriptions, valid JSON-LD, internal links that go somewhere,
// and data-cta tags the counter will accept once they are added to it.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { render, loadData, publishedData, latestCheck, CTA_TAGS, EXISTING_PAGES, states, firstSentence, esc } from "../src/render.mjs";
import { changes, CHANGES_SLUG, FEED_FILE } from "../src/changes.mjs";

const data = loadData();
const DASHES = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
let out;
let pages;

before(() => {
  out = mkdtempSync(join(tmpdir(), "ai-accounts-"));
  pages = render(out, data).map((p) => ({ ...p, html: readFileSync(join(out, p.file), "utf8") }));
});
after(() => rmSync(out, { recursive: true, force: true }));

test("renders the hub, one page per tool, the changes page, the feed and the downloads", () => {
  assert.equal(pages.length, data.tools.length + 2);
  assert.ok(existsSync(join(out, FEED_FILE)));
  assert.ok(existsSync(join(out, "data", "ai-accounts.json")));
  assert.ok(existsSync(join(out, "downloads", "ai-accounts-register.csv")));
  assert.ok(existsSync(join(out, "downloads", "ai-accounts-register.xlsx")));
});

test("no unfilled slots, unresolved citations or dashes", () => {
  for (const p of pages) {
    assert.ok(!/\{\{\w+\}\}/.test(p.html), `${p.file}: unfilled template slot`);
    assert.ok(!p.html.includes("[[cite:"), `${p.file}: unresolved citation`);
    assert.ok(!p.html.includes("<!-- sources-list -->"), `${p.file}: sources list not rendered`);
    assert.ok(!DASHES.test(p.html), `${p.file}: contains an en or em dash`);
  }
});

test("each page uses the site's partials and has one h1, a canonical URL and a title", () => {
  for (const p of pages) {
    for (const partial of ["head-meta", "header", "footer"]) {
      assert.ok(p.html.includes(`<!-- include: ${partial} -->`), `${p.file}: missing ${partial} partial`);
    }
    assert.equal((p.html.match(/<h1[\s>]/g) || []).length, 1, `${p.file}: needs exactly one h1`);
    assert.ok(p.html.includes(`<link rel="canonical" href="https://noxiom.com${p.path}" />`), `${p.file}: canonical should be ${p.path}`);
    const title = p.html.match(/<title>(.*?)<\/title>/)[1];
    assert.ok(title.length <= 75, `${p.file}: title is ${title.length} chars`);
    const desc = p.html.match(/<meta name="description" content="(.*?)"/)[1];
    assert.ok(desc.length >= 110 && desc.length <= 160, `${p.file}: description is ${desc.length} chars`);
  }
});

test("every citation points at a listed source, and every listed source is cited", () => {
  for (const p of pages.filter((p) => p.cites !== false)) {
    const listed = [...p.html.matchAll(/<li id="src-(\d+)">/g)].map((m) => Number(m[1]));
    const cited = new Set([...p.html.matchAll(/href="#src-(\d+)"/g)].map((m) => Number(m[1])));
    assert.ok(listed.length > 0, `${p.file}: no sources listed`);
    assert.deepEqual(listed, listed.map((_, i) => i + 1), `${p.file}: sources not numbered 1..n`);
    for (const n of cited) assert.ok(listed.includes(n), `${p.file}: cites [${n}] which is not listed`);
    for (const n of listed) assert.ok(cited.has(n), `${p.file}: lists source ${n} without citing it`);
  }
});

test("JSON-LD blocks parse and carry the right types", () => {
  for (const p of pages) {
    const blocks = [...p.html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const types = blocks.map((b) => b["@type"]);
    assert.ok(types.includes("Article"), `${p.file}: no Article`);
    for (const b of blocks.filter((b) => b["@type"] === "Article")) {
      const modified = p.path === `/${CHANGES_SLUG}` ? changes(data)[0].date : [latestCheck(data), data.changelog[0].date].sort().pop();
      assert.equal(b.dateModified, modified);
      assert.equal(b.author["@id"], "https://noxiom.com/about#founder", "author is the founder entity");
      assert.equal(b.url, `https://noxiom.com${p.path}`);
    }
  }
  const hub = pages[0];
  assert.match(hub.html, /"@type": "Dataset"/);
  assert.match(hub.html, /"@type": "FAQPage"/);
});

test("internal links point at these pages, existing site pages, anchors or the downloads", () => {
  const allowed = new Set([...pages.map((p) => p.path), ...EXISTING_PAGES, "/data/ai-accounts.json", "/downloads/ai-accounts-register.xlsx", "/downloads/ai-accounts-register.csv", `/${FEED_FILE}`]);
  for (const p of pages) {
    for (const m of p.html.matchAll(/href="(\/[^"#]*)(#[^"]*)?"/g)) {
      const path = m[1];
      if (/^\/(styles\.css|favicon|apple-touch-icon|icons\.svg)/.test(path)) continue;
      assert.ok(allowed.has(path), `${p.file}: link to unknown path ${path}`);
    }
    for (const m of p.html.matchAll(/href="#([^"]+)"/g)) {
      if (m[1].startsWith("src-")) continue;
      assert.ok(p.html.includes(`id="${m[1]}"`), `${p.file}: anchor #${m[1]} has no target`);
    }
  }
  // Links into another page's section (/slug#id) land on an element that exists.
  for (const p of pages) {
    for (const m of p.html.matchAll(/href="(\/[^"#]+)#([^"]+)"/g)) {
      const target = pages.find((q) => q.path === m[1]);
      if (target) assert.ok(target.html.includes(`id="${m[2]}"`), `${p.file}: ${m[1]}#${m[2]} has no target`);
    }
  }
  // Cross-page anchors used from the tool pages exist on the hub.
  const hub = pages[0].html;
  for (const anchor of ["already-happened", "check", "changes"]) assert.ok(hub.includes(`id="${anchor}"`), `hub is missing #${anchor}`);
});

test("data-cta tags are the known set, ready to add to the counter config", () => {
  for (const p of pages) {
    for (const m of p.html.matchAll(/data-cta="([^"]+)"/g)) {
      assert.ok(CTA_TAGS.includes(m[1]), `${p.file}: unexpected data-cta ${m[1]}`);
    }
  }
});

test("the hub grid has one row per account type, each with five status pills", () => {
  const hub = pages[0].html;
  const rows = [...hub.matchAll(/<tr data-account="(personal|work)" data-tool="([\w-]+)"[^>]*>([\s\S]*?)<\/tr>/g)];
  const plans = data.tools.flatMap((t) => t.plans);
  assert.equal(rows.length, plans.length);
  for (const r of rows) assert.equal((r[3].match(/class="pill pill-/g) || []).length, 5, "each row: four facts and a verdict");
});

test("every plan and every tool appears on the hub, and each tool page shows all its plans", () => {
  const hub = pages[0].html;
  for (const t of data.tools) {
    assert.ok(hub.includes(`href="/${t.slug}"`), `hub doesn't link to ${t.slug}`);
    const page = pages.find((p) => p.path === `/${t.slug}`).html;
    for (const plan of t.plans) {
      assert.ok(hub.includes(plan.name.replaceAll("&", "&amp;")), `hub is missing ${plan.name}`);
      assert.ok(page.includes(plan.short_name.replaceAll("&", "&amp;")), `${t.slug} is missing ${plan.short_name}`);
    }
  }
});

test("inline scripts only toggle rows and touch no storage or network", () => {
  const scripts = pages.flatMap((p) => [...p.html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]));
  for (const s of scripts) {
    assert.ok(!/localStorage|sessionStorage|document\.cookie|indexedDB|navigator\.|fetch\(|XMLHttpRequest/.test(s), "an inline script reads or writes something it shouldn't");
  }
});

test("on and off are bold where they describe a setting, and nowhere else", () => {
  const S = states;
  const b = (t) => S.mark(t, "[", "]");
  assert.equal(b("training is on until an admin switches it off."), "training is [on] until an admin switches it [off].");
  assert.equal(b("Training on or off"), "Training [on] or [off]");
  assert.equal(b("Was the training setting on at the time?"), "Was the training setting [on] at the time?");
  assert.equal(b("If the setting was on, switch it off."), "If the setting was [on], switch it [off].");
  assert.equal(b("Stond de instelling aan, zet die dan uit."), "Stond de instelling [aan], zet die dan [uit].");
  for (const t of ["It trains on what you type.", "On Business, admins decide.", "whoever signs it off", "Keep it off devices", "Maakt het dan uit?", "het staat aan het eind", "add-on", "from then on, and"]) assert.equal(b(t), t);
  assert.equal(S.markText("**Answer:** Yes, unless someone switches it off."), "**Answer:** Yes, unless someone switches it **off**.");
  assert.equal(
    S.boldHtml('<p data-x="off">It is off. <a href="/x">Turn off AI</a></p><script>var s = "is off";</script>'),
    '<p data-x="off">It is <strong>off</strong>. <a href="/x">Turn off AI</a></p><script>var s = "is off";</script>',
  );
  const hub = pages[0].html;
  assert.ok(hub.includes("if training was <strong>on</strong>, switch it <strong>off</strong>"));
  for (const p of pages) {
    for (const m of p.html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>|<title>([\s\S]*?)<\/title>|<ol class="guide-sources">([\s\S]*?)<\/ol>/g)) {
      assert.ok(!(m[1] || m[2] || m[3] || "").includes("<strong>o"), `${p.file}: bold inside a script, the title or the sources`);
    }
  }
});

test("the hub's personal-account card names any personal plan whose verdict isn't 'keep it out'", () => {
  const card = pages[0].html.match(/<section class="versus-card versus-personal"[\s\S]*?<\/section>/)[0];
  const exceptions = data.tools.flatMap((t) => t.plans.filter((p) => p.account === "personal" && p.verdict.status !== "not-for-client-data").map((p) => ({ t, p })));
  for (const { t, p } of exceptions) assert.ok(card.includes(`href="/${t.slug}#plan-${p.id}"`), `the card doesn't name ${p.name}`);
  if (exceptions.length) assert.ok(!/<span>No processor agreement/.test(card), "the card says no personal plan has a processor agreement");
});

// The comparison at a glance (Sam, 2 Dec 2026): verdict and first sentence per
// cell, the rest one tap away per row, nothing dropped, and the training row
// marked to open when a link lands on it, so its click path shows.
test("the comparison folds each row's detail but keeps every word, with training open", () => {
  for (const t of data.tools) {
    const page = pages.find((p) => p.path === `/${t.slug}`).html;
    const table = page.slice(page.indexOf('id="compare"'), page.indexOf("</table>", page.indexOf('id="compare"')));
    for (const field of data.fields) {
      const row = table.match(new RegExp(`<tr id="compare-${field.id}">[\\s\\S]*?</tr>`));
      assert.ok(row, `${t.slug}: no row for ${field.id}`);
      const plain = (html) => states.boldHtml(html).replace(/<[^>]+>/g, "");
      for (const p of t.plans) {
        const [lead, rest] = firstSentence(p.fields[field.id].text);
        assert.equal(lead + (rest ? " " + rest : ""), p.fields[field.id].text, `${t.slug} ${field.id}: split changed the text`);
        assert.ok(row[0].replace(/<[^>]+>/g, "").includes(plain(esc(lead))), `${t.slug} ${field.id} ${p.id}: first sentence missing`);
        if (rest) assert.ok(row[0].replace(/<[^>]+>/g, "").includes(plain(esc(rest))), `${t.slug} ${field.id} ${p.id}: the rest is missing`);
      }
      if (/class="cell-rest"/.test(row[0])) {
        assert.match(row[0], /<details class="row-more"( data-open-on-arrival)?><summary>Details<span class="visually-hidden"> and sources: /, `${t.slug} ${field.id}: folded with no way to open it`);
        assert.ok(!/<details class="row-more"[^>]* open[ >]/.test(row[0]), `${t.slug} ${field.id}: every row starts at a glance`);
        assert.equal(/data-open-on-arrival/.test(row[0]), field.id === "training", `${t.slug} ${field.id}: only training opens on arrival`);
      }
    }
  }
});

test("a first sentence ends at a full stop, not inside an abbreviation", () => {
  assert.deepEqual(firstSentence("Yes, e.g. on Free. Then more."), ["Yes, e.g. on Free.", "Then more."]);
  assert.deepEqual(firstSentence("One sentence only."), ["One sentence only.", ""]);
  assert.deepEqual(firstSentence('Open Settings > Data controls. "Improve the model" is on.'), ["Open Settings > Data controls.", '"Improve the model" is on.']);
});
test("each tool page shows its check dates, what isn't known, and the training steps per plan", () => {
  for (const t of data.tools) {
    const page = pages.find((p) => p.file === `${t.slug}.html`);
    assert.ok(page, `${t.slug}: page`);
    const html = page.html;
    assert.match(html, /<p class="guide-checked">Checked and confirmed against [^<]+ live pages on <strong><time datetime="\d{4}-\d{2}-\d{2}">/, `${t.slug}: the check line`);
    const head = html.slice(0, html.indexOf('<div class="guide-plans'));
    assert.ok(head.includes('class="guide-checked"') && /guide-unknown/.test(head), `${t.slug}: check line and "Not known yet" sit above the plans`);
    for (const m of html.matchAll(/href="#(compare-[\w]+)"/g)) assert.ok(html.includes(`id="${m[1]}"`), `${t.slug}: "Not known yet" links to a missing row ${m[1]}`);
    const unknown = data.fields.filter((f) => f.id !== "price" && t.plans.some((p) => p.fields[f.id].tone === "unknown"));
    for (const f of unknown) assert.ok(html.includes(`href="#compare-${f.id}"`), `${t.slug}: "${f.label}" is not stated, so it is listed`);
    for (const p of t.plans) assert.ok(html.includes(`id="switch-${p.id}"`), `${t.slug}: training steps for ${p.id}`);
  }
  const hub = pages.find((p) => p.file === "ai-accounts.html").html;
  assert.match(hub, /class="guide-checked"/, "hub: the check line");
  assert.match(hub, /id="gaps"/, "hub: the gaps list has an anchor");
});

test("tool pages show the account signs, sharing and devices; the hub has the one-minute check", () => {
  for (const t of data.tools) {
    const html = pages.find((p) => p.file === `${t.slug}.html`).html;
    for (const id of ["tell", "signs", "sharing", "devices"]) assert.ok(html.includes(`id="${id}"`), `${t.slug}: no #${id}`);
  }
  const hub = pages.find((p) => p.file === "ai-accounts.html").html;
  const check = hub.slice(hub.indexOf('id="which-account"'), hub.indexOf('id="check"'));
  assert.ok(check.length > 100, "hub: the one-minute check");
  assert.equal((check.match(/<li>/g) || []).length, 4, "hub: four questions");
  for (const r of ["result-work", "result-personal", "result-shared"]) {
    assert.ok(check.includes(`id="${r}"`), `hub: result ${r}`);
    assert.ok(check.includes(`href="#${r}"`), `hub: a question leads to ${r}`);
  }
  for (const t of data.tools) assert.ok(check.includes(`href="/${t.slug}#tell"`), `hub: links to ${t.slug}#tell`);
  assert.ok(!/<script/.test(check), "hub: the check works without JavaScript");
});

// A dated "Checked" line stays true by itself; a date for the next check needs
// a person to keep it. So the pages, the feed and the published dataset say
// when things were checked and never when the next check will be.
test("nothing published says when the next check will be", () => {
  const PROMISE = /next check|next review|every month|checked monthly|monthly check/i;
  for (const p of pages) assert.ok(!PROMISE.test(p.html), `${p.file}: promises a next or monthly check`);
  assert.ok(!PROMISE.test(readFileSync(join(out, FEED_FILE), "utf8")), "the feed promises a next or monthly check");

  const source = readFileSync(new URL("../data/ai-accounts.json", import.meta.url), "utf8");
  const published = readFileSync(join(out, "data", "ai-accounts.json"), "utf8");
  assert.equal(published, publishedData(source));
  assert.ok(!published.includes("next_review"), "the published dataset carries no next_review");
  const { next_review, ...rest } = JSON.parse(source);
  assert.match(next_review, /^\d{4}-\d{2}-\d{2}$/, "the source keeps the date for src/stale.mjs");
  assert.deepEqual(JSON.parse(published), rest, "the published dataset is the source without that one field");
  assert.equal(source.split("\n").length - published.split("\n").length, 1, "one line left out, nothing reformatted");
});
