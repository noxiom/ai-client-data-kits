// AI tool request: the logic, with no access to the page. Shared by the
// browser (inlined into /free/ai-tools/request-a-tool) and the tests (loaded
// with require). It reads nothing from the network or the device.
//
// The rules: the page never decides (the firm does); no money beyond the
// guide's published price and the seat count; what the employee typed goes
// into a link only after the # sign, which browsers never send to a server.
(function (root) {
  "use strict";

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MAX = 200;
  // A mailto link longer than this is cut off by some mail programs.
  var MAIL_MAX = 1800;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function isoDay(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseIso(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null;
  }
  // "11 Dec 2026", from a Date or an ISO day.
  function shortDate(d) {
    if (typeof d === "string") d = parseIso(d);
    return d ? d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear() : "";
  }
  function addMonths(d, n) {
    var x = new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
    var last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
    x.setDate(Math.min(d.getDate(), last));
    return x;
  }
  function clean(s, max) {
    return String(s == null ? "" : s).replace(/[\s\u0000-\u001f]+/g, " ").trim().slice(0, max || MAX);
  }
  function plain(s) { return String(s).replace(/\*\*/g, ""); }
  function fill(t, v) { return String(t).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : m; }); }
  function pairs(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i][0] === id) return list[i];
    return null;
  }

  // ------------------------------------------------------------ the link
  // UTF-8 and base64url by hand: the same code runs in old browsers and in
  // the tests' bare context.
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

  function utf8(s) {
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
        var c2 = s.charCodeAt(i + 1);
        if (c2 >= 0xdc00 && c2 < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00); i++; }
      }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  function fromUtf8(b) {
    var s = "";
    for (var i = 0; i < b.length; ) {
      var c = b[i++];
      if (c >= 0xf0) c = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
      else if (c >= 0xe0) c = ((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
      else if (c >= 0xc0) c = ((c & 31) << 6) | (b[i++] & 63);
      if (c >= 0x10000) { c -= 0x10000; s += String.fromCharCode(0xd800 + (c >> 10), 0xdc00 + (c & 1023)); }
      else s += String.fromCharCode(c);
    }
    return s;
  }
  function b64(s) {
    var b = utf8(s), out = "";
    for (var i = 0; i < b.length; i += 3) {
      var n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
      out += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : "") + (i + 2 < b.length ? B64[n & 63] : "");
    }
    return out;
  }
  function unb64(s) {
    var b = [], bits = 0, acc = 0;
    for (var i = 0; i < s.length; i++) {
      var v = B64.indexOf(s[i]);
      if (v < 0) throw new Error("bad link");
      acc = (acc << 6) | v;
      bits += 6;
      if (bits >= 8) { bits -= 8; b.push((acc >> bits) & 255); }
    }
    return fromUtf8(b);
  }

  // What the request holds, with short keys so the link stays short. Every
  // value read from a link is checked: ids against the lists, text cut to
  // length. The page writes text only as text, never as markup.
  var REQ_TEXT = ["ot", "ov", "op", "f", "n", "s", "q", "i", "fr", "to"];
  var DEC_TEXT = ["m", "nv", "by"];

  function emptyRequest() {
    return { p: "", ot: "", ov: "", op: "", f: "", d: [], w: "", n: "", s: "", b: "", q: "", i: "", u: "", fr: "", to: "", t: "", g: "" };
  }
  function emptyDecision() {
    return { c: "", k: [], x: [], m: "", nv: "", r: "", by: "", dt: "" };
  }

  function sanitizeRequest(K, raw) {
    var T = K.T, r = emptyRequest();
    raw = raw && typeof raw === "object" ? raw : {};
    REQ_TEXT.forEach(function (k) { r[k] = clean(raw[k]); });
    r.s = r.s.replace(/[^0-9]/g, "").slice(0, 5);
    r.p = typeof raw.p === "string" && (raw.p === "other" || find(K, raw.p)) ? raw.p : "";
    if (!r.p && typeof raw.p === "string" && raw.p) r.p = "gone:" + clean(raw.p, 40);
    r.d = (Array.isArray(raw.d) ? raw.d : []).filter(function (id) { return pairs(T.data, id); });
    r.w = pairs(T.who, raw.w) ? raw.w : "";
    r.b = pairs(T.paid, raw.b) ? raw.b : "";
    r.u = pairs(T.using, raw.u) ? raw.u : "";
    r.t = parseIso(raw.t) ? raw.t : "";
    r.g = /^\d+\.\d+\.\d+$/.test(raw.g) ? raw.g : "";
    return r;
  }

  function sanitizeDecision(K, raw, plan) {
    var d = emptyDecision();
    raw = raw && typeof raw === "object" ? raw : {};
    DEC_TEXT.forEach(function (k) { d[k] = clean(raw[k], 400); });
    d.c = pairs(K.T.decisions, raw.c) ? raw.c : "";
    var n = plan ? conditions(K, plan).length : 0;
    d.k = (Array.isArray(raw.k) ? raw.k : []).filter(function (i) { return typeof i === "number" && i >= 0 && i < n && i % 1 === 0; });
    d.x = (Array.isArray(raw.x) ? raw.x : []).map(function (s) { return clean(s, 300); }).filter(Boolean).slice(0, 10);
    d.r = parseIso(raw.r) ? raw.r : "";
    d.dt = parseIso(raw.dt) ? raw.dt : "";
    return d;
  }

  // Drop empty values, so the link carries only what was filled in.
  function compact(o) {
    var out = {};
    Object.keys(o).forEach(function (k) {
      var v = o[k];
      if (v === "" || v == null || (Array.isArray(v) && !v.length)) return;
      out[k] = v;
    });
    return out;
  }

  function encode(req, dec) {
    var h = "r=" + b64(JSON.stringify(compact(req)));
    if (dec) h += "&d=" + b64(JSON.stringify(compact(dec)));
    return h;
  }

  // The hash of a link (without "#"), back to a request and a decision.
  // Anything that doesn't parse gives null: the page then shows the form.
  function decode(K, hash) {
    var m = /(?:^|&)r=([A-Za-z0-9_-]+)/.exec(hash || "");
    if (!m) return null;
    try {
      var req = sanitizeRequest(K, JSON.parse(unb64(m[1])));
      var dm = /(?:^|&)d=([A-Za-z0-9_-]+)/.exec(hash);
      var plan = find(K, req.p);
      var dec = dm ? sanitizeDecision(K, JSON.parse(unb64(dm[1])), plan && plan.plan) : null;
      return { req: req, dec: dec };
    } catch (e) {
      return null;
    }
  }

  // ------------------------------------------------------------ the guide

  function find(K, id) {
    for (var i = 0; i < K.tools.length; i++) {
      var t = K.tools[i];
      for (var j = 0; j < t.p.length; j++) if (t.p[j].i === id) return { tool: t, plan: t.p[j] };
    }
    return null;
  }

  // The tool's first work plan, for "ask for the work plan instead".
  function workPlan(K, id) {
    var f = find(K, id);
    if (!f || f.plan.a === "work") return null;
    for (var j = 0; j < f.tool.p.length; j++) if (f.tool.p[j].a === "work") return f.tool.p[j];
    return null;
  }

  function planName(K, req) {
    var f = find(K, req.p);
    if (f) return f.tool.n + " " + f.plan.n;
    if (req.p === "other") return clean([req.ot, req.op].join(" ")) || K.T.other;
    return K.T.other;
  }

  // The plan's facts, in the guide's order, each with its label and date.
  function facts(K, plan) {
    return K.fields.map(function (id) {
      var f = plan.f[id];
      return { id: id, label: K.T.fact_labels[id], short: f[0], tone: f[1], checked: f[2] };
    });
  }

  // Each fact with a catch, worst first; the guide's text on the tool page
  // says why, with sources.
  var WORST = { critical: 0, unknown: 1, warning: 2 };
  function settle(K, plan) {
    return facts(K, plan)
      .filter(function (f) { return f.tone !== "good"; })
      .sort(function (a, b) { return WORST[a.tone] - WORST[b.tone]; });
  }

  // The conditions to tick: switching training off where the plan needs it,
  // then the tool's admin checks. A check for another plan of the same tool
  // ("Enterprise only: ...") starts unticked, and so does every check on a
  // personal account, which the firm can't manage.
  function conditions(K, plan) {
    var tool = null;
    K.tools.forEach(function (t) { if (t.p.indexOf(plan) !== -1) tool = t; });
    var out = [];
    if (plan.so && plan.so.length) out.push({ text: fill(K.T.switch_off, { steps: plan.so.join(" ") }), on: true });
    (tool ? tool.k : []).forEach(function (c) {
      var forPlan = !c[1] || c[1].indexOf(plan.i) !== -1;
      out.push({ text: c[0], on: forPlan && plan.a === "work" });
    });
    return out;
  }

  // Review in three months, and never later than three months after the
  // guide's own next check.
  function reviewDefault(K, today) {
    var a = addMonths(today, 3);
    var nr = parseIso(K.nr);
    var b = nr ? addMonths(nr, 3) : a;
    return isoDay(a < b ? a : b);
  }

  function newer(a, b) {
    var x = a.split(".").map(Number), y = b.split(".").map(Number);
    for (var i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
  }
  // The guide changed after the request was made: the newest change.
  function changedSince(K, version) {
    if (!version || !newer(K.g, version)) return null;
    for (var i = 0; i < K.ch.length; i++) if (newer(K.ch[i][0], version)) return { version: K.ch[i][0], date: K.ch[i][1] };
    return null;
  }

  // ------------------------------------------------------------ the text

  function dataWords(T, ids) {
    return T.data.filter(function (d) { return ids.indexOf(d[0]) !== -1; }).map(function (d) { return d[1]; });
  }
  // The sensitive kinds the employee didn't tick: what stays out.
  function notWords(T, ids) {
    if (!ids.length) return [];
    return T.data.filter(function (d) { return T.sensitive.indexOf(d[0]) !== -1 && ids.indexOf(d[0]) === -1; }).map(function (d) { return d[1]; });
  }

  function toolLine(K, req) {
    var T = K.T, f = find(K, req.p);
    if (f) return f.tool.n + " " + f.plan.n + " (" + f.tool.v + "), " + (f.plan.a === "work" ? T.work : T.personal);
    if (req.p === "other") return clean([req.ot, req.op].join(" ")) + (req.ov ? " (" + req.ov + ")" : "");
    return "";
  }

  function whoLine(K, req) {
    var T = K.T, parts = [];
    if (req.w === "team") parts.push(req.n || pairs(T.who, "team")[1].toLowerCase());
    else if (req.w === "all") parts.push(T.everyone);
    else if (req.w === "me") parts.push(T.me);
    var n = req.w === "me" && !req.s ? "1" : req.s;
    if (n) parts.push(n === "1" ? T.seat : fill(T.seats, { n: n }));
    if (req.b) parts.push(req.b === "firm" ? T.firm_pays : T.self_pays);
    return parts.join(", ");
  }

  function priceLine(K, req) {
    var f = find(K, req.p), parts = [];
    if (f) parts.push(fill(K.T.price_from_guide, { price: f.plan.pr[0], date: shortDate(f.plan.pr[1]) }));
    if (req.q) parts.push(fill(K.T.quote, { price: req.q }));
    return parts.join("; ");
  }

  function factsLine(K, req) {
    var f = find(K, req.p);
    if (!f) return "";
    return facts(K, f.plan).map(function (x) { return x.label.toLowerCase() + ": " + plain(x.short); }).join(" | ");
  }

  // Label and value pairs, in the order of the terse text.
  function requestPairs(K, req) {
    var T = K.T, L = T.label;
    var data = dataWords(T, req.d).join(", ");
    var not = notWords(T, req.d);
    if (not.length) data += ". " + L.not + ": " + not.join(", ");
    var using = pairs(T.using, req.u);
    return [
      [L.tool, toolLine(K, req)],
      [L["for"], req.f],
      [L.data, data],
      [L.who, whoLine(K, req)],
      [L.price, priceLine(K, req)],
      [L.instead, req.i],
      [L.using, using ? using[1] : ""],
      [L.facts, factsLine(K, req)],
      [L.from, req.fr],
      [L.to, req.to]
    ];
  }

  function aligned(rows) {
    var w = 0;
    rows.forEach(function (r) { if (r[1]) w = Math.max(w, r[0].length + 1); });
    return rows
      .filter(function (r) { return r[1]; })
      .map(function (r) { var k = r[0] + ":"; while (k.length < w + 1) k += " "; return k + plain(r[1]); })
      .join("\n");
  }

  // The request as the employee sends it: one label a line, no sentences.
  function requestText(K, req, link, date) {
    var rows = requestPairs(K, req);
    if (link) rows.splice(rows.length - 2, 0, [K.T.label.decide, link]);
    return fill(K.T.text_title, { date: shortDate(date) }) + "\n" + aligned(rows) + "\n";
  }

  function decisionLabel(K, dec) {
    var d = dec && pairs(K.T.decisions, dec.c);
    return d ? d[1] : K.T.no_decision;
  }

  function chosenConditions(K, req, dec) {
    var f = find(K, req.p);
    var all = f ? conditions(K, f.plan) : [];
    return dec.k.map(function (i) { return all[i] && all[i].text; }).filter(Boolean).concat(dec.x);
  }

  // short: the conditions as a count, for an email that would be too long.
  function decisionPairs(K, req, dec, short) {
    var L = K.T.label;
    var c = chosenConditions(K, req, dec);
    return [
      [L.tool, toolLine(K, req)],
      [L.decision, decisionLabel(K, dec)],
      [L.conditions, short && c.length ? fill(K.T.conditions_in_link, { n: c.length }) : c.map(function (x) { return plain(x).replace(/\.$/, ""); }).join("; ")],
      [L.may, dec.m],
      [L.never, dec.nv],
      [L.review, dec.r ? shortDate(dec.r) : ""],
      [L.by, dec.by]
    ];
  }

  function decisionText(K, req, dec, link, date, short) {
    var rows = decisionPairs(K, req, dec, short);
    if (link) rows.push([K.T.label.request, link]);
    return fill(K.T.text_decision_title, { date: shortDate(date) }) + "\n" + aligned(rows) + "\n";
  }

  // A mailto: link, or null when it would be too long for a mail program.
  function mailto(subject, body) {
    var url = "mailto:?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body.replace(/\n/g, "\r\n"));
    return url.length > MAIL_MAX ? null : url;
  }

  // ------------------------------------------------------------ register

  // One row in the 12 columns of the AI accounts register (the CSV in the
  // guide's downloads), as values; rowTsv joins them for a spreadsheet.
  function registerRow(K, req, dec) {
    var T = K.T, f = find(K, req.p);
    var plan = f ? f.plan : null;
    var seats = req.w === "me" && !req.s ? "1" : req.s;
    var planCell = plan ? plan.n : clean([req.op].join(""));
    var extra = [];
    if (seats) extra.push(seats === "1" ? T.seat : fill(T.seats, { n: seats }));
    if (req.b === "me") extra.push(T.self_pays);
    if (extra.length) planCell += " (" + extra.join(", ") + ")";
    var who = req.w === "team" ? req.n : req.w === "all" ? T.everyone : req.w === "me" ? req.fr : "";
    var fact = function (id) { return plan ? plan.f[id] : null; };
    var training = plan ? fill(T.row_training, { short: plain(fact("training")[0]), date: fact("training")[2] }) : T.row_training_other;
    var conds = chosenConditions(K, req, dec);
    var dpaCond = conds.some(function (c) { return /\bDPA\b|Data Processing|processor agreement/i.test(c); });
    var dpa = dpaCond ? T.row_dpa_condition : plan ? fill(T.row_dpa_guide, { short: plain(fact("contract")[0]) }) : "";
    var notes = conds.map(function (c) { return plain(c).replace(/\.$/, ""); });
    notes.push(fill(T.row_notes, { date: req.t || "", from: req.fr || T.unknown, by: dec.by || T.unknown }));
    return [
      f ? f.tool.n : req.ot,
      plan ? (plan.a === "work" ? T.row_work : T.row_personal) : "",
      planCell,
      who,
      req.f,
      dec.m,
      dec.nv,
      training,
      dpa,
      dec.c ? decisionLabel(K, dec) : "",
      dec.r,
      notes.join("; ")
    ].map(function (v) { return clean(v, 2000); });
  }

  function rowTsv(row) {
    return row.map(function (v) { return String(v).replace(/[\t\r\n]+/g, " "); }).join("\t");
  }

  // What may and must not go in, as the approver's fields start: from the
  // ticks in the request.
  function dataDefaults(K, req) {
    var T = K.T;
    var cap = function (s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };
    return { m: cap(dataWords(T, req.d).join(", ")), nv: cap(notWords(T, req.d).join(", ")) };
  }

  // ------------------------------------------------------------ the record
  // Word, print and the preview all come from these blocks (docx-core.js).

  function recordBlocks(K, req, dec, date) {
    var T = K.T, f = find(K, req.p);
    var name = planName(K, req);
    var b = [{ type: "title", text: fill(T.record_title, { tool: name }) }];
    b.push({ type: "p", text: fill(T.record_meta, { date: shortDate(req.t || date) }) + (req.fr ? ", " + T.label.from.toLowerCase() + " " + req.fr : "") + (req.to ? ", " + T.label.to.toLowerCase() + " " + req.to : "") + "." });
    b.push({ type: "h1", text: T.request_title });
    requestPairs(K, req).slice(0, 7).forEach(function (r) { if (r[1]) b.push({ type: "p", text: "**" + r[0] + ":** " + r[1] }); });
    if (f) {
      b.push({ type: "h1", text: fill(T.record_facts, { version: K.g, date: shortDate(K.gc) }) });
      b.push({ type: "bullets", items: facts(K, f.plan).map(function (x) { return "**" + x.label + ":** " + x.short + " (" + shortDate(x.checked) + ")"; }) });
      b.push({ type: "p", text: "**" + T.depends + ":** " + f.plan.vt });
      var s = settle(K, f.plan);
      b.push({ type: "h1", text: T.settle_title });
      b.push({ type: "bullets", items: s.map(function (x) { return "**" + x.label + ":** " + x.short; }).concat([T.not_in_guide]) });
    } else {
      b.push({ type: "p", text: T.other_note });
    }
    if (dec) {
      b.push({ type: "h1", text: T.decision_title });
      b.push({ type: "p", text: "**" + decisionLabel(K, dec) + "**" + (dec.dt ? ". " + fill(T.decided, { date: shortDate(dec.dt) }) : "") });
      var c = chosenConditions(K, req, dec);
      if (c.length) {
        b.push({ type: "p", text: "**" + T.conditions_title + ":**" });
        b.push({ type: "bullets", items: c });
      }
      [[T.may_label, dec.m], [T.never_label, dec.nv], [T.review_label, dec.r ? shortDate(dec.r) : ""], [T.by_label, dec.by]].forEach(function (r) {
        if (r[1]) b.push({ type: "p", text: "**" + r[0] + ":** " + r[1] });
      });
      b.push({ type: "h1", text: T.row_title });
      var row = registerRow(K, req, dec);
      b.push({ type: "bullets", items: T.register.map(function (h, i) { return "**" + h + ":** " + (row[i] || "-"); }) });
    }
    b.push({ type: "small", text: K.notRecord + " " + fill(T.record_footer, { version: K.v, guide: K.g }) });
    return b;
  }

  var api = {
    isoDay: isoDay,
    shortDate: shortDate,
    addMonths: addMonths,
    b64: b64,
    unb64: unb64,
    emptyRequest: emptyRequest,
    emptyDecision: emptyDecision,
    sanitizeRequest: sanitizeRequest,
    sanitizeDecision: sanitizeDecision,
    encode: encode,
    decode: decode,
    find: find,
    workPlan: workPlan,
    planName: planName,
    facts: facts,
    settle: settle,
    conditions: conditions,
    reviewDefault: reviewDefault,
    changedSince: changedSince,
    requestPairs: requestPairs,
    requestText: requestText,
    decisionLabel: decisionLabel,
    decisionText: decisionText,
    mailto: mailto,
    registerRow: registerRow,
    rowTsv: rowTsv,
    dataDefaults: dataDefaults,
    recordBlocks: recordBlocks,
    MAIL_MAX: MAIL_MAX
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ToolRequestLogic = api;
})(this);
