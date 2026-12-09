/* VocaLab UI - the "Lab" tab: Today, Words, Review, Pronounce, Listen, Speak check, Progress.
   Built with DOM calls (textContent), never innerHTML with user text, so saved words cannot inject markup. */
(function (g) {
  'use strict';
  var L = g.VocaLab = g.VocaLab || {}, doc = g.document;
  if (!doc) return;
  var P = L.phoneme, store = null, root = null, view = 'today', cur = {};

  function h(tag, attrs) {
    var e = doc.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === 'class') e.className = v; else if (k.indexOf('on') === 0) e[k] = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v);
    });
    kids.forEach(function add(c) { if (c == null || c === false) return; if (Array.isArray(c)) return c.forEach(add); e.appendChild(c.nodeType ? c : doc.createTextNode(String(c))); });
    return e;
  }
  var $ = function (s, r) { return (r || root).querySelector(s); };
  var live = function (msg, bad) { var l = $('#labLive'); if (l) { l.textContent = msg || ''; l.className = 'lab-live' + (bad ? ' bad' : ''); } };
  var variant = function () { return store.state().prefs.variant || 'us'; };

  /* ---------- audio helpers ---------- */
  function speak(text, o) {
    o = o || {}; var s = g.speechSynthesis; if (!s) { live('This browser has no speech synthesis, so reference audio is unavailable.', true); return; }
    try {
      s.cancel(); var u = new g.SpeechSynthesisUtterance(text), lang = variant() === 'uk' ? 'en-GB' : 'en-US';
      u.lang = lang; u.rate = o.rate || 1; var vs = s.getVoices ? s.getVoices() : [], v = vs.filter(function (x) { return x.lang && x.lang.replace('_', '-').toLowerCase() === lang.toLowerCase(); })[0];
      if (v) u.voice = v; else if (vs.length) live('No ' + lang + ' voice installed; using the default voice.');
      if (o.onend) u.onend = o.onend; s.speak(u);
    } catch (e) { live('Could not play speech: ' + e.message, true); }
  }
  function wavUrl(f32) {
    var n = f32.length, b = new ArrayBuffer(44 + n * 2), d = new DataView(b), w = function (o, s) { for (var i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 16000, true); d.setUint32(28, 32000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) { var x = Math.max(-1, Math.min(1, f32[i])); d.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    return g.URL.createObjectURL(new g.Blob([b], { type: 'audio/wav' }));
  }
  var MIC = { denied: 'Microphone permission was denied. Allow it in the browser address bar and try again.', nomic: 'No microphone was found.', insecure: 'Browsers only allow the microphone on https:// pages (or localhost).', unsupported: 'This browser cannot record audio.' };
  function micMsg(e) { var m = e && e.message || String(e); return MIC[m] || ('Recording failed: ' + m); }
  /** record up to maxSec seconds; resolves {audio:Float32Array@16k, dur, voiced}. Stop early with handle.stop(). */
  function startRecording(maxSec, onReady) {
    if (!g.VocaWhisper || !g.VocaWhisper.record) throw new Error('unsupported');
    var r = g.VocaWhisper.record({ vad: false, maxMs: maxSec * 1000, onReady: onReady }); return r;
  }
  function recordButton(label, maxSec, onDone) {
    var btn = h('button', { class: 'lab-btn rec', type: 'button', 'aria-pressed': 'false' }, '● ' + label), handle = null;
    btn.onclick = function () {
      if (handle) { handle.stop(); return; }
      try { handle = startRecording(maxSec, function () { btn.textContent = '■ Stop'; btn.setAttribute('aria-pressed', 'true'); live('Recording… press Stop when finished.'); }); } catch (e) { live(micMsg(e), true); return; }
      var hd = handle; hd.promise.then(function (rec) { handle = null; btn.textContent = '● ' + label; btn.setAttribute('aria-pressed', 'false'); if (!rec.audio || rec.audio.length < 8000) { live('That recording was too short. Try again.', true); return; } live(''); onDone(rec); },
        function (e) { handle = null; btn.textContent = '● ' + label; btn.setAttribute('aria-pressed', 'false'); live(micMsg(e), true); });
    };
    return btn;
  }
  function contour(res) {                       /* pitch + loudness drawn as SVG */
    var W = 320, H = 70, f0 = res.f0, hz = f0.filter(Boolean), svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'lab-contour'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', res.pitch ? 'Your pitch contour; median ' + res.pitch.medianHz + ' hertz, ends ' + res.pitch.finalMovement : 'Loudness contour; no clear pitch found');
    var mk = function (pts, cls) { var p = doc.createElementNS(svg.namespaceURI, 'polyline'); p.setAttribute('points', pts.join(' ')); p.setAttribute('class', cls); p.setAttribute('fill', 'none'); svg.appendChild(p); };
    var n = f0.length || 1, mx = Math.max.apply(null, res.rms.concat([0.01]));
    mk(res.rms.map(function (v, i) { return (i / n * W).toFixed(1) + ',' + (H - v / mx * H * 0.5).toFixed(1); }), 'c-energy');
    if (hz.length) { var lo = Math.min.apply(null, hz), hi = Math.max.apply(null, hz), sp = Math.max(30, hi - lo); var seg = [];
      f0.forEach(function (v, i) { if (v) seg.push((i / n * W).toFixed(1) + ',' + (H - 8 - (v - lo) / sp * (H - 16)).toFixed(1)); else if (seg.length) { mk(seg, 'c-pitch'); seg = []; } }); if (seg.length) mk(seg, 'c-pitch'); }
    return svg;
  }

  /** animated score ring (SVG): pct 0-100, label under it */
  function ring(pct, label) {
    var R = 36, C = 2 * Math.PI * R, ns = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(ns, 'svg'), mk = function (cls) { var c = doc.createElementNS(ns, 'circle'); c.setAttribute('cx', 44); c.setAttribute('cy', 44); c.setAttribute('r', R); c.setAttribute('class', cls); svg.appendChild(c); return c; };
    svg.setAttribute('viewBox', '0 0 88 88'); svg.setAttribute('class', 'lab-ring'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label + ' ' + pct + ' percent');
    mk('r-bg'); var fg = mk('r-fg'); fg.style.strokeDasharray = C; fg.style.strokeDashoffset = C; fg.setAttribute('transform', 'rotate(-90 44 44)'); fg.classList.add(pct >= 80 ? 'good' : pct >= 50 ? 'mid' : 'low');
    var t = doc.createElementNS(ns, 'text'); t.setAttribute('x', 44); t.setAttribute('y', 50); t.setAttribute('text-anchor', 'middle'); t.setAttribute('class', 'r-t'); t.textContent = pct + '%'; svg.appendChild(t);
    g.requestAnimationFrame(function () { g.requestAnimationFrame(function () { fg.style.strokeDashoffset = C * (1 - Math.max(0, Math.min(100, pct)) / 100); }); });
    return h('div', { class: 'lab-ringbox' }, svg, h('small', null, label));
  }
  var bar = function (v, max, label) { var p = max ? Math.min(100, Math.round(100 * v / max)) : 100; return h('div', { class: 'lab-bar', role: 'img', 'aria-label': label + ' ' + v + ' of ' + max }, h('i', { style: 'width:' + p + '%' })); };

  /* ---------- shell ---------- */
  var VIEWS = [['today', 'Today'], ['words', 'Words'], ['review', 'Review'], ['pron', 'Pronounce'], ['listen', 'Listen'], ['grammar', 'Grammar'], ['speak', 'Speak check'], ['text', 'My text'], ['progress', 'Progress']];
  var ICON = { today: '☀️', words: '📚', review: '🔁', pron: '🗣️', listen: '👂', grammar: '✍️', speak: '🎤', text: '📄', progress: '📈' };
  function shell() {
    root.textContent = '';
    var nav = h('div', { class: 'lab-nav', role: 'tablist', 'aria-label': 'Practice Lab sections' });
    VIEWS.forEach(function (v) { nav.appendChild(h('button', { type: 'button', role: 'tab', 'data-v': v[0], 'aria-selected': String(v[0] === view), class: v[0] === view ? 'on' : '', onclick: function () { go(v[0]); } }, h('span', { class: 'ico', 'aria-hidden': 'true' }, ICON[v[0]]), h('span', { class: 'lbl' }, v[1]))); });
    root.appendChild(h('div', { class: 'lab-head' }, h('h2', null, 'Practice Lab'), h('small', null, 'Everything here is stored on this device.')));
    root.appendChild(nav); root.appendChild(h('div', { id: 'labLive', class: 'lab-live', role: 'status', 'aria-live': 'polite' })); root.appendChild(h('div', { id: 'labBody', class: 'lab-body', role: 'tabpanel' }));
    render();
  }
  function go(v, keep) { view = v; if (!keep) cur = {}; try { g.speechSynthesis && g.speechSynthesis.cancel(); } catch (e) { /* ignore */ } shell(); }
  function render() { var b = $('#labBody'); b.textContent = ''; b.classList.remove('enter'); void b.offsetWidth; b.classList.add('enter'); var on = $('.lab-nav .on'); if (on && on.scrollIntoView) { try { on.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { /* ignore */ } } ({ today: vToday, words: vWords, review: vReview, pron: vPron, listen: vListen, grammar: vGrammar, speak: vSpeak, text: vText, progress: vProgress })[view](b); }
  var card = function (title) { var c = h('section', { class: 'lab-card' }); if (title) c.appendChild(h('h3', null, title)); for (var i = 1; i < arguments.length; i++) if (arguments[i]) c.appendChild(arguments[i]); return c; };
  var btn = function (t, f, cls) { return h('button', { type: 'button', class: 'lab-btn ' + (cls || ''), onclick: f }, t); };
  var field = function (label, input) { return h('label', { class: 'lab-field' }, h('span', null, label), input); };

  /* ---------- IndexedDB: imported pronunciation dictionary (too big for localStorage) ---------- */
  function idb(mode, fn) {
    return new Promise(function (res, rej) {
      if (!g.indexedDB) return rej(new Error('IndexedDB unavailable'));
      var r = g.indexedDB.open('voca-lab', 1); r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
      r.onerror = function () { rej(r.error); };
      r.onsuccess = function () { var tx = r.result.transaction('kv', mode), st = tx.objectStore('kv'), q = fn(st); tx.oncomplete = function () { res(q && q.result); }; tx.onerror = function () { rej(tx.error); }; };
    });
  }
  function restoreLexicon() { return idb('readonly', function (s) { return s.get('cmudict'); }).then(function (t) { if (t) L.lexicon.load(t); return !!t; }, function () { return false; }); }

  /* ---------- Today ---------- */
  function vToday(b) {
    var t = store.today(), n = store.nextLesson(), st = store.streak();
    b.appendChild(card('Next best step', h('p', null, n.reason), btn(n.kind === 'review' ? 'Start review' : n.kind === 'pronunciation' ? 'Practise this sound' : n.kind === 'vocabulary' ? 'Add words' : n.kind === 'grammar' ? 'See my slips' : 'Open speak check', function () { var dest = { review: 'review', pronunciation: 'pron', vocabulary: 'words', grammar: 'grammar', speaking: 'speak' }[n.kind]; if (n.kind === 'pronunciation') { cur = { words: n.words, text: n.words[0] }; go(dest, true); } else go(dest); }, 'primary')));
    b.appendChild(card('Today', h('div', { class: 'lab-streak' }, h('span', { class: 'flame', 'aria-hidden': 'true' }, st > 0 ? '🔥' : '🌱'), h('b', null, st + ' day' + (st === 1 ? '' : 's')), h('small', null, st > 0 ? 'streak' : 'start one today')), h('p', null, 'Reviews ' + t.reviews + ' / ' + t.goalReviews + (t.done ? '  ·  goal reached ✓' : '')), bar(t.reviews, t.goalReviews, 'Reviews'), h('p', null, 'Practice sessions ' + t.practices + ' / ' + t.goalPractices), bar(t.practices, t.goalPractices, 'Practice sessions'),
      h('div', { class: 'lab-row' }, field('Daily reviews', h('input', { type: 'number', min: 0, max: 200, value: store.state().goals.reviews, id: 'gRev' })), field('Daily practice sessions', h('input', { type: 'number', min: 0, max: 50, value: store.state().goals.practices, id: 'gPrac' })),
        btn('Save goals', function () { store.setGoals({ reviews: +$('#gRev').value, practices: +$('#gPrac').value }); go('today'); }))));
    b.appendChild(card('Accent for reference audio and IPA', h('div', { class: 'lab-row' }, ['us', 'uk'].map(function (v) { return btn(v === 'us' ? 'American' : 'British', function () { store.setVariant(v); go('today'); }, variant() === v ? 'primary' : ''); })),
      h('small', null, 'Reference audio comes from your device’s speech voices. British IPA is a rule-based approximation (non-rhotic r, ɒ/ɔː/əʊ), not a dictionary lookup.')));
    var m = L.phonerec.state;
    b.appendChild(card('Pronunciation scoring model', h('p', null, m.status === 'ready' ? 'Loaded. Pronunciation is compared sound by sound against what the model hears in your audio.' : 'Not loaded. Without it, Voca will not give a pronunciation score (a transcript is not evidence of how you pronounced a word).'),
      h('small', null, L.phonerec.MODEL.id + ' · about ' + L.phonerec.MODEL.mb + ' MB one-time download · ' + L.phonerec.MODEL.license), h('br'),
      m.status === 'ready' ? null : btn(m.status === 'loading' ? m.msg : 'Download model (' + L.phonerec.MODEL.mb + ' MB)', function () { L.phonerec.load().then(function () { go('today'); }, function () { live(m.msg, true); }); }, 'primary')));
    b.appendChild(card('Pronunciation dictionary', h('p', null, L.lexicon.size + ' words available for pronunciation scoring. The built-in list is small (hand-written seed).'),
      h('label', { class: 'lab-btn' }, 'Import CMUdict file…', h('input', { type: 'file', accept: '.txt,.dict,text/plain', class: 'lab-hide', 'aria-label': 'Import CMUdict file', onchange: function (e) { var f = e.target.files[0]; if (!f) return; f.text().then(function (t) { var r = L.lexicon.load(t); return idb('readwrite', function (s2) { return s2.put(t, 'cmudict'); }).then(function () { live('Imported ' + r.added + ' words (' + r.skipped + ' lines skipped). Stored on this device.'); go('today'); }, function () { live('Imported ' + r.added + ' words for this session, but could not store them (storage blocked).', true); go('today'); }); }); } })),
      h('small', { class: 'muted' }, 'Accepts the standard cmudict text format (e.g. cmudict.dict). Check the file’s licence yourself; Voca does not bundle it.')));
    var mid = h('input', { id: 'mId', value: L.phonerec.MODEL.id, 'aria-label': 'Model repository id', spellcheck: 'false' }), mdt = h('select', { id: 'mDt', 'aria-label': 'Model data type' }, ['q8', 'fp32', 'fp16', 'q4'].map(function (d) { return h('option', { value: d, selected: d === L.phonerec.MODEL.dtype }, d); }));
    b.appendChild(card('Advanced: model', h('p', null, 'The default model publishes a single int8 file (' + L.phonerec.MODEL.mb + ' MB); there is no full-precision version of it. To try another Transformers.js phoneme model, enter its Hugging Face id and data type. Check its licence and accuracy yourself.'),
      h('div', { class: 'lab-row' }, mid, mdt, btn('Use this model', function () { if (L.phonerec.configure({ id: mid.value.trim(), dtype: mdt.value })) { try { g.localStorage.setItem('voca.lab.model', JSON.stringify({ id: mid.value.trim(), dtype: mdt.value })); } catch (e) { /* ignore */ } live('Model set. Download it from the card above.'); go('today'); } else live('That is not a valid model id (expected owner/name).', true); }),
        btn('Reset to default', function () { L.phonerec.configure('q8'); try { g.localStorage.removeItem('voca.lab.model'); } catch (e) { /* ignore */ } go('today'); }))));
    b.appendChild(card('Your data', h('div', { class: 'lab-row' },
      btn('Export backup', function () { var a = h('a', { href: g.URL.createObjectURL(new g.Blob([store.exportJSON()], { type: 'application/json' })), download: 'voca-lab-backup.json' }); doc.body.appendChild(a); a.click(); a.remove(); }),
      h('label', { class: 'lab-btn' }, 'Import backup', h('input', { type: 'file', accept: 'application/json', class: 'lab-hide', onchange: function (e) { var f = e.target.files[0]; if (!f) return; f.text().then(function (t) { try { store.importJSON(t); go('today'); live('Backup imported.'); } catch (x) { live(x.message, true); } }); } })),
      btn('Erase Lab data', function () { if (g.confirm('Erase all saved words and Lab progress on this device? This cannot be undone.')) { store.reset(); go('today'); } }, 'danger')),
      store.loadError() ? h('p', { class: 'lab-warn' }, 'Saved data could not be read (' + store.loadError() + '). A copy was kept under another key and the Lab started fresh.') : null));
  }

  /* ---------- Words ---------- */
  var LEVELS = ['', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'], REG = ['', 'formal', 'neutral', 'informal', 'professional'];
  function lookup(word) {
    return g.fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word)).then(function (r) { if (!r.ok) throw new Error(r.status === 404 ? 'No dictionary entry found.' : 'Dictionary error ' + r.status); return r.json(); }).then(function (d) {
      var e = d[0], m = e.meanings[0], def = m.definitions[0], syn = [], ant = []; e.meanings.forEach(function (x) { syn = syn.concat(x.synonyms || [], (x.definitions || []).reduce(function (a, y) { return a.concat(y.synonyms || []); }, [])); ant = ant.concat(x.antonyms || []); });
      return { pos: m.partOfSpeech, meaning: def.definition, example: def.example || '', ipa: e.phonetic || ((e.phonetics || []).filter(function (p) { return p.text; })[0] || {}).text || '', synonyms: syn.slice(0, 8).join(', '), antonyms: ant.slice(0, 6).join(', ') };
    });
  }
  function vWords(b) {
    var f = { word: h('input', { id: 'wWord', required: true, maxlength: 60, autocomplete: 'off' }), pos: h('input', { id: 'wPos', maxlength: 20, placeholder: 'noun, verb…' }), meaning: h('textarea', { id: 'wMean', rows: 2, maxlength: 400 }),
      example: h('textarea', { id: 'wEx', rows: 2, maxlength: 300 }), ipa: h('input', { id: 'wIpa', maxlength: 60 }), syn: h('input', { id: 'wSyn', maxlength: 120 }), ant: h('input', { id: 'wAnt', maxlength: 120 }), fam: h('input', { id: 'wFam', maxlength: 160, placeholder: 'e.g. negotiate, negotiation, negotiator' }),
      reg: h('select', { id: 'wReg' }, REG.map(function (r) { return h('option', { value: r }, r || 'register…'); })), lvl: h('select', { id: 'wLvl' }, LEVELS.map(function (r) { return h('option', { value: r }, r || 'level…'); })), tags: h('input', { id: 'wTags', maxlength: 80, placeholder: 'collection tags, comma separated' }) };
    var prefill = function () { var w = f.word.value.trim().toLowerCase(); if (!f.ipa.value && L.lexicon.has(w)) f.ipa.value = '/' + P.toIPA(L.lexicon.get(w), variant()) + '/'; };
    f.word.onblur = prefill;
    var form = h('form', { class: 'lab-form', onsubmit: function (e) {
      e.preventDefault(); var w = f.word.value.trim(); if (!w) { live('Type a word first.', true); return; }
      store.addCard(w, { pos: f.pos.value, meaning: f.meaning.value.trim(), example: f.example.value.trim(), ipa: f.ipa.value.trim(), synonyms: f.syn.value.trim(), antonyms: f.ant.value.trim(), family: f.fam.value.trim(), register: f.reg.value, level: f.lvl.value, tags: f.tags.value.split(',').map(function (t) { return t.trim().toLowerCase(); }).filter(Boolean) });
      live('Saved “' + w + '”.'); go('words'); } },
      field('Word or phrase', f.word), field('Part of speech', f.pos), field('Meaning', f.meaning), field('Example sentence', f.example), field('IPA', f.ipa), field('Synonyms', f.syn), field('Antonyms', f.ant), field('Word family / roots', f.fam), field('Register', f.reg), field('Level', f.lvl), field('Collections', f.tags),
      h('div', { class: 'lab-row' }, h('button', { type: 'submit', class: 'lab-btn primary' }, 'Save word'),
        btn('Look up online', function () { var w = f.word.value.trim(); if (!w) { live('Type a word first.', true); return; } live('Looking up “' + w + '” (sends this one word to api.dictionaryapi.dev)…');
          lookup(w).then(function (d) { f.pos.value = f.pos.value || d.pos; f.meaning.value = f.meaning.value || d.meaning; f.example.value = f.example.value || d.example; f.ipa.value = f.ipa.value || d.ipa; f.syn.value = f.syn.value || d.synonyms; f.ant.value = f.ant.value || d.antonyms; live('Filled in what the dictionary returned. Check it, then save.'); }, function (e) { live((g.navigator.onLine === false ? 'You are offline. ' : '') + e.message, true); }); }),
        btn('Hear it', function () { if (f.word.value.trim()) speak(f.word.value.trim()); })));
    b.appendChild(card('Add a word', form));
    var tagFilter = cur.tag || '', cards = store.cards().sort(function (a, c) { return c.added - a.added; }), tags = {}; cards.forEach(function (c) { (c.tags || []).forEach(function (t) { tags[t] = 1; }); });
    var now = Date.now();
    var list = h('div', { class: 'lab-list' });
    cards.filter(function (c) { return !tagFilter || (c.tags || []).indexOf(tagFilter) >= 0; }).forEach(function (c) {
      var risk = L.srs.forgottenRisk(c, now), st = L.srs.status(c);
      list.appendChild(h('article', { class: 'lab-word' }, h('div', { class: 'lab-wtop' }, h('b', null, c.word), c.ipa ? h('span', { class: 'ipa' }, c.ipa) : null, h('span', { class: 'chip ' + st }, st === 'passive' ? 'recognised only' : st === 'active' ? 'used actively' : st), risk ? h('span', { class: 'chip risk' }, risk === 'leech' ? 'keeps slipping' : 'fading') : null, c.level ? h('span', { class: 'chip' }, c.level) : null, c.register ? h('span', { class: 'chip' }, c.register) : null),
        c.meaning ? h('p', null, (c.pos ? c.pos + ' · ' : '') + c.meaning) : null, c.example ? h('p', { class: 'muted' }, '“' + c.example + '”') : null,
        c.synonyms ? h('p', { class: 'muted' }, 'Synonyms: ' + c.synonyms) : null, c.antonyms ? h('p', { class: 'muted' }, 'Antonyms: ' + c.antonyms) : null, c.family ? h('p', { class: 'muted' }, 'Family: ' + c.family) : null,
        h('div', { class: 'lab-row' }, btn('Hear', function () { speak(c.word); }), btn('Practise saying it', function () { cur = { text: c.word }; go('pron', true); }), btn('Delete', function () { if (g.confirm('Delete “' + c.word + '”?')) { store.removeCard(c.id); go('words'); } }, 'danger'))));
    });
    var head = [h('span', null, cards.length + ' saved'), Object.keys(tags).length ? h('select', { 'aria-label': 'Filter by collection', onchange: function (e) { cur.tag = e.target.value; render(); } }, [h('option', { value: '' }, 'All collections')].concat(Object.keys(tags).map(function (t) { return h('option', { value: t, selected: t === tagFilter }, t); }))) : null];
    b.appendChild(card('Your words', h('div', { class: 'lab-row' }, head), cards.length ? list : h('p', { class: 'muted' }, 'Nothing saved yet. Words you save are scheduled for review automatically.')));
  }

  /* ---------- Review ---------- */
  function vReview(b) {
    var due = cur.queue || (cur.queue = store.due(20)), cards = store.cards();
    var quizzable = cards.filter(function (c) { return c.meaning; });
    var top = h('div', { class: 'lab-row' }, h('span', null, due.length + ' due'), quizzable.length >= 4 ? btn('Meaning quiz', function () { cur.quiz = true; cur.qn = 0; cur.qs = 0; render(); }) : h('small', { class: 'muted' }, 'Add meanings to 4+ words to unlock the meaning quiz.'));
    if (cur.quiz) return quiz(b, quizzable);
    b.appendChild(card('Review', top));
    if (!due.length) { b.appendChild(card(null, h('p', null, cards.length ? 'Nothing is due. Come back later, or use a quiz.' : 'Save some words first.'))); return; }
    var c = due[0], shown = false, area = h('div', { class: 'lab-flash' });
    var draw = function () {
      area.textContent = ''; area.appendChild(h('div', { class: 'big' }, c.word)); area.appendChild(h('div', { class: 'lab-row' }, btn('Hear', function () { speak(c.word); })));
      if (!shown) { area.appendChild(btn('Show answer', function () { shown = true; draw(); }, 'primary')); return; }
      area.appendChild(h('p', null, c.meaning || '(no meaning saved)')); if (c.ipa) area.appendChild(h('p', { class: 'ipa' }, c.ipa)); if (c.example) area.appendChild(h('p', { class: 'muted' }, '“' + c.example + '”'));
      area.appendChild(h('p', null, 'How well did you remember it?'));
      area.appendChild(h('div', { class: 'lab-row' }, [['Forgot', 1], ['Hard', 3], ['Good', 4], ['Easy', 5]].map(function (o) { return btn(o[0], function () { store.reviewCard(c.id, o[1]); cur.queue = null; render(); }); })));
    };
    draw(); b.appendChild(card(null, area));
  }
  function quiz(b, pool) {
    var n = cur.qn, total = Math.min(8, pool.length);
    if (n >= total) { store.logListening(Math.round(100 * cur.qs / total), 'vocab-quiz'); b.appendChild(card('Quiz finished', h('p', null, 'You got ' + cur.qs + ' of ' + total + '.'), btn('Back to review', function () { cur = {}; render(); }, 'primary'))); return; }
    cur.order = cur.order || pool.slice().sort(function () { return Math.random() - 0.5; });
    var c = cur.order[n], others = pool.filter(function (x) { return x.id !== c.id; }).sort(function () { return Math.random() - 0.5; }).slice(0, 3), opts = others.concat([c]).sort(function () { return Math.random() - 0.5; });
    var out = h('div', { class: 'lab-list' });
    opts.forEach(function (o) { out.appendChild(btn(o.meaning, function () { var ok = o.id === c.id; if (ok) cur.qs++; store.reviewCard(c.id, ok ? 4 : 1); live(ok ? 'Correct.' : 'Not quite: “' + c.word + '” means ' + c.meaning); cur.qn++; setTimeout(render, ok ? 400 : 1600); })); });
    b.appendChild(card('Which meaning fits “' + c.word + '”? (' + (n + 1) + '/' + total + ')', out));
  }

  /* ---------- Pronounce ---------- */
  var DRILLS = [['th (θ/ð)', 'think thin three thought thank then this that mother brother weather'], ['v / w', 'very berry vest west live work world word'], ['r / l', 'right light rice lice read lead world girl'], ['ship / sheep', 'ship sheep chip cheap bit beat full fool pull pool live leave'], ['Tricky spellings', 'comfortable vegetable wednesday february schedule island often honest knowledge'], ['Long words', 'pronunciation vocabulary communicate opportunity presentation environment']];
  function vPron(b) {
    var text = cur.text || '', input = h('input', { id: 'pText', value: text, maxlength: 200, placeholder: 'a word or short sentence', 'aria-label': 'Text to practise' });
    var drills = h('div', { class: 'lab-row' }, DRILLS.map(function (d) { return btn(d[0], function () { cur.words = d[1].split(' '); cur.text = cur.words[0]; render(); }); }));
    b.appendChild(card('Choose what to say', h('div', { class: 'lab-row' }, input, btn('Use', function () { cur.text = input.value.trim(); cur.result = null; render(); }, 'primary')), h('small', { class: 'muted' }, 'Drill sets:'), drills,
      cur.words ? h('div', { class: 'lab-row' }, cur.words.map(function (w) { return btn((store.wordPassed(w) ? '✓ ' : '') + w, function () { cur.text = w; cur.result = null; render(); }, w === cur.text ? 'primary' : ''); })) : null,
      cur.words ? h('small', { class: 'muted' }, 'Passed ' + store.drillProgress(cur.words).passed + ' of ' + cur.words.length + ' (latest try 80%+ with no flagged sound; this threshold is my own, not calibrated).') : null));
    if (!cur.text) return;
    var toks = cur.text.toLowerCase().replace(/[^a-z'\s-]/g, ' ').split(/\s+/).filter(Boolean), known = toks.filter(L.lexicon.has), unknown = toks.filter(function (t) { return !L.lexicon.has(t); });
    var sy = h('div', { class: 'lab-syl' });
    known.forEach(function (w) { var a = L.lexicon.get(w); sy.appendChild(h('div', { class: 'lab-syw' }, h('b', null, w), h('span', { class: 'ipa' }, '/' + P.toIPA(a, variant()) + '/'), h('span', { class: 'syl', 'aria-label': 'syllables' }, P.syllables(a).map(function (s) { return (s.stress === 1 ? '▲' : s.stress === 2 ? '△' : '·') + P.toIPA(s.phones, variant()); }).join('  ')))); });
    b.appendChild(card('Target', sy, unknown.length ? h('p', { class: 'lab-warn' }, 'Not in the built-in pronunciation lexicon (will not be scored, never guessed): ' + unknown.join(', ')) : null,
      h('small', { class: 'muted' }, '▲ main stress  △ secondary  · unstressed. Reference audio is your device’s synthetic voice, not a recorded native speaker.'),
      h('div', { class: 'lab-row' }, btn('▶ Hear', function () { speak(cur.text); }), btn('🐢 Slow', function () { speak(cur.text, { rate: 0.55 }); }))));
    var out = h('div', { id: 'pOut' });
    b.appendChild(card('Say it', recordButton('Record', 12, function (rec) {
      out.textContent = ''; var url = wavUrl(rec.audio); out.appendChild(h('audio', { controls: true, src: url, 'aria-label': 'Your recording' }));
      var pr = L.prosody.analyze(rec.audio); out.appendChild(contour(pr));
      out.appendChild(h('p', { class: 'muted' }, pr.pitch ? 'Pitch: median ' + pr.pitch.medianHz + ' Hz, range ' + pr.pitch.rangeSemitones + ' semitones, ending ' + pr.pitch.finalMovement + (pr.pitch.monotone ? ' (quite flat; try more movement on stressed words)' : '') + '. This shows your intonation; it is not compared with a native speaker.' : 'No clear pitch detected (too quiet or too noisy).'));
      if (L.phonerec.state.status !== 'ready') { out.appendChild(h('div', { class: 'lab-warn' }, h('b', null, 'No pronunciation score. '), 'Scoring needs the phoneme model, which is not loaded. A speech-to-text transcript cannot tell how you pronounced a sound.', h('br'), btn('Download model (' + L.phonerec.MODEL.mb + ' MB)', function () { go('today'); }))); return; }
      live('Listening to the sounds in your audio…');
      L.phonerec.recognise(rec.audio).then(function (hear) {
        live(''); var res = P.assess({ text: cur.text, producedPhones: hear.flat, variant: variant() }); drawAssessment(out, res, hear); if (res.available) store.logPronunciation(res);
      }, function (e) { live('Could not analyse the audio: ' + e.message, true); });
    }), out, h('div', { id: 'pHist' })));
    var hist = store.state().events.filter(function (e) { return e.type === 'pron'; }).slice(-8);
    if (hist.length) b.appendChild(card('Recent scored attempts', h('p', null, hist.map(function (e) { return e.data.score + '%'; }).join('  →  ')), h('small', { class: 'muted' }, 'Phoneme match, oldest to newest. Not calibrated against human raters.')));
  }
  function drawAssessment(out, res, hear) {
    if (!res.available) { out.appendChild(h('p', { class: 'lab-warn' }, res.message)); return; }
    out.appendChild(ring(res.score, 'phoneme match'));
    res.words.forEach(function (w) {
      out.appendChild(h('div', { class: 'lab-pw' + (w.flagged ? ' flag' : '') }, h('b', null, w.word + ' ' + w.score + '%'), btn('🐢 hear slowly', function () { speak(w.word, { rate: 0.5 }); }), w.lowConfidence && w.flagged ? h('small', { class: 'muted' }, ' (very short word: may be a recogniser slip)') : null,
        h('div', { class: 'ph' }, w.phones.map(function (p) { return h('span', { class: 'p ' + p.status, title: p.status === 'ok' ? 'matched' : p.status === 'missing' ? 'not heard' : 'heard /' + (P.ARPA2IPA[p.heard] || '?') + '/' }, '/' + (P.ARPA2IPA[P.split(p.expected).p] || '?') + '/' + (p.status !== 'ok' && p.heard ? '→/' + (P.ARPA2IPA[p.heard] || '?') + '/' : p.status === 'missing' ? '→∅' : '')); }))));
    });
    var bad = {}; res.words.forEach(function (w) { w.phones.forEach(function (p) { if (p.status === 'wrong' || p.status === 'missing') bad[P.split(p.expected).p] = 1; }); });
    var sounds = Object.keys(bad);
    if (sounds.length) out.appendChild(h('div', { class: 'lab-card' }, h('b', null, 'Work on'), sounds.map(function (sd) { var ex = P.exampleWords(sd, 3, res.words.map(function (w) { return w.word; })); return h('div', { class: 'lab-row' }, h('span', { class: 'ipa' }, '/' + P.ARPA2IPA[sd] + '/'), ex.map(function (w) { return btn('▶ ' + w, function () { speak(w, { rate: 0.7 }); }); }), ex.length ? btn('Practise these', function () { cur.words = ex; cur.text = ex[0]; render(); }) : h('small', { class: 'muted' }, 'no example words in the lexicon yet')); })));
    out.appendChild(h('small', { class: 'muted' }, 'Heard: ' + hear.ipa + (hear.unknown.length ? ' (unmapped symbols: ' + hear.unknown.join(' ') + ')' : '') + '. ' + res.note + (res.unscored.length ? ' Unscored: ' + res.unscored.join(', ') + '.' : '')));
  }

  /* ---------- Listen ---------- */
  var SENT = ['I would like a cup of tea, please.', 'Could you tell me where the station is?', 'She has been working here since March.', 'We should have left earlier to avoid the traffic.', 'If I had more time, I would learn another language.', 'The meeting has been moved to Wednesday afternoon.', 'He asked whether the report was ready.', 'They are thinking about buying a house near the river.', 'I am looking forward to hearing from you.', 'The weather was better than we expected.', 'Would you mind sending me the schedule?', 'Although it was late, she decided to finish the presentation.'];
  function vListen(b) {
    var s = cur.sent || SENT[0], rate = cur.rate || 1, out = h('div', { id: 'lOut' });
    var pick = h('select', { 'aria-label': 'Sentence', onchange: function (e) { cur.sent = e.target.value; cur.typed = ''; render(); } }, SENT.map(function (x) { return h('option', { value: x, selected: x === s }, x.length > 50 ? x.slice(0, 47) + '…' : x); }));
    var typed = h('textarea', { id: 'lType', rows: 2, 'aria-label': 'Type what you heard', placeholder: 'Type what you hear…' });
    b.appendChild(card('Dictation and repetition', h('div', { class: 'lab-row' }, pick, h('select', { 'aria-label': 'Playback speed', onchange: function (e) { cur.rate = +e.target.value; } }, [[0.6, 'Slow'], [0.8, 'Medium'], [1, 'Normal']].map(function (r) { return h('option', { value: r[0], selected: r[0] === rate }, r[1]); }))),
      h('div', { class: 'lab-row' }, btn('▶ Play', function () { speak(s, { rate: cur.rate || 1 }); }, 'primary'), btn('Play again slowly', function () { speak(s, { rate: 0.55 }); })), h('small', { class: 'muted' }, 'Audio is synthetic speech from your device (no recordings of native speakers are bundled).'), typed,
      h('div', { class: 'lab-row' }, btn('Check my typing', function () { showCompare(out, s, typed.value, 'dictation'); }, 'primary'), recordButton('Repeat it aloud', 10, function (rec) {
        live('Transcribing…'); g.VocaWhisper.transcribe(rec).then(function (t) { live(''); out.textContent = ''; out.appendChild(h('p', { class: 'muted' }, 'Heard (speech-to-text): ' + (t || '(nothing)'))); showCompare(out, s, t || '', 'repetition', true); }, function (e) { live('Transcription failed: ' + e.message, true); });
      })), out));
  }
  function showCompare(out, target, heard, kind, keep) {
    if (!keep) out.textContent = ''; if (!heard.trim()) { live('Nothing to compare yet.', true); return; } live('');
    var r = L.listening.compare(target, heard); store.logListening(r.score, kind);
    out.appendChild(ring(r.score, r.ok ? 'perfect' : 'match'));
    out.appendChild(h('p', { class: 'lab-diff' }, r.ops.map(function (o) { return h('span', { class: 'd ' + o.t }, o.t === 'ok' ? o.target : o.t === 'wrong' ? o.heard + ' (→ ' + o.target + ')' : o.t === 'missing' ? '[' + o.target + ' missing]' : '+' + o.heard); }).reduce(function (a, x) { return a.concat([x, ' ']); }, [])));
    var c = L.listening.confusions(r.ops).filter(function (x) { return x.homophone; }); if (c.length) out.appendChild(h('p', { class: 'muted' }, 'Sound-alike words: ' + c.map(function (x) { return x.heard + '/' + x.target; }).join(', ') + '. Context decides which one fits.'));
    if (kind === 'repetition') out.appendChild(h('small', { class: 'muted' }, 'This compares the words a speech recogniser produced, so it tells you whether you were understood, not how your sounds were pronounced.'));
  }

  /* ---------- Grammar Academy ---------- */
  function vGrammar(b) {
    var G = L.grammar, mine = G.fromMistakes(store.mistakePairs(), 8), mode = cur.gmode || (mine.length ? 'mine' : 'level'), lvl = store.grammarLevel();
    if (!cur.queue) cur.queue = mode === 'mine' ? mine : G.pick(lvl, store.grammarResults().map(function (r) { return r.id; }), 5);
    var q = cur.queue, i = cur.gi || 0;
    b.appendChild(card('Grammar Academy', h('div', { class: 'lab-row' }, btn('Level practice (now level ' + lvl + ' of 3)', function () { cur = { gmode: 'level' }; render(); }, mode === 'level' ? 'primary' : ''),
      btn('My own mistakes (' + mine.length + ')', function () { if (!mine.length) { live('No corrections saved yet. Use Speak check and your slips will appear here.', true); return; } cur = { gmode: 'mine' }; render(); }, mode === 'mine' ? 'primary' : '')),
      h('small', { class: 'muted' }, 'Level moves up after 80% of 5 answers and down below 50%.')));
    if (i >= q.length) { b.appendChild(card('Round finished', h('p', null, (cur.gok || 0) + ' of ' + q.length + ' correct.'), btn('Another round', function () { cur = { gmode: mode }; render(); }, 'primary'))); return; }
    var it = q[i], ans = it.type === 'build' ? h('input', { id: 'gAns', 'aria-label': 'Your sentence', placeholder: 'Write the sentence in the right order' }) : h('input', { id: 'gAns', 'aria-label': 'Your answer', placeholder: it.type === 'fix' ? 'Write it correctly' : 'Fill the gap' }), fb = h('div', { id: 'gFb' });
    var submit = function () { var r = G.check(it, ans.value); if (r.empty) { live('Type an answer first.', true); return; } live(''); store.logGrammarPractice(it, r.ok); if (r.ok) cur.gok = (cur.gok || 0) + 1;
      fb.textContent = ''; fb.appendChild(h('p', { class: r.ok ? 'big' : 'lab-warn' }, r.ok ? 'Correct ✓' : 'Not quite. One accepted answer: ' + r.expected)); fb.appendChild(h('p', { class: 'muted' }, it.hint)); fb.appendChild(btn('Next', function () { cur.gi = i + 1; render(); }, 'primary')); };
    ans.onkeydown = function (e) { if (e.key === 'Enter') submit(); };
    b.appendChild(card((it.mine ? 'Fix your own mistake' : it.type === 'build' ? 'Put the words in order' : 'Complete the sentence') + ' (' + (i + 1) + '/' + q.length + ', ' + it.topic + ')', h('p', { class: 'big' }, it.prompt), ans, h('div', { class: 'lab-row' }, btn('Check', submit, 'primary')), fb));
  }

  /* ---------- Speak check ---------- */
  var PROMPTS = { 'Interview': ['Tell me about yourself and why you want this role.', 'Describe a time you solved a difficult problem.', 'What is your biggest weakness, and what are you doing about it?'], 'Presentation': ['Introduce your team’s project in one minute.', 'Explain a complex idea to someone new to it.'], 'Everyday': ['Describe your morning routine.', 'Tell me about the last meal you enjoyed.', 'Explain how to get to your home from the nearest station.'], 'Debate': ['Should cities ban cars from their centres? Give your view.', 'Is remote work better than working in an office?'], 'Professional': ['Explain a delay to a client and propose a new plan.', 'Summarise last week’s work for your manager.'] };
  function vSpeak(b) {
    var kind = cur.kind || 'Interview', prompt = cur.prompt || PROMPTS[kind][0], out = h('div', { id: 'sOut' });
    b.appendChild(card('Speak for up to a minute', h('div', { class: 'lab-row' }, Object.keys(PROMPTS).map(function (k) { return btn(k, function () { cur.kind = k; cur.prompt = PROMPTS[k][Math.floor(Math.random() * PROMPTS[k].length)]; render(); }, k === kind ? 'primary' : ''); })), h('p', { class: 'big' }, prompt),
      recordButton('Start speaking', 60, function (rec) {
        live('Transcribing with Whisper (the first run downloads the model)…');
        g.VocaWhisper.transcribe(rec).then(function (t) { live(''); analyseSpeech(out, t, rec, kind); }, function (e) { live('Transcription failed: ' + e.message, true); });
      }), h('small', { class: 'muted' }, 'For a live back-and-forth with a character or interviewer, use the Speak tab; this check measures a single answer.'), out));
    var paste = h('textarea', { id: 'sPaste', rows: 3, placeholder: 'Or paste a transcript to check fillers and grammar (pace needs audio).', 'aria-label': 'Transcript to check' });
    b.appendChild(card('Check a written transcript', paste, btn('Check text', function () { analyseSpeech($('#sOut'), paste.value, null, cur.kind || 'Interview'); })));
  }
  function analyseSpeech(out, text, rec, kind) {
    out.textContent = ''; if (!text || !text.trim()) { live('No speech was recognised. Try again closer to the microphone.', true); return; }
    var pr = rec ? L.prosody.analyze(rec.audio) : null, a = L.speaking.analyze({ text: text, speakingSec: pr ? pr.speakingSec : 0, durationSec: rec ? rec.dur : 0, pauses: pr ? pr.pauses : [] });
    out.appendChild(card('What you said', h('p', null, text)));
    var m = [a.wordCount + ' words', a.wpm != null ? a.wpm + ' wpm (' + a.paceLabel + ')' : 'pace: needs a recording of 3+ words', a.fillers.total + ' fillers (' + a.fillers.perHundred + ' per 100 words)', a.pauses.count + ' pauses over 0.35 s (' + a.pauses.long + ' long)'];
    out.appendChild(card('Delivery', h('ul', null, m.map(function (x) { return h('li', null, x); })), pr && pr.pitch ? h('p', { class: 'muted' }, 'Pitch range ' + pr.pitch.rangeSemitones + ' semitones' + (pr.pitch.monotone ? ' — fairly flat delivery' : '')) : null, pr ? contour(pr) : null, a.tips.length ? h('ul', null, a.tips.map(function (x) { return h('li', null, x); })) : h('p', null, 'No delivery problems stood out.')));
    if (kind === 'Interview' || kind === 'Presentation') { var st = L.speaking.structure(kind, text, a); out.appendChild(card(kind + ' structure: ' + st.passed + ' of ' + st.total, h('ul', null, st.checks.map(function (c) { return h('li', null, (c.ok ? '✓ ' : '✗ ') + c.label + (c.ok ? '' : ' — ' + c.tip)); })), h('small', { class: 'muted' }, 'These look for structure cues in your words. They cannot judge whether your content is good.'))); }
    var gr = typeof g.analyze === 'function' ? safeAnalyze(text) : null;
    var okUse = store.noteCorrectUse(text);
    if (okUse.length) out.appendChild(card('Mistake mastered by speaking', h('p', null, 'You used the correct form of ' + okUse.length + ' earlier slip(s) in your own words. That is what counts as mastery.')));
    if (gr && gr.grammar && gr.grammar.length) {
      var fixes = gr.grammar.slice(0, 8); store.logGrammar(fixes.map(function (x) { return String(x.why || x.wrong).slice(0, 70); }), fixes.map(function (x) { return { wrong: x.wrong, right: x.right, why: x.why }; }));
      var gc = card('Grammar: try to fix each one yourself first', h('small', { class: 'muted' }, 'Fixing it before you see the answer is what makes it stick.'));
      fixes.forEach(function (x) {
        var inp = h('input', { 'aria-label': 'Your correction of ' + x.wrong, placeholder: 'Write it correctly' }), fb = h('div'), item = { type: 'fix', answers: [L.grammar.norm(x.right)] };
        var reveal = function (tried) { fb.textContent = ''; fb.appendChild(h('p', null, (tried === true ? 'Correct ✓ ' : tried === false ? 'Not quite. ' : '') + '→ “' + x.right + '” — ' + x.why)); };
        gc.appendChild(h('div', { class: 'lab-word' }, h('p', null, '“' + x.wrong + '”'), h('div', { class: 'lab-row' }, inp, btn('Check', function () { if (!inp.value.trim()) { live('Type your correction first, or press Reveal.', true); return; } live(''); reveal(L.grammar.check(item, inp.value).ok); }, 'primary'), btn('Reveal', function () { reveal(null); })), fb));
      });
      out.appendChild(gc);
      var rf = L.speaking.reformulate(text, fixes);
      if (rf.applied) out.appendChild(card('Say it this way', h('p', { class: 'big' }, rf.text), btn('▶ Hear', function () { speak(rf.text); }), h('small', { class: 'muted' }, ' All ' + rf.applied + ' correction(s) applied to what you said.')));
    }
    else if (gr) out.appendChild(card('Grammar', h('p', null, 'The grammar checker found nothing to fix. (It is rule-based and cannot catch everything.)')));
    var used = store.noteUsage(text); if (used.length) out.appendChild(card('Active vocabulary', h('p', null, 'You used saved words: ' + used.join(', ') + '. They now count toward your active vocabulary.')));
    store.logSpeaking(a);
  }
  function safeAnalyze(t) { try { return g.analyze(t, {}); } catch (e) { return null; } }

  /* ---------- My text ---------- */
  function vText(b) {
    var ta = h('textarea', { id: 'tvText', rows: 8, 'aria-label': 'Paste an article, chapter or email', placeholder: 'Paste English text you want to read or understand…' }), out = h('div', { id: 'tvOut' });
    var known = store.cards().filter(function (c) { var st = L.srs.status(c); return st === 'passive' || st === 'active'; }).map(function (c) { return c.id; });
    b.appendChild(card('Learn the words of your own text', ta, h('div', { class: 'lab-row' }, btn('Analyse', function () {
      out.textContent = ''; var t = ta.value; if (!t.trim()) { live('Paste some text first.', true); return; } live('');
      var a = L.textvocab.analyze(t, known), pct = a.coverage;
      out.appendChild(h('p', { class: 'big' }, pct + '% of the words are known'));
      out.appendChild(h('div', { class: 'lab-bar', role: 'img', 'aria-label': pct + ' percent known' }, h('i', { style: 'width:' + Math.min(100, pct) + '%' })));
      out.appendChild(h('p', null, a.ready ? 'Ready to read: you know about 95% or more, a common rule of thumb for comfortable reading.' : 'Not yet comfortable: learning the words below raises this. (Rule of thumb: about 95% known; guidance, not a measurement of you.)'));
      out.appendChild(h('small', { class: 'muted' }, 'Known = very common words + words you have reviewed successfully twice. Names at the start of a sentence may show up as candidates.'));
      var list = h('div', { class: 'lab-list' });
      a.candidates.slice(0, 25).forEach(function (c) { var saved = !!store.card(c.word); list.appendChild(h('article', { class: 'lab-word' }, h('div', { class: 'lab-wtop' }, h('b', null, c.word), h('span', { class: 'chip' }, '×' + c.count)), h('p', { class: 'muted' }, '“' + c.sentence + '”'), h('div', { class: 'lab-row' }, btn('Hear', function () { speak(c.word); }), saved ? h('small', null, 'saved') : btn('Add to my words', function (e) { store.addCard(c.word, { example: c.sentence }); e.target.replaceWith(h('small', null, 'saved ✓')); live('Saved “' + c.word + '” with its sentence.'); })))); });
      out.appendChild(card('Words to learn first (' + a.unknownTypes + ' unknown, showing ' + Math.min(25, a.unknownTypes) + ')', list));
    }, 'primary'))));
    b.appendChild(out);
  }

  /* ---------- Progress ---------- */
  function vProgress(b) {
    var r = store.weeklyReport();
    b.appendChild(card('This week', h('ul', null, r.lines.map(function (x) { return h('li', null, x); }))));
    var days = []; for (var i = 13; i >= 0; i--) { var d = store.dayKey(Date.now()) - i, n = store.state().events.filter(function (e) { return e.type !== 'add' && store.dayKey(e.t) === d; }).length; days.push(n); }
    var mx = Math.max.apply(null, days.concat([1]));
    b.appendChild(card('Last 14 days', h('div', { class: 'lab-bars', role: 'img', 'aria-label': 'Practice activity for the last 14 days: ' + days.join(', ') }, days.map(function (n) { return h('i', { style: 'height:' + Math.max(4, Math.round(n / mx * 60)) + 'px', title: n + ' activities' }); }))));
    var ws = store.weakSounds(); b.appendChild(card('Sounds to work on', ws.length ? h('ul', null, ws.slice(0, 6).map(function (w) { return h('li', null, '/' + (P.ARPA2IPA[w.sound] || w.sound) + '/ — off ' + Math.round(w.rate * 100) + '% of ' + w.attempts + ' tries'); })) : h('p', { class: 'muted' }, 'Appears after several scored pronunciation attempts (needs the phoneme model).')));
    var rg = store.recurringGrammar(); b.appendChild(card('Recurring grammar slips', rg.length ? h('ul', null, rg.slice(0, 6).map(function (x) { return h('li', null, x.key + ' ×' + x.count); })) : h('p', { class: 'muted' }, 'Shown when the same slip appears twice or more in Speak check.')));
    var pts = store.patterns().slice(0, 10); b.appendChild(card('Mistake memory', pts.length ? h('ul', null, pts.map(function (p) { return h('li', null, '“' + p.wrong + '” → “' + p.right + '” — ' + p.state + (p.seen > 1 ? ' (seen ×' + p.seen + ')' : '')); })) : h('p', { class: 'muted' }, 'Corrections from Speak check are remembered here. A slip is “mastered” only after you use the right form in your own speech.')));
    var v = r.vocabulary; b.appendChild(card('Vocabulary', h('p', null, v.total + ' saved · ' + v.active + ' used actively · ' + v.passive + ' recognised only · ' + v.learning + ' learning · ' + v.new + ' new · ' + v.due + ' due'), v.atRisk.length ? h('p', null, 'Fading: ' + v.atRisk.map(function (x) { return x.id; }).join(', ')) : null));
  }

  function mount() {
    var tab = doc.getElementById('tab-lab'); if (!tab || tab.dataset.ready) return;
    tab.dataset.ready = '1'; root = tab; var ls = null; try { ls = g.localStorage; ls.getItem('x'); } catch (e) { ls = null; }
    store = L.profile.create(ls || null); restoreLexicon(); try { var pk = ls && ls.getItem('voca.lab.model'); if (pk) L.phonerec.configure(JSON.parse(pk)); } catch (e) { /* ignore */ }
    L.store = store; shell();
    if (!ls) live('Browser storage is blocked, so progress will be lost when you close this page.', true);
    new g.MutationObserver(function () { if (tab.classList.contains('on')) { var b = $('#labBody'); if (b && (view === 'today' || view === 'progress')) render(); } }).observe(tab, { attributes: true, attributeFilter: ['class'] });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', mount); else mount();
  L.ui = { mount: mount, h: h, wavUrl: wavUrl };
})(typeof window !== 'undefined' ? window : globalThis);
