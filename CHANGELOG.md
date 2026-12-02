# Change log

Newest first. Each kit also shows its own change log on its web page.

## 2 December 2026 (tool check badge)

- **A colleague wants to use a new AI tool**: the verdict badge under each answer ("In your favour", "A problem for client data") showed its icon stretched into a wide oval with the label wrapped one word per line. The rule meant for the explanation text (`.tc-reading span:last-child`) also matched the icon inside the badge; it now matches only the box's own children (`.tc-reading > span:last-child`). Nothing else changes.

## 2 December 2026 (staff rules)

- **A client asks how you use AI with their data** 1.2.0: the builder also writes one page of AI rules for staff, in English or Dutch, from the same answers (no new questions): which AI accounts staff may use, what may go in, what to check before anything goes to a client, and what to do when something goes wrong. The same refusal rule as the statement: a rule appears only for an answer the firm gave; a training setting reads as switched off only where the firm answered that it checked it ("vendor default, not checked" is an open point, also where the vendor says it doesn't train); everything unanswered is listed under "Not decided yet". What the vendor states about training is shown apart, with its numbered sources and their check dates. Dutch addresses staff as "je" and says it was written with AI. A third preview tab and a "Staff rules (Word)" button; an example Word file (`site/downloads/ai-rules-example.docx`) and Markdown examples in English and Dutch.
- `data/firm-ai-facts.json` gains `staff_lines` and `staff_tool_lines` (the staff wording per answer); `data/client-asks-about-ai.json` gains `documents.rules`, a FAQ entry and the 1.2.0 change log line.
- `templates/docx-core.js` takes an optional `compact` setting (smaller type and spacing) so the staff rules fit on one page; without it the Word files are unchanged, byte for byte. The kit pages that inline the Word writer are re-rendered for that reason only.
- New `test/rules.test.mjs` (13 tests), including: a setting reads as off only when the firm answered that it checked it; "vendor default, not checked" never becomes a rule that the setting is off; every unanswered item is an open point, never a rule; each vendor fact carries its source and the date it was read. `scripts/browser-check.mjs` also opens the staff rules tab and downloads the rules.
- `kits/README.md`: the planned staff one-pager is built into kit 2; statuses brought up to date.

## 1 December 2026 (everything checked)

- **AI accounts guide** 2.2.0: ChatGPT Go and Claude Ultra join the personal plans ("ChatGPT Free, Go, Plus or Pro", "Claude Free, Pro, Max or Ultra"), and their known gaps are gone. Go: OpenAI's plan comparison and its "What is ChatGPT Go?" article (a new source, 118 in all) say Go content is used for training with an opt-out; the training row says OpenAI's training help pages still name only Free, Plus and Pro. Go's price isn't quoted: chatgpt.com/pricing loads its prices in the browser and showed a Cloudflare check to headless Edge. Ultra: Anthropic's pricing page gives it the same "Opt-out" and lists $200 a month, billed monthly; two privacy pages name it a consumer plan; the training row says the training and retention articles don't name it yet. Summaries, FAQs, "how to tell" and kit 2's statement names follow.
- **Client data went into an AI tool** 1.3.2: full check on 1 Dec 2026. The EDPB guidelines are still version 2.0 of 28 March 2023 (the PDF link now goes to its current path, `/system/files/documents/...`), and the AP's reporting page still shows "last edited 22 July 2026"; all 27 cited passages still hold. No change to the steps or the record.
- **A client asks how you use AI with their data** 1.1.1: full check on 1 Dec 2026. The AI Act was read on EUR-Lex in headless Edge (only the 12/07/2024 text and the 27/07/2026 consolidation exist) and in both Official Journal PDFs; the five points of the 29 Nov note on Regulation (EU) 2026/1744 hold. KvK (12 Oct 2026), ACC and Purdue unchanged. The EU model clauses were read in the MCC-AI-Light Word file itself this time, which gave two corrections: the clauses ask suppliers to build the AI so people can oversee it and stay alert to over-relying on its output (was "keep a person watching for over-reliance"), and "Can we ask you not to use AI on our work?" is no longer listed as a client question, because no source asks it. The source links the resource page with the clauses instead of the news post.
- Two kit tests named the old plan names; they follow the new ones.

## 1 December 2026 (full check)

- **AI accounts guide** 2.1.0: full check. The 41 sources for ChatGPT, Microsoft Copilot, Gemini, Claude and DeepSeek were re-read on the vendors' own pages on 1 Dec 2026, so all nine tools, every fact and every source now carry that date; the four tools added earlier the same day no longer carry their own date. Next check by 1 Jan 2027. What changed:
  - ChatGPT Business and Enterprise: rating a response with a thumbs up or down doesn't allow training on that conversation, and admins can switch rating off ("Allow response feedback"). Was: feedback someone chooses to share can be used for training. OpenAI's help page already said this on 27 Nov (Wayback copy); the 29 Nov check missed it.
  - ChatGPT Enterprise: inference residency runs the AI model in Europe, but routing, sign-in and reading text from uploaded files can still happen outside the region (was: "can also have requests processed there"). Same in the Business storage FAQ.
  - ChatGPT Business: deleted conversations can also be kept longer than 30 days where OpenAI needs them to protect its services or others from harm (was: only where the law requires it).
  - ChatGPT incident note: deleting a chat leaves files saved in Library unless "Also delete files uploaded or created in this chat" is ticked (OpenAI's retention page, renamed and updated 30 Nov).
  - Microsoft Copilot Chat: it can also use content a person has open (a file in the Word, Excel or PowerPoint agents, an intranet page in Edge when page access is allowed). Its prompts and responses can fall under the retention policies used for Microsoft Copilot (was: "the same Purview retention policies you use for Microsoft 365"). Same in the FAQ.
  - Gemini: the training setting is under Settings > Gemini History (was: Settings > History).
  - Known gaps: OpenAI's plan comparison marks ChatGPT Go content as used for training with an opt-out; Anthropic's pricing page gives Claude Ultra the same training opt-out and two privacy pages list it as a consumer plan. Their training help pages still name only the older plans, so Go and Ultra stay out of the plan names.
  - Prices unchanged. ChatGPT Business's $25 / $20 is for a Standard seat; "Local prices and tax may differ" is gone from ChatGPT Plus (OpenAI's page doesn't say it); "Free costs nothing" cites the pricing page; the free Copilot app cites copilot.com, a new source (117 in all), because the older-app FAQ never said it was free.
  - Citations: tenant restrictions, SharePoint Advanced Management, the Entra ID sign-in and the web search exception for Microsoft Copilot now cite the Microsoft page that states them; DeepSeek's verdict also cites its privacy policy; ChatGPT's "central billing" also cites the Business FAQ.
  - Eight source links go to the pages' current addresses (three OpenAI help articles, three Microsoft pages, the Workspace privacy hub, the DutchNews article). Source titles follow two renamed OpenAI articles and Google's data regions page; page dates for Microsoft's Copilot overview (30 Nov) and Anthropic's processor article (30 Oct).
- **Client data went into an AI tool** 1.3.1: the ChatGPT note on both staff pages says to delete uploaded files too (Dutch written with AI). Re-rendered on guide 2.1.0. No change to the steps or the record. The kit's own sources keep their 29 Nov check.
- **A client asks how you use AI with their data:** re-rendered on guide 2.1.0 (source dates and links). `test/statement.test.mjs` no longer hard-codes "november" for the Dutch check date.

## 1 December 2026 (evening)

- **All kit pages:** the page's `<main>` carries `id="main"`, so the website header's "Skip to content" link lands on it, as on the guide pages. The Dutch staff page includes the website's one footer (`footer`): the site has no separate Dutch footer, so a copy into the website no longer needs a hand fix. No content or version change.

## 1 December 2026 (later)

- **AI accounts guide** 2.0.1: what changed, on its own page at noxiom.com/ai-accounts-changes and as an Atom feed at noxiom.com/ai-accounts-changes.xml, both rendered from the guide's change log. Each change log entry now has a version, kind and title, and one-sentence items tagged with the tools and topics they are about; each item links to its tool page. Price changes are left off the page and the feed; the hub's change log keeps every entry's full text. Every guide page links to the changes page and advertises the feed. `node src/changes.mjs linkedin` prints the month's LinkedIn draft from the same items. No vendor facts changed.
- The tool check (kit 4) is live since 1 December 2026; the README says so.

## 1 December 2026

- **AI accounts guide** 2.0.0: DeepL, Grammarly, Notion AI and Perplexity added, 4 tools and 11 account types, every fact checked against the vendors' own pages on 1 December 2026 (75 new sources, 116 in all). The batch was picked from the question backlog (#22) and Google autocomplete on 1 Dec 2026. Points worth knowing:
  - DeepL's free version trains on what you enter, and DeepL's own terms say it may not be used for confidential or personal data. DeepL Pro deletes texts after translation and offers a processor agreement, which its privacy policy says to conclude by emailing DeepL; Pro Individual is a single-user licence the firm can't manage. Paid content may be processed in the US or Japan by default.
  - Grammarly (now Superhuman) trains on what you write unless switched off; team plans bought on the website start with training on until an admin switches it off. Its Enterprise page says the opposite; the guide follows the help article and lists the conflict as a known gap.
  - Notion AI doesn't train on your data by default, but below Enterprise its AI providers keep data for up to 30 days, and Notion's processor agreement rules out sensitive personal data: tax return data, health and biometric information, ID numbers, credit reports, payment card data, data about children under 16 and GDPR special-category data.
  - Perplexity's Free, Pro and Max train on what you type unless switched off, and switching it off doesn't remove what was collected. Enterprise doesn't train and includes a processor agreement; data is processed in the US. Its processor agreement keeps what people type until the firm deletes it, and new AI model providers come with no notice period (the only recourse is to stop using that model).
  - A tool added between full checks now carries its own `checked` date; pages, the open data, and the kits show it. The question "People reading chats" is now "People reading what you enter". The hub's two account cards no longer speak for every tool: most personal accounts have no processor agreement and train by default (DeepL Free has no setting at all), DeepL Pro Individual is named as the exception to "keep client data out", and on the work side most don't train by default and most let admins set retention. No facts about the first five tools changed.
- **A colleague wants to use a new AI tool** 1.0.0 (kit 4, `new-tool-check`): ten questions to check an AI tool that isn't in the guide, on the vendor's own pages, with what each answer means, the firm's decision, and a record saved as Word, print or text. Runs in the browser; sends and stores nothing. A blank checklist in Word.
- **Client data went into an AI tool** 1.3.0 and **A client asks how you use AI with their data** 1.1.0: the four new tools are in the record builder, the staff pages and the statement builder, each account with its own check date. The Dutch notes and statement wording for them were written with AI and still need a Dutch reader.
- **All guide and kit pages:** "on" and "off" are bold wherever the text describes a setting's state ("training is **on** until an admin switches it **off**"), and Dutch "aan" and "uit" the same way. That includes the Word records and Markdown files, and the kits' live previews. One helper does it everywhere: `guide/src/states.cjs`.
- **All kit pages:** the summary column beside the builders stays in view while you scroll (the site's overflow rule had stopped it sticking), and bold text in the document preview is readable.

## 29 November 2026 (later)

- **AI accounts guide** 1.3.0: full check. All 41 sources re-read on 29 Nov 2026, so every fact and source now carries that date and the "Corrected" note is gone. What changed:
  - ChatGPT Business: the storage region doesn't decide where requests are processed, and with a region outside the US a copy of every prompt and response is also kept in the US for a limited time (was: "requests are still processed outside the chosen region, and abuse-monitoring logs stay in the US").
  - ChatGPT Enterprise: data at rest in Europe is at no additional cost; OpenAI doesn't say whether processing in Europe costs extra (was: both "at no additional cost").
  - Microsoft Copilot Chat: on the web it can also use organisational content through a pay-as-you-go agent that has access to it. Its "included at no extra cost" now cites Microsoft's licensing overview and Copilot Chat privacy page instead of the enterprise data protection page, which doesn't say it.
  - Microsoft 365 Copilot Business is now Microsoft Copilot Business (price unchanged, "paid yearly"). Three Microsoft Learn pages moved under /copilot/plan/ and their links follow.
  - Google Workspace: the listed prices are with a one-year commitment, and Business Starter also includes Gemini in Vids and basic Gemini Notebook, not Gemini in Docs, Sheets, Slides, Drive, Meet or Chat (was: "only the Gemini app and Gemini in Gmail").
  - Claude: Enterprise is billed annually; the FAQ says Team doesn't train on your content "by default", as Anthropic's pricing page does.
  - DeepSeek: the Dutch data protection authority's warning now follows the article ("think twice before entering personal or sensitive information"; was "be very careful").
  - New known gaps: ChatGPT Go and Claude Ultra. Both vendors' pricing pages list them as personal plans, but their training pages name only Free, Plus and Pro, and Free, Pro and Max, so the guide doesn't add them to those plans yet.
- **Client data went into an AI tool** 1.2.2: every source re-read on 29 Nov 2026. The AP's page on reporting a data breach was read in full this time (it was only located before) and shows its date, 22 July 2026. Re-rendered on guide 1.3.0. No change to the steps or the record.
- **A client asks how you use AI with their data** 1.0.2: every source re-read on 29 Nov 2026 (AI Act, KvK, ACC, Purdue, EU model clauses). Re-rendered on guide 1.3.0. No change to the questions, sentences or letter.

## 29 November 2026

- **AI accounts guide** 1.2.0: corrections after re-reading 22 vendor pages on 29 Nov 2026. Gemini personal accounts now have a separate training setting ("Chat content including text & uploads", on by default over 18). Microsoft has renamed Microsoft 365 Copilot to Microsoft Copilot and Microsoft 365 Copilot Chat to Microsoft Copilot Chat; plan names follow, with "formerly". Copilot Chat in Outlook can read the user's own mail and some files, and Microsoft's pages disagree on this (now a known gap). Claude Team and Enterprise: chats sent as feedback can be used for training, next to the Development Partner Program. ChatGPT Business and Enterprise: feedback people choose to share can be used for training. Pages show "Corrected 29 November 2026" next to the last full check (22 Nov); sources not re-read keep their old date.
- **Both kits:** re-rendered on the corrected guide data (plan names, source check dates).
- **A client asks how you use AI with their data** 1.0.1: the statement and letter use Microsoft's new names, Microsoft Copilot Chat and Microsoft Copilot.
- The guide's page titles and the Copilot description now match what noxiom.com shows since 28 Nov, so a re-render no longer reverts them.
- **A client asks how you use AI with their data** 1.0.0: released at noxiom.com/client-asks-about-ai (website PR #13). Before release the AI Act wording was checked against the Official Journal (Regulation (EU) 2024/1689 and the Digital Omnibus on AI, Regulation (EU) 2026/1744, read as PDFs from the Publications Office because EUR-Lex refuses automated reading). Article 50's duties for deployers now name biometric categorisation next to emotion recognition, and Article 4 reads as amended: firms take measures to support their staff's AI literacy, with no specific level required. The Dutch statement and letter were written with AI and have not yet been read by a Dutch reader; the page and the Word files say so.

## 28 November 2026

- **All pages:** colours follow the Noxiom logo, the same as noxiom.com: cyan #04C4FB and violet #C25BF9 replace teal #28F7D8 and pink #E843C6, with their darker and lighter shades mapped the same way. No content or version change.

## 23 November 2026 (evening)

- **Client data went into an AI tool** 1.2.1: the staff pages (English and Dutch) now state the reporting rule the way GDPR Articles 33 and 34 put it: report to the Autoriteit Persoonsgegevens unless the breach is unlikely to put anyone at risk, as soon as possible and within 72 hours where possible, tell the people concerned when the risk is high, and when the firm handles the data for a client, tell that client, who decides about reporting. The earlier wording ("only when it is likely to put people at some risk") set the bar the wrong way round. Dutch wording fixes on /nl/klantgegevens-in-ai-tool, and the Dutch page uses the site's Dutch footer.

## 23 November 2026 (later)

- **Client data went into an AI tool** 1.2.0: a Dutch version of the staff page at noxiom.com/nl/klantgegevens-in-ai-tool, paired with the English page through hreflang, and a Dutch staff handout in Word. Rendered from the same template and data file (Dutch strings in `employee_nl`); the Dutch was written with AI.
- **A client asks how you use AI with their data** 0.1.0 (draft): a page at noxiom.com/client-asks-about-ai with a browser-only builder for a one-page AI statement and an answer letter, in English or Dutch, as Word. Only confirmed answers become sentences; the rest are listed as open points. The questions and sentences are a shared fact model, `data/firm-ai-facts.json`, with a JSON Schema for AI assistants; the next kit (client questionnaires) will reuse it.
- **Client data went into an AI tool** 1.1.0: phone first, AI assistant fill-in, JSON save and load (website PR #11).

## 23 November 2026

- **Client data went into an AI tool** 1.0.0: published at noxiom.com/ai-data-incident and noxiom.com/pasted-company-data-into-ai (website PR #10). A page for staff, a page for the firm with a browser-only incident record builder (downloads the record as Word), two Word templates (incident record, staff handout) and three Markdown versions. Built on the AI accounts guide's dataset (checked 22 Nov 2026), GDPR Articles 33 and 34, and EDPB Guidelines 9/2022.
