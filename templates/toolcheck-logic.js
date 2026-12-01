// AI tool check (kit 4): the logic, with no access to the page.
// Shared by the browser (inlined into /ai-tool-check) and the tests (loaded
// with require). It reads nothing from the network or the device.
//
// The rule: the check shows what each answer means and never adds them up.
// One answer can decide it, so there is no score; the decision is the
// firm's, and the record says so.
(function (root) {
  "use strict";

  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function pad(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function humanDate(date) {
    return date.getDate() + " " + MONTHS[date.getMonth()] + " " + date.getFullYear();
  }

  function isoDay(date) {
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }

  function clean(text) {
    return String(text == null ? "" : text).replace(/\s+/g, " ").trim();
  }

  // Letters and digits only, lower case: "Notion AI" and "notion-ai" match.
  function norm(text) {
    return clean(text).toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  // The guide's tool whose name or id the typed name contains, if any.
  function guideMatch(K, typed) {
    var t = norm(typed);
    if (t.length < 3) return null;
    for (var i = 0; i < K.guideTools.length; i++) {
      var tool = K.guideTools[i];
      var keys = [tool.id].concat(tool.names);
      for (var j = 0; j < keys.length; j++) {
        var k = norm(keys[j]);
        if (k && (t.indexOf(k) !== -1 || (t.length >= 4 && k.indexOf(t) === 0))) return tool;
      }
    }
    return null;
  }

  function option(q, id) {
    for (var i = 0; i < q.options.length; i++) if (q.options[i].id === id) return q.options[i];
    return null;
  }

  // Answers grouped by what they mean, in question order. Never a total.
  function summarize(K, state) {
    var out = { critical: [], warning: [], unknown: [], good: [], open: [] };
    K.questions.forEach(function (q, i) {
      var o = option(q, (state.answers || {})[q.id]);
      if (!o) out.open.push(i + 1);
      else out[o.tone].push({ n: i + 1, q: q.q, label: o.label, reading: o.reading });
    });
    out.answered = K.questions.length - out.open.length;
    return out;
  }

  // Short lines for the record and the summary card, worst first.
  function meaning(K, state) {
    var s = summarize(K, state);
    var S = K.summary;
    var lines = [];
    var item = function (a) { return a.n + ". " + a.q + " " + a.label + "."; };
    if (s.critical.length) lines.push({ tone: "critical", head: S.critical, note: S.critical_note, items: s.critical.map(item) });
    if (s.unknown.length) lines.push({ tone: "unknown", head: S.unknown, note: S.unknown_note, items: s.unknown.map(item) });
    if (s.warning.length) lines.push({ tone: "warning", head: S.warning, note: S.warning_note, items: s.warning.map(item) });
    if (s.open.length && s.answered) lines.push({ tone: "open", head: S.open, note: "", items: [(s.open.length === 1 ? "Question " : "Questions ") + s.open.join(", ") + "."] });
    if (!s.critical.length && !s.unknown.length && !s.open.length) lines.push({ tone: "good", head: S.good, note: S.clear, items: [] });
    return { summary: s, lines: lines };
  }

  function fill(text, vars) {
    return String(text).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; });
  }

  // The record: Word, print and plain text all come from these blocks.
  function recordBlocks(K, state, date) {
    var R = K.record;
    var f = state.fields || {};
    var tool = clean(f.tool) || "an AI tool";
    var b = [{ type: "title", text: R.title + ": " + tool }];
    var meta = [];
    K.fields.forEach(function (field) {
      var v = clean(f[field.id]);
      if (v) meta.push("**" + field.label + ":** " + v);
    });
    meta.push("**Date:** " + humanDate(date));
    b.push({ type: "p", text: meta.join(". ") + "." });
    b.push({ type: "p", text: R.intro });

    b.push({ type: "h1", text: R.answers });
    K.questions.forEach(function (q, i) {
      b.push({ type: "h2", text: i + 1 + ". " + q.q });
      var o = option(q, (state.answers || {})[q.id]);
      if (!o) {
        b.push({ type: "p", text: "**" + R.answer + ":** " + R.not_answered + "." });
        return;
      }
      b.push({ type: "p", text: "**" + R.answer + ":** " + o.label + ". " + o.reading });
      b.push({ type: "p", text: R.where + ": " + (clean((state.where || {})[q.id]) || R.not_noted) + "." });
    });

    b.push({ type: "h1", text: R.meaning });
    meaning(K, state).lines.forEach(function (l) {
      b.push({ type: "p", text: "**" + l.head + ".** " + l.note });
      if (l.items.length) b.push({ type: "bullets", items: l.items });
    });

    b.push({ type: "h1", text: R.decision });
    var d = null;
    K.decision.options.forEach(function (o) { if (o[0] === state.decision) d = o[1]; });
    b.push({ type: "p", text: d ? d + "." : R.no_decision + "." });
    if (clean(state.note)) b.push({ type: "p", text: clean(state.note) });
    b.push({ type: "small", text: fill(R.footer, { version: K.version }) });
    return b.filter(function (x) { return x.type !== "p" || x.text; });
  }

  function blocksToText(blocks) {
    var plain = function (t) { return String(t).replace(/\*\*/g, "").replace(/\t/g, " "); };
    var out = [];
    blocks.forEach(function (b) {
      if (b.type === "title") out.push(plain(b.text).toUpperCase(), "");
      else if (b.type === "h1") out.push("", plain(b.text).toUpperCase());
      else if (b.type === "h2") out.push("", plain(b.text));
      else if (b.type === "bullets") b.items.forEach(function (i) { out.push("- " + plain(i)); });
      else out.push(plain(b.text), "");
    });
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }

  function hasAnswers(state) {
    var f = state.fields || {};
    var any = function (o) { return Object.keys(o || {}).some(function (k) { return clean(o[k]); }); };
    return any(f) || any(state.answers) || any(state.where) || !!state.decision || !!clean(state.note);
  }

  var api = {
    humanDate: humanDate,
    isoDay: isoDay,
    guideMatch: guideMatch,
    summarize: summarize,
    meaning: meaning,
    recordBlocks: recordBlocks,
    blocksToText: blocksToText,
    hasAnswers: hasAnswers
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ToolCheckLogic = api;
})(this);
