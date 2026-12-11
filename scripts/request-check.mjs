// Uses the AI tool request the way people would, in a real browser:
// headless Edge (or Chrome) over the DevTools protocol, at 1366 x 800 and at
// phone size (390 x 844). The employee picks a personal plan, switches to the
// work plan, fills in the request; the page opens from its own link as the
// decision page; a decision is ticked. Screenshots of each step and a JSON
// report (the request text, link and mailto lengths, the register row, the
// Word file's size, sideways scrolling, script errors) land in <outdir>.
//
//   node src/preview.mjs && (cd preview && python3 serve.py 8813 &)
//   node scripts/request-check.mjs <outdir> [base-url] [file-prefix]
//
// Written for WSL with Edge on Windows. Set EDGE to another Chromium binary
// elsewhere.
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.argv[3] || "http://127.0.0.1:8813";
const PAGE = "/free/ai-tools/request-a-tool";
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const PREFIX = process.argv[4] || "";
const PORT = 9483;
const CDP = `http://127.0.0.1:${PORT}`;
const EDGE = process.env.EDGE || "/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = async () => { try { return (await fetch(`${CDP}/json/version`)).ok; } catch { return false; } };
if (!(await alive())) {
  spawn(EDGE, ["--headless=new", `--remote-debugging-port=${PORT}`, "--user-data-dir=C:\\Users\\Public\\noxiom-shots-tr", "--no-first-run", "about:blank"], { detached: true, stdio: "ignore" }).unref();
  for (let i = 0; i < 40 && !(await alive()); i++) await sleep(500);
}
const t = await (await fetch(`${CDP}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
let id = 0; const pend = new Map(); const on = new Set(); const errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { const { res, rej } = pend.get(d.id); pend.delete(d.id); d.error ? rej(new Error(d.error.message)) : res(d.result); } else { if (d.method === "Runtime.exceptionThrown") errors.push(JSON.stringify(d.params.exceptionDetails).slice(0, 300)); if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(JSON.stringify(d.params.args).slice(0, 300)); on.forEach((f) => f(d)); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };
await send("Page.enable"); await send("Runtime.enable");
const goto = async (u) => { const l = new Promise((r) => { const f = (d) => d.method === "Page.loadEventFired" && (on.delete(f), r()); on.add(f); }); await send("Page.navigate", { url: u.startsWith("http") ? u : BASE + u }); await Promise.race([l, sleep(15000)]); await sleep(700); };
const shot = async (name) => { await sleep(500); const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${PREFIX}${name}.png`, Buffer.from(r.data, "base64")); console.log("shot", name); };
const scrollTo = (sel, off = 70) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - ${off}); return el.getBoundingClientRect().top; })()`);
const click = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.click(); return !!el; })()`);
const typeIn = (sel, v) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
const report = {};
for (const [dev, w, h, mobile] of [["desktop", 1366, 800, false], ["phone", 390, 844, true]]) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile });
  await send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
  await goto(PAGE);
  await scrollTo("#builder-wrap", 80);
  await shot(`${dev}-1-request-empty`);
  // A personal plan first: the guide's line and the switch.
  await click('input[name="tr-tool"][value="chatgpt"]');
  await sleep(200);
  await click('input[name="tr-plan"][value="chatgpt-personal"]');
  await sleep(200);
  await scrollTo("#tr-plan-field", 80);
  await shot(`${dev}-2-personal-plan`);
  report[dev + "-switch"] = await ev(`document.querySelector("#tr-warn button").textContent`);
  await click("#tr-warn button");
  await typeIn('[data-f="f"]', "Draft client emails and proposals");
  for (const v of ["internal", "client"]) await click(`input[name="tr-data"][value="${v}"]`);
  await click('input[name="tr-who"][value="team"]');
  await typeIn("#tr-team", "Account managers");
  await typeIn('[data-f="s"]', "5");
  await click('input[name="tr-paid"][value="firm"]');
  await typeIn('[data-f="i"]', "Nothing we have does this");
  await click('input[name="tr-using"][value="no"]');
  await typeIn('[data-f="fr"]', "J. de Vries, account manager");
  await typeIn('[data-f="to"]', "Office manager");
  await sleep(300);
  await scrollTo("#tr-plan-field", 80);
  await shot(`${dev}-3-preset-filled`);
  await scrollTo(".tr-facts", 80);
  await shot(`${dev}-4-preset-facts-and-send`);
  report[dev + "-text"] = await ev(`document.getElementById("tr-text").textContent`);
  report[dev + "-mailto-len"] = await ev(`document.getElementById("tr-email").getAttribute("data-href").length`);
  const link = await ev(`document.getElementById("tr-open").href`);
  report[dev + "-link-len"] = link.length;
  await goto(link);
  await click('input[name="tr-decision"][value="allowed"]');
  await typeIn("#tr-d-by", "M. Bakker, owner");
  await sleep(300);
  await ev("window.scrollTo(0, 0)");
  await scrollTo("#builder-wrap", 80);
  await shot(`${dev}-5-decision-page`);
  await scrollTo("#tr-d-conds", 140);
  await shot(`${dev}-6-decision-conditions`);
  await scrollTo("#tr-row-card", 80);
  await shot(`${dev}-7-register-row`);
  report[dev + "-row"] = await ev(`ToolRequestLogic.rowTsv((() => { const K = JSON.parse(document.getElementById("kit-data").textContent); const g = ToolRequestLogic.decode(K, location.hash.slice(1)); return ToolRequestLogic.registerRow(K, g.req, ToolRequestLogic.sanitizeDecision(K, { c: "allowed", k: [0, 1], by: "M. Bakker, owner", r: "2027-03-11" }, ToolRequestLogic.find(K, g.req.p).plan)); })())`);
  report[dev + "-word-visible"] = await ev(`getComputedStyle(document.getElementById("tr-d-word")).display`);
  report[dev + "-docx-bytes"] = await ev(`(() => { const K = JSON.parse(document.getElementById("kit-data").textContent); const g = ToolRequestLogic.decode(K, location.hash.slice(1)); const b = ToolRequestLogic.recordBlocks(K, g.req, ToolRequestLogic.emptyDecision(), new Date()); return DocxCore.zipStored(DocxCore.parts(b, { title: "x", date: "2026-12-11", lang: "en-GB" }), "2026-12-11").length; })()`);
  report[dev + "-overflow"] = await ev(`document.documentElement.scrollWidth > window.innerWidth`);
  report[dev + "-reply-mailto-len"] = await ev(`document.getElementById("tr-d-email").getAttribute("data-href").length`);
}
report.errors = errors;
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await send("Target.closeTarget", { targetId: t.id }).catch(() => {});
process.exit(0);
