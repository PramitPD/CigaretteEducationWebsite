/* Dhuwã: type that moves on contact (motion only).
   M5  letter roll: interactive words roll their letters on hover / keyboard focus. Each word is two stacked
       copies; the top copy rises out letter by letter and the copy below rises into place.
       Devanagari rolls word by word, never letter by letter (that would break conjuncts and matras).
       Nothing that names a brand ever rolls (the advertising-ban rule); the warning strip and helplines stay still.
   M6  bracketed rotating word: one word inside drawn brackets turns like a drum. The words are only
       about ash, smoke, illness and death. Screen readers get the whole sentence once; reduced motion
       shows the first word, still.
   Markup contract: rolls are built on .roll and a few UI selectors below; a rotator is
   <span class="rot" data-words="i18n key with words separated by |">. */
(function () {
  'use strict';
  var d = document, w = window, html = d.documentElement;
  var motion = html.classList.contains('motion');
  var I18N = w.DHUWA_I18N;
  function t(k) { return I18N ? I18N.t(k) : ''; }

  /* ------------------------------------------------------------ M5 letter roll */
  var ROLL = '.roll, .nav-mark-dev, .nav-mark-latin, .cue-text, .back > span, a.link, .sources a, .rec-close';
  var BRAND = /surya|shikhar|pilot|सूर्य|शिखर|पाइलट/i;
  var DEV = /[ऀ-ॿ]/;
  var STILL = '.warnbar, #help';

  function wordBox(word, k) {
    var dev = DEV.test(word);
    var box = d.createElement('span'); box.className = dev ? 'lw lw-dev' : 'lw';
    var parts = dev ? [word] : Array.from(word);
    ['lw-a', 'lw-b'].forEach(function (cls) {
      var layer = d.createElement('span'); layer.className = cls;
      parts.forEach(function (p, i) {
        var c = d.createElement('span'); c.className = 'c'; c.textContent = p;
        c.style.setProperty('--k', Math.min(k + i, 28));
        layer.appendChild(c);
      });
      box.appendChild(layer);
    });
    return { el: box, n: parts.length };
  }

  function buildRoll(el) {
    if (el.closest(STILL)) return;
    if (el.querySelector(':scope > .lr-v')) return;          // already built (and lang.js left it alone)
    if (BRAND.test(el.textContent)) return;                   // never roll a brand name
    var k = 0;
    Array.prototype.slice.call(el.childNodes).forEach(function (node) {
      if (node.nodeType !== 3 || !/\S/.test(node.data)) return;
      var sr = d.createElement('span'); sr.className = 'sr-only lr-sr'; sr.textContent = node.data;
      var vis = d.createElement('span'); vis.className = 'lr-v'; vis.setAttribute('aria-hidden', 'true');
      node.data.split(/([ \t\n]+)/).forEach(function (part) {
        if (!part) return;
        if (/^[ \t\n]+$/.test(part)) { vis.appendChild(d.createTextNode(' ')); return; }
        var b = wordBox(part, k); k += DEV.test(part) ? 1 : b.n;
        vis.appendChild(b.el);
      });
      el.insertBefore(sr, node); el.insertBefore(vis, node); el.removeChild(node);
    });
    el.classList.add('lr');
  }
  function buildRolls() { if (motion) Array.prototype.forEach.call(d.querySelectorAll(ROLL), buildRoll); }

  /* ------------------------------------------------------------ M6 bracketed rotating word */
  var rots = [];
  function buildRot(el) {
    var key = el.getAttribute('data-words');
    var words = (t(key) || el.textContent || '').split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    if (!words.length) return;
    if (el.__tl) { el.__tl.kill(); el.__tl = null; }
    el.textContent = '';
    var sr = d.createElement('span'); sr.className = 'sr-only'; sr.textContent = words.join(', ');
    var vis = d.createElement('span'); vis.className = 'rot-v'; vis.setAttribute('aria-hidden', 'true');
    var box = d.createElement('span'); box.className = 'rot-box';
    var sizer = d.createElement('span'); sizer.className = 'rot-sizer';
    var track = d.createElement('span'); track.className = 'rot-track';
    words.forEach(function (wd) { var s = d.createElement('span'); s.textContent = wd; sizer.appendChild(s); });
    words.concat(words[0]).forEach(function (wd) { var s = d.createElement('span'); s.textContent = wd; track.appendChild(s); });
    box.appendChild(sizer); box.appendChild(track); vis.appendChild(box);
    el.appendChild(sr); el.appendChild(vis);
    if (!motion || !w.gsap || words.length < 2) return;
    var n = words.length, tl = w.gsap.timeline({ repeat: -1, paused: true });
    for (var i = 1; i <= n; i++) tl.to(track, { yPercent: -100 * i / (n + 1), duration: .9, ease: 'power3.inOut' }, '+=1.8');
    tl.set(track, { yPercent: 0 });
    el.__tl = tl;
    if (el.__seen) tl.play();
  }
  function buildRots() { Array.prototype.forEach.call(d.querySelectorAll('.rot[data-words]'), buildRot); }

  if (motion && 'IntersectionObserver' in w) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        e.target.__seen = e.isIntersecting;
        if (e.target.__tl) { if (e.isIntersecting) e.target.__tl.play(); else e.target.__tl.pause(); }
      });
    });
    rots = Array.prototype.slice.call(d.querySelectorAll('.rot[data-words]'));
    rots.forEach(function (r) { io.observe(r); });
  }

  buildRolls(); buildRots();
  // for scripts that swap a label's key at run time (the Index / Close button)
  w.DHUWA_ROLL = function (el) { if (motion && el && el.matches(ROLL)) buildRoll(el); };
  // a language swap re-renders the strings: build again on the new text
  d.addEventListener('dhuwa:lang', function () { buildRolls(); buildRots(); });
})();
