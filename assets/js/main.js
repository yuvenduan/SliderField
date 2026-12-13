/* SliderField project page: teaser demo + interactive comparison viewer.
   Each frame file is a 2x2 sprite at native resolution: [full slider, SliderField; step cache, keyframes + latent blend].
   Main panels show one quadrant (browser-scaled <img>), zoom panels are canvases drawn with nearest-neighbour upsampling. */
(function () {
  'use strict';
  var D = window.SF_DATA;
  if (!D) return;
  var ORDER = ['full', 'sf', 'cache', 'blend'];
  var QI = { full: 0, sf: 1, cache: 2, blend: 3 };
  var QCLS = ['', 'q1', 'q2', 'q3'];
  var SLIDER = {}; D.sliders.forEach(function (s) { SLIDER[s.sid] = s; });
  var SETTING = {}; D.settings.forEach(function (s) { SETTING[s.key] = s; });
  var SHORT = { full: 'Full slider', sf: 'SliderField (ours)', blend: 'KF + latent blend' };
  var COL = { computed: '#ece7db', grf: '#df8a3e', cache: '#5f6b75', blend: '#9a7fb0', cur: '#e05a4a' };

  function pad(j) { return (j < 10 ? '0' : '') + j; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function fmtDS(v) { return v == null ? '' : v.toFixed(4).replace(/^0/, ''); }
  function fmtCalls(c) { return Math.round(c).toLocaleString('en-US'); }
  function methodName(s, key) {
    if (key === 'cache') return SETTING[s.setting].cache;
    return D.method_names[key];
  }
  function method(s, key) { for (var i = 0; i < s.methods.length; i++) if (s.methods[i].key === key) return s.methods[i]; }
  function frameUrl(s, pos) {
    if (s.kind === 'grid') return 'assets/sliders/' + s.sid + '/r' + pos[0] + 'c' + pos[1] + '.webp';
    if (s.kind === 'video') return 'assets/video/' + s.sid + '/' + pad(pos) + '.mp4';
    return 'assets/sliders/' + s.sid + '/' + pad(pos) + '.webp';
  }
  function sval(v) { return v.toFixed(2); }

  /* ------------------------------------------------------------------ image loading */
  var cache = new Map();
  function loadImage(url) {
    var p = cache.get(url);
    if (!p) {
      p = new Promise(function (res, rej) {
        var im = new Image();
        im.decoding = 'async';
        im.onload = function () {
          if (im.decode) im.decode().then(function () { res(im); }, function () { res(im); }); else res(im);
        };
        im.onerror = function () { cache.delete(url); rej(new Error('load ' + url)); };
        im.src = url;
      });
      cache.set(url, p);
    }
    return p;
  }
  function keepOnly(prefixes) {        // drop decoded images of sliders that are no longer shown
    cache.forEach(function (v, k) {
      if (!prefixes.some(function (p) { return k.indexOf(p) === 0; })) cache.delete(k);
    });
  }
  var queue = [], busy = false;
  function onFirstUse(input, fn) {
    var done = false, go = function () { if (!done) { done = true; fn(); } };
    ['pointerdown', 'focus', 'input', 'touchstart'].forEach(function (ev) { input.addEventListener(ev, go, { once: true, passive: true }); });
  }
  function preload(urls) {
    queue = urls.slice();
    if (busy) return;
    busy = true;
    (function next() {
      if (!queue.length) { busy = false; return; }
      var u = queue.shift();
      loadImage(u).then(next, next);
    })();
  }

  /* ------------------------------------------------------------------ stage: frames + zooms of one slider */
  function Stage(cards, opts) {
    // cards: [{key, frame: element, zc: canvas, tag?}]
    var self = this;
    this.cards = cards; this.s = null; this.src = null; this.isVideo = false;
    this.center = [0.5, 0.5]; this.zoom = 2; this.phase = 0; this.token = 0; this.opts = opts || {};
    cards.forEach(function (c) { self.initCard(c); });
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { self.draw(); });
      cards.forEach(function (c) { ro.observe(c.zc); });
    } else window.addEventListener('resize', function () { self.draw(); });
  }
  Stage.prototype.initCard = function (c) {
    var self = this;
    c.frame.innerHTML = '';
    c.lf = el('img', 'layer'); c.lf.alt = ''; c.lf.draggable = false;
    c.lm = el('img', 'layer ' + QCLS[QI[c.key]]); c.lm.alt = ''; c.lm.draggable = false;
    c.cv = el('canvas', 'vlayer d-none');
    c.zb = el('div', 'zbox'); c.tag = el('div', 'ftag', 'Full slider');
    c.frame.appendChild(c.lf); c.frame.appendChild(c.lm); c.frame.appendChild(c.cv); c.frame.appendChild(c.zb); c.frame.appendChild(c.tag);
    var drag = false;
    function pick(e) {
      var r = c.frame.getBoundingClientRect();
      self.center = [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
      self.draw();
    }
    c.frame.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse') { drag = true; pick(e); e.preventDefault(); } });
    window.addEventListener('pointermove', function (e) { if (drag) pick(e); });
    window.addEventListener('pointerup', function () { drag = false; });
    c.frame.addEventListener('click', function (e) { if (!drag) pick(e); });
  };
  Stage.prototype.setKey = function (c, key) {
    c.key = key; c.lm.className = 'layer ' + QCLS[QI[key]];
    this.draw();
  };
  Stage.prototype.setSlider = function (s, video) {
    this.s = s; this.center = s.zoom_center.slice(); this.src = null; this.isVideo = !!video; this.token++;
    var self = this;
    this.cards.forEach(function (c) {
      c.frame.style.aspectRatio = s.w + ' / ' + s.h;
      c.lm.removeAttribute('src'); c.lf.removeAttribute('src');
      c.lm.classList.toggle('d-none', self.isVideo); c.lf.classList.toggle('d-none', self.isVideo);
      c.cv.classList.toggle('d-none', !self.isVideo);
      if (self.isVideo) { c.cv.width = s.w; c.cv.height = s.h; }
      var g = c.zc.getContext('2d'); g.clearRect(0, 0, c.zc.width, c.zc.height);
    });
  };
  Stage.prototype.show = function (pos) {           // image sliders
    var self = this, s = this.s, url = frameUrl(s, pos), t = ++this.token;
    var slow = setTimeout(function () { self.cards.forEach(function (c) { c.frame.classList.add('loading'); }); }, 120);
    return loadImage(url).then(function (im) {
      clearTimeout(slow);
      if (t !== self.token) return;
      self.src = im;
      self.cards.forEach(function (c) { c.lm.src = url; c.lf.src = url; c.frame.classList.remove('loading'); });
      self.draw();
    }, function () { clearTimeout(slow); self.cards.forEach(function (c) { c.frame.classList.remove('loading'); }); });
  };
  Stage.prototype.region = function (c) {
    var s = this.s, cssW = c.zc.clientWidth || 200;
    var r = Math.max(8, Math.round(cssW / this.zoom));
    r = Math.min(r, s.w, s.h);
    var cx = this.center[0] * s.w, cy = this.center[1] * s.h;
    var x = Math.round(clamp(cx - r / 2, 0, s.w - r)), y = Math.round(clamp(cy - r / 2, 0, s.h - r));
    return { x: x, y: y, r: r };
  };
  Stage.prototype.draw = function () {
    var self = this, s = this.s;
    if (!s) return;
    this.cards.forEach(function (c) {
      var g = self.region(c);
      c.zb.style.left = (100 * g.x / s.w) + '%'; c.zb.style.top = (100 * g.y / s.h) + '%';
      c.zb.style.width = (100 * g.r / s.w) + '%'; c.zb.style.height = (100 * g.r / s.h) + '%';
      var showFull = self.phase && c.key !== 'full';
      c.lm.style.visibility = showFull ? 'hidden' : 'visible';
      c.tag.classList.toggle('show', !!showFull);
      if (c.kb) c.kb.style.visibility = showFull ? 'hidden' : 'visible';
      if (!self.src) return;
      var q = showFull ? 0 : QI[c.key];
      var ox = (q % 2) * s.w, oy = Math.floor(q / 2) * s.h;
      if (c.zc.width !== g.r) { c.zc.width = g.r; c.zc.height = g.r; }
      var ctx = c.zc.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      try { ctx.drawImage(self.src, ox + g.x, oy + g.y, g.r, g.r, 0, 0, g.r, g.r); } catch (e) { /* video not ready */ }
      if (self.isVideo) {
        var cv = c.cv.getContext('2d');
        try { cv.drawImage(self.src, ox, oy, s.w, s.h, 0, 0, s.w, s.h); } catch (e) { }
      }
    });
  };
  Stage.prototype.setFlicker = function (on) {
    var self = this;
    clearInterval(this.fl); this.phase = 0;
    if (on) this.fl = setInterval(function () { self.phase = 1 - self.phase; self.draw(); }, 480);
    this.draw();
  };

  /* ------------------------------------------------------------------ strength range with tick marks */
  function makeRange(input, ticksEl, n, keyFlags) {
    input.min = 0; input.max = n - 1; input.step = 1;
    ticksEl.innerHTML = '';
    for (var i = 0; i < n; i++) {
      var t = el('span', keyFlags[i] ? 'key' : '');
      t.style.left = (n > 1 ? 100 * i / (n - 1) : 0) + '%';
      ticksEl.appendChild(t);
    }
  }

  /* ------------------------------------------------------------------ call maps (teaser) */
  function cellState(cm, key, k, j) {
    if (key === 'full') return 'computed';
    if (key === 'sf') return cm.sf[k].indexOf(j) >= 0 ? 'computed' : 'grf';
    if (key === 'cache') return cm.cache_kinds[k] === 'F' ? 'computed' : 'cache';
    return cm.blend_keys.indexOf(j) >= 0 ? 'computed' : 'blend';
  }
  function drawCallmap(cv, cm, key, curJ) {
    var dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 260;
    var n = cm.n, T = cm.steps, cw = W / n, chh = Math.max(3, Math.min(8, cw * 0.62)), H = Math.round(chh * T + 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.height = H + 'px';
    var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    for (var k = 0; k < T; k++) {
      for (var j = 0; j < n; j++) {
        var st = cellState(cm, key, k, j);
        g.fillStyle = COL[st];
        g.globalAlpha = st === 'computed' ? 0.9 : (st === 'grf' ? 0.95 : 0.55);
        g.fillRect(j * cw + cw * 0.08, 1 + k * chh + chh * 0.1, cw * 0.84, chh * 0.8);
      }
    }
    g.globalAlpha = 1; g.strokeStyle = COL.cur; g.lineWidth = 1.5;
    g.strokeRect(curJ * cw + 0.75, 0.75, cw - 1.5, H - 1.5);
  }

  /* ------------------------------------------------------------------ teaser */
  function initTeaser() {
    var s = SLIDER['grag24-barn'], root = document.getElementById('teaser');
    if (!s || !root) return;
    var q = function (side, sel) { return root.querySelector('[data-side="' + side + '"] ' + sel); };
    var cards = [], maps = [];
    [['full', 'left'], ['sf', 'right']].forEach(function (p) {
      cards.push({ key: p[0], frame: q(p[1], '[data-frame]'), zc: q(p[1], '[data-zoom]') });
      maps.push(q(p[1], '[data-callmap]'));
    });
    var stage = new Stage(cards);
    stage.zoom = 1;                       // teaser: native-pixel crop (the viewer defaults to 2x)
    stage.setSlider(s);
    var range = document.getElementById('tRange'), out = document.getElementById('tOut');
    makeRange(range, document.getElementById('tTicks'), s.idx.length, s.idx.map(function () { return false; }));
    var pos = s.idx.indexOf(s.default); range.value = pos;
    var full = method(s, 'full');
    function callsHtml(key) {
      var m = method(s, key);
      if (key === 'full') return '<b>' + fmtCalls(m.calls) + '</b> model calls';
      return '<b>' + fmtCalls(m.calls) + '</b> calls &middot; <span class="fewer">' + (full.calls / m.calls).toFixed(1) + '&times; fewer</span>';
    }
    q('left', '[data-calls]').innerHTML = callsHtml('full');
    var right = 'sf', NAMES = { sf: 'SliderField (ours)', cache: 'FreqCa (step cache)', blend: 'Keyframes + latent blend' };
    var SNAMES = { sf: 'SliderField (ours)', cache: 'FreqCa', blend: 'KF + latent blend' };
    function legend() {
      var items = [['computed', 'network call'], ['grf', 'predicted by the random field'], ['cache', 'reused by the cache'], ['blend', 'blended after sampling']];
      var show = { computed: 1, grf: right === 'sf', cache: right === 'cache', blend: right === 'blend' };
      document.getElementById('tLegend').innerHTML = items.filter(function (it) { return show[it[0]]; }).map(function (it) {
        return '<span><i style="background:' + COL[it[0]] + '"></i>' + it[1] + '</span>';
      }).join('') + '<span><i style="background:transparent;border:1.5px solid ' + COL.cur + '"></i>current strength</span>' +
        '<span>one cell = one step of one frame = 2 model calls (true CFG)</span>';
    }
    function update() {
      var j = s.idx[+range.value];
      out.textContent = 's = ' + sval(s.values[+range.value]);
      stage.show(j);
      drawCallmap(maps[0], s.callmaps, 'full', j);
      drawCallmap(maps[1], s.callmaps, right, j);
    }
    function setRight(k) {
      right = k;
      q('right', '[data-name]').innerHTML = '<span class="nm-long">' + NAMES[k] + '</span><span class="nm-short">' + SNAMES[k] + '</span>';
      q('right', '[data-calls]').innerHTML = callsHtml(k);
      stage.setKey(cards[1], k);
      root.querySelectorAll('#tSeg button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-m') === k); });
      legend(); update();
    }
    root.querySelectorAll('#tSeg button').forEach(function (b) {
      b.addEventListener('click', function () { setRight(b.getAttribute('data-m')); });
    });
    range.addEventListener('input', update);
    window.addEventListener('resize', function () { update(); });
    setRight('sf');
    // preload: the two neighbouring strengths now, all strengths (nearest first) once the slider is used
    var order = s.idx.slice().sort(function (a, b) { return Math.abs(a - s.default) - Math.abs(b - s.default); });
    var urlsT = order.map(function (j) { return frameUrl(s, j); });
    loadImage(urlsT[0]).then(function () { preload(urlsT.slice(1, 3)); });
    onFirstUse(range, function () { preload(urlsT); });
  }

  /* ------------------------------------------------------------------ viewer */
  function initViewer() {
    var root = document.getElementById('vw');
    if (!root) return;
    var tabs = document.getElementById('vTabs'), pills = document.getElementById('vPills'), info = document.getElementById('vInfo');
    var title = document.getElementById('vTitle'), badges = document.getElementById('vBadges'), ranges = document.getElementById('vRanges');
    var panels = document.getElementById('vPanels'), foot = document.getElementById('vFoot');
    var flickBtn = document.getElementById('vFlicker'), playBtn = document.getElementById('vPlay');
    var cards = [];
    ORDER.forEach(function (key) {
      var card = el('div', 'mcard' + (key === 'sf' ? ' ours' : ''));
      var head = el('div', 'mhead'); var name = el('div', 'mname'); var stat = el('div', 'mstat');
      head.appendChild(name); head.appendChild(stat);
      var frame = el('div', 'frame'); var zc = el('canvas', 'zoomc'); var zl = el('div', 'zlabel');
      card.appendChild(head); card.appendChild(frame); card.appendChild(zc); card.appendChild(zl);
      panels.appendChild(card);
      cards.push({ key: key, frame: frame, zc: zc, name: name, stat: stat, zl: zl });
    });
    var stage = new Stage(cards);
    cards[3].kb = el('div', 'kbwrap'); cards[3].frame.appendChild(cards[3].kb);
    var video = el('video', 'layer'); video.muted = true; video.loop = true; video.playsInline = true;
    video.setAttribute('playsinline', ''); video.setAttribute('muted', ''); video.preload = 'auto';
    var cur = { setting: null, sid: {}, s: null, pos: null, playing: true };
    var rafId = null;

    D.settings.forEach(function (st) {
      var b = el('button', '', st.name); b.type = 'button'; b.setAttribute('role', 'tab');
      b.addEventListener('click', function () { selectSetting(st.key); });
      b.dataset.key = st.key; tabs.appendChild(b);
    });

    function selectSetting(key) {
      cur.setting = key;
      tabs.querySelectorAll('button').forEach(function (b) { var on = b.dataset.key === key; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
      var st = SETTING[key];
      info.innerHTML = '<b>' + st.model + '</b> &middot; ' + st.steps + ' &middot; ' + st.frames + ' &middot; main speed-up ' + st.speed;
      foot.textContent = st.cache_note || '';
      var list = D.sliders.filter(function (s) { return s.setting === key; });
      pills.innerHTML = '';
      list.forEach(function (s) {
        var b = el('button', '', s.short); b.type = 'button'; b.dataset.sid = s.sid;
        b.addEventListener('click', function () { selectSlider(s.sid); });
        pills.appendChild(b);
      });
      selectSlider(cur.sid[key] || list[0].sid);
    }

    function stopVideo() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      video.pause(); video.removeAttribute('src'); try { video.load(); } catch (e) { }
      if (video.parentNode) video.parentNode.removeChild(video);
    }

    function selectSlider(sid) {
      var s = SLIDER[sid]; cur.sid[s.setting] = sid; cur.s = s;
      pills.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.sid === sid); });
      var instr = s.setting === 'grag8' || s.setting === 'grag24' || s.setting === 'unislider';
      title.textContent = instr ? 'Edit: \u201c' + s.title + '\u201d' : s.title;
      var bd = '';
      if (s.sid === 'grag24-barn') bd = '<span class="tag">illustration on a stock photo, not a test slider</span><span class="tag">photo: Pietro De Grandi / Unsplash</span>';
      else if (s.sid === 'faces-smile-wrinkles') bd = '<span class="tag">illustration on a real photograph, not a test slider</span><span class="tag">photo: gill_penney / Flickr, CC BY 2.0 (FFHQ)</span>';
      else if (s.setting === 'faces') bd = '<span class="tag">synthetic face</span>';
      else bd = '<span class="tag">test slider</span>';
      badges.innerHTML = bd;
      keepOnly(['assets/sliders/' + sid + '/', 'assets/sliders/grag24-barn/']);
      stopVideo();
      var isVideo = s.kind === 'video';
      stage.setSlider(s, isVideo);
      playBtn.classList.toggle('d-none', !isVideo);
      // method headers
      var full = method(s, 'full');
      cards.forEach(function (c) {
        var m = method(s, c.key);
        var nm = methodName(s, c.key), sh = SHORT[c.key] || nm;
        c.name.innerHTML = '<span class="nm-long">' + nm + '</span><span class="nm-short">' + (c.key === 'cache' ? nm : sh) + '</span>';
        if (c.key === 'full') c.stat.innerHTML = '<b>' + fmtCalls(m.calls) + '</b> model calls<br><span class="ref">reference</span>';
        else c.stat.innerHTML = '<b>' + fmtCalls(m.calls) + '</b> calls &middot; ' + (full.calls / m.calls).toFixed(1) + '&times; fewer<br>' +
          '<span title="mean DreamSim distance to the full slider over this slider\'s frames">DreamSim <b>' + fmtDS(m.ds) + '</b></span>';
        c.zl.textContent = stage.zoom + '\u00d7 zoom';
      });
      // ranges
      ranges.innerHTML = '';
      if (s.kind === 'grid') {
        var r1 = rangeRow('Rows: ' + s.row_attr, s.rows.length, s.rows.map(function (r) { return s.key_rows.indexOf(r) >= 0; }));
        var r2 = rangeRow('Columns: ' + s.col_attr, s.cols.length, s.cols.map(function (c) { return s.key_cols.indexOf(c) >= 0; }));
        r1.input.value = s.rows.indexOf(s.default[0]); r2.input.value = s.cols.indexOf(s.default[1]);
        var upd = function () {
          var ri = +r1.input.value, ci = +r2.input.value;
          r1.out.textContent = 's = ' + sval(s.row_values[ri]); r2.out.textContent = 's = ' + sval(s.col_values[ci]);
          showPos([s.rows[ri], s.cols[ci]]);
        };
        r1.input.addEventListener('input', upd); r2.input.addEventListener('input', upd); upd();
        var R = s.rows, C = s.cols, d0 = s.default;
        var urls = [];
        R.forEach(function (r) { C.forEach(function (c) { urls.push([r, c]); }); });
        urls.sort(function (a, b) { return (Math.abs(a[0] - d0[0]) + Math.abs(a[1] - d0[1])) - (Math.abs(b[0] - d0[0]) + Math.abs(b[1] - d0[1])); });
        var urlsG = urls.map(function (p) { return frameUrl(s, p); });
        loadImage(urlsG[0]).then(function () { preload(urlsG.slice(1, 5)); });
        onFirstUse(r1.input, function () { preload(urlsG); }); onFirstUse(r2.input, function () { preload(urlsG); });
      } else {
        var rr = rangeRow('Edit strength', s.idx.length, s.idx.map(function (j) { return s.keys.indexOf(j) >= 0; }));
        rr.input.value = s.idx.indexOf(s.default);
        var upd1 = function () {
          var i = +rr.input.value; rr.out.textContent = 's = ' + sval(s.values[i]); showPos(s.idx[i]);
        };
        rr.input.addEventListener('input', upd1); upd1();
        if (!isVideo) {
          var order = s.idx.slice().sort(function (a, b) { return Math.abs(a - s.default) - Math.abs(b - s.default); });
          var urls1 = order.map(function (j) { return frameUrl(s, j); });
          loadImage(urls1[0]).then(function () { preload(urls1.slice(1, 3)); });
          onFirstUse(rr.input, function () { preload(urls1); });
        }
      }
      stage.setFlicker(flickBtn.classList.contains('on'));
    }

    function rangeRow(label, n, keyFlags) {
      var row = el('div', 'strength-ctl'); var lb = el('span', 'lbl', label);
      var wrap = el('div', 'range-wrap'); var input = el('input', 'sfr'); input.type = 'range'; input.setAttribute('aria-label', label);
      var ticks = el('div', 'ticks'); wrap.appendChild(input); wrap.appendChild(ticks);
      var out = el('span', 'out');
      row.appendChild(lb); row.appendChild(wrap); row.appendChild(out); ranges.appendChild(row);
      makeRange(input, ticks, n, keyFlags);
      return { input: input, out: out };
    }

    function blendBadge(s, pos) {
      var key;
      if (s.kind === 'grid') key = s.key_rows.indexOf(pos[0]) >= 0 && s.key_cols.indexOf(pos[1]) >= 0;
      else key = s.keys.indexOf(pos) >= 0;
      return key ? '<span class="kbadge key">keyframe</span>' : '<span class="kbadge mid">between keyframes</span>';
    }

    function showPos(pos) {
      var s = cur.s; cur.pos = pos;
      cards[3].kb.innerHTML = blendBadge(s, pos);
      if (s.kind === 'video') return showVideo(pos);
      stage.show(pos);
    }

    function showVideo(j) {
      var s = cur.s, url = frameUrl(s, j);
      var t = video.currentTime || (s.start_frame || 0) / s.fps;
      if (!video.parentNode) cards[0].frame.insertBefore(video, cards[0].frame.firstChild);
      cards.forEach(function (c) { c.frame.classList.add('loading'); });
      stage.src = null;
      video.src = url;
      var tok = ++stage.token;
      video.onloadeddata = function () {
        if (tok !== stage.token) return;
        try { video.currentTime = Math.min(t, (video.duration || 99) - 0.01); } catch (e) { }
        stage.src = video;
        cards.forEach(function (c) { c.frame.classList.remove('loading'); });
        if (cur.playing) { var p = video.play(); if (p && p.catch) p.catch(function () { }); }
        loop();
      };
      video.load();
    }
    function loop() {
      if (rafId) cancelAnimationFrame(rafId);
      var tick = function () { stage.draw(); rafId = requestAnimationFrame(tick); };
      rafId = requestAnimationFrame(tick);
    }
    playBtn.addEventListener('click', function () {
      cur.playing = !cur.playing;
      if (cur.playing) { var p = video.play(); if (p && p.catch) p.catch(function () { }); } else video.pause();
      playBtn.classList.toggle('on', !cur.playing);
      playBtn.innerHTML = cur.playing ? '<i class="fas fa-pause"></i> Pause' : '<i class="fas fa-play"></i> Play';
    });
    flickBtn.addEventListener('click', function () {
      var on = !flickBtn.classList.contains('on');
      flickBtn.classList.toggle('on', on); flickBtn.setAttribute('aria-pressed', on);
      stage.setFlicker(on);
    });
    document.querySelectorAll('#vZoom button').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('#vZoom button').forEach(function (x) { x.classList.toggle('on', x === b); });
        stage.zoom = +b.getAttribute('data-z');
        cards.forEach(function (c) { c.zl.textContent = stage.zoom + '\u00d7 zoom'; });
        stage.draw();
      });
    });
    selectSetting(D.settings[0].key);
  }

  /* ------------------------------------------------------------------ misc */
  function initNav() {
    var nav = document.getElementById('nav'), btn = document.getElementById('navToggle');
    btn.addEventListener('click', function () { var o = nav.classList.toggle('open'); btn.setAttribute('aria-expanded', o); });
    nav.querySelectorAll('.nav-link').forEach(function (a) { a.addEventListener('click', function () { nav.classList.remove('open'); }); });
  }
  function initBib() {
    var b = document.getElementById('bibCopy'), pre = document.getElementById('bib');
    if (!b) return;
    b.addEventListener('click', function () {
      var txt = pre.textContent.replace(/^Copy|^Copied/, '').trim();
      var done = function () { b.textContent = 'Copied'; b.classList.add('done'); setTimeout(function () { b.textContent = 'Copy'; b.classList.remove('done'); }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, done); else done();
    });
  }

  initNav(); initBib(); initTeaser();
  // the viewer starts loading when it comes close to the viewport
  var vw = document.getElementById('viewer');
  if ('IntersectionObserver' in window && vw) {
    var started = false;
    var io = new IntersectionObserver(function (es) {
      if (!started && es.some(function (e) { return e.isIntersecting; })) { started = true; io.disconnect(); initViewer(); }
    }, { rootMargin: '600px 0px' });
    io.observe(vw);
  } else initViewer();
})();
