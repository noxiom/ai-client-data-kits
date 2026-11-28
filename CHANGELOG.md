# Change log

Newest first. Each kit also shows its own change log on its web page.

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
