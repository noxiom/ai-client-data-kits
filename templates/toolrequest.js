// AI tool request: the page. The employee's form, and the decision page
// that the same address shows when it is opened from a request link.
// Nothing is sent and nothing is stored: no network, no cookies, no storage.
// Text is only ever written as text (textContent), never parsed as markup.
(function () {
  "use strict";
  var K = JSON.parse(document.getElementById("kit-data").textContent);
  var L = window.ToolRequestLogic;
  var D = window.DocxCore;
  var T = K.T;
  var $ = function (id) { return document.getElementById(id); };
  var ask = $("tr-ask"), decide = $("tr-decide");
  if (!ask || !decide || !L || !D) return;
  $("tr-fallback").hidden = true;

  // ---------------------------------------------------------------- DOM
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") el.textContent = attrs[k];
      else if (k === "hidden" || k === "checked") el[k] = !!attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  // **bold** runs (from the guide's text) as <strong>, the rest as text.
  function rich(text) {
    var frag = document.createDocumentFragment();
    String(text).split(/(\*\*[^*]+\*\*)/).forEach(function (part) {
      if (!part) return;
      if (/^\*\*[^*]+\*\*$/.test(part)) frag.appendChild(h("strong", { text: part.slice(2, -2) }));
      else frag.appendChild(document.createTextNode(part));
    });
    return frag;
  }
  function put(el, kids) {
    el.textContent = "";
    kids.forEach(function (k) { if (k) el.appendChild(k); });
  }
  function pill(text, tone) {
    var t = K.tones[tone] || K.tones.unknown;
    return h("span", { "class": "pill pill-" + tone }, [h("span", { "class": "pill-icon", "aria-hidden": "true", text: t[0] }), h("span", { "class": "visually-hidden", text: t[1] + ": " }), rich(text)]);
  }
  function chip(href, text) { return h("a", { "class": "nx-chip", href: href }, [text + " ", h("i", { "aria-hidden": "true", text: "\u203a" })]); }
  function flash(button, label) {
    button.textContent = T.copied;
    setTimeout(function () { button.textContent = label; }, 2000);
  }
  function copy(button, text) {
    if (!navigator.clipboard) return;
    var label = button.textContent;
    navigator.clipboard.writeText(text).then(function () { flash(button, label); });
  }

  // ---------------------------------------------------------------- the form
  var req = L.emptyRequest();
  var tool = null;
  var inputs = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var val = function (name) { var c = ask.querySelector('input[name="' + name + '"]:checked'); return c ? c.value : ""; };

  function planRows(t) {
    var box = $("tr-plans");
    put(box, t.p.map(function (p) {
      var input = h("input", { type: "radio", name: "tr-plan", value: p.i, autocomplete: "off" });
      input.checked = req.p === p.i || t.p.length === 1;
      return h("label", { "class": "kit-row" }, [input, h("span", { "class": "kit-ind", "aria-hidden": "true" }), h("span", { "class": "kit-row-text" }, [h("strong", { text: p.n }), h("span", { "class": "tr-acct", text: " " + (p.a === "work" ? T.work : T.personal) })])]);
    }));
  }

  function read() {
    var t = val("tr-tool");
    var r = L.emptyRequest();
    inputs("#tr-ask [data-f]").forEach(function (el) { r[el.getAttribute("data-f")] = el.value; });
    r.d = inputs('#tr-ask input[name="tr-data"]:checked').map(function (el) { return el.value; });
    r.w = val("tr-who");
    r.b = val("tr-paid");
    r.u = val("tr-using");
    if (t === "other") r.p = "other";
    else if (t) r.p = val("tr-plan");
    r.t = L.isoDay(new Date());
    r.g = K.g;
    req = L.sanitizeRequest(K, r);
    return t;
  }

  // The plan's facts as the guide states them, what the guide says it
  // depends on, and a link to the plan's card on the guide's tool page,
  // which has the full text and every source with its date.
  function factsBlock(found) {
    var plan = found.plan;
    var rows = L.facts(K, plan).map(function (f) {
      return h("li", {}, [h("span", { "class": "tr-k", text: f.label }), pill(f.short, f.tone)]);
    });
    return h("div", {}, [
      h("ul", { "class": "tr-facts-list" }, rows),
      h("p", { "class": "kit-fact" }, [h("strong", { text: T.depends + ": " }), rich(plan.vt)]),
      h("p", { "class": "tr-links" }, [chip(found.tool.s + "#plan-" + plan.i, T.settle_more + ": " + found.tool.n + " " + plan.n)]),
    ]);
  }

  function update() {
    var t = val("tr-tool");
    tool = null;
    K.tools.forEach(function (x) { if (x.i === t) tool = x; });
    $("tr-plan-field").hidden = !tool;
    $("tr-other").hidden = t !== "other";
    // The plan rows follow the tool; a tool with one plan has it ticked.
    if (tool && !$("tr-plans").querySelector('input[value="' + tool.p[0].i + '"]')) planRows(tool);
    read();
    var found = L.find(K, req.p);
    // A personal account: the guide's own line, and the work plan one tap away.
    var warn = $("tr-warn");
    if (found && found.plan.vs === "not-for-client-data") {
      var alt = L.workPlan(K, found.plan.i);
      var kids = [pill(T.keep_out, "critical"), h("p", { "class": "kit-fact" }, [h("strong", { text: T.guide_says + ": " }), rich(found.plan.vt)])];
      if (alt) {
        var b = h("button", { type: "button", "class": "kit-btn", text: T.switch_to.replace("{plan}", found.tool.n + " " + alt.n) });
        b.addEventListener("click", function () {
          var r = $("tr-plans").querySelector('input[value="' + alt.i + '"]');
          if (r) { r.checked = true; r.focus(); update(); }
        });
        kids.push(b);
      }
      put(warn, kids);
      warn.hidden = false;
    } else {
      warn.hidden = true;
      warn.textContent = "";
    }
    var team = $("tr-team");
    team.hidden = req.w !== "team";
    $("tr-paid-note").hidden = req.b !== "me";
    var price = $("tr-price");
    price.hidden = !found;
    price.textContent = found ? L.requestPairs(K, req)[4][1].split("; ")[0] : "";
    put($("tr-facts"), [found ? factsBlock(found) : h("p", { "class": "kit-hint", text: t === "other" ? T.other_note : T.facts_none })]);
    var link = linkFor(req, null);
    $("tr-text").textContent = L.requestText(K, req, link, new Date());
    $("tr-open").setAttribute("href", "#" + L.encode(req, null));
    var mail = L.mailto(T.mail_subject.replace("{tool}", L.planName(K, req)), L.requestText(K, req, link, new Date()));
    $("tr-email").setAttribute("data-href", mail || "");
    $("tr-email").hidden = !mail;
    $("tr-mail-note").hidden = !!mail;
  }

  function linkFor(r, d) {
    return location.origin + location.pathname + "#" + L.encode(r, d);
  }

  // Email: the visitor's own mail program opens with the text; nothing is sent from here.
  function mail(e) { var u = e.currentTarget.getAttribute("data-href"); if (u) window.location.href = u; }
  $("tr-email").addEventListener("click", mail);
  $("tr-d-email").addEventListener("click", mail);
  ask.addEventListener("input", update);
  ask.addEventListener("change", update);
  $("tr-copy-text").addEventListener("click", function (e) { read(); copy(e.currentTarget, L.requestText(K, req, linkFor(req, null), new Date())); });
  $("tr-copy-link").addEventListener("click", function (e) { read(); copy(e.currentTarget, linkFor(req, null)); });

  // ---------------------------------------------------------------- records
  var DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  function save(bytes, filename) {
    var a = h("a", { download: filename });
    a.href = URL.createObjectURL(new Blob([bytes], { type: DOCX }));
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }
  function word(dec) {
    var now = new Date(), day = L.isoDay(now);
    var blocks = L.recordBlocks(K, req, dec, now);
    save(D.zipStored(D.parts(blocks, { title: blocks[0].text, date: day, lang: T.lang }), day), "ai-tool-request-" + day + ".docx");
  }
  function blocksDom(blocks) {
    return blocks.map(function (b) {
      if (b.type === "title") return h("h1", {}, [rich(b.text)]);
      if (b.type === "h1") return h("h2", {}, [rich(b.text)]);
      if (b.type === "bullets") return h("ul", {}, b.items.map(function (i) { return h("li", {}, [rich(i)]); }));
      if (b.type === "small") return h("p", { "class": "small" }, [rich(b.text)]);
      return h("p", {}, [rich(b.text)]);
    });
  }
  function printRecord(dec) {
    put($("print-record"), blocksDom(L.recordBlocks(K, req, dec, new Date())));
    window.print();
  }
  $("tr-word").addEventListener("click", function () { read(); word(null); });
  $("tr-print").addEventListener("click", function () { read(); printRecord(null); });

  // ---------------------------------------------------------------- decision page
  var dec = L.emptyDecision();
  var dplan = null;

  function dl(box, rows) {
    var kids = [];
    rows.forEach(function (r) {
      if (!r[1]) return;
      kids.push(h("dt", { text: r[0] }), h("dd", {}, [rich(r[1])]));
    });
    put(box, kids);
  }

  function readDecision() {
    var d = L.emptyDecision();
    var c = decide.querySelector('input[name="tr-decision"]:checked');
    d.c = c ? c.value : "";
    d.k = inputs('#tr-d-conds input:checked').map(function (el) { return +el.value; });
    var extra = $("tr-d-extra").value;
    d.x = extra ? [extra] : [];
    d.m = $("tr-d-may").value;
    d.nv = $("tr-d-never").value;
    d.r = $("tr-d-review").value;
    d.by = $("tr-d-by").value;
    d.dt = L.isoDay(new Date());
    dec = L.sanitizeDecision(K, d, dplan);
    return dec;
  }

  function updateDecision() {
    readDecision();
    dl($("tr-d-row"), T.register.map(function (head, i) { return [head, L.registerRow(K, req, dec)[i]]; }));
    var subject = T.mail_reply_subject.replace("{tool}", L.planName(K, req)).replace("{decision}", L.decisionLabel(K, dec));
    var link = linkFor(req, dec);
    // The conditions in full when they fit; otherwise the link carries them.
    var mail = L.mailto(subject, L.decisionText(K, req, dec, link, new Date())) || L.mailto(subject, L.decisionText(K, req, dec, link, new Date(), true));
    $("tr-d-email").setAttribute("data-href", mail || "");
    $("tr-d-email").hidden = !mail;
    $("tr-d-mail-note").hidden = !!mail;
  }

  function showDecision(got) {
    req = got.req;
    var found = L.find(K, req.p);
    dplan = found ? found.plan : null;
    $("tr-d-title").textContent = T.text_title.replace("{date}", L.shortDate(req.t || new Date()));
    var seats = L.requestPairs(K, req)[3][1];
    $("tr-d-tool").textContent = L.planName(K, req) + (seats ? ", " + seats : "");
    $("tr-d-from").textContent = [req.fr && T.label.from + ": " + req.fr, req.to && T.label.to + ": " + req.to].filter(Boolean).join(". ");
    var changed = L.changedSince(K, req.g);
    $("tr-changed").hidden = !changed;
    $("tr-changed").textContent = changed ? T.changed.replace("{date}", L.shortDate(changed.date)).replace("{version}", changed.version) : "";
    dl($("tr-d-request"), L.requestPairs(K, req).slice(1, 7));
    // The facts, what has a catch, and the conditions to tick.
    var settle = $("tr-d-settle");
    if (found) {
      $("tr-d-facts-title").textContent = T.facts_title + " (" + K.g + ", " + L.shortDate(K.gc) + ")";
      put($("tr-d-facts"), [factsBlock(found)]);
      var items = L.settle(K, found.plan).map(function (f) {
        return h("li", {}, [pill(f.label + ": " + f.short, f.tone)]);
      });
      put(settle, items.length ? items : [h("li", { "class": "kit-hint", text: T.settle_none })]);
    } else {
      put($("tr-d-facts"), [h("p", { "class": "kit-hint", text: req.p.indexOf("gone:") === 0 ? T.unknown_plan : T.other_note })]);
      put(settle, []);
    }
    var conds = dplan ? L.conditions(K, dplan) : [];
    var d = got.dec || L.emptyDecision();
    put($("tr-d-conds"), conds.map(function (c, i) {
      var input = h("input", { type: "checkbox", name: "tr-cond", value: String(i), autocomplete: "off" });
      input.checked = got.dec ? d.k.indexOf(i) !== -1 : c.on;
      return h("label", { "class": "kit-row" }, [input, h("span", { "class": "kit-ind", "aria-hidden": "true" }), h("span", { "class": "kit-row-text" }, [rich(c.text)])]);
    }));
    var def = L.dataDefaults(K, req);
    inputs('#tr-decide input[name="tr-decision"]').forEach(function (el) { el.checked = el.value === d.c; });
    $("tr-d-extra").value = d.x.join("; ");
    $("tr-d-may").value = got.dec ? d.m : def.m;
    $("tr-d-never").value = got.dec ? d.nv : def.nv;
    $("tr-d-review").value = d.r || L.reviewDefault(K, new Date());
    $("tr-d-by").value = d.by;
    ask.hidden = true;
    decide.hidden = false;
    updateDecision();
  }

  decide.addEventListener("input", updateDecision);
  decide.addEventListener("change", updateDecision);
  $("tr-d-word").addEventListener("click", function () { word(readDecision()); });
  $("tr-d-print").addEventListener("click", function () { printRecord(readDecision()); });
  $("tr-d-copy-text").addEventListener("click", function (e) { readDecision(); copy(e.currentTarget, L.decisionText(K, req, dec, linkFor(req, dec), new Date())); });
  $("tr-d-copy-link").addEventListener("click", function (e) { readDecision(); copy(e.currentTarget, linkFor(req, dec)); });
  $("tr-d-copy-row").addEventListener("click", function (e) { readDecision(); copy(e.currentTarget, L.rowTsv(L.registerRow(K, req, dec))); });

  // ---------------------------------------------------------------- which view
  function route() {
    var got = L.decode(K, location.hash.slice(1));
    if (got) {
      showDecision(got);
      window.scrollTo(0, 0);
    } else {
      decide.hidden = true;
      ask.hidden = false;
      update();
    }
  }
  $("tr-new").addEventListener("click", function (e) {
    e.preventDefault();
    history.pushState(null, "", location.pathname);
    route();
  });
  window.addEventListener("hashchange", route);
  route();
})();
