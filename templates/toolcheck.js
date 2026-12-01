// AI tool check (kit 4): the page. Reads the answers from the controls,
// shows what each means, and makes the record (Word, print, text).
// Nothing is sent and nothing is stored: no network, no cookies, no storage.
(function () {
  "use strict";
  var K = JSON.parse(document.getElementById("kit-data").textContent);
  var L = window.ToolCheckLogic;
  var D = window.DocxCore;
  var app = document.getElementById("tool-check");
  if (!app || !L || !D) return;
  var $ = function (id) { return document.getElementById(id); };
  app.hidden = false;
  var fallback = $("check-fallback");
  if (fallback) fallback.hidden = true;

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function inline(s) {
    return esc(s).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\t/g, " ");
  }
  function pill(text, tone) {
    var t = K.tones[tone] || K.tones.unknown;
    // The hidden label says what the colour means, unless the text already does.
    var sr = t.sr && t.sr !== text ? '<span class="visually-hidden">' + esc(t.sr) + ": </span>" : "";
    return '<span class="pill pill-' + tone + '"><span class="pill-icon" aria-hidden="true">' + t.icon + "</span>" + sr + esc(text) + "</span>";
  }

  var state = {};
  function read() {
    state = { fields: {}, answers: {}, where: {}, decision: "", note: "" };
    app.querySelectorAll("[data-record-field]").forEach(function (el) { state.fields[el.getAttribute("data-record-field")] = el.value; });
    app.querySelectorAll("[data-where]").forEach(function (el) { state.where[el.getAttribute("data-where")] = el.value; });
    K.questions.forEach(function (q) {
      var c = app.querySelector('input[name="q-' + q.id + '"]:checked');
      if (c) state.answers[q.id] = c.value;
    });
    var d = app.querySelector('input[name="f-decision"]:checked');
    state.decision = d ? d.value : "";
    state.note = $("f-note").value;
    return state;
  }

  function blocksHtml(blocks) {
    return blocks
      .map(function (b) {
        if (b.type === "title") return "<h3>" + inline(b.text) + "</h3>";
        if (b.type === "h1") return "<h4>" + inline(b.text) + "</h4>";
        if (b.type === "h2") return "<h5>" + inline(b.text) + "</h5>";
        if (b.type === "bullets") return "<ul>" + b.items.map(function (i) { return "<li>" + inline(i) + "</li>"; }).join("") + "</ul>";
        if (b.type === "small") return '<p class="small">' + inline(b.text) + "</p>";
        return "<p>" + inline(b.text) + "</p>";
      })
      .join("");
  }

  function readings() {
    K.questions.forEach(function (q) {
      var box = app.querySelector('[data-reading="' + q.id + '"]');
      var id = state.answers[q.id];
      var o = null;
      q.options.forEach(function (x) { if (x.id === id) o = x; });
      if (!o) {
        box.hidden = true;
        box.innerHTML = "";
        return;
      }
      box.hidden = false;
      box.innerHTML = pill(K.toneLabels[o.tone], o.tone) + " <span>" + esc(o.reading) + "</span>";
    });
  }

  function guideNote() {
    var box = $("guide-match");
    var tool = L.guideMatch(K, state.fields.tool);
    if (!tool) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    box.hidden = false;
    box.innerHTML = "Our AI accounts guide covers <strong>" + esc(tool.name) + '</strong>, per account and with sources: <a href="/' + esc(tool.slug) + '">read the ' + esc(tool.name) + " page</a>. Checking it here as well is fine; compare your answers with the guide's.";
  }

  function summaryCard() {
    var m = L.meaning(K, state);
    var box = $("meaning");
    if (!m.summary.answered) {
      box.innerHTML = '<p class="kit-deadline-empty">' + esc(K.summary.empty) + "</p>";
    } else {
      box.innerHTML = m.lines
        .map(function (l) {
          var head = l.tone === "open" ? "<strong>" + esc(l.head) + "</strong>" : pill(l.head, l.tone);
          var items = l.items.length ? '<ul class="kit-open-list">' + l.items.map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ul>" : "";
          return '<div class="kit-factor-group"><p class="kit-factor-head">' + head + "</p>" + (l.note ? '<p class="kit-fact">' + esc(l.note) + "</p>" : "") + items + "</div>";
        })
        .join("");
    }
    var progress = m.summary.answered + " of " + K.questions.length + " answered";
    $("progress").textContent = progress;
    $("kit-bar-text").innerHTML = "<strong>" + esc(progress) + "</strong><span>" + (m.summary.critical.length ? esc(K.summary.critical) : "&nbsp;") + "</span>";
  }

  function update() {
    read();
    readings();
    guideNote();
    summaryCard();
    $("preview").innerHTML = blocksHtml(L.recordBlocks(K, state, new Date()));
  }

  app.addEventListener("input", update);
  app.addEventListener("change", update);

  var DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  function save(bytes, type, filename) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bytes], { type: type }));
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 0);
  }

  $("tc-download").addEventListener("click", function () {
    read();
    var now = new Date();
    var day = L.isoDay(now);
    var blocks = L.recordBlocks(K, state, now);
    save(D.zipStored(D.parts(blocks, { title: K.record.title, date: day, lang: "en-GB" }), day), DOCX, "ai-tool-check-" + day + ".docx");
  });

  $("tc-print").addEventListener("click", function () {
    read();
    $("print-record").innerHTML = blocksHtml(L.recordBlocks(K, state, new Date()));
    window.print();
  });

  $("tc-copy").addEventListener("click", function (event) {
    var button = event.currentTarget;
    if (!navigator.clipboard) return;
    read();
    navigator.clipboard.writeText(L.blocksToText(L.recordBlocks(K, state, new Date()))).then(function () {
      button.textContent = "Copied";
      setTimeout(function () { button.textContent = "Copy as text"; }, 2000);
    });
  });

  $("tc-clear").addEventListener("click", function () {
    if (!window.confirm("Clear everything you filled in? Nothing is saved anywhere, so this can't be undone.")) return;
    app.querySelectorAll("input[type=text], textarea").forEach(function (el) { el.value = ""; });
    app.querySelectorAll("input[type=radio]").forEach(function (el) { el.checked = false; });
    update();
  });

  $("kit-bar-save").addEventListener("click", function () {
    var card = $("save-card");
    card.scrollIntoView({ behavior: "smooth", block: "start" });
    card.focus({ preventScroll: true });
  });

  window.addEventListener("beforeunload", function (event) {
    if (L.hasAnswers(read())) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  update();
  // "on" and "off" in bold where they describe a setting, in live text too.
  if (window.NoxStates) window.NoxStates.watch(document.querySelector("main"));
})();
