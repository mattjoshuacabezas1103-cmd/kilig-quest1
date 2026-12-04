/* Shared helpers: link packing, config cleaning, sample content. */
(function (g) {
  'use strict';
  var KQ = {};
  var MAXQ = 8;
  var str = function (v, n) { return typeof v === 'string' ? v.trim().slice(0, n) : ''; };
  var clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); };
  KQ.MAXQ = MAXQ;
  KQ.str = str;
  KQ.clamp = clamp;

  /* ---------- link packing: JSON -> deflate -> base64url ---------- */
  function b64e(u8) {
    var s = '';
    for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64d(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  async function pipe(u8, stream) {
    var w = stream.writable.getWriter();
    w.write(u8).catch(function () {});
    w.close().catch(function () {});
    return new Uint8Array(await new Response(stream.readable).arrayBuffer());
  }
  KQ.pack = async function (prefix, obj) {
    var raw = new TextEncoder().encode(JSON.stringify(obj));
    var flag = 'r', data = raw;
    if (typeof CompressionStream === 'function') {
      try { data = await pipe(raw, new CompressionStream('deflate-raw')); flag = 'z'; }
      catch (e) { data = raw; flag = 'r'; }
    }
    return prefix + '-' + flag + b64e(data);
  };
  KQ.unpack = async function (text, prefix) {
    try {
      var re = new RegExp('(?:^|[^A-Za-z0-9_-])(' + prefix + '-[rz][A-Za-z0-9_-]+)');
      var m = re.exec(String(text));
      if (!m) return null;
      var tok = m[1];
      var flag = tok.charAt(prefix.length + 1);
      var data = b64d(tok.slice(prefix.length + 2));
      if (flag === 'z') {
        if (typeof DecompressionStream !== 'function') return null;
        data = await pipe(data, new DecompressionStream('deflate-raw'));
      }
      var o = JSON.parse(new TextDecoder().decode(data));
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  };

  /* ---------- config cleaning ---------- */
  KQ.clean = function (o) {
    if (!o || typeof o !== 'object') return null;
    var qs = [];
    var src = Array.isArray(o.questions) ? o.questions.slice(0, MAXQ) : [];
    src.forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      var q = str(x.q, 140);
      if (!q) return;
      var type = (x.type === 'text' || x.type === 'scale') ? x.type : 'choice';
      if (type === 'choice') {
        var opts = (Array.isArray(x.options) ? x.options : []).slice(0, 4)
          .map(function (p) { return { t: str(p && p.t, 90), r: str(p && p.r, 140) }; })
          .filter(function (p) { return p.t; });
        if (opts.length < 2) return;
        var right = (Number.isInteger(x.right) && x.right >= 0 && x.right < opts.length) ? x.right : -1;
        qs.push({ type: type, q: q, options: opts, right: right });
      } else if (type === 'scale') {
        qs.push({ type: type, q: q, low: str(x.low, 24) || 'Not at all', high: str(x.high, 24) || 'So much' });
      } else {
        qs.push({ type: type, q: q });
      }
    });
    var pairs = (Array.isArray(o.pairs) ? o.pairs : []).map(function (p) { return str(p, 16); })
      .filter(Boolean).slice(0, 4);
    var c = {
      to: str(o.to, 30), from: str(o.from, 30), letter: str(o.letter, 700), ask: str(o.ask, 80),
      yes: str(o.yes, 160), no: str(o.no, 160),
      pairs: pairs.length >= 2 ? pairs : [], questions: qs
    };
    return (c.to && c.from && c.letter && c.ask) ? c : null;
  };

  KQ.cleanReply = function (o) {
    if (!o || typeof o !== 'object') return null;
    var x = Array.isArray(o.x) ? o.x.slice(0, MAXQ).map(function (v) {
      if (typeof v === 'number') return clamp(Math.round(v), 0, 10);
      if (typeof v === 'string') return str(v, 140);
      return null;
    }) : [];
    var q = Array.isArray(o.q) ? o.q.slice(0, MAXQ).map(function (v) { return str(v, 60); }) : null;
    var r = {
      to: str(o.to, 30), fr: str(o.fr, 30), a: o.a === 1 ? 1 : 0,
      n: clamp(parseInt(o.n, 10) || 0, 0, 99), h: clamp(parseInt(o.h, 10) || 0, 0, 8),
      k: clamp(parseInt(o.k, 10) || 0, 0, 99), t: clamp(parseInt(o.t, 10) || 0, 0, 100),
      s: clamp(parseInt(o.s, 10) || 0, 0, 86400), m: clamp(parseInt(o.m, 10) || 0, 0, 99),
      p: clamp(parseInt(o.p, 10) || 0, 0, 4),
      qc: clamp(parseInt(o.qc, 10) || 0, 0, MAXQ), qt: clamp(parseInt(o.qt, 10) || 0, 0, MAXQ),
      x: x, q: q, note: str(o.note, 200)
    };
    return r;
  };

  /* ---------- sample content (also the fallback when confession.json cannot load) ---------- */
  KQ.SAMPLE = {
    to: 'Alex', from: 'Sam',
    letter: "I've liked you for a while now, and I kept waiting for the right moment to say it.\nYou make boring days feel like inside jokes.\nI'd love to take you out properly, just the two of us, with food that is not from a vending machine.",
    ask: 'Will you go out with me?',
    yes: 'Plot twist: you just made my whole year.',
    no: 'Thank you for playing, and for being honest. I will be fine. I have snacks.',
    pairs: ['Pizza', 'Movies', 'Beach'],
    questions: [
      { type: 'choice', q: 'What am I doing right now?', right: -1, options: [
        { t: 'Staring at the screen, pretending to be calm.', r: 'Correct. The calm part is not working.' },
        { t: 'Refreshing the chat every four seconds.', r: 'Correct. My thumb needs a vacation.' },
        { t: 'Rehearsing in the bathroom mirror.', r: 'Correct. It was a long rehearsal.' }] },
      { type: 'choice', q: 'One of these is 100% true about me. Which one?', right: 0, options: [
        { t: 'I rehearsed this confession in the mirror for three days.', r: 'Correct. You did your research.' },
        { t: 'I own a pet dragon.', r: 'Wrong. No dragon. The mirror was real.' },
        { t: "I'm a retired secret agent.", r: 'Wrong. Not even close.' }] },
      { type: 'scale', q: 'Be honest: how much do you like me right now?', low: 'Not at all', high: 'A lot' },
      { type: 'text', q: "What's your dream first date?" }
    ]
  };

  g.KQ = KQ;
})(window);
