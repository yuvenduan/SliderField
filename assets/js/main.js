/* SliderField project page: interactive demo (full slider vs SliderField), navigation and BibTeX copy.
   Each frame file is a 1x2 sprite at native resolution: [full slider | SliderField]. A panel shows one half of it
   (a browser-scaled <img>, or a canvas for video); the zoom crops are canvases drawn with nearest-neighbour upsampling. */
(function () {
  'use strict';
  var D = window.SF_DATA;
  var COL = { full: 0, sf: 1 };            // sprite column of each method
  var FLICKER_MS = 480;
  var ZOOM_ASPECT = 0.625;                 // zoom crop height / width

  function $(id) { return document.getElementById(id); }
  function pad(j) { return (j < 10 ? '0' : '') + j; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function fmtCalls(c) { return Math.round(c).toLocaleString('en-US'); }
  function sval(v) { return v.toFixed(2); }
  function frameUrl(s, pos) {
    var base = 'assets/demo/' + s.sid + '/';
    if (s.kind === 'grid') return base + 'r' + pos[0] + 'c' + pos[1] + '.webp';
    return base + pad(pos) + (s.kind === 'video' ? '.mp4' : '.webp');
  }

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
  function keepOnly(prefix) {          // drop the images of sliders that are no longer shown
    cache.forEach(function (v, k) { if (k.indexOf(prefix) !== 0) cache.delete(k); });
  }
  var queue = [], busy = false;
  function preload(urls) {             // sequential, replaces any pending queue
    queue = urls.slice();
    if (busy) return;
    busy = true;
    (function next() {
      if (!queue.length) { busy = false; return; }
      loadImage(queue.shift()).then(next, next);
    })();
  }
  function onFirstUse(input, fn) {
    var done = false, go = function () { if (!done) { done = true; fn(); } };
    ['pointerdown', 'focus', 'input', 'touchstart'].forEach(function (ev) { input.addEventListener(ev, go, { once: true, passive: true }); });
  }
  function nearestFirst(list, dist) { return list.slice().sort(function (a, b) { return dist(a) - dist(b); }); }

  /* ------------------------------------------------------------------ demo */
  function initDemo() {
    var root = $('demoRoot');
    if (!root || !D) return;
    var tabs = $('dTabs'), title = $('dTitle'), info = $('dInfo'), ranges = $('dRanges'), stage = $('dStage');
    var flickBtn = $('dFlicker'), playBtn = $('dPlay');
    var SETTING = {}; D.settings.forEach(function (x) { SETTING[x.key] = x; });
    var st = { s: null, src: null, center: [0.5, 0.5], zoom: 2, phase: 0, token: 0, playing: true, fl: null, raf: null };
    var video = el('video', 'vsrc'); video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'auto';
    video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('aria-hidden', 'true');
    root.appendChild(video);

    var drag = false;
    var cards = ['full', 'sf'].map(function (key) {
      var p = root.querySelector('.panel[data-key="' + key + '"]');
      var c = { key: key, frame: p.querySelector('.frame'), zc: p.querySelector('.zoomc'), calls: p.querySelector('.pcalls') };
      c.img = el('img', 'sprite'); c.img.alt = D.method_names[key]; c.img.draggable = false;
      c.cv = el('canvas', 'vcanvas d-none');
      c.box = el('div', 'zbox'); c.tag = el('div', 'ftag', 'Full slider');
      [c.img, c.cv, c.box, c.tag].forEach(function (x) { c.frame.appendChild(x); });
      var pick = function (e) {
        var r = c.frame.getBoundingClientRect();
        st.center = [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
        draw();
      };
      c.frame.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse') { drag = pick; pick(e); e.preventDefault(); } });
      c.frame.addEventListener('click', function (e) { if (e.pointerType !== 'mouse') pick(e); });   // touch: tap, no drag (keeps scrolling)
      return c;
    });
    window.addEventListener('pointermove', function (e) { if (drag) drag(e); });
    window.addEventListener('pointerup', function () { drag = false; });

    /* zoom region in image pixels: the crop canvas is as wide as the panel, one image pixel = zoom x zoom CSS pixels */
    function region(c) {
      var s = st.s, cw = c.zc.clientWidth || 300;
      var w = Math.min(s.w, Math.max(8, Math.round(cw / st.zoom)));
      var h = Math.min(s.h, Math.max(8, Math.round(w * ZOOM_ASPECT)));
      var x = Math.round(clamp(st.center[0] * s.w - w / 2, 0, s.w - w));
      var y = Math.round(clamp(st.center[1] * s.h - h / 2, 0, s.h - h));
      return { x: x, y: y, w: w, h: h };
    }
    function draw() {
      var s = st.s;
      if (!s) return;
      cards.forEach(function (c) {
        var g = region(c);
        c.box.style.left = (100 * g.x / s.w) + '%'; c.box.style.top = (100 * g.y / s.h) + '%';
        c.box.style.width = (100 * g.w / s.w) + '%'; c.box.style.height = (100 * g.h / s.h) + '%';
        var showFull = st.phase === 1 && c.key === 'sf';
        var q = showFull ? COL.full : COL[c.key];
        c.tag.classList.toggle('show', showFull);
        c.img.style.transform = 'translateX(' + (-50 * q) + '%)';
        if (c.zc.width !== g.w || c.zc.height !== g.h) { c.zc.width = g.w; c.zc.height = g.h; }
        if (!st.src) return;
        var ctx = c.zc.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        try { ctx.drawImage(st.src, q * s.w + g.x, g.y, g.w, g.h, 0, 0, g.w, g.h); } catch (e) { /* video frame not ready */ }
        if (s.kind === 'video') {
          try { c.cv.getContext('2d').drawImage(st.src, q * s.w, 0, s.w, s.h, 0, 0, s.w, s.h); } catch (e) { }
        }
      });
    }
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { draw(); });
      cards.forEach(function (c) { ro.observe(c.zc); });
    } else window.addEventListener('resize', draw);

    function loading(on) { cards.forEach(function (c) { c.frame.classList.toggle('loading', on); }); }

    function showImage(pos) {
      var s = st.s, url = frameUrl(s, pos), t = ++st.token;
      var slow = setTimeout(function () { loading(true); }, 120);
      loadImage(url).then(function (im) {
        clearTimeout(slow);
        if (t !== st.token) return;
        st.src = im;
        cards.forEach(function (c) { c.img.src = url; });
        loading(false);
        draw();
      }, function () { clearTimeout(slow); loading(false); });
    }

    function showVideo(j) {
      var s = st.s, url = frameUrl(s, j), t = ++st.token;
      var time = video.currentTime || (s.start_frame || 0) / s.fps;    // keep the clip time when the strength changes
      loading(true);
      st.src = null;                     // the canvases keep the last frame until the new clip is ready
      video.onloadeddata = function () {
        if (t !== st.token) return;
        try { video.currentTime = Math.min(time, (video.duration || 99) - 0.01); } catch (e) { }
        st.src = video;
        loading(false);
        if (st.playing) { var p = video.play(); if (p && p.catch) p.catch(function () { }); }
        if (!st.raf) loop();
      };
      video.src = url;
      video.load();
    }
    function loop() {
      st.raf = requestAnimationFrame(function tick() { draw(); st.raf = requestAnimationFrame(tick); });
    }
    function stopVideo() {
      if (st.raf) { cancelAnimationFrame(st.raf); st.raf = null; }
      video.onloadeddata = null;
      video.pause(); video.removeAttribute('src');
      try { video.load(); } catch (e) { }
    }
    function show(pos) { if (st.s.kind === 'video') showVideo(pos); else showImage(pos); }

    function rangeRow(label, values, start, onInput) {
      var row = el('div', 'strength-ctl'), lb = el('span', 'lbl', label);
      var wrap = el('div', 'range-wrap'), input = el('input', 'sfr'), ticks = el('div', 'ticks'), out = el('span', 'out');
      input.type = 'range'; input.min = 0; input.max = values.length - 1; input.step = 1; input.value = start;
      input.setAttribute('aria-label', label);
      for (var i = 0; i < values.length; i++) {
        var t = el('span'); t.style.left = (values.length > 1 ? 100 * i / (values.length - 1) : 0) + '%'; ticks.appendChild(t);
      }
      wrap.appendChild(input); wrap.appendChild(ticks);
      row.appendChild(lb); row.appendChild(wrap); row.appendChild(out); ranges.appendChild(row);
      var upd = function () { out.textContent = 's = ' + sval(values[+input.value]); onInput(); };
      input.addEventListener('input', upd);
      return { input: input, upd: upd };
    }

    function selectSetting(key) {
      var s = D.sliders.filter(function (x) { return x.setting === key; })[0], set = SETTING[key];
      tabs.querySelectorAll('button').forEach(function (b) {
        var on = b.dataset.key === key; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1;
      });
      stopVideo();
      keepOnly('assets/demo/' + s.sid + '/');
      st.s = s; st.src = null; st.center = s.zoom_center.slice(); st.token++;
      var isVideo = s.kind === 'video';
      title.textContent = s.kind === 'image' && s.setting === 'unislider' ? 'Edit: “' + s.title + '”' : s.title;
      info.innerHTML = set.model + ' &middot; ' + set.steps + ' &middot; ' + set.frames + ' &middot; ' +
        (s.illustration ? 'illustration on a real photograph (credits below)' : 'test slider');
      var full = s.methods[0], sf = s.methods[1];
      cards[0].calls.innerHTML = '<b>' + fmtCalls(full.calls) + '</b> model calls';
      cards[1].calls.innerHTML = '<b>' + fmtCalls(sf.calls) + '</b> calls &middot; ' + (full.calls / sf.calls).toFixed(1) + '&times; fewer';
      stage.style.maxWidth = (2 * s.w + 16) + 'px';      // never upscale a frame beyond its native width
      cards.forEach(function (c) {
        c.frame.style.aspectRatio = s.w + ' / ' + s.h;
        c.img.removeAttribute('src');
        c.img.classList.toggle('d-none', isVideo); c.cv.classList.toggle('d-none', !isVideo);
        if (isVideo) { c.cv.width = s.w; c.cv.height = s.h; c.cv.getContext('2d').clearRect(0, 0, s.w, s.h); }
        c.zc.getContext('2d').clearRect(0, 0, c.zc.width, c.zc.height);
      });
      playBtn.classList.toggle('d-none', !isVideo);
      ranges.innerHTML = '';
      preload([]);                       // drop the previous slider's pending preloads
      var urls;
      if (s.kind === 'grid') {
        var r1, r2;
        var updG = function () { if (r1 && r2) show([s.rows[+r1.input.value], s.cols[+r2.input.value]]); };
        r1 = rangeRow(s.row_label, s.row_values, s.rows.indexOf(s.default[0]), updG);
        r2 = rangeRow(s.col_label, s.col_values, s.cols.indexOf(s.default[1]), updG);
        r1.upd(); r2.upd();
        var cells = [];
        s.rows.forEach(function (r) { s.cols.forEach(function (c) { cells.push([r, c]); }); });
        urls = nearestFirst(cells, function (p) { return Math.abs(p[0] - s.default[0]) + Math.abs(p[1] - s.default[1]); })
          .map(function (p) { return frameUrl(s, p); });
        [r1, r2].forEach(function (r) { onFirstUse(r.input, function () { preload(urls); }); });
      } else {
        var rr = rangeRow('Strength', s.values, s.idx.indexOf(s.default), function () { show(s.idx[+rr.input.value]); });
        rr.upd();
        if (!isVideo) {
          urls = nearestFirst(s.idx, function (j) { return Math.abs(j - s.default); }).map(function (j) { return frameUrl(s, j); });
          onFirstUse(rr.input, function () { preload(urls); });
        }
      }
      if (urls) loadImage(urls[0]).then(function () { preload(urls.slice(1, 5)); }, function () { });
      draw();
    }

    D.settings.forEach(function (x) {
      var b = el('button', '', x.name); b.type = 'button'; b.dataset.key = x.key;
      b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'demoRoot');
      b.addEventListener('click', function () { if (!b.classList.contains('on')) selectSetting(x.key); });
      tabs.appendChild(b);
    });
    tabs.addEventListener('keydown', function (e) {         // arrow keys move between tabs
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var bs = Array.prototype.slice.call(tabs.querySelectorAll('button')), i = bs.indexOf(document.activeElement);
      if (i < 0) return;
      var n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
      n.focus(); n.click(); e.preventDefault();
    });

    playBtn.addEventListener('click', function () {
      st.playing = !st.playing;
      if (st.playing) { var p = video.play(); if (p && p.catch) p.catch(function () { }); } else video.pause();
      playBtn.classList.toggle('on', !st.playing); playBtn.setAttribute('aria-pressed', !st.playing);
      playBtn.innerHTML = st.playing ? '<i class="fas fa-pause"></i> Pause' : '<i class="fas fa-play"></i> Play';
    });
    flickBtn.addEventListener('click', function () {
      var on = !flickBtn.classList.contains('on');
      flickBtn.classList.toggle('on', on); flickBtn.setAttribute('aria-pressed', on);
      clearInterval(st.fl); st.phase = 0;
      if (on) st.fl = setInterval(function () { st.phase = 1 - st.phase; draw(); }, FLICKER_MS);
      draw();
    });
    root.querySelectorAll('#dZoom button').forEach(function (b) {
      b.addEventListener('click', function () {
        root.querySelectorAll('#dZoom button').forEach(function (x) { x.classList.toggle('on', x === b); });
        st.zoom = +b.getAttribute('data-z');
        draw();
      });
    });
    selectSetting(D.settings[0].key);
  }

  /* ------------------------------------------------------------------ navigation, BibTeX */
  function initNav() {
    var nav = $('nav'), btn = $('navToggle');
    btn.addEventListener('click', function () { var o = nav.classList.toggle('open'); btn.setAttribute('aria-expanded', o); });
    nav.querySelectorAll('.sf-menu a').forEach(function (a) {
      a.addEventListener('click', function () { nav.classList.remove('open'); btn.setAttribute('aria-expanded', false); });
    });
  }
  function initBib() {
    var b = $('bibCopy'), pre = $('bib');
    if (!b) return;
    b.addEventListener('click', function () {
      var txt = pre.textContent.replace(/^Copy|^Copied/, '').trim();
      var done = function () { b.textContent = 'Copied'; b.classList.add('done'); setTimeout(function () { b.textContent = 'Copy'; b.classList.remove('done'); }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, done); else done();
    });
  }

  initNav(); initBib(); initDemo();
})();
