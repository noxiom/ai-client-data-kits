// "on" and "off" in bold wherever the text describes a setting's state:
// "training is on until an admin switches it off". Bold, not underline.
// Dutch "aan" and "uit" the same way: "de instelling staat aan".
//
// One file for every place that shows guide or kit text: the guide and kit
// renderers (Node), the Word records (docx-core.js, Node and browser) and
// the kit pages in the browser, where it is inlined. Plain JavaScript with
// no dependencies, loaded with require() or as a classic script.
(function (root) {
  "use strict";

  var WORD = /(^|[^\wÀ-ɏ-])(on|off|aan|uit)(?![\wÀ-ɏ-])/gi;

  // Is the word at text[i] a setting's state? before/after: the text around it.
  function isState(word, before, after) {
    var w = word.toLowerCase();
    if (w === "off") {
      // "whoever signs it off", "keep it off devices": not a setting.
      if (/\bsign(?:s|ed|ing)?\s+(?:\w+\s+)?$/i.test(before)) return false;
      if (/^\s+(?:devices?|calls?|the\s+record)\b/i.test(after)) return false;
      return true;
    }
    if (w === "on") {
      if (/^\s+(?:by\s+default|until|unless|or\s+off)\b/i.test(after)) return true;
      // "switch on single sign-on", "turn on audit logs".
      if (/\b(?:switch(?:es|ed|ing)?|turn(?:s|ed|ing)?)\s+$/i.test(before)) return true;
      var end = /^(?:\s*$|\s*[,.;:!?)]|\s+(?:for|and|so|then|when|while|if|in|at)\b)/i.test(after);
      if (!end) return false;
      // "is on,", "switch it on.", "with training on:", or a label that is just "On".
      if (/\b(?:is|was|are|were|be|been|stays?|stayed|starts?|started|left|leave|keep|kept|switch(?:es|ed|ing)?|turn(?:s|ed|ing)?|toggle[sd]?)\s+(?:(?:it|that|this|them|training|history|feedback)\s+)?$/i.test(before)) return true;
      if (/\bwith\s+(?:the\s+)?(?:training|history|setting|it)\s+$/i.test(before)) return true;
      // "was the training setting on at the time?"
      if (/\b(?:setting|training|history)\s+$/i.test(before)) return true;
      return /^\s*$/.test(before);
    }
    // Dutch: "staat aan", "stond de instelling ... aan", "zet die dan uit".
    var end2 = /^(?:\s*$|\s*[,.;:!?)]|\s+(?:in|onder|op|voor|bij|en|dan|zodat|als|tot)\b)/i.test(after);
    if (!end2) return false;
    if (/\b(?:staat|stond|staan|stonden)\b[^.;:!?]{0,60}$/i.test(before)) return true;
    if (/\b(?:zet|zetten|zette)\b[^.;:!?]{0,60}$/i.test(before)) return true;
    return false;
  }

  // Wraps each state word in open + word + close. Plain text in, text out.
  function mark(text, open, close) {
    var s = String(text);
    return s.replace(WORD, function (m, lead, word, offset) {
      var at = offset + lead.length;
      return isState(word, s.slice(0, at), s.slice(at + word.length)) ? lead + open + word + close : m;
    });
  }

  // For **bold** text (Word records, Markdown): leaves existing bold alone.
  function markText(text) {
    return String(text)
      .split(/(\*\*[^*]+\*\*)/)
      .map(function (part) { return /^\*\*[^*]+\*\*$/.test(part) ? part : mark(part, "**", "**"); })
      .join("");
  }

  // For HTML: only text between tags, never attributes, and not inside
  // elements where it would be wrong (code, scripts, links, existing bold).
  var SKIP = /^(?:head|script|style|title|textarea|strong|b|a|code|pre|option|template|q|blockquote)$/i;
  function boldHtml(html) {
    var depth = 0;
    var stack = [];
    return String(html)
      .split(/(<!--[\s\S]*?-->|<[^>]+>)/)
      .map(function (part) {
        if (!part) return part;
        if (part[0] === "<") {
          var m = /^<(\/?)([a-zA-Z][\w-]*)/.exec(part);
          if (m && SKIP.test(m[2])) {
            if (!m[1] && !/\/>$/.test(part)) { stack.push(m[2].toLowerCase()); depth++; }
            else if (m[1] && stack.length && stack[stack.length - 1] === m[2].toLowerCase()) { stack.pop(); depth--; }
          }
          return part;
        }
        return depth ? part : mark(part, "<strong>", "</strong>");
      })
      .join("");
  }

  // For the browser: the same on live text nodes under an element.
  function paint(el) {
    if (!el || !el.ownerDocument) return;
    var doc = el.ownerDocument;
    var walker = doc.createTreeWalker(el, 4, null);
    var nodes = [];
    for (var n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
    nodes.forEach(function (node) {
      for (var p = node.parentNode; p && p !== el.parentNode; p = p.parentNode) if (p.nodeType === 1 && SKIP.test(p.nodeName)) return;
      var html = mark(node.nodeValue.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), "<strong>", "</strong>");
      if (html.indexOf("<strong>") === -1) return;
      var span = doc.createElement("span");
      span.innerHTML = html;
      while (span.firstChild) node.parentNode.insertBefore(span.firstChild, node);
      node.parentNode.removeChild(node);
    });
  }

  // Keeps an element painted while scripts change it (kit previews).
  function watch(el) {
    if (!el || typeof MutationObserver === "undefined") return;
    paint(el);
    new MutationObserver(function () { paint(el); }).observe(el, { childList: true, subtree: true, characterData: true });
  }

  var api = { isState: isState, mark: mark, markText: markText, boldHtml: boldHtml, paint: paint, watch: watch };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NoxStates = api;
})(this);
