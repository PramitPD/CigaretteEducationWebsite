/* Dhuwã: pointer layer. Our own take on the behaviour of mschristensen.com/info
   (a difference-blended cursor, a label that wipes in beside it, a trail, hover
   previews on index rows), re-made for the ember theme:
   - an ember dot plus a lagging ring (mix-blend-mode: difference) that grows over links
   - a mono label that wipes in for elements with data-cursor-label, and flips side near the right edge
   - a faint ash trail that rises upward, as the page does
   - the abstract drawn pack of a brand follows the pointer over its index or table rows
   - a small magnetic pull on [data-magnetic] controls
   Fine pointers only and never under reduced motion. rAF + transforms only; the native cursor
   stays for text fields, and keyboard focus is untouched. */
(function () {
  'use strict';
  var d = document, w = window, html = d.documentElement;
  var fine = w.matchMedia('(hover: hover) and (pointer: fine)');
  var reduce = w.matchMedia('(prefers-reduced-motion: reduce)');
  if (!fine.matches || reduce.matches) return;

  html.classList.add('cc-on');

  /* ------------------------------------------------------------ DOM */
  var cc = d.createElement('div'); cc.className = 'cc is-hidden'; cc.setAttribute('aria-hidden', 'true');
  cc.innerHTML = '<div class="cc-ring"></div><div class="cc-dot"></div>';
  var label = d.createElement('div'); label.className = 'cc-label'; label.setAttribute('aria-hidden', 'true');
  var trail = d.createElement('canvas'); trail.className = 'cc-trail'; trail.setAttribute('aria-hidden', 'true');
  d.body.appendChild(trail); d.body.appendChild(cc); d.body.appendChild(label);
  var ring = cc.querySelector('.cc-ring'), dot = cc.querySelector('.cc-dot');
  var tctx = trail.getContext('2d');
  var preview = d.getElementById('preview');

  /* ------------------------------------------------------------ state */
  var mx = -100, my = -100, rx = -100, ry = -100, lx = -100, ly = -100, px = -100, py = -100;
  var lastX = null, lastY = null, moving = false, raf = 0, dpr = 1, TW = 0, TH = 0;
  var labelText = '', labelLeft = false, previewKey = '';
  var parts = [], MAX = 170;

  function sizeTrail() {
    dpr = Math.min(w.devicePixelRatio || 1, 1.5);
    TW = w.innerWidth; TH = w.innerHeight;
    trail.width = Math.round(TW * dpr); trail.height = Math.round(TH * dpr);
  }
  sizeTrail();
  w.addEventListener('resize', sizeTrail);

  var ash = (function () {
    var s = 32, c = d.createElement('canvas'); c.width = c.height = s;
    var x = c.getContext('2d'), g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(225,215,198,1)'); g.addColorStop(.4, 'rgba(225,215,198,.4)'); g.addColorStop(1, 'rgba(225,215,198,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s); return c;
  })();

  /* ------------------------------------------------------------ pointer */
  d.addEventListener('pointermove', function (e) {
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    mx = e.clientX; my = e.clientY;
    if (lastX === null) { rx = lx = px = mx; ry = ly = py = my; }
    else {
      var dx = mx - lastX, dy = my - lastY, dist = Math.sqrt(dx * dx + dy * dy);
      var n = Math.min(4, Math.floor(dist / 9));
      for (var i = 0; i < n && parts.length < MAX; i++) {
        var f = Math.random();
        parts.push({ x: lastX + dx * f + (Math.random() - .5) * 4, y: lastY + dy * f + (Math.random() - .5) * 4,
          vx: (Math.random() - .5) * 10, vy: -(18 + Math.random() * 34), a: 0, life: 1.1 + Math.random() * 1.1,
          s: 2 + Math.random() * 3, k: Math.random() * 6 });
      }
    }
    lastX = mx; lastY = my;
    cc.classList.remove('is-hidden');
    kick();
  }, { passive: true });
  d.addEventListener('pointerdown', function () { cc.classList.add('is-down'); });
  d.addEventListener('pointerup', function () { cc.classList.remove('is-down'); });
  d.documentElement.addEventListener('mouseleave', function () { cc.classList.add('is-hidden'); setLabel(''); setPreview(''); });

  /* ------------------------------------------------------------ hover targets */
  var INTERACTIVE = 'a[href], button, [role="button"], summary, label';
  d.addEventListener('pointerover', function (e) {
    var t = e.target;
    if (!t.closest) return;
    var textField = t.closest('input, textarea, select, [contenteditable="true"]');
    cc.classList.toggle('is-hidden', !!textField);
    var hit = t.closest(INTERACTIVE);
    cc.classList.toggle('is-link', !!hit);
    var lab = t.closest('[data-cursor-label]');
    if (!lab && hit && hit.closest('.sources')) lab = { getAttribute: function () { return tr('cursor.openSource', 'Open source'); } };
    if (!lab && hit && hit.classList.contains('fn')) lab = { getAttribute: function () { return tr('cursor.seeSource', 'See source'); } };
    setLabel(lab ? lab.getAttribute('data-cursor-label') : '');
    var pv = t.closest('[data-preview]');
    setPreview(pv ? pv.getAttribute('data-preview') : '');
    cc.classList.toggle('is-text', !hit && !!t.closest('p, li, dd, td, h1, h2, h3') && !pv);
  });

  function tr(key, fallback) { return w.DHUWA_I18N ? w.DHUWA_I18N.t(key) : fallback; }
  // a language swap changes the labels: drop the one on screen so the next hover redraws it
  d.addEventListener('dhuwa:lang', function () { setLabel(''); });

  function setLabel(text) {
    text = text || '';
    if (text === labelText) return;
    labelText = text;
    if (!text) { label.classList.remove('on'); return; }
    label.classList.remove('on');
    label.innerHTML = '';
    // Latin labels wipe in letter by letter; Devanagari letters join into clusters (matras,
    // conjuncts) that must not be split, so Nepali labels wipe in word by word
    var bits = /[\u0900-\u097F]/.test(text) ? text.split(/( )/) : text.split('');
    for (var i = 0; i < bits.length; i++) {
      if (!bits[i]) continue;
      var s = d.createElement('span'); s.className = 'ch'; s.style.setProperty('--k', i);
      s.textContent = bits[i] === ' ' ? '\u00a0' : bits[i];
      label.appendChild(s);
    }
    void label.offsetWidth;   // restart the wipe
    label.classList.add('on');
  }

  var packCache = {};
  function setPreview(key) {
    if (key === 'none') key = '';
    if (key === previewKey) return;
    previewKey = key;
    if (!key || !preview) { if (preview) preview.classList.remove('on'); return; }
    if (!packCache[key]) {
      var src = d.querySelector('#' + key + ' .pack');
      if (!src) return;
      var c = src.cloneNode(true);
      c.removeAttribute('role'); c.removeAttribute('aria-labelledby'); c.setAttribute('aria-hidden', 'true');
      var tl = c.querySelector('title'); if (tl) tl.remove();
      packCache[key] = c;
    }
    preview.innerHTML = '';
    preview.appendChild(packCache[key]);
    px = mx; py = my;
    preview.classList.add('on');
  }

  /* ------------------------------------------------------------ magnetic controls */
  var mags = d.querySelectorAll('[data-magnetic]');
  Array.prototype.forEach.call(mags, function (el) {
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      var dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      var dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      el.style.translate = (dx * 6).toFixed(1) + 'px ' + (dy * 5).toFixed(1) + 'px';
    });
    el.addEventListener('pointerleave', function () { el.style.translate = ''; });
    el.style.transition = (el.style.transition ? el.style.transition + ', ' : '') + 'translate .45s cubic-bezier(.16,1,.3,1)';
  });

  /* ------------------------------------------------------------ loop */
  function kick() { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } }
  var last = 0;
  function loop(now) {
    raf = 0;
    var dt = last ? Math.min(.05, (now - last) / 1000) : .016; last = now;
    var k = 1 - Math.exp(-dt * 14), k2 = 1 - Math.exp(-dt * 9);
    rx += (mx - rx) * k; ry += (my - ry) * k;
    lx += (mx - lx) * k2; ly += (my - ly) * k2;
    px += (mx - px) * k2; py += (my - py) * k2;

    dot.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0)';
    ring.style.translate = rx.toFixed(2) + 'px ' + ry.toFixed(2) + 'px';

    var wantLeft = labelLeft ? mx > TW * .78 : mx > TW * .84;
    if (wantLeft !== labelLeft) { labelLeft = wantLeft; label.classList.toggle('left', labelLeft); }
    var lw = label.offsetWidth;
    var ox = labelLeft ? -lw - 30 : 30;
    label.style.transform = 'translate3d(' + (lx + ox).toFixed(1) + 'px,' + (ly + 14).toFixed(1) + 'px,0)';

    if (preview && previewKey) {
      var pw = preview.offsetWidth, ph = preview.offsetHeight;
      var tx = px + 28, ty = py - ph * .5;
      if (tx + pw > TW - 12) tx = px - pw - 28;
      ty = Math.max(12, Math.min(TH - ph - 12, ty));
      preview.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0)';
    }

    // rising ash
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tctx.clearRect(0, 0, TW, TH);
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.a += dt;
      if (p.a > p.life) { parts.splice(i, 1); continue; }
      p.x += (p.vx + Math.sin(p.a * 3 + p.k) * 14) * dt;
      p.y += p.vy * dt;
      p.vy *= .995;
      var lf = p.a / p.life, s = p.s + lf * 7;
      tctx.globalAlpha = (lf < .15 ? lf / .15 : 1) * (1 - lf) * .32;
      tctx.drawImage(ash, p.x - s, p.y - s, s * 2, s * 2);
    }
    tctx.globalAlpha = 1;

    var settling = Math.abs(mx - rx) + Math.abs(my - ry) + Math.abs(mx - lx) + Math.abs(my - ly) > .3;
    if (parts.length || settling || previewKey) raf = requestAnimationFrame(loop);
  }

  // if the visitor switches to reduced motion mid-visit, stand down
  if (reduce.addEventListener) reduce.addEventListener('change', function (e) {
    if (!e.matches) return;
    html.classList.remove('cc-on');
    [cc, label, trail].forEach(function (el) { el.remove(); });
    if (preview) preview.classList.remove('on');
  });
})();
