/* Dhuwã: rooms and mechanisms.
   - Lenis smooth wheel + GSAP ScrollTrigger (bundled in js/vendor), motion only
   - pinned rooms (M2): the stage sticks to the bottom of the viewport; ScrollTrigger progress
     picks the beat; per-room layouts: ring (Surya), stair (Shikhar), strip (Pilot)
   - a room whose beats do not fit the screen falls back to the static stack (.flat)
   - the law slider (M12), odometers (M7) for health, law and death figures only,
     the deaths estimate, the quit clock (M14), the burn ruler (M8), the nav band (P2),
     and the record drawers
   Without motion: no Lenis, no pinning, no rolling; the slider and the counter still work. */
(function () {
  'use strict';
  var d = document, w = window, html = d.documentElement;
  var motion = html.classList.contains('motion');
  var I18N = w.DHUWA_I18N;
  function t(k, fb) { return I18N ? I18N.t(k) : fb; }
  function digits(s) { return I18N ? I18N.digits(String(s)) : String(s); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var gsap = w.gsap, ST = w.ScrollTrigger;
  if (motion && (!gsap || !ST)) motion = false;

  /* ------------------------------------------------------------ smooth scroll (Lenis) */
  var lenis = null;
  if (motion && w.Lenis) {
    gsap.registerPlugin(ST);
    lenis = new w.Lenis({ lerp: .09, smoothWheel: true, syncTouch: false, anchors: false, autoRaf: false });
    w.DHUWA_LENIS = lenis;
    lenis.on('scroll', ST.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);
    if (html.classList.contains('locked')) lenis.stop();
  } else if (motion) {
    gsap.registerPlugin(ST);
  }
  function scrollToY(y) {
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else w.scrollTo({ top: y, left: 0, behavior: 'instant' });
  }

  /* ------------------------------------------------------------ odometers: figures roll like a tally */
  var DIG = { lat: '0123456789', dev: '०१२३४५६७८९' };
  var odos = [];
  function Odo(src, cls) {
    var view = d.createElement('span');
    view.className = 'odo-view' + (cls ? ' ' + cls : '');
    view.setAttribute('aria-hidden', 'true');
    src.parentNode.insertBefore(view, src.nextSibling);
    src.classList.add('odo-src');
    var o = { src: src, view: view, cols: [], shown: false };
    odos.push(o);
    o.render = function (animate, fromZero) {
      var text = src.textContent.trim();
      var old = o.cols.map(function (c) { return c.idx; });
      view.textContent = '';
      o.cols = [];
      for (var i = 0; i < text.length; i++) {
        var ch = text[i], li = DIG.lat.indexOf(ch), di = DIG.dev.indexOf(ch);
        if (li < 0 && di < 0) {
          // keep runs of letters together: Devanagari clusters (र्ष) must not be split across spans
          var last = view.lastChild;
          if (last && last.className === 'oc') last.textContent += ch;
          else { var sp = d.createElement('span'); sp.className = 'oc'; sp.textContent = ch; view.appendChild(sp); }
          continue;
        }
        var set = li >= 0 ? DIG.lat : DIG.dev, idx = li >= 0 ? li : di;
        var od = d.createElement('span'); od.className = 'od';
        var s = d.createElement('span'); s.className = 'od-s';
        for (var k = 0; k < 10; k++) { var n = d.createElement('span'); n.textContent = set[k]; s.appendChild(n); }
        od.appendChild(s); view.appendChild(od);
        var from = fromZero ? 0 : (old[o.cols.length] != null ? old[o.cols.length] : idx);
        o.cols.push({ el: s, idx: idx });
        if (animate && gsap) {
          gsap.fromTo(s, { yPercent: -from * 10 }, { yPercent: -idx * 10, duration: fromZero ? 1.1 : .55, ease: 'power3.out', delay: o.cols.length * .045 });
        } else s.style.transform = 'translateY(' + (-idx * 10) + '%)';
      }
    };
    o.render(false);
    return o;
  }
  function revealOdos(scope) {
    odos.forEach(function (o) { if (!o.shown && scope.contains(o.src)) { o.shown = true; o.render(true, true); } });
  }

  /* ------------------------------------------------------------ rooms */
  var rooms = Array.prototype.slice.call(d.querySelectorAll('.room'));
  var R = rooms.map(function (room) {
    var r = {
      el: room, stage: room.querySelector('.stage'), n: +room.getAttribute('data-beats') || 1,
      layout: room.getAttribute('data-layout') || '', cur: -1, p: 0,
      beats: Array.prototype.slice.call(room.querySelectorAll('.beat'))
    };
    room.style.setProperty('--beats', r.n);
    r.strip = room.querySelector('.strip');
    r.ring = room.querySelector('.ring');
    r.rail = room.querySelectorAll('.quit-rail i');
    return r;
  });
  function beatsOf(r, b) { return r.beats.filter(function (x) { return +x.getAttribute('data-b') === b; }); }

  function setBeat(r, b) {
    if (b === r.cur) return;
    r.stage.setAttribute('data-dir', b < r.cur ? 'back' : 'fwd');
    r.cur = b;
    r.beats.forEach(function (x) { x.classList.toggle('on', +x.getAttribute('data-b') === b); });
    beatsOf(r, b).forEach(function (x) { revealOdos(x); onBeat(r, x); });
    for (var i = 0; i < r.rail.length; i++) r.rail[i].classList.toggle('on', i <= b);
    if (r.el.id === 'quit') ruler && ruler.classList.toggle('out', b >= r.n - 1);
  }

  function update(r, p) {
    r.p = p;
    if (r.el.classList.contains('flat')) return;
    var b = Math.min(r.n - 1, Math.floor(p * r.n));
    if (r.strip) {
      // each panel lies flush with the screen at the middle of its beat; between beats the strip glides
      var travel = Math.max(0, r.strip.scrollWidth - w.innerWidth);
      var lefts = r.beats.map(function (x) { return Math.min(travel, x.offsetLeft); });
      var f = clamp(p * r.n - .5, 0, r.n - 1), k0 = Math.floor(f), k1 = Math.min(r.n - 1, k0 + 1), e = f - k0;
      e = e * e * (3 - 2 * e);
      var x = lefts[k0] + (lefts[k1] - lefts[k0]) * e;
      r.strip.style.transform = 'translate3d(' + (-x).toFixed(1) + 'px,0,0)';
      // the beat whose panel is nearest the middle of the screen is "on"
      var mid = w.innerWidth / 2, best = 0, bd = 1e9;
      r.beats.forEach(function (x) { var q = x.getBoundingClientRect(), dd = Math.abs(q.left + q.width / 2 - mid); if (dd < bd) { bd = dd; best = +x.getAttribute('data-b'); } });
      b = best;
    }
    if (r.ring) r.el.style.setProperty('--spin', (p * 40).toFixed(2) + 'deg');
    setBeat(r, b);
  }

  // where the scroll must be for a room to show beat b (reading upward: beat 0 at the room's bottom)
  function scrollForBeat(r, b) {
    var rect = r.el.getBoundingClientRect(), H = w.innerHeight;
    var top = w.scrollY + rect.top, run = rect.height - H;
    var p = (b + .5) / r.n;
    return top + run * (1 - p);
  }

  /* a room that cannot fit its beats on this screen becomes a plain stack */
  function fits(r) {
    if (r.el.classList.contains('flat')) r.el.classList.remove('flat');
    var ok = true;
    r.beats.forEach(function (x) {
      if (!ok) return;
      var box = x.getBoundingClientRect(), cs = w.getComputedStyle(x);
      var top = box.top + parseFloat(cs.paddingTop) - 2, bottom = box.bottom - parseFloat(cs.paddingBottom) + 2;
      if (x.classList.contains('pl-group')) { var pl = x.parentNode.getBoundingClientRect(); top = pl.top - 2; }
      Array.prototype.forEach.call(x.children, function (c) {
        var cr = c.getBoundingClientRect();
        if (w.getComputedStyle(c).position === 'absolute' || cr.height === 0) return;
        if (cr.top < top || cr.bottom > bottom) ok = false;
      });
    });
    return ok;
  }
  function layoutRooms() {
    if (!motion) return;
    R.forEach(function (r) {
      var ok = fits(r);
      r.el.classList.toggle('flat', !ok);
      if (!ok) r.beats.forEach(function (x) { x.classList.add('on'); revealOdos(x); onBeat(r, x); });
      else { var c = r.cur; r.cur = -1; setBeat(r, Math.max(0, c)); }
    });
    if (ST) ST.refresh();
  }

  if (motion) {
    R.forEach(function (r) {
      r.st = ST.create({
        trigger: r.el, start: 'top top', end: 'bottom bottom',
        onUpdate: function (self) { update(r, 1 - self.progress); },
        onRefresh: function (self) { update(r, 1 - self.progress); }
      });
      setBeat(r, 0);
      // keyboard: focus inside a beat that is not on screen brings that beat on screen
      r.el.addEventListener('focusin', function (e) {
        if (r.el.classList.contains('flat')) return;
        var beat = e.target.closest && e.target.closest('.beat');
        if (!beat || beat.classList.contains('on')) return;
        scrollToY(scrollForBeat(r, +beat.getAttribute('data-b')));
        update(r, (+beat.getAttribute('data-b') + .5) / r.n);
      });
    });
  } else {
    // static rooms: everything shown, figures at their final values
    R.forEach(function (r) { r.beats.forEach(function (x) { x.classList.add('on'); }); });
  }

  /* ------------------------------------------------------------ odometers on law, health and death figures */
  if (motion) {
    Array.prototype.forEach.call(d.querySelectorAll('.tally dd'), function (el) { new Odo(el, 'big'); });
    Array.prototype.forEach.call(d.querySelectorAll('.stats dd'), function (el) { new Odo(el); });
    Array.prototype.forEach.call(d.querySelectorAll('.quit-steps .q-t'), function (el) { new Odo(el); });
  }

  /* ------------------------------------------------------------ the law slider (M12) */
  var law = d.getElementById('law');
  var lawApi = null;
  if (law) lawApi = (function () {
    var PCT = [75, 90, 90, 100, 90];
    var range = law.querySelector('.law-range');
    var pct = law.querySelector('.law-pct');
    var status = law.querySelector('.law-status');
    var notes = law.querySelectorAll('.law-notes li');
    var svgPct = law.querySelector('.law-pct-svg');
    var warn = law.querySelector('.law-warn'), img = law.querySelector('.law-warn-img'),
        band = law.querySelector('.law-band-a'), under = law.querySelector('.law-under');
    band.setAttribute('x', '20'); band.setAttribute('width', '160'); band.setAttribute('fill', '#9b2c1f');
    var odo = motion ? new Odo(pct) : null;
    var cur = -1;
    function attr(el, o, animate) {
      if (animate && gsap) gsap.to(el, { attr: o, duration: .7, ease: 'power3.out' });
      else for (var k in o) el.setAttribute(k, o[k]);
    }
    function apply(i, animate) {
      i = clamp(i | 0, 0, 4);
      var changed = i !== cur; cur = i;
      law.setAttribute('data-step', i);
      if (+range.value !== i) range.value = i;
      pct.__num = PCT[i] + '%';
      pct.textContent = digits(pct.__num);
      if (odo) odo.render(animate && changed);
      status.setAttribute('data-i18n', 'law.st' + i);
      range.setAttribute('data-i18n-attr', 'aria-valuetext:law.vt' + i);
      if (I18N) { I18N.refresh(status); I18N.refresh(range); }
      else { status.textContent = ''; }
      for (var n = 0; n < notes.length; n++) notes[n].classList.toggle('on', +notes[n].getAttribute('data-step') === i);
      var top = 40 + 270 * (1 - PCT[i] / 100);
      attr(warn, { y: top, height: 310 - top }, animate);
      attr(img, { y: top + 12, height: Math.max(0, Math.min(150, 310 - top - 70)) }, animate);
      attr(band, { y: 40, height: Math.max(0, top - 40) }, animate);
      attr(under, { opacity: i === 3 ? 1 : 0 }, animate);
      svgPct.textContent = digits(PCT[i] + '%');
    }
    var touched = false, played = false, timer = 0;
    function stopPlay() { touched = true; clearTimeout(timer); }
    range.addEventListener('input', function () { stopPlay(); apply(+range.value, motion); });
    range.addEventListener('pointerdown', stopPlay);
    range.addEventListener('keydown', stopPlay);
    apply(4, false);
    // the first time the slider is on screen (motion only), it walks through the years once
    function play() {
      if (played || touched || !motion) return;
      played = true;
      var i = 0;
      apply(0, true);
      (function next() { timer = setTimeout(function () { if (touched) return; i++; apply(i, true); if (i < 4) next(); }, 1100); })();
    }
    return { apply: apply, play: play, cur: function () { return cur; } };
  })();
  function onBeat(r, beat) {
    if (lawApi && beat.contains(law)) setTimeout(lawApi.play, 500);
  }
  if (law && (!motion || 'IntersectionObserver' in w)) {
    // a flat room or no rooms at all: start when the slider is on screen
    if ('IntersectionObserver' in w) new IntersectionObserver(function (en, io) {
      en.forEach(function (e) {
        var room = law.closest('.room');
        if (e.isIntersecting && (!motion || room.classList.contains('flat'))) { lawApi.play(); io.disconnect(); }
      });
    }, { threshold: .5 }).observe(law);
  }

  /* ------------------------------------------------------------ the deaths estimate (M7) */
  // WHO: tobacco kills more than 7 million people a year (including over 1.6 million non-smokers).
  // 7,000,000 / 31,557,600 s ≈ 0.222 a second, about one every 4.5 seconds. An estimate, not a live count.
  var RATE = 7e6 / 31557600;
  var deathsEl = d.querySelector('#deaths-n .odo-live');
  var deathsOdo = null, t0 = 0, lastN = -1, dTimer = 0;
  function tickDeaths() {
    var n = Math.floor((performance.now() - t0) / 1000 * RATE);
    if (n === lastN) return;
    lastN = n;
    var s = n.toLocaleString('en-US');
    deathsEl.textContent = digits(s);
    if (deathsOdo) deathsOdo.render(true);
  }
  if (deathsEl) {
    deathsEl.textContent = digits('0');
    if (motion) deathsOdo = new Odo(deathsEl, 'live');
    var startDeaths = function () {
      if (t0) return;
      t0 = performance.now();
      dTimer = setInterval(tickDeaths, 250);
    };
    if ('IntersectionObserver' in w) new IntersectionObserver(function (en, io) {
      if (en.some(function (e) { return e.isIntersecting; })) { startDeaths(); io.disconnect(); }
    }, { threshold: .25 }).observe(d.getElementById('health'));
    else startDeaths();
  }

  /* ------------------------------------------------------------ record drawers */
  Array.prototype.forEach.call(d.querySelectorAll('.rec-open'), function (btn) {
    var dlg = d.getElementById(btn.getAttribute('aria-controls'));
    if (!dlg || !dlg.showModal) return;
    btn.addEventListener('click', function () { if (lenis) lenis.stop(); dlg.showModal(); });
    dlg.querySelector('.rec-close').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () { if (lenis && !html.classList.contains('locked')) lenis.start(); });
    // a footnote inside a drawer leads to the sources: close the drawer first
    dlg.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[href^="#"]'); if (a) dlg.close(); });
  });

  /* ------------------------------------------------------------ nav colour by the band beneath it (P2) */
  var nav = d.getElementById('site-nav');
  var bandZones = Array.prototype.slice.call(d.querySelectorAll('main > .zone'));
  function band() {
    var y = nav.getBoundingClientRect().top + nav.offsetHeight / 2, val = 'dark';
    for (var i = 0; i < bandZones.length; i++) {
      var r = bandZones[i].getBoundingClientRect();
      if (r.top <= y && r.bottom >= y) { val = bandZones[i].classList.contains('parch') ? 'parch' : 'dark'; break; }
    }
    if (nav.getAttribute('data-band') !== val) nav.setAttribute('data-band', val);
  }

  /* ------------------------------------------------------------ burn ruler (M8) */
  var ruler = null;
  var fine = w.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (motion && fine && w.innerWidth >= 900) {
    ruler = d.getElementById('ruler');
    html.classList.add('ruler-on');
    var ticks = ruler.querySelector('.ruler-ticks');
    var labels = Array.prototype.slice.call(d.querySelectorAll('.index-list a'));
    var placeTicks = function () {
      ticks.textContent = '';
      var max = Math.max(1, html.scrollHeight - w.innerHeight);
      labels.forEach(function (a) {
        var id = a.getAttribute('href').slice(1), sec = d.getElementById(id);
        if (!sec) return;
        var r = sec.getBoundingClientRect();
        var arrive = Math.min(max, w.scrollY + r.bottom - w.innerHeight);     // the scroll at which it starts
        var p = 1 - arrive / max;
        var i = d.createElement('i');
        i.textContent = (a.querySelector('.ix-n') || {}).textContent + ' ' + (a.querySelector('.ix-t') || {}).textContent;
        i.style.bottom = (p * 87).toFixed(2) + '%';
        ticks.appendChild(i);
      });
    };
    var drag = false;
    var toScroll = function (clientY) {
      var r = ruler.getBoundingClientRect();
      var p = clamp((r.bottom - clientY) / (r.height * .87), 0, 1);
      scrollToY((1 - p) * Math.max(0, html.scrollHeight - w.innerHeight));
    };
    ruler.addEventListener('pointerdown', function (e) { drag = true; ruler.classList.add('drag'); ruler.setPointerCapture(e.pointerId); toScroll(e.clientY); });
    ruler.addEventListener('pointermove', function (e) { if (drag) toScroll(e.clientY); });
    ruler.addEventListener('pointerup', function () { drag = false; ruler.classList.remove('drag'); });
    ruler.addEventListener('pointercancel', function () { drag = false; ruler.classList.remove('drag'); });
    w.addEventListener('resize', placeTicks);
    d.addEventListener('dhuwa:lang', function () { setTimeout(placeTicks, 50); });
    d.addEventListener('dhuwa:ready', function () { setTimeout(placeTicks, 100); });
    setTimeout(placeTicks, 300);
  }
  function burn() {
    if (!ruler) return;
    var max = Math.max(1, html.scrollHeight - w.innerHeight);
    ruler.style.setProperty('--p', (1 - clamp(w.scrollY / max, 0, 1)).toFixed(4));
  }

  var queued = false;
  function onScroll() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; band(); burn(); });
  }
  w.addEventListener('scroll', onScroll, { passive: true });
  band(); burn();

  /* ------------------------------------------------------------ language, fonts, resize */
  d.addEventListener('dhuwa:lang', function () {
    odos.forEach(function (o) { o.render(false); });
    if (lawApi) lawApi.apply(lawApi.cur(), false);
    if (deathsEl) { deathsEl.textContent = digits(Math.max(0, lastN).toLocaleString('en-US')); if (deathsOdo) deathsOdo.render(false); }
    requestAnimationFrame(layoutRooms);
  });
  if (motion) {
    var rz = 0;
    w.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(layoutRooms, 200); });
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { layoutRooms(); });
    d.addEventListener('dhuwa:ready', function () { layoutRooms(); });
    layoutRooms();
  }
})();
