# Kits

Each kit answers one situation a small firm runs into with AI tools and client data. A kit is a web page on noxiom.com (the front door), plus templates you can download, adapt and keep.

| Kit | Situation | Status |
|---|---|---|
| [client-data-in-ai](client-data-in-ai/) | Someone put client or company data into an AI tool. What now? English, and a Dutch staff page | Live, 1.3.2 |
| [client-asks-about-ai](client-asks-about-ai/) | A client asks: "do you use AI with our data?" A one-page AI statement and answer letter, and from the same answers one page of AI rules for staff, English or Dutch, built only from what the firm confirmed | Live, 1.1.1; 1.2.0 (the staff rules) released, live once the website PR merges |
| questionnaire-ai-answers | A client's security or supplier questionnaire has an AI section. An answer bank, built on the same firm AI facts as client-asks-about-ai | Planned |
| staff-ai-one-pager | "Can I use my own ChatGPT for work?" A one-page staff rule sheet built around accounts and data types | Built into client-asks-about-ai 1.2.0 as its staff rules (2 Dec 2026) |
| tool-request | "Can I use this AI tool for work?" asked properly: a short request with the guide's facts filled in, and a decision page for whoever decides (data `data/tool-request.json`, page only, no Markdown templates) | Built, 1.0.0, English; Dutch next |
| [new-tool-check](new-tool-check/) | A colleague asks to use a new AI tool. Ten questions to look up on the vendor's own pages, what each answer means, and a record the firm keeps. No score: one answer can decide it | Live, 1.1.0 |

The reasoning behind this list is in Noxiom's research notes; the short version: each one is a moment that actually happens to a 10-50 person firm, where the free answers are thin, generic or written for large companies.

Kits 2 and 3 share one fact model about the firm's own AI tools: `data/firm-ai-facts.json` (questions, allowed answers, and one sentence per answer in English and Dutch, for the statement and, in `staff_lines`, for the staff rules). A firm saves its answers once and reuses them.

All kits share one dataset of vendor facts per account type: the [AI accounts guide](https://noxiom.com/ai-accounts), each fact with the date it was checked.
