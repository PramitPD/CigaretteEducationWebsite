/* Dhuwã: P3, the overscroll loop. The page reads upward, so "past the end" is past the TOP (the colophon).
   A reader who keeps scrolling up there fills a short burn line ("Keep scrolling up to return to the ember");
   when it is full, the smoke closes over the page and the reader is back at the landing, at the bottom,
   ember still lit. Merely arriving at the colophon never triggers it: input only counts after the page
   has rested at the top for a moment, and it fades back if the reader stops.
   "Back to the ember" (the colophon link) runs the same transition, so keyboard users have the action too.
   Reduced motion or no Lenis: nothing here runs; the link keeps its plain jump (js/main.js). */
(function () {
  'use strict';
  var d = document, w = window, html = d.documentElement;
  if (!html.classList.contains('motion') || !w.gsap) return;

  var cue = d.getElementById('loop-cue'), veil = d.getElementById('loop-veil');
  var bar = cue && cue.querySelector('.loop-bar i');
  var main = d.getElementById('main'), world = d.getElementById('world');
  if (!cue || !veil || !main) return;

  var WHEEL = 1100, TOUCH = 260;       // how much upward push past the top fills the line
  var QUIET = 260;                     // the reader must pause this long at the top before overscroll counts:
                                       // a fling (or trackpad inertia) that carries on into the top never arms it
  var acc = 0, armed = false, wasTop = false, lastInput = 0, lastAny = 0, busy = false, cool = 0, shown = false;

  function lenis() { return w.DHUWA_LENIS || null; }
  function blocked() {
    return busy || html.classList.contains('locked') || (w.DHUWA_LOCKED && w.DHUWA_LOCKED()) ||
      !!d.querySelector('dialog[open]') || performance.now() < cool;
  }
  function atTop() { return w.scrollY <= 2; }

  function render() {
    var p = Math.min(1, acc);
    if (bar) bar.style.transform = 'scaleX(' + p.toFixed(3) + ')';
    var show = atTop() && armed && !blocked();
    if (show !== shown) { shown = show; cue.classList.toggle('on', show); }
  }

  function push(amount) {
    var now = performance.now();
    var gap = now - lastAny; lastAny = now;
    if (blocked() || !atTop()) { acc = 0; armed = false; render(); return; }
    if (!armed) { if (gap < QUIET) return; armed = true; }
    lastInput = now;
    acc += amount;
    render();
    if (acc >= 1) loop();
  }

  // the line burns back down when the reader stops pushing
  (function decay() {
    var now = performance.now();
    var top = atTop();
    if (top && !wasTop) lastAny = now;   // arriving counts as activity: the quiet pause starts here
    wasTop = top;
    if (!top) { armed = false; if (acc) acc = 0; }
    else if (!armed && now - lastAny > QUIET && !blocked()) armed = true;
    if (acc > 0 && now - lastInput > 500) acc = Math.max(0, acc - .025);
    render();
    requestAnimationFrame(decay);
  })();

  w.addEventListener('wheel', function (e) {
    var dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? w.innerHeight : 1);
    if (dy < 0) push(-dy / WHEEL);
    else if (dy > 0) { acc = 0; render(); }
  }, { passive: true });

  var ty = null;
  w.addEventListener('touchstart', function (e) { ty = e.touches[0].clientY; }, { passive: true });
  w.addEventListener('touchmove', function (e) {
    if (ty == null) return;
    var y = e.touches[0].clientY, dy = y - ty; ty = y;
    if (dy > 0) push(dy / TOUCH);           // finger moving down = scrolling up
    else if (dy < 0) { acc = 0; render(); }
  }, { passive: true });
  w.addEventListener('touchend', function () { ty = null; }, { passive: true });

  /* the transition: the page shrinks into the smoke, the veil says it, the landing comes back */
  function loop() {
    if (busy) return;
    busy = true; acc = 0; render();
    var l = lenis(); if (l) l.stop();
    var targets = [main, world].filter(Boolean);
    var tl = w.gsap.timeline({
      onComplete: function () {
        busy = false; cool = performance.now() + 1200; armed = false;
        var l2 = lenis(); if (l2) l2.start();
        if (w.DHUWA_HOME) w.DHUWA_HOME();      // the page is whole again: pin the bottom once more
      }
    });
    tl.set(veil, { autoAlpha: 0 })
      .to(targets, { scale: .9, opacity: 0, transformOrigin: '50% 0%', duration: .75, ease: 'power2.in' }, 0)
      .to(cue, { autoAlpha: 0, duration: .3 }, 0)
      .to(veil, { autoAlpha: 1, duration: .55, ease: 'power2.out' }, .35)
      .add(function () {
        // un-scale first: a transformed page reports a different scroll height, and the bottom must be exact
        w.gsap.set(targets, { clearProps: 'transform' });
        if (w.DHUWA_HOME) w.DHUWA_HOME(); else w.scrollTo(0, html.scrollHeight);
        if (world) w.gsap.set(world, { scale: 1.06, transformOrigin: '50% 100%' });
      }, 1.15)
      .to(veil, { autoAlpha: 0, duration: .7, ease: 'power2.inOut' }, 1.65)
      .to(main, { opacity: 1, duration: .9, ease: 'power3.out', clearProps: 'opacity' }, 1.65)
      .to(world ? [world] : [], { scale: 1, opacity: 1, duration: 1.1, ease: 'power3.out', clearProps: 'transform,opacity' }, 1.65)
      .set(cue, { clearProps: 'opacity,visibility' });
    // focus follows the reader to the landing (without scrolling)
    tl.add(function () {
      var h1 = d.getElementById('landing-h');
      if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
    }, 1.2);
  }

  // "Back to the ember" runs the same loop (motion only; main.js keeps the plain jump otherwise)
  Array.prototype.forEach.call(d.querySelectorAll('a.back[href="#landing"]'), function (a) {
    a.addEventListener('click', function (e) {
      if (busy) { e.preventDefault(); e.stopPropagation(); return; }
      if (html.classList.contains('locked')) return;
      e.preventDefault(); e.stopPropagation();
      loop();
    });
  });

  // the colophon keeps a band free for the cue: tell the CSS how tall the cue really is (it changes with language and width)
  function sizeBand() { html.style.setProperty('--cue-h', cue.offsetHeight + 'px'); }
  sizeBand();
  w.addEventListener('resize', sizeBand);
  d.addEventListener('dhuwa:lang', function () { requestAnimationFrame(sizeBand); });
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(sizeBand);

  w.DHUWA_LOOP = { run: loop, state: function () { return { acc: acc, busy: busy, shown: shown }; } };
})();
