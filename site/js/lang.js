/* Dhuwã: language switch (EN / नेपाली). Strings live in js/i18n.js; this file only applies them.
   Markup contract:
   - data-i18n="key"            text of the element; {0}, {1} ... are its child elements, in order
   - data-i18n-attr="a:key; b:key"  attributes (aria-label, title, content, data-label, data-cursor-label ...)
   - data-i18n-num              digits only: shown in Devanagari numerals in Nepali
   - [data-lang-set="en|ne"]    switch buttons; aria-pressed is kept in step
   The choice is kept in localStorage ('dhuwa-lang'); ?lang=ne or ?lang=en in the URL wins.
   Swapping is in place: no reload, and the reading position is held. */
(function () {
  'use strict';
  var d = document, w = window, html = d.documentElement;
  var S = w.DHUWA_STRINGS || { en: {}, ne: {} };
  var KEY = 'dhuwa-lang', LANGS = { en: 1, ne: 1 };
  var DEV = '०१२३४५६७८९';
  var cur = 'en';

  function store(v) { try { if (v) w.localStorage.setItem(KEY, v); return w.localStorage.getItem(KEY); } catch (e) { return null; } }

  function t(key, lang) {
    var l = lang || cur, v = S[l] && S[l][key];
    if (v == null) v = S.en[key];
    return v == null ? '' : v;
  }
  function digits(s) {
    s = String(s);
    return cur === 'ne' ? s.replace(/[0-9]/g, function (c) { return DEV[+c]; }) : s;
  }

  /* text with {n} slots: the element's original child elements are kept and moved into place */
  function render(el, str) {
    if (!el.__slots) el.__slots = Array.prototype.slice.call(el.children);
    var slots = el.__slots;
    if (!slots.length) { if (el.textContent !== str) el.textContent = str; return; }
    var frag = d.createDocumentFragment();
    String(str).split(/\{(\d+)\}/).forEach(function (part, i) {
      if (i % 2) {
        var slot = slots[+part]; if (!slot) return;
        // keep a footnote on the line of the word (or danda) before it
        if (slot.tagName === 'SUP' && frag.lastChild && frag.lastChild.nodeType === 3 && !/\s$/.test(frag.lastChild.data)) frag.lastChild.data += '\u2060';
        frag.appendChild(slot);
      }
      else if (part) frag.appendChild(d.createTextNode(part));
    });
    while (el.firstChild) el.removeChild(el.firstChild);
    el.appendChild(frag);
  }

  function applyEl(el) {
    var k = el.getAttribute('data-i18n');
    if (k) render(el, t(k));
    var a = el.getAttribute('data-i18n-attr');
    if (a) a.split(';').forEach(function (pair) {
      var p = pair.split(':'); if (p.length < 2) return;
      el.setAttribute(p[0].trim(), t(p[1].trim()));
    });
    if (el.hasAttribute('data-i18n-num')) {
      if (el.__num == null) el.__num = el.textContent;
      el.textContent = digits(el.__num);
    }
  }

  function applyAll() {
    var els = d.querySelectorAll('[data-i18n], [data-i18n-attr], [data-i18n-num]');
    for (var i = 0; i < els.length; i++) applyEl(els[i]);
    // footnote links: the number stays as it is, the word "Source" is translated
    var fns = d.querySelectorAll('a.fn');
    for (var j = 0; j < fns.length; j++) fns[j].setAttribute('aria-label', t('a11y.source') + ' ' + fns[j].textContent);
    var btns = d.querySelectorAll('[data-lang-set]');
    for (var b = 0; b < btns.length; b++) btns[b].setAttribute('aria-pressed', String(btns[b].getAttribute('data-lang-set') === cur));
  }

  /* hold the reading position across the swap: in the landing (a fixed-height scroll run at the
     bottom of the page) keep the distance from the bottom; elsewhere keep the block under the
     upper third of the screen where it was */
  function maxScroll() { return Math.max(0, html.scrollHeight - w.innerHeight); }
  function capture() {
    var landing = d.getElementById('landing'), main = d.getElementById('main');
    if (landing && landing.getBoundingClientRect().top < w.innerHeight * .5) return { fromBottom: maxScroll() - w.scrollY };
    var el = d.elementFromPoint(w.innerWidth / 2, w.innerHeight * .35);
    if (!el || !main || !main.contains(el)) return null;
    while (el.parentElement && el.parentElement !== main && el.getBoundingClientRect().height < 8) el = el.parentElement;
    return { el: el, top: el.getBoundingClientRect().top };
  }
  function hold(a) {
    if (!a) return;
    var y = a.fromBottom != null ? maxScroll() - a.fromBottom : w.scrollY + a.el.getBoundingClientRect().top - a.top;
    w.scrollTo({ top: Math.max(0, Math.min(maxScroll(), y)), left: 0, behavior: 'instant' });
  }

  function setLang(lang, opts) {
    if (!LANGS[lang]) lang = 'en';
    var first = !(opts && opts.keep);
    if (!first && lang === cur) return;
    // main.js holds the reading anchor when it runs (it knows the rooms and the scroll library); this is the fallback
    var H = first ? null : w.DHUWA_HOLD;
    if (H) H.freeze();
    var a = first || H ? null : capture();
    cur = lang;
    html.lang = lang;
    applyAll();
    if (H) H.release(); else hold(a);
    d.dispatchEvent(new CustomEvent('dhuwa:lang', { detail: { lang: lang } }));
  }

  function choose(lang) {
    store(lang);
    // keep the address in step, so a reload or shared link shows the same language
    try {
      var u = new URL(w.location.href);
      if (lang === 'en') u.searchParams.delete('lang'); else u.searchParams.set('lang', lang);
      history.replaceState(history.state, '', u.href);
    } catch (e) { /* file:// in some browsers: the stored choice still applies */ }
    setLang(lang, { keep: true });
  }

  d.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-lang-set]');
    if (b) choose(b.getAttribute('data-lang-set'));
  });

  // initial language: ?lang= wins (and is remembered), then the stored choice, then English
  var m = /[?&]lang=(en|ne)(?:&|$)/.exec(w.location.search);
  var initial = m ? m[1] : store();
  if (m) store(m[1]);
  setLang(LANGS[initial] ? initial : 'en');

  w.DHUWA_I18N = {
    t: t,
    digits: digits,
    lang: function () { return cur; },
    set: choose,
    refresh: function (el) { applyEl(el); }
  };
})();
