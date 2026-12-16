/* Dhuwã — gate, loader, scroll-up mechanics, index menu, headline reveals. */
(function () {
  'use strict';
  var d = document, html = d.documentElement, w = window;
  var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var motionOn = html.classList.contains('motion');
  var AGE_KEY = 'dhuwa-age-ok';
  var store = {
    get: function (k) { try { return w.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { w.localStorage.setItem(k, v); } catch (e) { /* storage blocked: gate shows again next visit */ } }
  };

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  var main = d.getElementById('main');
  var gate = d.getElementById('gate');
  var loader = d.getElementById('loader');
  var nav = d.getElementById('site-nav');
  var warnbar = d.querySelector('.warnbar');
  var sections = Array.prototype.slice.call(main.children);

  /* language (js/lang.js): swap a key on an element, or fall back to plain English */
  var I18N = w.DHUWA_I18N;
  function setKey(el, key, fallback) {
    el.setAttribute('data-i18n', key);
    if (I18N) I18N.refresh(el); else el.textContent = fallback;
    if (w.DHUWA_ROLL) w.DHUWA_ROLL(el);
  }
  function num(s) { return I18N ? I18N.digits(s) : s; }

  /* ------------------------------------------------------------ scroll helpers */
  function maxScroll() { return Math.max(0, html.scrollHeight - w.innerHeight); }
  /* Lenis (js/rooms.js, motion only) owns the scroll position when it runs: go through it */
  function lenis() { return w.DHUWA_LENIS || null; }
  // Lenis clamps to the scroll limit it last measured; the page may have just grown (rooms going flat, a language swap), so re-measure first
  function jump(y) {
    var l = lenis();
    if (l) {
      // while the gate or the loader holds Lenis stopped, its scrollTo is ignored and its own idea of the position goes stale; wake it for the jump
      var stopped = l.isStopped;
      if (stopped) l.start();
      l.resize(); l.scrollTo(y, { immediate: true, force: true });
      if (stopped) l.stop();
    } else w.scrollTo({ top: y, left: 0, behavior: 'instant' }); }
  function toBottom() { jump(maxScroll()); }
  function smoothTo(y) { var l = lenis(); if (l) l.scrollTo(y, { duration: 1.6 }); else w.scrollTo({ top: y, left: 0, behavior: reduce ? 'auto' : 'smooth' }); }

  /* The page grows upward, so a resize must not leave the visitor somewhere odd.
     We remember which section is at the top of the viewport and how far into it we are
     (as a ratio); at the very bottom we stay pinned to the bottom (the landing). */
  var anchor = { bottom: true };
  var restoring = false, holding = false;
  function saveAnchor() {
    if (restoring || holding || html.classList.contains('locked')) return;   // behind the gate and the loader the anchor stays put
    if (maxScroll() - w.scrollY < 4) { anchor = { bottom: true }; return; }
    for (var i = 0; i < sections.length; i++) {
      var r = sections[i].getBoundingClientRect();
      // a section taller than the screen (a pinned room, the landing's run) is anchored by its scroll run, so a beat stays the same beat
      var run = r.height - w.innerHeight;
      if (r.top <= 1 && r.bottom > 1) { anchor = run > 8 ? { el: sections[i], run: -r.top / run } : { el: sections[i], ratio: -r.top / r.height }; return; }
    }
    anchor = { y: w.scrollY };
  }
  function restore() {
    restoring = true;
    if (anchor.bottom) toBottom();
    else if (anchor.el) {
      var r = anchor.el.getBoundingClientRect();
      if (anchor.run != null) jump(w.scrollY + r.top + Math.min(1, anchor.run) * Math.max(0, r.height - w.innerHeight));
      else jump(w.scrollY + r.top + anchor.ratio * r.height);
    } else jump(anchor.y || 0);
    requestAnimationFrame(function () { restoring = false; });
  }
  var saveQueued = false;
  w.addEventListener('scroll', function () {
    if (saveQueued) return;
    saveQueued = true;
    requestAnimationFrame(function () { saveQueued = false; saveAnchor(); });
  }, { passive: true });
  if ('ResizeObserver' in w) new ResizeObserver(function () { restore(); }).observe(main);
  /* a language swap reflows the page (and rooms may change between pinned and flat a frame later).
     lang.js calls freeze() before it swaps the strings and release() after: the anchor taken before the
     swap is held, and re-applied until the layout settles. On the landing at the bottom, that is the bottom. */
  var holdT = 0;
  w.DHUWA_HOLD = {
    freeze: function () { clearTimeout(holdT); restoring = false; saveAnchor(); restoring = true; holding = true; },
    release: settle
  };
  /* P3: the overscroll loop (js/loop.js) drops the reader back at the landing: the bottom, held like a fresh start */
  w.DHUWA_HOME = function () {
    anchor = { bottom: true };
    toBottom();
    settle();
    history.replaceState(null, '', location.pathname + location.search);
  };
  // re-apply the held anchor until the layout settles (rooms re-measure a frame or two later)
  function settle() {
    clearTimeout(holdT);
    holding = true;
    restore();
    requestAnimationFrame(function () { requestAnimationFrame(restore); });
    holdT = setTimeout(function () { restore(); holdT = setTimeout(function () { restore(); setTimeout(function () { holding = false; }, 60); }, 300); }, 320);
  }
  w.addEventListener('resize', restore);
  w.addEventListener('pageshow', function (e) { if (e.persisted) restore(); });

  // start at the bottom straight away, before fonts or anything else arrive
  toBottom();

  /* ------------------------------------------------------------ inert background while overlays are open */
  function setInert(on) {
    [main, nav, warnbar].forEach(function (el) {
      if (!el) return;
      if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert');
    });
  }
  function trapFocus(container, e) {
    if (e.key !== 'Tab') return;
    var f = Array.prototype.filter.call(
      container.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
      function (el) { return el.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && d.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && d.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ------------------------------------------------------------ age gate */
  html.classList.add('locked');
  setInert(true);

  function openGate() {
    gate.hidden = false;
    d.getElementById('gate-yes').focus();
    gate.addEventListener('keydown', function (e) { trapFocus(gate, e); });
    d.getElementById('gate-yes').addEventListener('click', function () {
      store.set(AGE_KEY, '1');
      if (!motionOn || !w.gsap) {
        gate.classList.add('leaving');
        setTimeout(function () { gate.hidden = true; }, reduce ? 0 : 600);
        runLoader();
        return;
      }
      /* M10: the gate is the first frame of the film. Everything but the 18+ line fades; the 18+ line
         then shrinks into the loader's counter, which takes over the count. */
      gate.classList.add('entering');
      loader.classList.add('from-gate');
      setTimeout(function () {
        var count = loader.querySelector('.loader-count');
        var ok = fly(gate.querySelector('.gate-big'), count, 'text', function (clone) {
          loader.classList.remove('from-gate');
          w.gsap.to(clone, { opacity: 0, duration: .25, onComplete: function () { clone.remove(); } });
        }, true);
        if (!ok) loader.classList.remove('from-gate');
        gate.hidden = true;
        runLoader();
      }, 380);
    });
    d.getElementById('gate-no').addEventListener('click', function () {
      var under = d.getElementById('gate-under');
      under.hidden = false;
      d.querySelector('.gate-actions').hidden = true;
      under.focus();
    });
  }

  /* ------------------------------------------------------------ fly: FLIP an element onto another (M9, M10)
     A fixed clone starts on the source and travels onto the target (power3.inOut, .9 s), then the
     target shows again. mode 'text' scales by font size around the centres; 'box' maps the boxes. */
  function fly(src, dst, mode, done, keepDst) {
    if (!w.gsap || !src || !dst) return false;
    var a = src.getBoundingClientRect(), b = dst.getBoundingClientRect();
    if (!a.width || !a.height || !b.width || !b.height) return false;
    var cs = getComputedStyle(src), cd = getComputedStyle(dst);
    var c = src.cloneNode(true);
    c.removeAttribute('id'); c.setAttribute('aria-hidden', 'true'); c.classList.add('flyer');
    c.style.cssText += ';position:fixed;left:' + a.left + 'px;top:' + a.top + 'px;width:' + a.width + 'px;height:' + a.height +
      'px;margin:0;z-index:130;pointer-events:none;white-space:nowrap;transform-origin:50% 50%;font-size:' + cs.fontSize +
      ';font-family:' + cs.fontFamily + ';line-height:' + cs.lineHeight + ';color:' + cs.color + ';';
    d.body.appendChild(c);
    if (!keepDst) dst.style.visibility = 'hidden';
    var to = { x: (b.left + b.width / 2) - (a.left + a.width / 2), y: (b.top + b.height / 2) - (a.top + a.height / 2), duration: .9, ease: 'power3.inOut' };
    if (mode === 'text') { var s = parseFloat(cd.fontSize) / parseFloat(cs.fontSize); to.scale = s; to.color = cd.color; }
    else { to.scaleX = b.width / a.width; to.scaleY = b.height / a.height; }
    to.onComplete = function () {
      if (!keepDst) dst.style.visibility = '';
      if (done) done(c); else c.remove();
    };
    w.gsap.to(c, to);
    return true;
  }

  /* ------------------------------------------------------------ loader: 000 → 100, an odometer (M9) */
  var loaderOdo = null;
  function buildLoaderOdo(n) {
    var digs = num('0123456789'), cols = [];
    n.textContent = '';
    for (var i = 0; i < 3; i++) {
      var col = d.createElement('span'); col.className = 'ld-col';
      var strip = d.createElement('span'); strip.className = 'ld-strip';
      for (var j = 0; j < 10; j++) { var g = d.createElement('span'); g.textContent = digs.charAt(j); strip.appendChild(g); }
      col.appendChild(strip); n.appendChild(col); cols.push(strip);
    }
    return function (v) {
      var str = ('00' + v).slice(-3);
      for (var k = 0; k < 3; k++) cols[k].style.transform = 'translateY(' + (-10 * +str.charAt(k)) + '%)';
    };
  }
  function runLoader() {
    var n = d.getElementById('loader-n');
    var stick = loader.querySelector('.loader-stick');
    if (reduce || !motionOn) { n.textContent = num('100'); finish(); return; }
    loaderOdo = buildLoaderOdo(n);
    var dur = 1700, t0 = performance.now();
    function tick(now) {
      var t = Math.min(1, (now - t0) / dur);
      var e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      var v = Math.round(e * 100);
      loaderOdo(v);
      stick.style.setProperty('--p', e.toFixed(4));
      if (t < 1) requestAnimationFrame(tick); else setTimeout(finish, 220);
    }
    requestAnimationFrame(tick);
  }

  function finish() {
    html.classList.remove('locked');
    if (lenis()) lenis().start();
    setInert(false);
    /* M9: the loader's ember flies onto the burn ruler's ember, and its wordmark onto the nav mark */
    if (motionOn && !reduce) {
      var ember = d.querySelector('.ruler-ember');
      if (html.classList.contains('ruler-on') && ember) fly(loader.querySelector('.loader-tip'), ember, 'box');
      fly(loader.querySelector('.loader-word .dev'), d.querySelector('.nav-mark-dev'), 'text');
    }
    loader.classList.add('done');
    var target = location.hash && location.hash.length > 1 ? d.getElementById(location.hash.slice(1)) : null;
    if (target && target.id !== 'landing') {
      target.scrollIntoView({ behavior: 'instant', block: 'start' });
      saveAnchor();
    } else {
      anchor = { bottom: true };
      toBottom();
    }
    html.classList.add('ready');
    d.dispatchEvent(new CustomEvent('dhuwa:ready'));
    // the ready class and the room layout grow the page: hold the start position (the bottom, or the linked chapter)
    settle();
    // focus goes to the page, not lost on a removed overlay
    var h1 = d.getElementById('landing-h');
    if (h1 && (!target || target.id === 'landing')) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
  }

  if (store.get(AGE_KEY) === '1') runLoader(); else openGate();

  if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { restore(); });

  /* ------------------------------------------------------------ links: #landing means "the bottom" */
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href').slice(1);
    if (id === 'landing') {
      e.preventDefault();
      closeIndex(false);
      smoothTo(maxScroll());
      history.replaceState(null, '', '#landing');
    } else if (index && !index.hidden && index.contains(a)) {
      closeIndex(false);
    }
  });

  /* ------------------------------------------------------------ the index overlay */
  var index = d.getElementById('index');
  var btn = d.querySelector('.nav-btn');
  function openIndex() {
    index.hidden = false;
    if (lenis()) lenis().stop();
    btn.setAttribute('aria-expanded', 'true');
    setKey(btn.querySelector('.nav-btn-text'), 'nav.close', 'Close');
    [main, warnbar].forEach(function (el) { el.setAttribute('inert', ''); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { index.classList.add('open'); }); });
    var first = index.querySelector('.index-list li:first-child a');
    if (first) first.focus({ preventScroll: true });
  }
  function closeIndex(returnFocus) {
    if (index.hidden) return;
    if (lenis()) lenis().start();
    index.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
    setKey(btn.querySelector('.nav-btn-text'), 'nav.index', 'Index');
    [main, warnbar].forEach(function (el) { el.removeAttribute('inert'); });
    setTimeout(function () { if (!index.classList.contains('open')) index.hidden = true; }, reduce ? 0 : 700);
    if (returnFocus) btn.focus();
  }
  btn.addEventListener('click', function () { index.hidden ? openIndex() : closeIndex(true); });
  d.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !index.hidden) closeIndex(true);
  });
  index.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    // the trap includes the menu button, which sits outside the overlay
    var f = [btn].concat(Array.prototype.slice.call(index.querySelectorAll('a')));
    var i = f.indexOf(d.activeElement);
    if (e.shiftKey && i === 1) { e.preventDefault(); btn.focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); btn.focus(); }
  });
  btn.addEventListener('keydown', function (e) {
    if (index.hidden || e.key !== 'Tab') return;
    var links = index.querySelectorAll('a');
    e.preventDefault();
    (e.shiftKey ? links[links.length - 1] : links[0]).focus();
  });

  /* ------------------------------------------------------------ scroll cue */
  var cue = d.querySelector('.cue');
  if (cue) cue.addEventListener('click', function () {
    smoothTo(Math.max(0, w.scrollY - Math.round(w.innerHeight * .85)));
  });

  /* ------------------------------------------------------------ the gate, the index and the records pause smooth scrolling */
  w.DHUWA_LOCKED = function () { return html.classList.contains('locked') || (index && !index.hidden); };

  /* ------------------------------------------------------------ line-by-line headline reveals */
  var reveals = d.querySelectorAll('.reveal');
  Array.prototype.forEach.call(reveals, function (h) {
    Array.prototype.forEach.call(h.querySelectorAll('.ln > span'), function (s, i) { s.style.setProperty('--i', i); });
  });
  if (reduce || !('IntersectionObserver' in w)) {
    Array.prototype.forEach.call(reveals, function (h) { h.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .15 });
    Array.prototype.forEach.call(reveals, function (h) { io.observe(h); });
  }
})();
