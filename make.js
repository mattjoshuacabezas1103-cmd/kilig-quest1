(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var KQ = window.KQ;
  var S = { questions: [] };
  var TYPES = [['choice', 'Multiple choice'], ['scale', 'Slider (1 to 10)'], ['text', 'Type an answer']];

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var uid = 0;
  function field(label, value, max, onInput, ph) {
    var id = 'f' + (++uid);
    var wrap = el('label'); wrap.setAttribute('for', id);
    wrap.appendChild(document.createTextNode(label));
    var i = el('input'); i.id = id; i.maxLength = max; i.value = value || ''; i.autocomplete = 'off';
    if (ph) i.placeholder = ph;
    i.addEventListener('input', function () { onInput(i.value); });
    wrap.appendChild(i);
    return wrap;
  }

  function blankQ(type) {
    if (type === 'scale') return { type: 'scale', q: '', low: 'Not at all', high: 'So much' };
    if (type === 'text') return { type: 'text', q: '' };
    return { type: 'choice', q: '', right: -1, options: [{ t: '', r: '' }, { t: '', r: '' }, { t: '', r: '' }, { t: '', r: '' }] };
  }

  function renderQs() {
    var list = $('qList'); list.textContent = '';
    S.questions.forEach(function (q, i) { list.appendChild(card(q, i)); });
    $('addQ').hidden = S.questions.length >= KQ.MAXQ;
  }

  function card(q, i) {
    var d = el('div', 'qcard');
    var head = el('div', 'qhead');
    head.appendChild(el('strong', '', 'Question ' + (i + 1)));
    var tools = el('div', 'qtools');
    function tb(txt, label, fn, disabled) {
      var b = el('button', 'btn btn-ghost btn-small', txt); b.type = 'button'; b.setAttribute('aria-label', label);
      b.disabled = !!disabled; b.addEventListener('click', fn); tools.appendChild(b);
    }
    tb('Up', 'Move question up', function () { move(i, -1); }, i === 0);
    tb('Down', 'Move question down', function () { move(i, 1); }, i === S.questions.length - 1);
    tb('Remove', 'Remove question', function () { S.questions.splice(i, 1); renderQs(); });
    head.appendChild(tools);
    d.appendChild(head);

    var tid = 'f' + (++uid);
    var tl = el('label'); tl.setAttribute('for', tid); tl.appendChild(document.createTextNode('Type'));
    var sel = el('select'); sel.id = tid;
    TYPES.forEach(function (t) { var o = el('option', '', t[1]); o.value = t[0]; sel.appendChild(o); });
    sel.value = q.type;
    sel.addEventListener('change', function () {
      var nq = blankQ(sel.value); nq.q = q.q; S.questions[i] = nq; renderQs();
    });
    tl.appendChild(sel); d.appendChild(tl);

    d.appendChild(field('Question', q.q, 140, function (v) { q.q = v; }, 'Type your question'));

    if (q.type === 'choice') {
      d.appendChild(el('p', 'fine', 'Fill at least two options. The reaction line shows when they pick it (optional).'));
      q.options.forEach(function (o, k) {
        var r = el('div', 'orow');
        r.appendChild(field('Option ' + (k + 1), o.t, 90, function (v) { o.t = v; }));
        r.appendChild(field('Reaction', o.r, 140, function (v) { o.r = v; }, 'Funny line when they pick this'));
        d.appendChild(r);
      });
      var rid = 'f' + (++uid);
      var rl = el('label'); rl.setAttribute('for', rid); rl.appendChild(document.createTextNode('Right answer'));
      var rs = el('select'); rs.id = rid;
      var o0 = el('option', '', 'Any answer works (joke question)'); o0.value = '-1'; rs.appendChild(o0);
      for (var k = 0; k < 4; k++) { var o = el('option', '', 'Option ' + (k + 1)); o.value = String(k); rs.appendChild(o); }
      rs.value = String(q.right);
      rs.addEventListener('change', function () { q.right = parseInt(rs.value, 10); });
      rl.appendChild(rs); d.appendChild(rl);
    } else if (q.type === 'scale') {
      var row = el('div', 'row');
      row.appendChild(field('Left end of the slider', q.low, 24, function (v) { q.low = v; }));
      row.appendChild(field('Right end of the slider', q.high, 24, function (v) { q.high = v; }));
      d.appendChild(row);
    } else {
      d.appendChild(el('p', 'fine', 'They type a short answer (up to 140 characters). You read it in your report.'));
    }
    return d;
  }
  function move(i, dir) {
    var j = i + dir;
    if (j < 0 || j >= S.questions.length) return;
    var t = S.questions[i]; S.questions[i] = S.questions[j]; S.questions[j] = t;
    renderQs();
  }
  $('addQ').addEventListener('click', function () {
    if (S.questions.length >= KQ.MAXQ) return;
    S.questions.push(blankQ('choice')); renderQs();
  });

  /* ---------- form <-> state ---------- */
  function toForm(c) {
    $('mTo').value = c.to; $('mFrom').value = c.from; $('mLetter').value = c.letter;
    $('mAsk').value = c.ask; $('mYes').value = c.yes || ''; $('mNo').value = c.no || '';
    for (var i = 0; i < 4; i++) $('mP' + i).value = c.pairs[i] || '';
    S.questions = c.questions.map(function (q) {
      if (q.type === 'choice') {
        var opts = q.options.map(function (o) { return { t: o.t, r: o.r }; });
        while (opts.length < 4) opts.push({ t: '', r: '' });
        return { type: 'choice', q: q.q, right: q.right, options: opts };
      }
      if (q.type === 'scale') return { type: 'scale', q: q.q, low: q.low, high: q.high };
      return { type: 'text', q: q.q };
    });
    renderQs();
  }
  function fromForm() {
    var qs = S.questions.map(function (q) {
      if (q.type !== 'choice') return q;
      var opts = [], right = -1;
      q.options.forEach(function (o, k) {
        if (KQ.str(o.t, 90)) { if (k === q.right) right = opts.length; opts.push({ t: o.t, r: o.r }); }
      });
      return { type: 'choice', q: q.q, options: opts, right: right };
    });
    var pairs = [0, 1, 2, 3].map(function (i) { return $('mP' + i).value; });
    return {
      to: $('mTo').value, from: $('mFrom').value, letter: $('mLetter').value, ask: $('mAsk').value,
      yes: $('mYes').value, no: $('mNo').value, pairs: pairs, questions: qs
    };
  }
  function problem(raw, c) {
    if (!KQ.str(raw.to, 30)) return 'Add their name.';
    if (!KQ.str(raw.from, 30)) return 'Add your name.';
    if (!KQ.str(raw.letter, 700)) return 'Write your love letter.';
    if (!KQ.str(raw.ask, 80)) return 'Add the big question.';
    var filled = raw.pairs.filter(function (p) { return KQ.str(p, 16); }).length;
    if (filled === 1) return 'Memory match needs two to four words. Add another, or clear that one.';
    for (var i = 0; i < raw.questions.length; i++) {
      var q = raw.questions[i];
      if (!KQ.str(q.q, 140)) return 'Question ' + (i + 1) + ' is empty. Fill it in or remove it.';
      if (q.type === 'choice') {
        var filled2 = q.options.filter(function (o) { return KQ.str(o.t, 90); }).length;
        if (filled2 < 2) return 'Question ' + (i + 1) + ' needs at least two options filled in.';
      }
    }
    return '';
  }

  /* ---------- output ---------- */
  var linkText = '';
  $('makeForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var raw = fromForm();
    var c = KQ.clean(raw);
    var p = problem(raw, c || KQ.clean(Object.assign({}, raw, { letter: 'x', to: 'x', from: 'x', ask: 'x' })) || { questions: [] });
    if (!c || p) { $('makeErr').textContent = p || 'Please fill in every required box.'; return; }
    var token = await KQ.pack('kc', c);
    if (token.length > 6000) { $('makeErr').textContent = 'That is too long to fit in a link. Shorten the letter or a few questions.'; return; }
    $('makeErr').textContent = '';
    var base = location.href.split('#')[0].replace(/[^\/]*$/, '');
    linkText = base + '#' + token;
    $('linkBox').value = linkText;
    $('openLink').href = linkText;
    $('jsonBox').value = JSON.stringify(c, null, 2);
    $('shortUrl').textContent = base;
    $('shareLink').hidden = !navigator.share;
    $('editor').hidden = true; $('out').hidden = false;
    window.scrollTo(0, 0);
  });
  $('backEdit').addEventListener('click', function () { $('out').hidden = true; $('editor').hidden = false; });

  function copy(text, btn, box) {
    var done = function () { var o = btn.textContent; btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = o; }, 1500); };
    var sel = function () { box.focus(); box.select(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, sel);
    else sel();
  }
  $('copyLink').addEventListener('click', function () { copy(linkText, $('copyLink'), $('linkBox')); });
  $('copyJson').addEventListener('click', function () { copy($('jsonBox').value, $('copyJson'), $('jsonBox')); });
  $('shareLink').addEventListener('click', function () {
    if (!navigator.share) return;
    navigator.share({ title: 'Kilig Quest', text: 'I made you a tiny game. Tap to play:', url: linkText }).catch(function () {});
  });

  /* ---------- start: prefill with what is in confession.json ---------- */
  async function init() {
    var c = null;
    try {
      var r = await fetch('confession.json?v=' + Date.now(), { cache: 'no-store' });
      if (r.ok) c = KQ.clean(await r.json());
    } catch (e) {}
    toForm(c || KQ.clean(KQ.SAMPLE));
  }
  init();
})();
