# AI accounts guide: data, pages and tests

**What it is.** A free, sourced reference on what nine AI tools (ChatGPT, Microsoft Copilot, Gemini, Claude, DeepSeek, DeepL, Grammarly, Notion AI and Perplexity) do with business data, organised around the question small firms actually face: is a colleague using a **personal account** or the company's **work account**? One data file drives eleven web pages, a page and an Atom feed of what changed, an open dataset and a one-page register.

**Status:** version 2.5.0 (Microsoft Copilot Cowork added to the Copilot page, 11 December 2026; before that 2.4.0: full check on 1 December 2026; on 2 December 2026 the training pages of all nine vendors re-read, with switch-off steps per plan, and their account, terms and help pages read for which account you are on, shared logins and settings per device). 180 sources; no date is set for the next full check. First published 23 November 2026 (noxiom.com/website PR #9). To publish an update, re-render and copy `site/` into the website repo (steps in Noxiom's research notes, `first-public-asset/publishing-checklist.md`). This folder moved here, into the kits repository, on 23 Nov 2026.

## What's here

```
data/ai-accounts.json          the dataset: 9 tools, 22 account types, 180 sources and the change
                               log (CC BY 4.0)
downloads/ai-accounts-register.csv   one-page accounts register with 4 example rows (the source;
                               rendered to an Excel file, which is what the pages link)
templates/                     hub.html, tool.html, changes.html, guide.css, changes.css (page
                               copy lives here)
src/render.mjs                 data + templates -> site/ (zero dependencies)
src/changes.mjs                the change log as a page, an Atom feed and a LinkedIn draft
src/preview.mjs                builds a local preview inside a copy of the website
src/stale.mjs                  says whether the monthly check is due (exit 1 if overdue)
test/                          40 tests on the data, the rendered pages and the feed
site/                          rendered output, mirrors website/src/ (generated)
preview/                       local preview build (generated)
screenshots/                   desktop and phone screenshots of the preview
```

## The pages

| Path | What it is | Main searches it answers |
|---|---|---|
| `/ai-accounts` | Hub: the account argument, overview table with a personal/work filter, tool cards, 20-minute check, "already happened" steps, limits, FAQ, change log, sources, data download | using personal AI accounts at work; does a business plan cover staff; is it a data breach |
| `/chatgpt-personal-vs-business` | Free/Plus/Pro vs Business vs Enterprise | workspace vs personal account chatgpt; using personal chatgpt account for work; chatgpt business can admin see chats; does chatgpt plus/business train on your data |
| `/copilot-personal-vs-work` | Consumer app vs Copilot Chat (work) vs Microsoft 365 Copilot | copilot work vs personal account; green shield copilot meaning; copilot chat vs copilot 365 / business; is m365 copilot gdpr compliant |
| `/gemini-personal-vs-workspace` | Personal Google account vs Workspace | gemini personal vs workspace; gemini pro personal vs workspace |
| `/claude-personal-vs-team` | Free/Pro/Max vs Team/Enterprise | claude personal vs team plan / account / pricing; claude data retention team plan / 5 years |
| `/deepseek-business-data` | The DeepSeek app (no work version) | deepseek gdpr compliance |
| `/deepl-free-vs-pro` | Free vs Pro Individual vs Team, Business and Enterprise | is deepl safe; deepl gdpr compliant; deepl pro data protection; deepl veilig |
| `/grammarly-personal-vs-work` | Free, Premium and single-user Pro vs Pro for teams vs Enterprise | is grammarly safe for confidential information; is grammarly safe to use for work; grammarly gdpr compliant |
| `/notion-ai-personal-vs-business` | An employee's own workspace vs Business vs Enterprise | notion ai data privacy; notion ai data retention; is notion ai gdpr compliant |
| `/perplexity-personal-vs-enterprise` | Free, Pro and Max vs Enterprise Pro and Enterprise Max | perplexity enterprise pro vs personal pro; is perplexity safe for data; perplexity gdpr compliance |
| `/ai-accounts-changes` | What changed, newest first: each check's changes, tagged by tool and topic and linked to the tool page. Its feed is `/ai-accounts-changes.xml` (Atom), linked from every guide page's head | chatgpt / claude / anthropic privacy policy change or update; updates to openai's privacy policy (autocomplete, 1 Dec 2026) |
| `/nl/ai-tools-bedrijfsgegevens` | Not rendered here: the website's own Dutch article on the same research is the Dutch counterpart; the hub links to it and it links back | datalek chatgpt; persoonsgegevens in chatgpt; chatgpt business avg |

The search phrases come from Google autocomplete captured on 22 Nov 2026 (`../research/autocomplete-2026-11-22.txt`) and, for the four tools added on 1 Dec 2026, on that day. They show that people search this way; they say nothing about volume.

## Commands

Node 22 or later, no install step.

```bash
node src/render.mjs            # render into site/
node --test 'test/*.test.mjs'  # 40 tests
node src/changes.mjs linkedin --since 2026-12-01   # the month's LinkedIn draft, to stdout
node src/preview.mjs [website]  # build a preview inside a copy of the live site (git archive)
cd preview && python3 serve.py 8812   # then open http://localhost:8812/ai-accounts
node src/stale.mjs             # is the monthly check due?
```

## The rules the tests enforce

- Every fact (7 fields x 22 account types) has a short value, a sentence, at least one source and a check date.
- Every plan has `switch_off`: a summary (on or off to start with, and who can switch it), the vendor's own steps (an empty list says plainly that there is nothing to switch off), an optional note, sources and a check date under the same date rules as the facts. Steps use the vendor's menu names, from its current help pages.
- Every tool has `account`: what a work account looks like on screen (`signs`), what the vendor's terms say about sharing one login (`sharing`) and whether the training setting follows the account to every device (`devices`), each line with sources, plus a check date under the same rules as the facts. The hub's one-minute check (four questions, three results) is static HTML in `templates/hub.html` and links to each tool's `#tell`.
- Each tool page shows near the top the dates its facts and steps were checked (generated, never typed) and "Not known yet": the facts whose tone is unknown, linked to their row, and the known gaps tagged with the tool (`known_gaps` entries are `{ tools, text }`).
- A tool added between full checks carries its own `checked` date (later than the last full check, no later than `next_review`); its facts may be dated up to that day, its page shows it, and its change log line starts with "Added". Remove the tool's `checked` at the next full check.
- No fact or source is dated after the dataset's last full check (`checked`) or a later correction (`corrected`), and no fact more than 45 days before the last full check. A correction between checks sets `corrected`, and its change log line starts with "Correction"; the pages then show it next to the check date.
- Nothing published says when the next check will be: not the pages, not the feed, not the dataset at `/data/ai-accounts.json`. A dated "Checked" line stays true by itself; a date for the next check needs a person to keep it. `next_review` stays in `data/ai-accounts.json` as a working note for `src/stale.mjs`, and the renderer publishes the dataset without that one line (`publishedData` in `src/render.mjs`).
- Every listed source is cited somewhere, every cited source is listed, and every URL is https.
- No tool is called safe, compliant, certified or guaranteed in the facts, summaries or verdicts.
- A tool without a work plan says so.
- No en or em dashes anywhere (the website's house rule).
- Rendered pages: no unfilled slots or unresolved citations, exactly one h1, the right canonical URL, a title and description of sensible length, JSON-LD that parses, internal links that resolve, citations numbered 1..n with nothing cited but unlisted or listed but uncited, only the four known `data-cta` tags, and inline scripts that touch no storage or network.
- Every change log entry has a version (newest first, the newest is the dataset's), a kind, a title and one-sentence `items`, each tagged with its `tools` and `fields`. An item that mentions money (price, cost, billed, a currency) must carry the `price` field, and price items stay off the changes page, the feed and the LinkedIn draft (`LEFT_OUT_FIELDS` in `src/changes.mjs`: they follow what tools do with data, and each tool page shows its prices with sources). The hub's change log keeps the full text.
- The feed is well-formed Atom; entry ids (`tag:noxiom.com,2026:ai-accounts-changes/<version>`) and timestamps never change once published, and no two entries share a timestamp. The page and the feed show the same changes.
- "on" and "off" are bold where they describe a setting's state, and nowhere else (not in scripts, titles, links or the sources list). The hub's personal-account card names every personal plan whose verdict isn't "Keep it out".

## How to update it (the monthly check)

About 60 to 90 minutes a month: 40 sources at roughly two minutes each, plus writing up anything that changed.

1. Run `node src/stale.mjs` to see what's due.
2. Open each source URL in a browser. Several vendor sites block automated fetching, so this is a manual job by design. Compare what the page says with the `text` of each fact that cites it.
3. If a fact changed: edit its `short` and `text`, set its `checked` to today, and add an entry to `changelog` (newest first): `date`, `version`, `kind` (check, correction, added or editorial), a short `title`, the full `change` text for the hub, and one `items` sentence per change, tagged with its `tools`, `fields` and, for one plan, `plan`. Say when the vendor changed it, if known. Mark the newsworthy items `"highlight": true`. If a fact didn't change, set its `checked` to today anyway.
4. Update the source's `checked` date, and its `page_date` if the vendor shows one.
5. Set top-level `checked` to today and `next_review` to about a month later (a working note: it is not shown on the pages or in the published dataset). Bump `version`: patch for wording, minor for a changed fact, major for added or removed tools.
6. Run the tests, render, preview, then publish (see the checklist).
7. The changes page and the feed update with the render. For the month's LinkedIn post, run `node src/changes.mjs linkedin --since <date of the last one>`: it prints the post (the highlighted items, no prices, no link) and the first comment with the link, ready to review and post on Noxiom's LinkedIn page.

**Adding a tool:** add an object to `tools` with the same shape (including `faq`, `how_to_tell`, `admin_checks`, `incident_note`), add its sources, and run the tests. Between full checks, give the tool its own `checked` date (see the rules above). The kits read every tool too: kit 1 needs a Dutch tool note in `data/client-data-in-ai.json`, and kit 2 a client-facing name and statement wording in `data/firm-ai-facts.json`; their tests say what is missing. The renderer creates its page automatically; the publishing checklist lists the website files to update for a new page.

**Writing "on" and "off":** write them plainly. `src/states.cjs` bolds them where they describe a setting ("training is on until an admin switches it off"), on the pages, in the kits' Word records and live previews, and Dutch "aan" and "uit" the same way. If a new sentence uses one in another sense and it comes out bold, add that case to the exceptions in `states.cjs` and to its test.

## Not built (deliberately)

- **Automatic change monitoring** (fetch, hash and diff vendor pages). The audit specified it, but several of these pages block automated requests or render client-side, so v1 relies on the monthly manual check plus vendor announcements. Revisit if the day-45 go/no-go says go.
- **A hosted survey.** Running the staff survey for other companies would make Noxiom a processor of their staff data. The guide gives the questions; firms run them in their own form tool.

## Privacy and security

- The pages collect nothing. No forms, no cookies, no third-party requests. The only script is the overview filter, which shows and hides table rows and stores nothing (a test checks this).
- The pages carry the website's existing visit counter snippet through `scripts.js`, which sends page path, referring hostname and `data-cta` tags only, as `/privacy` already describes. No `/privacy` change is needed.
- The register CSV is a blank template that the user fills in on their own computer.
- Nothing from any client engagement is used here, and nothing ever should be.

## Licence

Data and guide text: CC BY 4.0. Code: MIT. See `LICENSE.md`.
