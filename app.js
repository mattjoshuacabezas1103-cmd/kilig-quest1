(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var KQ = window.KQ;
  var SCREENS = ['loading', 'oops', 'welcome', 'play', 'done', 'report'];
  var GOAL = 8;
  var CFG = null, SRC = 'file', G = null;

  /* ---------- helpers ---------- */
  function show(id) {
    SCREENS.forEach(function (s) { $(s).hidden = (s !== id); });
    $(id).scrollTop = 0; window.scrollTo(0, 0);
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var clamp = KQ.clamp, str = KQ.str;
  function fill(s) {
    var c = (G && G.cfg) || CFG || { from: 'They', to: 'You' };
    return String(s).replace(/\{from\}/g, function () { return c.from; }).replace(/\{to\}/g, function () { return c.to; });
  }
  function heartPath(c, s) {
    c.beginPath();
    c.moveTo(0, s * 0.55);
    c.bezierCurveTo(-s * 1.05, -s * 0.05, -s * 0.6, -s * 0.9, 0, -s * 0.32);
    c.bezierCurveTo(s * 0.6, -s * 0.9, s * 1.05, -s * 0.05, 0, s * 0.55);
    c.closePath();
  }
  function fmt(secs) { var m = Math.floor(secs / 60), s = secs % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function buzz(n) { try { if (navigator.vibrate) navigator.vibrate(n); } catch (e) {} }
  function tile(label, value, cls) {
    var d = el('div', 'stat' + (cls ? ' ' + cls : ''));
    d.appendChild(el('b', '', value));
    d.appendChild(el('span', '', label));
    return d;
  }

  /* ---------- sound ---------- */
  var Snd = (function () {
    var ac = null, on = true;
    function ctx() {
      if (ac === null) {
        try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = false; }
      }
      return ac;
    }
    function tone(f, d, type, v, delay) {
      if (!on) return;
      var a = ctx(); if (!a) return;
      try {
        if (a.state === 'suspended') a.resume();
        var t0 = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain();
        o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(v || 0.12, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + d + 0.02);
      } catch (e) {}
    }
    return {
      get on() { return on; }, set on(v) { on = !!v; },
      wake: function () { ctx(); },
      pop: function () { tone(660, .12, 'triangle', .14); tone(990, .1, 'sine', .08, .05); },
      bad: function () { tone(180, .25, 'sawtooth', .07); },
      good: function () { tone(523, .12, 'triangle', .12); tone(784, .18, 'triangle', .12, .1); },
      flip: function () { tone(440, .06, 'square', .035); },
      win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, .25, 'triangle', .12, i * .12); }); }
    };
  })();
  $('snd').addEventListener('click', function () {
    Snd.on = !Snd.on;
    this.textContent = Snd.on ? 'Sound on' : 'Sound off';
    this.setAttribute('aria-pressed', String(Snd.on));
    if (Snd.on) Snd.pop();
  });

  /* ---------- loading the confession ---------- */
  async function loadCfg() {
    var h = location.hash.replace(/^#/, '');
    if (/^kc-/.test(h)) {
      var c = KQ.clean(await KQ.unpack(h, 'kc'));
      if (c) { CFG = c; SRC = 'link'; return true; }
      return false;
    }
    try {
      var r = await fetch('confession.json?v=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('http ' + r.status);
      var cj = KQ.clean(await r.json());
      if (!cj) throw new Error('bad json');
      CFG = cj; SRC = 'file'; return true;
    } catch (e) {
      CFG = KQ.clean(KQ.SAMPLE); SRC = 'sample'; return true;
    }
  }

  async function boot() {
    var h = '';
    try { h = (location.hash || '').replace(/^#/, ''); } catch (e) {}
    if (/^kr-/.test(h)) {
      await loadCfg().catch(function () {});
      var r = KQ.cleanReply(await KQ.unpack(h, 'kr'));
      if (r) { openReport(r); return; }
      return oops('This reply link looks cut off. Ask for it again.');
    }
    var ok = await loadCfg();
    if (!ok) return oops('This link looks cut off. Ask for it again.');
    $('wTitle').textContent = CFG.from + ' made you a game.';
    show('welcome');
  }
  function oops(msg) { $('oopsText').textContent = msg; show('oops'); }
  window.addEventListener('hashchange', function () { location.reload(); });

  $('wStart').addEventListener('click', function () { Snd.wake(); Snd.pop(); startPlay(CFG); });

  /* ---------- game state ---------- */
  var LEVELS = [];
  function startPlay(cfg) {
    G = { cfg: cfg, idx: -1, caught: 0, clouds: 0, answers: [], timing: [], moves: 0, nos: 0, ans: '', t0: Date.now() };
    LEVELS = ['lanterns'];
    if (cfg.questions.length) LEVELS.push('quiz');
    if (cfg.pairs.length >= 2) LEVELS.push('match');
    LEVELS.push('timing', 'scratch', 'ask');
    show('play');
    setLevel(0);
  }
  function stopLoops() { running = false; tRun = false; cancelAnimationFrame(tRaf); mLock = true; }
  function setLevel(i) {
    stopLoops();
    G.idx = i;
    var name = LEVELS[i];
    ['lanterns', 'quiz', 'match', 'timing', 'scratch', 'ask'].forEach(function (n) { $('lv-' + n).hidden = (n !== name); });
    $('lvlName').textContent = 'Level ' + (i + 1) + ' of ' + LEVELS.length;
    $('kfill').style.width = (i / LEVELS.length * 100) + '%';
    $('skip').hidden = (name === 'ask');
    $('play').scrollTop = 0; window.scrollTo(0, 0);
    if (name === 'lanterns') startL1();
    if (name === 'quiz') startQuiz();
    if (name === 'match') startMatch();
    if (name === 'timing') startTiming();
    if (name === 'scratch') startScratch();
    if (name === 'ask') startAsk();
  }
  function nextLevel() { if (G.idx < LEVELS.length - 1) setLevel(G.idx + 1); }
  $('skip').addEventListener('click', nextLevel);

  /* ---------- level: lanterns ---------- */
  var cv = $('cv'), ctx = cv.getContext('2d');
  var W = 0, H = 0, t = 0, last = 0, spawnT = 0, running = false, finishing = false;
  var stars = [], things = [], parts = [];
  var TEASE = { 1: 'One down. Keep going.', 3: 'Each heart holds a little of what {from} wants to say.', 5: 'Halfway. {from} just spilled water on their shirt.', 7: 'Almost there. {from} is pacing the room right now.' };
  var CLOUDS = ['Friendzone', 'Seen', 'Ghosted', 'Low battery', 'Wrong number', 'k lang'];

  function resize() {
    var r = $('field').getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    cv.width = Math.max(1, Math.round(W * dpr));
    cv.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars = [];
    var n = Math.min(90, Math.round(W * H / 5000));
    for (var i = 0; i < n; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.3 + .3, a: Math.random() * .5 + .3, f: Math.random() * 2 + .5, p: Math.random() * 6 });
  }
  window.addEventListener('resize', function () { if (running) resize(); });

  function spawn(allowCloud) {
    var cloud = allowCloud && Math.random() < 0.3 && things.some(function (x) { return !x.cloud; });
    var s = cloud ? 32 + Math.random() * 6 : 22 + Math.random() * 14;
    var x0 = 44 + Math.random() * Math.max(1, W - 88);
    var o = { x0: x0, x: x0, y: H + 50, s: s, vy: (45 + Math.random() * 45) * (1 + G.caught * 0.04), amp: 10 + Math.random() * 16, ph: Math.random() * 6, cloud: cloud, label: cloud ? CLOUDS[Math.floor(Math.random() * CLOUDS.length)] : '' };
    things.push(o);
    return o;
  }
  function burst(x, y, col) {
    var n = reduce ? 6 : 14;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 140;
      parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: .8, max: .8, s: 5 + Math.random() * 5, c: col || (i % 2 ? '#ffb347' : '#ff6f91') });
    }
  }
  function startL1() {
    G.caught = 0; G.clouds = 0; things = []; parts = []; t = 0; spawnT = 0; finishing = false;
    $('c1').textContent = '0 / ' + GOAL;
    $('hint1').textContent = 'Tap the hearts. Dodge the gray clouds.';
    requestAnimationFrame(function () {
      resize();
      for (var i = 0; i < 4; i++) { var h = spawn(false); h.y = H * (.35 + Math.random() * .55); }
      running = true; last = performance.now();
      requestAnimationFrame(loop);
    });
  }
  function loop(now) {
    if (!running) return;
    var dt = Math.min(.05, (now - last) / 1000);
    last = now; t += dt; spawnT -= dt;
    if (spawnT <= 0 && things.length < 8) { spawn(true); spawnT = .6 + Math.random() * .5; }
    for (var i = things.length - 1; i >= 0; i--) {
      var h = things[i];
      h.y -= h.vy * dt;
      h.x = h.x0 + Math.sin(t * 1.2 + h.ph) * h.amp;
      if (h.y < -60) things.splice(i, 1);
    }
    for (var j = parts.length - 1; j >= 0; j--) {
      var p = parts[j];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.life -= dt;
      if (p.life <= 0) parts.splice(j, 1);
    }
    draw();
    requestAnimationFrame(loop);
  }
  function drawCloud(h) {
    var s = h.s;
    ctx.save(); ctx.translate(h.x, h.y);
    ctx.fillStyle = '#4a5873';
    ctx.beginPath(); ctx.arc(-s * .62, s * .1, s * .5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -s * .15, s * .68, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(s * .64, s * .1, s * .52, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-s * .62, s * .1, s * 1.26, s * .52);
    ctx.fillStyle = '#e6ebf5';
    ctx.font = '700 11px DM Sans, system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(h.label, 0, s * .14);
    ctx.restore();
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    stars.forEach(function (s) {
      var a = reduce ? s.a : s.a * (0.6 + 0.4 * Math.sin(t * s.f + s.p));
      ctx.fillStyle = 'rgba(255,244,225,' + a + ')';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.save();
    ctx.shadowColor = 'rgba(255,236,190,.7)'; ctx.shadowBlur = 24;
    ctx.fillStyle = 'rgba(255,243,214,.92)';
    ctx.beginPath(); ctx.arc(W * 0.82, H * 0.12, 20, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    things.forEach(function (h) {
      if (h.cloud) { drawCloud(h); return; }
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(Math.sin(t * 1.2 + h.ph) * 0.12);
      ctx.shadowColor = 'rgba(255,179,71,.8)'; ctx.shadowBlur = 22;
      heartPath(ctx, h.s);
      var g = ctx.createRadialGradient(0, -h.s * 0.1, 2, 0, 0, h.s * 1.1);
      g.addColorStop(0, '#ffe29a'); g.addColorStop(.55, '#ffb347'); g.addColorStop(1, '#ff6f91');
      ctx.fillStyle = g; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.ellipse(-h.s * 0.33, -h.s * 0.38, h.s * 0.16, h.s * 0.09, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
    parts.forEach(function (p) {
      var k = Math.max(0, p.life / p.max);
      ctx.save();
      ctx.translate(p.x, p.y); ctx.globalAlpha = k; ctx.fillStyle = p.c;
      heartPath(ctx, p.s * k + 1); ctx.fill();
      ctx.restore();
    });
  }
  cv.addEventListener('pointerdown', function (e) {
    if (!running || finishing) return;
    var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    for (var i = things.length - 1; i >= 0; i--) {
      var h = things[i], dx = x - h.x, dy = y - h.y;
      var rad = h.cloud ? h.s * 1.15 + 8 : h.s * 1.1 + 14;
      if (dx * dx + dy * dy < rad * rad) {
        things.splice(i, 1);
        if (h.cloud) {
          G.clouds++; G.caught = Math.max(0, G.caught - 1);
          burst(h.x, h.y, '#8b97b3');
          $('hint1').textContent = h.label + ' cloud! Minus one heart.';
          Snd.bad(); buzz(40);
        } else {
          G.caught++; burst(h.x, h.y); Snd.pop(); buzz(12);
          if (TEASE[G.caught]) $('hint1').textContent = fill(TEASE[G.caught]);
        }
        $('c1').textContent = G.caught + ' / ' + GOAL;
        if (G.caught >= GOAL) {
          finishing = true; Snd.win();
          var me = G.idx;
          setTimeout(function () { if (G.idx === me) nextLevel(); }, 900);
        }
        return;
      }
    }
  });

  /* ---------- level: questions (choice / text / scale) ---------- */
  var qi = 0;
  function startQuiz() { G.answers = []; showQ(0); }
  function showQ(i) {
    qi = i;
    var q = G.cfg.questions[i], total = G.cfg.questions.length;
    $('qNum').textContent = (i + 1) + ' / ' + total;
    var box = $('qBox'); box.textContent = '';
    box.appendChild(el('h2', 'qbig', fill(q.q)));
    var fb = el('p', 'fb'); fb.setAttribute('aria-live', 'polite');
    var next = el('button', 'btn btn-primary', i === total - 1 ? 'Next level' : 'Next question');
    next.type = 'button'; next.hidden = true;
    next.addEventListener('click', function () { if (qi < total - 1) showQ(qi + 1); else nextLevel(); });
    function finishQ(msg) { fb.textContent = fill(msg); next.hidden = false; next.focus(); }

    if (q.type === 'choice') {
      var opts = el('div', 'opts');
      q.options.forEach(function (opt, k) {
        var b = el('button', 'opt', fill(opt.t)); b.type = 'button';
        b.addEventListener('click', function () {
          G.answers[i] = k;
          var kids = opts.children;
          Array.prototype.forEach.call(kids, function (c, j) { c.disabled = true; if (j === k) c.classList.add('picked'); });
          if (q.right >= 0) kids[q.right].classList.add('right');
          var good = q.right < 0 || k === q.right;
          if (good) Snd.good(); else Snd.bad();
          var msg = opt.r || (q.right < 0 ? 'Noted.' : (k === q.right ? 'Correct.' : 'Not quite.'));
          finishQ(msg);
        });
        opts.appendChild(b);
      });
      box.appendChild(opts);
    } else if (q.type === 'scale') {
      var wrap = el('div', 'scale');
      var out = el('output', '', '5'); out.setAttribute('for', 'rng');
      var rng = el('input'); rng.id = 'rng'; rng.type = 'range'; rng.min = '1'; rng.max = '10'; rng.value = '5';
      rng.setAttribute('aria-label', q.q);
      rng.addEventListener('input', function () { out.textContent = rng.value; Snd.flip(); });
      var ends = el('div', 'ends'); ends.appendChild(el('span', '', q.low)); ends.appendChild(el('span', '', q.high));
      var lock = el('button', 'btn btn-primary', 'Lock it in'); lock.type = 'button';
      lock.addEventListener('click', function () {
        var v = parseInt(rng.value, 10);
        G.answers[i] = v;
        rng.disabled = true; lock.hidden = true;
        var msg = v <= 3 ? 'Ouch. {from} is fine. Totally fine.' : v <= 6 ? 'Honest. {from} respects it.' : v <= 8 ? 'Okay, okay. {from} is smiling at their phone.' : '{from} just dropped their phone.';
        Snd.good(); finishQ(msg);
      });
      wrap.appendChild(out); wrap.appendChild(rng); wrap.appendChild(ends); wrap.appendChild(lock);
      box.appendChild(wrap);
    } else {
      var ta = el('textarea'); ta.id = 'qText'; ta.maxLength = 140; ta.placeholder = 'Type your answer';
      ta.setAttribute('aria-label', q.q); ta.style.minHeight = '90px';
      var row = el('div', 'actions');
      var send = el('button', 'btn btn-primary', 'Send answer'); send.type = 'button'; send.disabled = true;
      var skipB = el('button', 'btn btn-ghost', 'Skip this one'); skipB.type = 'button';
      ta.addEventListener('input', function () { send.disabled = !ta.value.trim(); });
      send.addEventListener('click', function () {
        G.answers[i] = str(ta.value, 140);
        ta.disabled = true; row.hidden = true; Snd.good();
        finishQ('Sent. {from} will read this, so it had better be good.');
      });
      skipB.addEventListener('click', function () {
        G.answers[i] = null; ta.disabled = true; row.hidden = true;
        finishQ('Mysterious. {from} respects it.');
      });
      row.appendChild(send); row.appendChild(skipB);
      box.appendChild(ta); box.appendChild(row);
    }
    box.appendChild(fb); box.appendChild(next);
  }

  /* ---------- level: memory match ---------- */
  var mLock = true, mOpen = [], mFound = 0, mCards = [];
  var HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.5-8 11-8 11z"/></svg>';
  function startMatch() {
    var P = G.cfg.pairs;
    G.moves = 0; mFound = 0; mOpen = []; mLock = true;
    $('mMoves').textContent = 'Moves: 0';
    $('mHint').textContent = 'Memorize them. The cards flip back in a moment.';
    var deck = [];
    P.forEach(function (w, i) { deck.push({ w: w, id: i }); deck.push({ w: w, id: i }); });
    shuffle(deck);
    var grid = $('mGrid'); grid.textContent = '';
    grid.style.setProperty('--cols', deck.length > 6 ? '4' : '3');
    mCards = deck.map(function (c) {
      var b = el('button', 'mcard up'); b.type = 'button';
      var back = el('span', 'mback'); back.innerHTML = HEART_SVG;
      var face = el('span', 'mface', c.w);
      b.appendChild(back); b.appendChild(face);
      b.setAttribute('aria-label', 'Card');
      var card = { b: b, id: c.id, w: c.w, done: false };
      b.addEventListener('click', function () { flip(card); });
      grid.appendChild(b);
      return card;
    });
    var me = G.idx;
    setTimeout(function () {
      if (G.idx !== me) return;
      mCards.forEach(function (c) { c.b.classList.remove('up'); });
      mLock = false;
      $('mHint').textContent = 'Find the matching pairs. ' + G.cfg.from + ' picked these on purpose.';
    }, 1600);
  }
  function flip(c) {
    if (mLock || c.done || mOpen.indexOf(c) >= 0) return;
    c.b.classList.add('up'); Snd.flip(); buzz(8);
    mOpen.push(c);
    if (mOpen.length < 2) return;
    G.moves++;
    $('mMoves').textContent = 'Moves: ' + G.moves;
    var a = mOpen[0], b = mOpen[1];
    if (a.id === b.id) {
      a.done = b.done = true; a.b.classList.add('done'); b.b.classList.add('done');
      mOpen = []; mFound++; Snd.good();
      $('mHint').textContent = a.w + '! A perfect match.';
      if (mFound === G.cfg.pairs.length) {
        mLock = true; Snd.win();
        var me = G.idx;
        setTimeout(function () { if (G.idx === me) nextLevel(); }, 1000);
      }
    } else {
      mLock = true;
      var me2 = G.idx;
      setTimeout(function () {
        if (G.idx !== me2) return;
        a.b.classList.remove('up'); b.b.classList.remove('up');
        mOpen = []; mLock = false;
      }, 800);
    }
  }

  /* ---------- level: timing ---------- */
  var SPEED = [0.9, 1.4, 2.0];
  var tRound = 0, tRun = false, tStart = 0, tRaf = 0, tPos = .5;
  function startTiming() { tRound = 0; G.timing = []; nextRound(); }
  function nextRound() {
    if (tRound >= 3) { nextLevel(); return; }
    $('rnd').textContent = 'Round ' + (tRound + 1) + ' / 3';
    $('tFb').textContent = '';
    $('stopBtn').disabled = false;
    tRun = true; tStart = performance.now();
    tick();
  }
  function tick() {
    if (!tRun) return;
    var s = (performance.now() - tStart) / 1000 * SPEED[tRound];
    var ph = s % 2;
    tPos = ph < 1 ? ph : 2 - ph;
    $('knob').style.left = (tPos * 100) + '%';
    tRaf = requestAnimationFrame(tick);
  }
  $('stopBtn').addEventListener('click', function () {
    if (!tRun) return;
    tRun = false; cancelAnimationFrame(tRaf);
    $('stopBtn').disabled = true;
    var acc = Math.round((1 - Math.min(1, Math.abs(tPos - .5) / .5)) * 100);
    G.timing.push(acc);
    var msg;
    if (acc >= 90) { msg = "Perfect. Chef's kiss."; Snd.win(); }
    else if (acc >= 65) { msg = 'So close. Very kilig.'; Snd.good(); }
    else if (acc >= 35) { msg = 'Meh. Like a seen-zoned text.'; Snd.bad(); }
    else { msg = "Too early, like {from}'s feelings. Or too late, like their replies."; Snd.bad(); }
    buzz(20);
    $('tFb').textContent = acc + '%. ' + fill(msg);
    var me = G.idx, myRound = tRound;
    setTimeout(function () { if (G.idx === me && tRound === myRound) { tRound++; nextRound(); } }, 1400);
  });

  /* ---------- level: scratch ---------- */
  var sCtx = null, sDone = false, sMoves = 0, sDown = false;
  function startScratch() {
    $('sTo').textContent = 'Dear ' + G.cfg.to + ',';
    var box = $('sMsg'); box.textContent = '';
    G.cfg.letter.split(/\n+/).filter(Boolean).forEach(function (l) { box.appendChild(el('p', '', l)); });
    $('sSign').textContent = '— ' + G.cfg.from;
    sDone = false; sMoves = 0; sDown = false;
    $('s4Next').hidden = true;
    var c = $('sCv');
    c.style.transition = 'none'; c.style.opacity = '1'; c.style.pointerEvents = 'auto';
    requestAnimationFrame(function () {
      var r = $('sWrap').getBoundingClientRect();
      c.width = Math.max(1, Math.round(r.width)); c.height = Math.max(1, Math.round(r.height));
      sCtx = c.getContext('2d', { willReadFrequently: true });
      sCtx.globalCompositeOperation = 'source-over';
      var g = sCtx.createLinearGradient(0, 0, c.width, c.height);
      g.addColorStop(0, '#c9d3e6'); g.addColorStop(.5, '#8fa0bf'); g.addColorStop(1, '#d7deec');
      sCtx.fillStyle = g; sCtx.fillRect(0, 0, c.width, c.height);
      sCtx.fillStyle = 'rgba(20,30,50,.55)';
      sCtx.font = '800 22px Bricolage Grotesque, system-ui, sans-serif';
      sCtx.textAlign = 'center'; sCtx.textBaseline = 'middle';
      sCtx.fillText('Scratch here', c.width / 2, Math.min(c.height / 2, 160));
    });
  }
  function scratchAt(e) {
    if (!sCtx || sDone) return;
    var c = $('sCv'), r = c.getBoundingClientRect();
    var x = (e.clientX - r.left) * (c.width / r.width), y = (e.clientY - r.top) * (c.height / r.height);
    sCtx.globalCompositeOperation = 'destination-out';
    sCtx.beginPath(); sCtx.arc(x, y, 26, 0, Math.PI * 2); sCtx.fill();
    sMoves++;
    if (sMoves % 3 === 0) Snd.flip();
    if (sMoves % 8 === 0) checkScratch();
  }
  function checkScratch() {
    if (sDone || !sCtx) return;
    var c = $('sCv');
    var d = sCtx.getImageData(0, 0, c.width, c.height).data;
    var n = 0, tot = 0;
    for (var i = 3; i < d.length; i += 4 * 37) { tot++; if (d[i] < 40) n++; }
    if (tot && n / tot > 0.55) revealDone();
  }
  function revealDone() {
    if (sDone) return;
    sDone = true;
    var c = $('sCv');
    c.style.transition = 'opacity .5s'; c.style.opacity = '0'; c.style.pointerEvents = 'none';
    $('s4Next').hidden = false; Snd.good();
  }
  $('sCv').addEventListener('pointerdown', function (e) { sDown = true; try { e.target.setPointerCapture(e.pointerId); } catch (err) {} scratchAt(e); });
  $('sCv').addEventListener('pointermove', function (e) { if (sDown) scratchAt(e); });
  ['pointerup', 'pointercancel'].forEach(function (n) { $('sCv').addEventListener(n, function () { sDown = false; checkScratch(); }); });
  $('revealAll').addEventListener('click', revealDone);
  $('s4Next').addEventListener('click', nextLevel);

  /* ---------- level: the question ---------- */
  var MAXD = 4, tries = 0;
  function noLabels() { return ['No', 'Are you sure?', 'Think of the lanterns', '{from} already booked the table', 'Okay… maybe not'].map(fill); }
  function startAsk() {
    $('ask2').textContent = G.cfg.ask;
    $('askBlock').hidden = false; $('r5').hidden = true;
    tries = 0;
    $('no').textContent = noLabels()[0];
    $('yes').style.setProperty('--ys', '1');
    requestAnimationFrame(function () { placeNo(true); });
  }
  function placeNo(initial) {
    var box = $('choices'), no = $('no'), yes = $('yes');
    var cw = box.clientWidth, ch = box.clientHeight, bw = no.offsetWidth, bh = no.offsetHeight;
    var left, top;
    if (initial) { left = Math.max(0, cw - bw); top = (ch - bh) / 2; }
    else {
      var yr = yes.getBoundingClientRect(), br = box.getBoundingClientRect();
      for (var i = 0; i < 12; i++) {
        left = Math.random() * Math.max(0, cw - bw);
        top = Math.random() * Math.max(0, ch - bh);
        var nl = br.left + left, nt = br.top + top;
        var overlap = !(nl + bw < yr.left - 8 || nl > yr.right + 8 || nt + bh < yr.top - 8 || nt > yr.bottom + 8);
        if (!overlap) break;
      }
    }
    no.style.left = left + 'px'; no.style.top = top + 'px';
  }
  var swallowClick = false;
  function dodge(e) {
    if (tries >= MAXD) return;
    if (e && e.cancelable) e.preventDefault();
    if (e && e.type === 'pointerdown') {
      /* the click that follows this same press must not count as an answer */
      swallowClick = true;
      setTimeout(function () { swallowClick = false; }, 500);
    }
    tries++;
    Snd.flip(); buzz(15);
    $('no').textContent = noLabels()[tries];
    $('yes').style.setProperty('--ys', String(Math.min(1.35, 1 + tries * 0.08)));
    placeNo(tries >= MAXD);
  }
  $('no').addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') dodge(e); });
  $('no').addEventListener('pointerdown', dodge);
  $('no').addEventListener('click', function (e) {
    if (swallowClick) { swallowClick = false; return; }
    if (tries < MAXD) { if (e.detail === 0) dodge(e); return; }
    G.ans = 'no'; G.nos = tries;
    $('askBlock').hidden = true;
    $('r5Title').textContent = "That's okay.";
    $('r5Text').textContent = G.cfg.no || 'Thank you for playing, and for being honest.';
    $('r5').hidden = false;
  });
  $('yes').addEventListener('click', function () {
    G.ans = 'yes'; G.nos = tries;
    $('kfill').style.width = '100%';
    $('askBlock').hidden = true;
    $('r5Title').textContent = 'Yes!';
    $('r5Text').textContent = G.cfg.yes || ('Plot twist: you just made ' + G.cfg.from + "'s whole year.");
    $('r5').hidden = false;
    Snd.win(); buzz([30, 40, 30, 40, 80]); confetti();
  });
  $('toDone').addEventListener('click', function () { renderDone(); show('done'); });

  /* ---------- send the answer back ---------- */
  function quizStats() {
    var qc = 0, qt = 0;
    G.cfg.questions.forEach(function (q, i) {
      if (q.type === 'choice' && q.right >= 0) { qt++; if (G.answers[i] === q.right) qc++; }
    });
    return { qc: qc, qt: qt };
  }
  function avgTiming() { return G.timing.length ? Math.round(G.timing.reduce(function (a, b) { return a + b; }, 0) / G.timing.length) : 0; }
  function renderDone() {
    var box = $('doneStats'); box.textContent = '';
    var qs = quizStats();
    box.appendChild(tile('Hearts caught', G.caught + ' / ' + GOAL));
    box.appendChild(tile('Friendzone clouds hit', String(G.clouds)));
    if (qs.qt) box.appendChild(tile('Quiz score', qs.qc + ' / ' + qs.qt));
    box.appendChild(tile('Timing', avgTiming() + '%'));
    $('note').value = ''; $('note').disabled = false;
    $('mkReply').hidden = false; $('replyOut').hidden = true;
  }
  var replyUrl = '';
  $('mkReply').addEventListener('click', async function () {
    var qs = quizStats();
    var payload = {
      to: G.cfg.to, fr: G.cfg.from, a: G.ans === 'yes' ? 1 : 0, n: G.nos, h: G.caught, k: G.clouds,
      t: avgTiming(), s: Math.round((Date.now() - G.t0) / 1000), m: G.moves,
      p: G.cfg.pairs.length >= 2 ? G.cfg.pairs.length : 0, qc: qs.qc, qt: qs.qt,
      x: G.cfg.questions.map(function (q, i) { return (G.answers[i] === undefined) ? null : G.answers[i]; }),
      note: str($('note').value, 200)
    };
    if (SRC !== 'file') payload.q = G.cfg.questions.map(function (q) { return q.q.slice(0, 60); });
    var token = await KQ.pack('kr', payload);
    replyUrl = location.href.split('#')[0] + '#' + token;
    $('replyLead').textContent = 'Send this to ' + G.cfg.from + '. When they tap it, they see your answer.';
    $('replyTxt').value = replyUrl;
    $('note').disabled = true;
    $('mkReply').hidden = true;
    $('replyOut').hidden = false;
    $('shareReply').hidden = !navigator.share;
  });
  function copy(text, btn, box) {
    var done = function () { var o = btn.textContent; btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = o; }, 1500); };
    var sel = function () { box.focus(); box.select(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, sel);
    else sel();
  }
  $('copyReply').addEventListener('click', function () { copy(replyUrl, $('copyReply'), $('replyTxt')); });
  $('shareReply').addEventListener('click', function () {
    if (!navigator.share) return;
    navigator.share({ title: 'My answer', text: G.cfg.to + ' answered your Kilig Quest', url: replyUrl }).catch(function () {});
  });

  /* ---------- report (sender opens the reply link) ---------- */
  function openReport(r) {
    renderReport(r);
    show('report');
    if (r.a === 1) { Snd.wake(); confetti(); }
  }
  function renderReport(r) {
    var yes = r.a === 1;
    var to = r.to || (CFG && CFG.to) || 'They', fr = r.fr || (CFG && CFG.from) || 'you';
    $('rVerdict').textContent = yes ? to + ' said YES.' : to + ' gave a gentle no.';
    $('rVerdict').style.color = yes ? 'var(--lantern)' : 'var(--ink)';
    $('rSub').textContent = yes
      ? to + ' finished the Kilig Quest in ' + fmt(r.s) + '.'
      : fr + ', that took courage. Be kind to yourself, and to them.';
    var quizPart = r.qt ? r.qc / r.qt * 20 : 20;
    var matchPart = (r.p && r.m) ? clamp(Math.round(10 * r.p / Math.max(r.m, r.p)), 0, 10) : 10;
    var score = Math.round(r.h / GOAL * 25 + quizPart + r.t / 100 * 20 + matchPart + (yes ? 25 : 5));
    var box = $('rStats'); box.textContent = '';
    box.appendChild(tile('Kilig level', score + '%', 'wide'));
    box.appendChild(tile('Hearts caught', r.h + ' / ' + GOAL));
    box.appendChild(tile('Friendzone clouds hit', String(r.k)));
    if (r.qt) box.appendChild(tile('Quiz score about ' + fr, r.qc + ' / ' + r.qt));
    if (r.p && r.m) box.appendChild(tile('Memory moves', String(r.m)));
    box.appendChild(tile('Timing', r.t + '%'));
    box.appendChild(tile('Tried to say No', r.n + (r.n === 1 ? ' time' : ' times')));
    box.appendChild(tile('Finish time', fmt(r.s)));
    if (r.note) { $('rNote').hidden = false; $('rNoteTxt').textContent = r.note; } else $('rNote').hidden = true;

    var ans = $('rAns'); ans.textContent = '';
    var any = false;
    r.x.forEach(function (v, i) {
      var q = (CFG && SRC === 'file' && CFG.questions[i]) || null;
      var qText = (r.q && r.q[i]) || (q && q.q) || ('Question ' + (i + 1));
      var d = el('div', 'ans');
      d.appendChild(el('span', '', qText));
      var b = el('b');
      var shown;
      if (v === null) shown = 'Skipped';
      else if (typeof v === 'number') {
        if (q && q.type === 'choice') {
          shown = (q.options[v] && q.options[v].t) || ('Option ' + (v + 1));
        } else if (q && q.type === 'scale') shown = v + ' / 10';
        else shown = String(v);
      } else shown = v;
      b.textContent = shown;
      if (q && q.type === 'choice' && q.right >= 0 && typeof v === 'number') {
        var tag = el('em', v === q.right ? 'good' : 'bad', v === q.right ? 'right' : 'not quite');
        b.appendChild(tag);
      }
      d.appendChild(b);
      ans.appendChild(d); any = true;
    });
    $('rAnsHead').hidden = !any;

    var J = [];
    if (yes && r.n === 0) J.push('Went straight for Yes. No hesitation at all.');
    if (yes && r.n > 0) J.push('Tried to say No ' + r.n + (r.n === 1 ? ' time' : ' times') + '. The button kept running away. Fate.');
    if (r.k === 0) J.push('Dodged every friendzone cloud. Flawless.');
    if (r.k >= 3) J.push('Walked into the friendzone ' + r.k + ' times. Strong gravitational pull.');
    if (r.qt && r.qc === r.qt) J.push('Aced the quiz about ' + fr + '. Suspiciously well informed.');
    if (r.qt && r.qc === 0) J.push('Missed every scored question about ' + fr + '. Love is blind, apparently.');
    if (r.p && r.m && r.m <= r.p + 1) J.push('Memory like a diary. Remembers everything.');
    if (r.t >= 80) J.push('Perfect timing, in games and in life.');
    if (r.t < 40) J.push('Timing score: low. Expect slow replies.');
    var ul = $('rJokes'); ul.textContent = '';
    J.slice(0, 4).forEach(function (j) { ul.appendChild(el('li', '', j)); });
  }

  /* ---------- confetti ---------- */
  function confetti() {
    var c = $('fx'), x = c.getContext('2d');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = window.innerWidth, h = window.innerHeight;
    c.width = w * dpr; c.height = h * dpr;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.hidden = false;
    var cols = ['#ffb347', '#ff6f91', '#ffe29a', '#f5eee3'];
    var n = reduce ? 30 : 90, ps = [];
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - .5) * 1.9, sp = 300 + Math.random() * 520;
      ps.push({ x: w / 2, y: h * 0.8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, s: 6 + Math.random() * 9, r: Math.random() * 6, vr: (Math.random() - .5) * 6, c: cols[i % cols.length] });
    }
    var prev = performance.now(), el2 = 0;
    function f(now) {
      var dt = Math.min(.05, (now - prev) / 1000);
      prev = now; el2 += dt;
      x.clearRect(0, 0, w, h);
      ps.forEach(function (p) {
        p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c;
        heartPath(x, p.s); x.fill(); x.restore();
      });
      if (el2 < 3.4) requestAnimationFrame(f);
      else { x.clearRect(0, 0, w, h); c.hidden = true; }
    }
    requestAnimationFrame(f);
  }

  boot();
})();
