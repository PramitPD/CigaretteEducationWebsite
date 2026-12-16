/* Dhuwã: the smoke world (M1). One fixed canvas under the whole page. The same
   particles rise from the landing's cigarette, gather into a skull, then re-form
   for each room as the visitor reads upward:
     landing: plume, then skull · intro: three columns · Surya: a sun
     Shikhar: a ridge · Pilot: a contrail · compare: three plumes that merge
     health: lungs · quit clock: the lungs clear · help, colophon: dispersed
   Canvas 2D, typed arrays, rAF; paused when the tab is hidden. Motion only:
   under reduced motion each room shows a static SVG silhouette instead. */
(function () {
  'use strict';
  var d = document, w = window, html = d.documentElement;
  if (!html.classList.contains('motion')) return;
  var canvas = d.getElementById('world');
  if (!canvas || !canvas.getContext) { html.classList.remove('motion'); return; }
  var ctx = canvas.getContext('2d');

  var landing = d.getElementById('landing');
  var scene = landing.querySelector('.scene');
  var copy = landing.querySelector('.stage-copy');
  var memento = landing.querySelector('.memento');
  var cue = landing.querySelector('.cue');
  var pauseBtn = landing.querySelector('.pause');
  var emberEl = landing.querySelector('.cig-ember rect');
  var zones = Array.prototype.slice.call(d.querySelectorAll('main > .zone'));

  /* ------------------------------------------------------------ helpers */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function wind(y, t) { return Math.sin(y * .011 + t * .8) + .55 * Math.sin(y * .027 - t * 1.25); }
  function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }

  /* ------------------------------------------------------------ shapes: rasterise, then sample points */
  function sampleShape(vw, vh, draw, n, edgeShare) {
    var S = 2, cw = vw * S, ch = vh * S;
    var oc = d.createElement('canvas'); oc.width = cw; oc.height = ch;
    var c = oc.getContext('2d');
    c.scale(S, S); c.fillStyle = '#fff'; c.strokeStyle = '#fff';
    draw(c);
    var data = c.getImageData(0, 0, cw, ch).data;
    var fill = [], edge = [];
    function on(x, y) { return x >= 0 && y >= 0 && x < cw && y < ch && data[(y * cw + x) * 4 + 3] > 128; }
    for (var y = 0; y < ch; y += 2) for (var x = 0; x < cw; x += 2) {
      if (!on(x, y)) continue;
      var pt = [x / cw, y / ch];
      if (!on(x - 4, y) || !on(x + 4, y) || !on(x, y - 4) || !on(x, y + 4)) edge.push(pt); else fill.push(pt);
    }
    if (!fill.length) fill = edge;
    var U = new Float32Array(n), V = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var src = Math.random() < edgeShare ? edge : fill;
      var p = src[(Math.random() * src.length) | 0];
      U[i] = p[0]; V[i] = p[1];
    }
    return { u: U, v: V, aspect: vw / vh };
  }
  var P = function (s) { return new Path2D(s); };
  var SK = {
    head: 'M100 8C52 8 18 44 18 96C18 124 28 144 42 156L46 176C47 184 54 188 62 188H138C146 188 153 184 154 176L158 156C172 144 182 124 182 96C182 44 148 8 100 8Z',
    jaw: 'M58 192H142C144 210 136 228 118 232H82C64 228 56 210 58 192Z',
    holes: ['M46 104C46 86 62 80 78 84C90 88 92 104 88 116C84 128 66 132 56 126C48 120 46 112 46 104Z',
      'M154 104C154 86 138 80 122 84C110 88 108 104 112 116C116 128 134 132 144 126C152 120 154 112 154 104Z',
      'M100 132L90 156C94 160 98 158 100 154C102 158 106 160 110 156Z'],
    teeth: 'M72 170V212M84 170V214M96 170V215M108 170V215M120 170V214M132 170V212M56 190H144'
  };
  var LUNG_L = 'M92 40C70 42 40 70 32 110C26 140 30 168 44 176C60 184 84 176 90 160C94 140 94 80 92 40Z';
  var LUNG_R = 'M108 40C130 42 160 70 168 110C174 140 170 168 156 176C140 184 116 176 110 160C106 140 106 80 108 40Z';
  var TRACHEA = 'M97 4H103V40L118 58L114 62L100 46L86 62L82 58L97 40Z';
  var RIDGE = 'M0 92L36 70L66 80L108 46L140 58L174 22L204 52L240 44L270 64L300 58';

  var SHAPES = {};
  function buildShapes(n) {
    SHAPES.skull = sampleShape(200, 240, function (c) {
      c.fill(P(SK.head)); c.fill(P(SK.jaw));
      c.globalCompositeOperation = 'destination-out';
      SK.holes.forEach(function (p) { c.fill(P(p)); });
      c.lineWidth = 2.6; c.stroke(P(SK.teeth));
    }, n, .45);
    SHAPES.sun = sampleShape(200, 200, function (c) {
      c.beginPath(); c.arc(100, 100, 44, 0, Math.PI * 2); c.fill();
      c.lineWidth = 6; c.lineCap = 'round';
      for (var k = 0; k < 16; k++) {
        var a = k / 16 * Math.PI * 2, r1 = 58, r2 = k % 2 ? 80 : 96;
        c.beginPath(); c.moveTo(100 + Math.cos(a) * r1, 100 + Math.sin(a) * r1); c.lineTo(100 + Math.cos(a) * r2, 100 + Math.sin(a) * r2); c.stroke();
      }
    }, n, .55);
    SHAPES.ridge = sampleShape(300, 120, function (c) {
      c.lineWidth = 5; c.lineJoin = 'round'; c.stroke(P(RIDGE));
      // snow on the peaks
      c.fill(P('M174 22L186 34L178 32L170 38L164 32Z')); c.fill(P('M108 46L120 54L110 54L100 58Z'));
    }, n, .8);
    SHAPES.lungs = sampleShape(200, 200, function (c) {
      c.fill(P(LUNG_L)); c.fill(P(LUNG_R)); c.fill(P(TRACHEA));
    }, n, .5);
  }

  /* ------------------------------------------------------------ sprites */
  function sprite(r, g, b) {
    var s = 64, c = d.createElement('canvas'); c.width = c.height = s;
    var x = c.getContext('2d'), gr = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',1)');
    gr.addColorStop(.35, 'rgba(' + r + ',' + g + ',' + b + ',.45)');
    gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    x.fillStyle = gr; x.fillRect(0, 0, s, s);
    return c;
  }
  var ASH = sprite(214, 206, 192), WARM = sprite(255, 150, 80), BONE = sprite(236, 226, 206);
  var TINT = {}; // r2 review: no brand-coloured smoke (gold sun, ice ridge); every form stays bone/ash

  /* ------------------------------------------------------------ particles (typed arrays) */
  var W = 0, H = 0, dpr = 1, N = 0, small = false;
  var life, age, vy, vx, s0, seed, delay, skullP, col;
  var X, Y, S, A;                 // what is drawn: position, size, alpha (eased toward a goal)
  var ex = 0, ey = 0;             // ember tip, viewport coords (landing stage is the viewport)

  function alloc(n) {
    N = n;
    life = new Float32Array(n); age = new Float32Array(n); vy = new Float32Array(n); vx = new Float32Array(n);
    s0 = new Float32Array(n); seed = new Float32Array(n); delay = new Float32Array(n); skullP = new Uint8Array(n); col = new Uint8Array(n);
    X = new Float32Array(n); Y = new Float32Array(n); S = new Float32Array(n); A = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      seed[i] = Math.random();
      life[i] = 4.5 + Math.random() * 4.5;
      age[i] = -Math.random() * life[i];
      vy[i] = 34 + Math.random() * 46;
      vx[i] = (Math.random() - .62) * 12;
      s0[i] = 5 + Math.random() * 7;
      delay[i] = Math.random();
      skullP[i] = Math.random() < .86 ? 1 : 0;
      col[i] = i % 3;
      X[i] = W / 2; Y[i] = H; S[i] = 4; A[i] = 0;
    }
    buildShapes(n);
  }

  function measure() {
    W = w.innerWidth; H = w.innerHeight;
    small = W < 760;
    dpr = Math.min(w.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    measureEmber();
    var want = small ? 650 : Math.round(Math.max(1000, Math.min(1600, (W * H) / 800)));
    if (want !== N) alloc(want);
  }
  function measureEmber() {
    // the stage is sticky inside the landing: measure the ember in viewport coordinates
    var e = emberEl.getBoundingClientRect(), st = landing.querySelector('.stage').getBoundingClientRect();
    ex = e.left + e.width * .55; ey = e.top - st.top + e.height * .35;
  }

  /* ------------------------------------------------------------ where each formation sits on screen */
  function box(form) {
    var s;
    if (form === 'skull') {
      var h = Math.min(H * .5, W * .9 * 1.2);
      return { x: W / 2 - h * 100 / 240, y: H * .12, w: h * 200 / 240, h: h };
    }
    if (small) {
      if (form === 'columns') return { x: W * .08, y: H * .14, w: W * .84, h: H * .5 };
      if (form === 'contrail') return { x: -W * .05, y: H * .14, w: W * 1.1, h: H * .3 };
      if (form === 'ridge') return { x: W * .05, y: H * .16, w: W * .9, h: W * .36 };
      if (form === 'plumes') return { x: W * .05, y: H * .2, w: W * .9, h: H * .5 };
      s = Math.min(H * .42, W * .8);
      return { x: W / 2 - s / 2, y: H * .15, w: s, h: s };
    }
    if (form === 'columns') return { x: W * .62, y: H * .1, w: W * .34, h: H * .84 };
    if (form === 'sun') { s = Math.min(H * .62, W * .42); return { x: W * .68 - s / 2, y: H * .48 - s / 2, w: s, h: s }; }
    if (form === 'ridge') return { x: W * .3, y: H * .14, w: W * .68, h: W * .68 * .4 };
    if (form === 'contrail') return { x: -W * .05, y: H * .16, w: W * 1.1, h: H * .42 };
    if (form === 'plumes') return { x: 0, y: H * .2, w: W, h: H * .55 };
    s = Math.min(H * .66, W * .4);
    return { x: W * .74 - s / 2, y: H * .5 - s / 2, w: s, h: s };
  }

  /* plume columns follow the comparison's column heads when they are on screen */
  var plCols = d.querySelectorAll('.pl-col');
  function plumeX() {
    var out = [W * .38, W * .6, W * .82];
    for (var k = 0; k < 3 && plCols[k]; k++) {
      var r = plCols[k].getBoundingClientRect();
      if (r.width > 0) out[k] = r.left + r.width / 2;
    }
    return out;
  }

  /* ------------------------------------------------------------ which room is on screen, and how far through */
  var active = { form: 'skull', p: 0, el: landing };
  function locate() {
    var mid = H * .5;
    for (var i = 0; i < zones.length; i++) {
      var r = zones[i].getBoundingClientRect();
      if (r.top <= mid && r.bottom >= mid) {
        var run = r.height - H;
        active.el = zones[i];
        active.form = zones[i].getAttribute('data-form') || 'none';
        active.p = run > 0 ? clamp((r.bottom - H) / run, 0, 1) : clamp((H - r.top) / (H + r.height), 0, 1);
        return;
      }
    }
  }
  w.DHUWA_WORLD = { state: active };

  /* ------------------------------------------------------------ state */
  var lit = false, emitting = false, paused = false, hidden = false, raf = 0;
  var t = 0, last = 0, m = 0, dd = 0, merge = 0, clear = 0, landK = 1;

  function frame(now) {
    raf = 0;
    var dt = last ? Math.min(.05, (now - last) / 1000) : .016;
    last = now;
    if (!paused) t += dt;
    locate();

    var inLanding = active.el === landing;
    var p = inLanding ? active.p : 1;
    var k = 1 - Math.exp(-dt * 6);
    m += (smooth(.12, .55, p) - m) * k;
    dd += (smooth(.74, 1, p) - dd) * k;
    landK += ((inLanding ? 1 : 0) - landK) * (1 - Math.exp(-dt * 3));

    // landing overlays: transform and opacity only
    if (inLanding) {
      var titleA = 1 - smooth(.02, .2, p);
      copy.style.opacity = titleA.toFixed(3);
      copy.style.transform = 'translate3d(0,' + (-(1 - titleA) * 40).toFixed(1) + 'px,0)';
      copy.style.visibility = titleA < .01 ? 'hidden' : '';
      memento.style.opacity = (smooth(.5, .62, p) * (1 - smooth(.84, .95, p))).toFixed(3);
      var cueA = 1 - smooth(0, .07, p);
      cue.style.opacity = cueA.toFixed(3);
      cue.style.visibility = cueA < .01 ? 'hidden' : '';
    }

    var mergeGoal = active.form === 'plumes' ? smooth(.2, .4, active.p) : 0;
    merge += (mergeGoal - merge) * (1 - Math.exp(-dt * 2.5));
    var clearGoal = active.form === 'lungs-clear' ? active.p : 0;
    clear += (clearGoal - clear) * (1 - Math.exp(-dt * 3));

    if (!paused) step(dt, inLanding);
    draw();
    if (!hidden) raf = requestAnimationFrame(frame);
  }

  function step(dt, inLanding) {
    var tt = t, form = active.form;
    var freeK = .75 + m * .9;
    var sk = box('skull');
    var shape = SHAPES[form === 'lungs-clear' ? 'lungs' : form];
    var B = box(form === 'lungs-clear' ? 'lungs' : form);
    var px = form === 'plumes' ? plumeX() : null;
    var alphaK = small ? .55 : 1;
    var kPos = 1 - Math.exp(-dt * (inLanding ? 9 : 1));

    for (var i = 0; i < N; i++) {
      var gx, gy, gs, ga;
      if (emitting) { age[i] += dt; if (age[i] > life[i]) { age[i] = 0; life[i] = 4.5 + Math.random() * 4.5; } }

      if (inLanding) {
        // the landing: free smoke from the ember, gathering into the skull, then drifting off
        var a = age[i], fx = ex, fy = ey, fs = s0[i], fa = 0;
        if (emitting && a > 0) {
          var rise = vy[i] * a * (1 - a / (life[i] * 2.6));
          fy = ey - rise;
          var hh = ey - fy;
          fx = ex + vx[i] * a + wind(fy, tt + seed[i] * .6) * hh * .13 + Math.sin(tt * .5 + seed[i] * 9) * hh * .02;
          fs = s0[i] + a * (4 + seed[i] * 5);
          var lf = a / life[i];
          fa = smooth(0, .08, lf) * Math.pow(1 - lf, 1.3) * (.03 + seed[i] * .04) * freeK;
        }
        gx = fx; gy = fy; gs = fs; ga = fa;
        if (skullP[i]) {
          var mi = smooth(0, 1, (m - delay[i] * .35) / .65);
          if (mi > 0) {
            var tx = sk.x + SHAPES.skull.u[i] * sk.w + Math.sin(tt * 1.3 + seed[i] * 20) * 1.1;
            var ty = sk.y + SHAPES.skull.v[i] * sk.h + Math.cos(tt * 1.1 + seed[i] * 17) * 1.1;
            if (dd > 0) {
              var dl = smooth(0, 1, (dd - delay[i] * .3) / .7);
              tx += wind(ty, tt) * dl * (60 + seed[i] * 90);
              ty -= dl * (H * .18 + seed[i] * H * .42);
            }
            gx = fx + (tx - fx) * mi; gy = fy + (ty - fy) * mi;
            gs = fs + ((2.4 + seed[i] * 2.2) - fs) * Math.sqrt(mi);
            var skA = (.38 + seed[i] * .26);
            if (dd > 0) { gs += dd * 12; skA *= 1 - dd * .92; }
            ga = fa + (skA - fa) * mi * mi * mi;
          }
        }
      } else {
        var wob = Math.sin(tt * 1.3 + seed[i] * 20), wob2 = Math.cos(tt * 1.1 + seed[i] * 17);
        var u, v;
        if (form === 'columns') {
          v = (seed[i] * 7.31) % 1; v = Math.pow(v, .85);
          u = (col[i] + .5) / 3 + Math.sin(v * 7 + col[i] * 2 + tt * .4) * .02 + (((seed[i] * 13.7) % 1) - .5) * .05;
          gx = B.x + u * B.w; gy = B.y + v * B.h;
          ga = (.1 + seed[i] * .16) * (.4 + .6 * v);
          gs = 3 + seed[i] * 4 + (1 - v) * 4;
        } else if (form === 'contrail') {
          var tt0 = (seed[i] * 5.13 + tt * .02) % 1;          // along the line, slowly flowing
          var spread = .006 + Math.pow(1 - tt0, 1.6) * .1;
          var off = (((seed[i] * 31.7) % 1) - .5) * 2 * spread;
          gx = B.x + tt0 * B.w; gy = B.y + (.78 - tt0 * .62 + off) * B.h + wind(gx, tt) * (1 - tt0) * 10;
          ga = (.08 + seed[i] * .18) * (.35 + .65 * tt0);
          gs = 2.4 + seed[i] * 2 + (1 - tt0) * 9;
        } else if (form === 'plumes') {
          v = (seed[i] * 7.31) % 1;                             // 0 = top of the plume, 1 = its foot
          var base = px[col[i]], cx = px[1];
          var mg = merge * smooth(.15, 1, 1 - v);
          var ux = base + (cx - base) * mg;
          var sp = (14 + (1 - v) * 60) * (1 - mg * .4);
          gx = ux + (((seed[i] * 13.7) % 1) - .5) * sp + wind(v * 300, tt) * (1 - v) * 14;
          gy = B.y + v * B.h;
          ga = (.08 + seed[i] * .16) * (.3 + .7 * v);
          gs = 2.6 + seed[i] * 3 + (1 - v) * 6;
        } else if (shape) {
          gx = B.x + shape.u[i] * B.w + wob * 1.2; gy = B.y + shape.v[i] * B.h + wob2 * 1.2;
          ga = .2 + seed[i] * .22; gs = 2.4 + seed[i] * 2.4;
          if (form === 'lungs-clear') {
            // the lungs clear particle by particle as time since the last cigarette goes by
            var gone = smooth(0, .12, clear * 1.08 - seed[i]);
            gy -= gone * (H * .3 + seed[i] * H * .5);
            gx += wind(gy, tt) * gone * 60;
            ga *= 1 - gone; gs += gone * 8;
          }
        } else {
          // dispersed: faint ash drifting up and away
          gx = X[i] + wind(Y[i], tt) * .6; gy = Y[i] - (10 + seed[i] * 26) * dt * 60 / 60;
          if (gy < -20) gy = H + 20;
          ga = .025 * seed[i]; gs = S[i];
        }
        ga *= alphaK;
      }
      var kk = inLanding ? kPos : 1 - Math.exp(-dt * (1.1 + seed[i] * 2.2));
      X[i] += (gx - X[i]) * kk; Y[i] += (gy - Y[i]) * kk;
      S[i] += (gs - S[i]) * kk; A[i] += (ga - A[i]) * (inLanding ? kPos : 1 - Math.exp(-dt * 2.2));
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // nothing to show under an opaque band (the helplines on parchment)
    if (active.el && active.el.classList.contains('parch')) {
      var r = active.el.getBoundingClientRect();
      if (r.top <= 0 && r.bottom >= H) return;
    }
    ctx.globalCompositeOperation = 'lighter';
    var form = active.form, tint = TINT[form] || BONE, inLanding = active.el === landing;
    for (var i = 0; i < N; i++) {
      var al = A[i];
      if (al < .004) continue;
      var s = S[i], spr;
      if (inLanding) spr = (emitting && age[i] < .35 && age[i] > 0 && !(skullP[i] && m > .3)) ? WARM : (skullP[i] && m > .6 ? BONE : ASH);
      else spr = (seed[i] * 10 % 1) < .55 ? tint : ASH;
      ctx.globalAlpha = al > 1 ? 1 : al;
      ctx.drawImage(spr, X[i] - s, Y[i] - s, s * 2, s * 2);
    }
    // a faint ember in the skull's eye sockets once it has formed
    if (inLanding) {
      var eyes = smooth(.75, 1, m) * (1 - dd);
      if (eyes > .01) {
        var sk = box('skull'), fl = .75 + .25 * Math.sin(t * 3.1) * Math.sin(t * 1.7);
        ctx.globalAlpha = eyes * .5 * fl;
        var er = sk.w * .13;
        ctx.drawImage(WARM, sk.x + (67 / 200) * sk.w - er, sk.y + (106 / 240) * sk.h - er, er * 2, er * 2);
        ctx.drawImage(WARM, sk.x + (133 / 200) * sk.w - er, sk.y + (106 / 240) * sk.h - er, er * 2, er * 2);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function start() { if (!raf && !hidden) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  /* ------------------------------------------------------------ lighting sequence */
  function light() {
    if (lit) return;
    lit = true;
    scene.classList.add('lighting');
    setTimeout(function () { emitting = true; }, 1250);
    setTimeout(function () { scene.classList.remove('lighting'); scene.classList.add('lit'); }, 2900);
  }

  /* ------------------------------------------------------------ wiring */
  measure();
  var rt = 0;
  w.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(measure, 120); });
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(measureEmber);
  d.addEventListener('visibilitychange', function () { hidden = d.hidden; hidden ? stop() : start(); });

  pauseBtn.addEventListener('click', function () {
    paused = !paused;
    pauseBtn.setAttribute('aria-pressed', String(paused));
    pauseBtn.setAttribute('data-i18n', paused ? 'landing.play' : 'landing.pause');
    pauseBtn.setAttribute('data-i18n-attr', 'data-cursor-label:' + (paused ? 'cursor.play' : 'cursor.pause'));
    if (w.DHUWA_I18N) w.DHUWA_I18N.refresh(pauseBtn);
    else {
      pauseBtn.textContent = paused ? 'Play smoke' : 'Pause smoke';
      pauseBtn.setAttribute('data-cursor-label', paused ? 'Play the smoke' : 'Pause the smoke');
    }
    scene.classList.toggle('paused', paused);
  });

  if (html.classList.contains('ready')) light();
  else d.addEventListener('dhuwa:ready', function () { setTimeout(light, 350); });
  start();
})();
