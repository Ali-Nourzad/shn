/* قالب‌های تعاملی محتوا: ویدیو، معما، یادداشت، سوال، نظرسنجی (نمایش برای کاربر) */
(function () {
  'use strict';
  var S = window.SHN, esc = S.esc, sb = S.sb;
  var T = window.SHN_TPL = {};
  var QTYPES = { one: 'تک‌گزینه‌ای', many: 'چندگزینه‌ای', text: 'متنی', rate: 'امتیاز ۱ تا ۵' };
  S.QTYPES = QTYPES;

  function br(t) { return esc(t).replace(/\n/g, '<br>'); }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function numB(it) { return it.num !== null && it.num !== undefined ? '<span class="num">' + S.toFa(it.num) + '</span>' : ''; }
  (function () { if (!document.getElementById('videoCss')) { var l = document.createElement('link'); l.id = 'videoCss'; l.rel = 'stylesheet'; l.href = '/css/video.css?v=48'; document.head.appendChild(l); } })();
  var uidP = null;
  function myId() { return uidP || (uidP = S.getSession().then(function (s) { return s && s.user ? s.user.id : null; })); }
  function readonly() { return !!window.SHN_PREVIEW; }
  function say(box, text, type) { box.className = 'tpl-msg ' + (type || ''); box.textContent = text || ''; }

  /* ---------- ویدیو ---------- */
  function videoSrc(it) {
    var u = S.safeUrl(it.media, true) || S.safeUrl(it.url);
    if (!u) return null;
    var m = u.match(/(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([\w-]{11})/i);
    if (m) return { frame: 'https://www.youtube-nocookie.com/embed/' + m[1] };
    m = u.match(/aparat\.com\/v\/([\w]+)/i);
    if (m) return { frame: 'https://www.aparat.com/video/video/embed/videohash/' + m[1] + '/vt/frame', hash: m[1] };
    return { file: u };
  }
  /* ---------- ابزارهای ویدیو: کپی لینک، دانلود، برش ---------- */
  function ic(n) { return window.ic ? window.ic(n) : ''; }
  function copyText(t) {
    var done = function () { S.toast('لینک کپی شد.', 'success'); };
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(done, fallback); } else fallback();
    function fallback() { var x = document.createElement('textarea'); x.value = t; x.style.position = 'fixed'; x.style.opacity = '0'; document.body.appendChild(x); x.select(); try { document.execCommand('copy'); done(); } catch (e) { S.toast('کپی نشد.', 'error'); } x.remove(); }
  }
  async function downloadVideo(u, title) {
    var ext = ((u.split('?')[0].split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5)) || 'mp4';
    var name = (title || 'video').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) + '.' + ext;
    S.toast('دانلود شروع شد…', 'success');
    try {
      var r = await fetch(u); if (!r.ok) throw new Error('x');
      var bl = await r.blob(), a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    } catch (e) { window.open(u, '_blank', 'noopener'); }
  }
  function fmtT(sec) { sec = Math.max(0, Math.round(sec * 10) / 10); var m = Math.floor(sec / 60), r = sec - m * 60; var rs = (Math.round(r * 10) / 10).toString(); if (r < 10) rs = '0' + rs; return S.toFa(m + ':' + rs); }
  function parseT(v) {
    v = S.faDigits(String(v || '').trim()).replace(/٫/g, '.').replace(/،/g, '.'); if (!v) return NaN;
    if (v.indexOf(':') >= 0) { var p = v.split(':'); var n = 0; for (var i = 0; i < p.length; i++) { var x = parseFloat(p[i]); if (isNaN(x)) return NaN; n = n * 60 + x; } return n; }
    return parseFloat(v);
  }
  function ytFrame(base, st, en) { return base + '?start=' + Math.floor(st) + (en ? '&end=' + Math.ceil(en) : '') + '&rel=0'; }
  function canClip(src) { return !!src; }
  function isYT(src) { return !!(src && src.frame && /youtube/.test(src.frame)); }
  function srcLabel(src, it) { if (src.frame) return isYT(src) ? 'یوتیوب' : 'آپارات'; return S.safeUrl(it.media, true) ? 'فایل آپلودی' : 'لینک مستقیم'; }

  /* ---------- دریافت فایل مستقیم ویدیوی آپارات (اگر آپارات اجازه بدهد) ---------- */
  var aparatCache = {};
  function resolveAparat(hash) {
    if (aparatCache[hash]) return aparatCache[hash];
    aparatCache[hash] = (async function () {
      var api = 'https://www.aparat.com/api/fa/v1/video/video/show/videohash/' + hash;
      /* آپارات CORS را نمی‌دهد؛ پس اول مستقیم، بعد از طریق پراکسی‌های عمومی CORS (فقط برای خواندن JSON کوچک) */
      var tries = [api, 'https://api.allorigins.win/raw?url=' + encodeURIComponent(api)];
      for (var k = 0; k < tries.length; k++) {
        try {
          var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 5000);
          var r = await fetch(tries[k], { signal: ctl.signal }); clearTimeout(tm);
          if (!r.ok) continue; var j = await r.json(), at = j && j.data && j.data.attributes, best = null, bq = -1;
          var all = (at && at.file_link_all) || []; if (!all.length && at && at.file_link) all = [{ profile: 'x', urls: [at.file_link] }];
          all.forEach(function (f) { var qn = parseInt(String(f.profile).replace(/\D/g, ''), 10) || 0, u = (f.urls || [])[0]; if (u && /^https?:/.test(u) && qn <= 720 && qn >= bq) { bq = qn; best = u; } });
          if (!best && all.length) best = (all[0].urls || [])[0] || null;
          console.info('[aparat] proxy ok but no mp4 link in response');
          if (best) return best;
        } catch (e) { console.info('[aparat] attempt ' + (k + 1) + ' failed: ' + (e && e.message)); }
      }
      return null;
    })();
    aparatCache[hash].then(function (u) { if (!u) delete aparatCache[hash]; });
    return aparatCache[hash];
  }

  /* بررسی اینکه فایل ویدیو واقعاً در مرورگر باز می‌شود (آپارات گاهی لینک را برای سایت دیگر نمی‌دهد) */
  function probeFile(url, ms) {
    return new Promise(function (res) {
      var v = document.createElement('video'), done = false, to;
      function fin(ok) { if (done) return; done = true; clearTimeout(to); v.removeAttribute('src'); try { v.load(); } catch (e) {} res(ok); }
      v.preload = 'metadata'; v.muted = true;
      v.addEventListener('loadedmetadata', function () { fin(v.duration > 0 && isFinite(v.duration)); });
      v.addEventListener('error', function () { fin(false); });
      to = setTimeout(function () { fin(false); }, ms || 9000); v.src = url;
    });
  }

  /* پخش‌کننده‌ی کلیپ با نوار زمانِ نسبی: ثانیه‌ی ۰ = شروع کلیپ */
  function trimBar(v, getSt, getEn, host) {
    var bar = document.createElement('div'); bar.className = 'tp-bar';
    bar.innerHTML = '<button type="button" class="tp-pl" aria-label="پخش">' + ic('play') + '</button><input type="range" class="tp-rg" min="0" max="1000" value="0"><span class="tp-t">۰:۰۰ / ۰:۰۰</span><button type="button" class="tp-fs" aria-label="تمام‌صفحه">' + ic('expand') + '</button>';
    var pl = bar.querySelector('.tp-pl'), rg = bar.querySelector('.tp-rg'), tt = bar.querySelector('.tp-t'), fs = bar.querySelector('.tp-fs'), drag = false;
    function len() { return Math.max(0.1, getEn() - getSt()); }
    function upd() { var rel = Math.max(0, Math.min(len(), v.currentTime - getSt())); if (!drag) rg.value = String(Math.round(rel / len() * 1000)); tt.textContent = fmtT(rel) + ' / ' + fmtT(len()); pl.innerHTML = ic(v.paused ? 'play' : 'pause'); }
    function toggle() { if (v.paused) { if (v.currentTime < getSt() - 0.2 || v.currentTime >= getEn() - 0.1) v.currentTime = getSt(); v.play(); } else v.pause(); }
    pl.onclick = toggle; v.addEventListener('click', toggle);
    rg.addEventListener('input', function () { drag = true; v.currentTime = getSt() + rg.value / 1000 * len(); upd(); });
    rg.addEventListener('change', function () { drag = false; });
    fs.onclick = function () { var el = host || v.parentNode; if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen(); };
    v.addEventListener('timeupdate', function () { if (v.currentTime >= getEn()) { v.pause(); v.currentTime = getSt(); } upd(); });
    v.addEventListener('play', upd); v.addEventListener('pause', upd); v.addEventListener('loadedmetadata', function () { if (v.currentTime < getSt()) v.currentTime = getSt(); upd(); });
    upd(); return { bar: bar, update: upd };
  }

  /* پخش‌کننده‌ی کلیپ: فقط بازه‌ی انتخاب‌شده پخش می‌شود */
  function clipPlayer(src, st, en, title) {
    var host = document.createElement('div'); host.className = 'v-host';
    function mountFile(url) {
      host.innerHTML = ''; var v = document.createElement('video'); v.preload = 'metadata'; v.setAttribute('playsinline', ''); v.src = url + '#t=' + st + ',' + en;
      host.appendChild(v); var t = trimBar(v, function () { return st; }, function () { return en; }, host); host.appendChild(t.bar);
    }
    function mountFrame() {
      host.innerHTML = ''; var f = document.createElement('iframe'); f.allowFullscreen = true; f.loading = 'lazy'; f.title = title || 'کلیپ';
      f.src = isYT(src) ? ytFrame(src.frame, st, en) : src.frame + '?t=' + Math.floor(st); host.appendChild(f);
    }
    if (src.file) mountFile(src.file);
    else if (src.hash) { host.innerHTML = '<div class="v-none"><span>در حال آماده‌سازی کلیپ…</span></div>'; resolveAparat(src.hash).then(function (u) { return u ? probeFile(u).then(function (ok) { return ok ? u : null; }) : null; }).then(function (u) { if (u) mountFile(u); else mountFrame(); }); }
    else mountFrame();
    return host;
  }

  /* ---------- پخش‌کننده‌ی یوتیوب با API (برای دانستن مدت و جابه‌جایی) ---------- */
  var ytLoading = null;
  function loadYT() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (ytLoading) return ytLoading;
    ytLoading = new Promise(function (res, rej) {
      var prevCb = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (prevCb) try { prevCb(); } catch (e) {} res(); };
      var sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; sc.onerror = function () { ytLoading = null; rej(new Error('yt')); };
      document.head.appendChild(sc); setTimeout(function () { if (!(window.YT && window.YT.Player)) { ytLoading = null; rej(new Error('yt-timeout')); } }, 9000);
    });
    return ytLoading;
  }

  function niceStep(dur, px) { var steps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600], want = dur / Math.max(2, px / 70); for (var i = 0; i < steps.length; i++) if (steps[i] >= want) return steps[i]; return 3600; }

  function openCut(it, src) {
    if (src.hash && !src.file) { S.toast('در حال آماده‌سازی ویدیو برای برش (تا چند ثانیه)…', 'success'); resolveAparat(src.hash).then(function (u) { return u ? probeFile(u).then(function (ok) { return ok ? u : null; }) : null; }).then(function (u) { openCutReal(it, u ? { file: u, hash: src.hash, frame: src.frame } : src, !u); }); return; }
    openCutReal(it, src, false);
  }
  function openCutReal(it, src, aparatFailed) {
    var isFile = !!src.file, gen = !isFile && !isYT(src), ro = readonly(), st = 0, en = 0, dur = 0, timer = null, vEl = null, yt = null, rangePlay = false, lastSeek = 0, playing = false;
    var MIN = 0.5;
    var body = document.createElement('div'); body.className = 'cut';
    body.innerHTML = '<div class="ed-prev" id="cPrev"></div>' +
      '<div class="ed-panel">' +
        '<div class="ed-bar"><button type="button" class="ed-play" id="cPlay" aria-label="پخش بازه">' + ic('play') + '</button><span class="ed-cur" id="cCur">0:00 / 0:00</span><input type="range" id="cRel" class="ed-rel" min="0" max="1000" value="0">' +
        '<button type="button" class="btn sm ghost" id="cSetS">شروع از اینجا</button><button type="button" class="btn sm ghost" id="cSetE">پایان اینجا</button>' +
        '<span class="ed-keys"><kbd>Space</kbd> پخش · <kbd>I</kbd> شروع · <kbd>O</kbd> پایان</span></div>' +
        '<div class="tl-wrap" id="tlW"><div class="tl-load">در حال بارگذاری ویدیو…</div></div>' +
        '<div class="ed-times" id="tlI" hidden></div>' +
      '</div>' +
      '<details class="cut-fine" id="cFine"><summary>ورود دقیق زمان (اختیاری)</summary><div class="cut-row">' +
      '<label class="field"><span>از ثانیه</span><input id="cS" class="ltr" inputmode="decimal" placeholder="0" value="0"></label>' +
      '<label class="field"><span>تا ثانیه</span><input id="cE" class="ltr" inputmode="decimal" placeholder="30"></label></div></details>' +
      '<label class="field"><span>نام کلیپ</span><input id="cN" maxlength="120" placeholder="مثلاً گل اول بازی" autocomplete="off"></label>' +
      '<div class="tpl-msg" id="cMsg"></div>' + (ro ? '<div class="hint">در «نمای کاربر» ذخیره‌ی کلیپ غیرفعال است.</div>' : '');
    function onKey(e) {
      var tg = e.target && e.target.tagName; if (tg === 'INPUT' || tg === 'TEXTAREA') return; if (!dur) return;
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'i' || e.key === 'I') { setIn(); } else if (e.key === 'o' || e.key === 'O') { setOut(); }
    }
    function cleanup() { clearInterval(timer); document.removeEventListener('keydown', onKey); if (yt && yt.destroy) { try { yt.destroy(); } catch (e) {} } }
    var m = S.modal({ title: 'ویرایش و برش ویدیو', body: body, wide: true, focus: false, onClose: cleanup, actions: [
      { label: 'ذخیره در صفحه‌ی من', cls: 'primary', icon: 'check', id: 'cSave', onClick: save }, { label: 'انصراف', cls: 'ghost', onClick: function (a) { a.close(); } }] });
    try { m.el.classList.add('ed'); } catch (e) {}
    document.addEventListener('keydown', onKey);
    function q(id) { return body.querySelector(id); }
    var relEl = q('#cRel'), relDrag = false; relEl.addEventListener('input', function () { if (!dur) return; relDrag = true; rangePlay = false; P.seekNow(st + relEl.value / 1000 * (en - st)); }); relEl.addEventListener('change', function () { relDrag = false; });
    var prev = q('#cPrev'), msg = q('#cMsg'), wrap = q('#tlW'), info = q('#tlI'), inS = q('#cS'), inE = q('#cE'), playB = q('#cPlay'), curL = q('#cCur');

    var P = {
      time: function () { if (gen) return 0; return isFile ? (vEl ? vEl.currentTime : 0) : (yt && yt.getCurrentTime ? yt.getCurrentTime() : 0); },
      seek: function (t) { if (gen) return; if (isFile) { if (vEl) vEl.currentTime = t; } else if (yt && yt.seekTo) { var n = Date.now(); if (n - lastSeek > 140) { lastSeek = n; yt.seekTo(t, true); } } },
      seekNow: function (t) { if (gen) return; if (isFile) { if (vEl) vEl.currentTime = t; } else if (yt && yt.seekTo) { lastSeek = Date.now(); yt.seekTo(t, true); } },
      play: function () { if (gen) return; if (isFile) { if (vEl) vEl.play(); } else if (yt) yt.playVideo(); },
      pause: function () { if (gen) return; if (isFile) { if (vEl) vEl.pause(); } else if (yt && yt.pauseVideo) yt.pauseVideo(); }
    };
    function setPlayIcon() { playB.innerHTML = ic(playing ? 'pause' : 'play'); }
    function togglePlay() {
      if (!dur) return;
      if (playing) { P.pause(); playing = false; rangePlay = false; setPlayIcon(); return; }
      var c = P.time(); if (c < st || c >= en - 0.1) P.seekNow(st);
      rangePlay = true; playing = true; P.play(); setPlayIcon();
    }
    function setIn() { st = Math.max(0, Math.min(P.time(), en - MIN)); draw(); }
    function setOut() { en = Math.min(dur, Math.max(P.time(), st + MIN)); draw(); }

    var tr, selEl, hs, he, ph, dimL, dimR, tipS, tipE;
    function pct(t) { return dur ? (t / dur * 100) : 0; }
    function draw() {
      if (!tr) return;
      selEl.style.left = pct(st) + '%'; selEl.style.width = (pct(en) - pct(st)) + '%';
      dimL.style.width = pct(st) + '%'; dimR.style.width = (100 - pct(en)) + '%';
      hs.style.left = pct(st) + '%'; he.style.left = pct(en) + '%';
      tipS.textContent = fmtT(st); tipE.textContent = fmtT(en);
      info.hidden = false;
      info.innerHTML = '<div class="ed-t"><small>شروع</small><b>' + fmtT(st) + '</b><div class="nud"><button type="button" data-n="s-">−۰٫۵</button><button type="button" data-n="s+">+۰٫۵</button></div></div>' +
        '<div class="ed-t"><small>مدت کلیپ</small><b>' + fmtT(en - st) + '</b><div class="nud"><small style="margin:0">از ' + fmtT(dur) + '</small></div></div>' +
        '<div class="ed-t"><small>پایان</small><b>' + fmtT(en) + '</b><div class="nud"><button type="button" data-n="e-">−۰٫۵</button><button type="button" data-n="e+">+۰٫۵</button></div></div>';
      inS.value = String(Math.round(st * 10) / 10); inE.value = String(Math.round(en * 10) / 10);
    }
    function nudge(k) {
      if (k === 's-') st = Math.max(0, st - 0.5); else if (k === 's+') st = Math.min(en - MIN, st + 0.5);
      else if (k === 'e-') en = Math.max(st + MIN, en - 0.5); else if (k === 'e+') en = Math.min(dur, en + 0.5);
      draw(); P.seekNow(k[0] === 's' ? st : Math.max(st, en - 0.05));
    }
    info.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('button[data-n]'); if (b) nudge(b.getAttribute('data-n')); });
    function tAt(ev) { var r = tr.getBoundingClientRect(); return Math.max(0, Math.min(dur, (ev.clientX - r.left) / r.width * dur)); }

    function thumbs(strip) {
      /* قاب‌های ویدیو روی نوار؛ اگر CORS اجازه ندهد همان نوار فیلم ساده می‌ماند */
      var N = 14, v = document.createElement('video'); v.crossOrigin = 'anonymous'; v.muted = true; v.preload = 'auto'; v.src = src.file;
      var i = 0, fail = function () { strip.innerHTML = ''; strip.classList.add('fallback'); };
      v.addEventListener('error', fail);
      v.addEventListener('loadeddata', function () { next(); });
      function next() {
        if (i >= N) return;
        v.currentTime = Math.min(dur - 0.1, (i + 0.5) * dur / N);
      }
      v.addEventListener('seeked', function () {
        try { var c = document.createElement('canvas'); c.width = 96; c.height = 54; c.getContext('2d').drawImage(v, 0, 0, 96, 54); c.getContext('2d').getImageData(0, 0, 1, 1); strip.appendChild(c); i++; next(); } catch (e) { fail(); }
      });
    }
    function buildTimeline() {
      if (tr) return;
      en = dur;
      wrap.innerHTML = '<div class="tl" dir="ltr"><div class="tl-ruler"></div><div class="tl-track"><div class="tl-strip fallback"></div><div class="tl-dim" style="left:0"></div><div class="tl-dim" style="right:0"></div><div class="tl-sel"><span class="tl-name"></span></div><div class="tl-h tl-hs" title="شروع کلیپ"><span class="tl-tip"></span></div><div class="tl-h tl-he" title="پایان کلیپ"><span class="tl-tip"></span></div><div class="tl-ph"></div></div></div><div class="tl-hint">دو سر نوار را بکشید تا ابتدا و انتهای کلیپ مشخص شود؛ وسط نوار را بکشید تا کل بازه جابه‌جا شود؛ روی نوار کلیک کنید تا ویدیو همان‌جا برود.</div>';
      tr = wrap.querySelector('.tl-track'); selEl = tr.querySelector('.tl-sel'); hs = tr.querySelector('.tl-hs'); he = tr.querySelector('.tl-he'); ph = tr.querySelector('.tl-ph');
      var dims = tr.querySelectorAll('.tl-dim'); dimL = dims[0]; dimR = dims[1]; tipS = hs.querySelector('.tl-tip'); tipE = he.querySelector('.tl-tip');
      selEl.querySelector('.tl-name').textContent = it.title || 'ویدیو';
      /* خط‌کش زمان */
      var ruler = wrap.querySelector('.tl-ruler'), step = niceStep(dur, tr.getBoundingClientRect().width || 560);
      for (var t = 0; t <= dur + 0.01; t += step) { var tk = document.createElement('i'); tk.style.left = pct(t) + '%'; tk.textContent = fmtT(t); ruler.appendChild(tk); }
      if (isFile) { var strip = tr.querySelector('.tl-strip'); try { strip.classList.remove('fallback'); thumbs(strip); } catch (e) { strip.classList.add('fallback'); } }
      var drag = null, off = 0;
      function down(kind) { return function (ev) { ev.preventDefault(); ev.stopPropagation(); drag = kind; rangePlay = false; playing = false; setPlayIcon(); P.pause(); off = tAt(ev) - st; ev.target.setPointerCapture && ev.target.setPointerCapture(ev.pointerId); }; }
      hs.addEventListener('pointerdown', down('s')); he.addEventListener('pointerdown', down('e')); selEl.addEventListener('pointerdown', down('m'));
      tr.addEventListener('pointerdown', function (ev) { if (drag) return; rangePlay = false; P.seekNow(tAt(ev)); });
      function move(ev) {
        if (!drag) return; var t = tAt(ev);
        if (drag === 's') { st = Math.max(0, Math.min(t, en - MIN)); P.seek(st); }
        else if (drag === 'e') { en = Math.min(dur, Math.max(t, st + MIN)); P.seek(Math.max(st, en - 0.05)); }
        else { var len = en - st, ns = Math.max(0, Math.min(t - off, dur - len)); st = ns; en = ns + len; P.seek(st); }
        draw();
      }
      function up() { if (drag) { var k = drag; drag = null; P.seekNow(k === 'e' ? Math.max(st, en - 0.05) : st); } }
      [hs, he, selEl].forEach(function (n) { n.addEventListener('pointermove', move); n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up); });
      draw();
      timer = setInterval(function () {
        var c = P.time(); if (!gen && ph) ph.style.left = pct(c) + '%'; if (gen && ph) ph.hidden = true;
        var rel = Math.max(0, Math.min(en - st, c - st)); curL.textContent = fmtT(rel) + ' / ' + fmtT(en - st); if (!relDrag && relEl) relEl.value = String(Math.round(rel / Math.max(0.1, en - st) * 1000));
        if (rangePlay && c >= en) { P.pause(); rangePlay = false; playing = false; setPlayIcon(); P.seekNow(st); }
      }, 90);
    }
    function onDur(d) { if (!(d > 0) || isNaN(d) || dur) return; dur = d; buildTimeline(); }
    (function () {
      function apply() { if (!dur) return; var a = parseT(inS.value), b = parseT(inE.value); if (!isNaN(a) && !isNaN(b) && a >= 0 && b > a) { st = Math.min(a, dur - MIN); en = Math.min(Math.max(b, st + MIN), dur); draw(); P.seekNow(st); } }
      inS.onchange = apply; inE.onchange = apply;
    })();
    q('#cSetS').onclick = function () { if (dur) setIn(); };
    q('#cSetE').onclick = function () { if (dur) setOut(); };
    playB.onclick = togglePlay;

    if (isFile) {
      prev.innerHTML = '<div class="vid"><video playsinline preload="metadata"></video></div>'; vEl = prev.querySelector('video'); vEl.controls = false; vEl.addEventListener('click', togglePlay);
      vEl.addEventListener('loadedmetadata', function () { onDur(vEl.duration); });
      vEl.addEventListener('ended', function () { playing = false; setPlayIcon(); });
      vEl.addEventListener('error', function () { wrap.innerHTML = '<div class="tl-load">ویدیو بارگذاری نشد؛ زمان‌ها را دستی بنویسید.</div>'; q('#cFine').open = true; });
      vEl.src = src.file;
    } else if (gen) {
      prev.innerHTML = '<div class="vid"><iframe allowfullscreen src="' + esc(src.frame) + '"></iframe></div>';
      wrap.innerHTML = '<div class="tl-gen"><label class="field"><span>مدت کل ویدیو (کنار زمان پخش‌کننده نوشته شده، مثلاً ۸:۱۷)</span><input id="cD" class="ltr" inputmode="decimal" placeholder="8:17"></label><button type="button" class="btn sm primary" id="cDb">ساخت نوار برش</button></div><div class="tl-hint">پخش‌کننده‌ی آپارات اجازه‌ی کنترل از بیرون نمی‌دهد؛ دستگیره‌ها فقط بازه را مشخص می‌کنند و کلیپ از ثانیه‌ی شروع پخش می‌شود.</div>';
      q('#cSetS').hidden = true; q('#cSetE').hidden = true; playB.hidden = true; curL.hidden = true; relEl.hidden = true; q('.ed-keys').hidden = true;
      if (aparatFailed) say(msg, 'فایل این ویدیو از آپارات برای سایت باز نشد، پس برش دقیق ممکن نیست (فقط شروع از ثانیه‌ی انتخابی). برای برش واقعی، ویدیو را آپلود کنید یا لینک مستقیم mp4 بگذارید.', 'error');
      q('#cDb').onclick = function () { var d = parseT(q('#cD').value); if (!(d > 1)) return say(msg, 'مدت ویدیو را درست بنویسید (مثلاً ۸:۱۷).', 'error'); say(msg, ''); onDur(d); };
    } else {
      var vid = (src.frame.match(/embed\/([\w-]{11})/) || [])[1];
      var holder = document.createElement('div'); holder.className = 'vid'; var tgt = document.createElement('div'); holder.appendChild(tgt); prev.appendChild(holder);
      loadYT().then(function () {
        yt = new window.YT.Player(tgt, { videoId: vid, host: 'https://www.youtube-nocookie.com', playerVars: { rel: 0, playsinline: 1 }, events: {
          onReady: function () { var tries = 0, w = setInterval(function () { var d = yt.getDuration && yt.getDuration(); if (d > 0 || ++tries > 40) { clearInterval(w); if (d > 0) onDur(d); else yfail(); } }, 150); }
        } });
      }).catch(yfail);
      function yfail() { if (dur) return; prev.innerHTML = '<div class="vid"><iframe allowfullscreen src="' + esc(src.frame) + '"></iframe></div>'; wrap.innerHTML = '<div class="tl-load">نوار گرافیکی برای این ویدیو بارگذاری نشد؛ زمان‌ها را دستی بنویسید.</div>'; q('#cFine').open = true; }
    }

    async function save(a) {
      if (ro) { say(msg, 'در «نمای کاربر» ذخیره‌ی کلیپ ممکن نیست.', 'error'); return; }
      var s0 = dur ? st : parseT(inS.value), e0 = dur ? en : parseT(inE.value), nm = q('#cN').value.trim();
      if (isNaN(s0) || s0 < 0) return say(msg, 'زمان شروع معتبر نیست.', 'error');
      if (isNaN(e0) || e0 <= s0) return say(msg, 'زمان پایان باید بعد از شروع باشد.', 'error');
      if (dur && e0 > dur) e0 = dur;
      if (!nm) return say(msg, 'یک نام برای کلیپ بنویسید.', 'error');
      a.setBusy(true);
      var uid = await myId();
      var r = await sb.from('user_clips').insert({ user_id: uid, page_id: it.id, title: nm, start_s: Math.round(s0 * 100) / 100, end_s: Math.round(e0 * 100) / 100 });
      if (r.error) { a.setBusy(false); return say(msg, S.errMsg(r.error), 'error'); }
      S.toast('کلیپ در «صفحه‌ی من» ذخیره شد.', 'success'); a.close();
      document.dispatchEvent(new CustomEvent('shn:clips'));
    }
  }

  T.video = function (it, box) {
    var s = videoSrc(it), b = br(it.body || '');
    var uploaded = !!S.safeUrl(it.media, true), link = S.safeUrl(it.url);
    box.className += ' vcard';
    var h = '<div class="v-media">' + (s ? '' : '<div class="v-none">' + ic('film') + '<span>ویدیویی ثبت نشده است</span></div>') + '</div>' +
      '<div class="item-main v-body"><div class="vhead"><h3>' + numB(it) + esc(it.title) + '</h3>' + (s ? '<button type="button" class="btn icon ghost vmore" aria-label="گزینه‌های ویدیو">' + ic('more') + '</button>' : '') + '</div>' + (b ? '<p>' + b + '</p>' : '') +
      (s ? '<div class="v-meta"><span class="v-chip">' + ic('film') + '<span>' + srcLabel(s, it) + '</span></span></div>' : '') + '</div>';
    box.innerHTML = h;
    if (!s) return;
    var media = box.querySelector('.v-media');
    if (s.frame) { var f = document.createElement('iframe'); f.loading = 'lazy'; f.allowFullscreen = true; f.title = it.title || 'ویدیو'; f.src = s.frame; media.appendChild(f); }
    else { var v = document.createElement('video'); v.controls = true; v.preload = 'metadata'; v.setAttribute('playsinline', ''); v.src = s.file; media.appendChild(v); }
    var btn = box.querySelector('.vmore');
    S.mountMenu(btn, function () {
      var l = [];
      if (s.hash) { if (link) l.push({ icon: 'copy', label: 'کپی لینک ویدیو', onClick: function () { copyText(link); } }); return l; }   /* آپارات: فقط لینک */
      if (uploaded) l.push({ icon: 'download', label: 'دانلود ویدیو', onClick: function () { downloadVideo(S.safeUrl(it.media, true), it.title); } });
      else if (link) l.push({ icon: 'copy', label: 'کپی لینک ویدیو', onClick: function () { copyText(link); } });
      l.push({ icon: 'scissors', label: 'برش و ذخیره در صفحه‌ی من', onClick: function () { openCut(it, s); } });
      return l;
    });
  };
  S.videoSrc = videoSrc; S.clipPlayer = clipPlayer; S.fmtT = fmtT; S.canClip = canClip; S.videoLabel = srcLabel;

  /* ---------- معما: صورت‌مسئله و جواب پنهان ---------- */
  T.riddle = function (it, box) {
    box.innerHTML = '<div class="item-main"><h3 class="rid-q">' + numB(it) + esc(it.title) + '</h3>' +
      '<button type="button" class="btn sm rid-btn">' + ic('eye') + '<span>نمایش جواب</span></button>' +
      '<div class="rid-a" hidden><b>جواب:</b> ' + br(it.body || '') + '</div></div>';
    var btn = box.querySelector('.rid-btn'), a = box.querySelector('.rid-a');
    btn.onclick = function () {
      var open = a.hidden; a.hidden = !open;
      btn.innerHTML = ic(open ? 'eye-off' : 'eye') + '<span>' + (open ? 'پنهان کردن جواب' : 'نمایش جواب') + '</span>';
    };
  };

  /* ---------- یادداشت: کاربر می‌نویسد و ثبت می‌کند ---------- */
  T.note = function (it, box) {
    box.innerHTML = '<div class="item-main"><h3>' + numB(it) + esc(it.title) + '</h3>' + (it.body ? '<p>' + br(it.body) + '</p>' : '') +
      '<textarea class="tpl-ta" maxlength="5000" placeholder="اینجا بنویسید…"></textarea>' +
      '<div class="tpl-row"><button type="button" class="btn primary sm tpl-save">' + ic('check') + '<span>ثبت یادداشت</span></button><button type="button" class="btn ghost sm tpl-cancel" hidden>انصراف از ویرایش</button><span class="tpl-msg"></span></div>' +
      '<div class="notes"></div></div>';
    var ta = box.querySelector('.tpl-ta'), save = box.querySelector('.tpl-save'), cancel = box.querySelector('.tpl-cancel'), msg = box.querySelector('.tpl-msg'), list = box.querySelector('.notes'), editing = null;
    if (readonly()) { ta.disabled = true; save.disabled = true; say(msg, 'در نمای کارمند فقط پیش‌نمایش است.'); }
    function fmt(v) { try { return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(v)); } catch (e) { return ''; } }
    async function load() {
      var uid = await myId(); if (!uid || readonly()) return;
      var r = await sb.from('user_notes').select('*').eq('page_id', it.id).eq('user_id', uid).order('created_at', { ascending: false });
      list.innerHTML = '';
      (r.data || []).forEach(function (n) {
        var d = el('<div class="note"><div class="note-t">' + br(n.body) + '</div><div class="note-m"><small>' + fmt(n.created_at) + '</small><span><button type="button" class="btn sm icon ghost" data-a="e" aria-label="ویرایش">' + ic('edit') + '</button><button type="button" class="btn sm icon danger" data-a="d" aria-label="حذف">' + ic('trash') + '</button></span></div></div>');
        d.querySelector('[data-a=e]').onclick = function () { editing = n.id; ta.value = n.body; cancel.hidden = false; ta.focus(); };
        d.querySelector('[data-a=d]').onclick = async function () {
          if (!(await S.confirmBox('این یادداشت حذف شود؟', { danger: true, okText: 'حذف', title: 'حذف یادداشت' }))) return;
          var x = await sb.rpc('delete_note', { p_id: n.id }); if (x.error) return say(msg, S.errMsg(x.error), 'error');
          if (editing === n.id) { editing = null; ta.value = ''; cancel.hidden = true; } load();
        };
        list.appendChild(d);
      });
    }
    cancel.onclick = function () { editing = null; ta.value = ''; cancel.hidden = true; };
    save.onclick = async function () {
      var v = ta.value.trim(); if (!v) return say(msg, 'چیزی بنویسید.', 'error');
      save.disabled = true;
      var r = await sb.rpc('save_note', { p_page: it.id, p_id: editing, p_body: v });
      save.disabled = false;
      if (r.error) return say(msg, S.errMsg(r.error), 'error');
      editing = null; ta.value = ''; cancel.hidden = true; say(msg, 'ثبت شد.', 'success'); setTimeout(function () { say(msg, ''); }, 1800); load();
    };
    load();
  };

  /* ---------- سوال و نظرسنجی ---------- */
  function qHtml(q, i) {
    var h = '<fieldset class="qq" data-i="' + i + '"><legend>' + S.toFa(i + 1) + '. ' + esc(q.q) + '</legend>';
    if (q.t === 'text') h += '<textarea class="tpl-ta" maxlength="2000" placeholder="پاسخ شما…"></textarea>';
    else if (q.t === 'rate') { h += '<div class="rate">'; for (var k = 1; k <= 5; k++) h += '<label><input type="radio" name="r' + i + '" value="' + k + '"><span>' + S.toFa(k) + '</span></label>'; h += '</div>'; }
    else (q.o || []).forEach(function (o, j) { h += '<label class="opt"><input type="' + (q.t === 'many' ? 'checkbox' : 'radio') + '" name="q' + i + '" value="' + j + '"><span>' + esc(o) + '</span></label>'; });
    return h + '</fieldset>';
  }
  function readQ(q, i, box) {
    var f = box.querySelector('[data-i="' + i + '"]');
    if (q.t === 'text') return f.querySelector('textarea').value.trim();
    if (q.t === 'rate') { var c = f.querySelector('input:checked'); return c ? parseInt(c.value, 10) : null; }
    var arr = [].map.call(f.querySelectorAll('input:checked'), function (x) { return parseInt(x.value, 10); });
    return q.t === 'many' ? arr : (arr.length ? arr[0] : null);
  }
  function fillQ(q, i, box, v) {
    var f = box.querySelector('[data-i="' + i + '"]'); if (!f || v === null || v === undefined) return;
    if (q.t === 'text') f.querySelector('textarea').value = v;
    else if (q.t === 'rate') { var r = f.querySelector('input[value="' + v + '"]'); if (r) r.checked = true; }
    else (Array.isArray(v) ? v : [v]).forEach(function (j) { var x = f.querySelector('input[value="' + j + '"]'); if (x) x.checked = true; });
  }
  function empty(v) { return v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length); }
  function formTpl(it, box, qs, askAll) {
    box.innerHTML = '<div class="item-main"><h3>' + numB(it) + esc(it.title) + '</h3>' + (it.body ? '<p>' + br(it.body) + '</p>' : '') +
      '<div class="qs">' + qs.map(qHtml).join('') + '</div>' +
      '<div class="tpl-row"><button type="button" class="btn primary sm tpl-save">' + ic('send') + '<span>ثبت پاسخ</span></button><button type="button" class="btn ghost sm tpl-del" hidden>پاک‌کردن پاسخ من</button><span class="tpl-msg"></span></div></div>';
    var save = box.querySelector('.tpl-save'), del = box.querySelector('.tpl-del'), msg = box.querySelector('.tpl-msg');
    if (readonly()) { save.disabled = true; say(msg, 'در نمای کارمند فقط پیش‌نمایش است.'); box.querySelectorAll('input,textarea').forEach(function (x) { x.disabled = true; }); return; }
    (async function () {
      var uid = await myId(); if (!uid) return;
      var r = await sb.from('page_answers').select('answer').eq('page_id', it.id).eq('user_id', uid).maybeSingle();
      if (r.data && Array.isArray(r.data.answer)) { r.data.answer.forEach(function (v, i) { if (qs[i]) fillQ(qs[i], i, box, v); }); del.hidden = false; say(msg, 'پاسخ شما ثبت شده است؛ می‌توانید تغییرش دهید.'); }
    })();
    save.onclick = async function () {
      var ans = qs.map(function (q, i) { return readQ(q, i, box); });
      if (askAll ? ans.some(empty) : ans.every(empty)) return say(msg, askAll ? 'به همه‌ی سوال‌ها جواب بدهید.' : 'پاسخی انتخاب یا نوشته نشده است.', 'error');
      save.disabled = true;
      var r = await sb.rpc('save_answer', { p_page: it.id, p_answer: ans });
      save.disabled = false;
      if (r.error) return say(msg, S.errMsg(r.error), 'error');
      del.hidden = false; say(msg, 'پاسخ شما ثبت شد. سپاسگزاریم.', 'success');
    };
    del.onclick = async function () {
      var r = await sb.rpc('delete_answer', { p_page: it.id }); if (r.error) return say(msg, S.errMsg(r.error), 'error');
      box.querySelectorAll('input').forEach(function (x) { x.checked = false; }); box.querySelectorAll('textarea').forEach(function (x) { x.value = ''; });
      del.hidden = true; say(msg, 'پاسخ شما پاک شد.');
    };
  }
  /* «سوال»: خود عنوان سوال است؛ گزینه‌ها اختیاری (بدون گزینه = پاسخ نوشتاری) */
  T.question = function (it, box) {
    var o = Array.isArray(it.options) ? it.options.filter(Boolean) : [];
    var q = { q: it.title, t: o.length ? 'one' : 'text', o: o };
    formTpl({ id: it.id, title: '', body: it.body, num: it.num }, box, [q], true);
    var lg = box.querySelector('legend'); if (lg) lg.innerHTML = (it.num !== null && it.num !== undefined ? numB(it) : '') + esc(it.title);
  };
  T.survey = function (it, box) {
    var qs = Array.isArray(it.options) ? it.options.filter(function (q) { return q && q.q; }) : [];
    if (!qs.length) { box.innerHTML = '<div class="item-main"><h3>' + esc(it.title) + '</h3><span class="badge muted">سوالی ثبت نشده است</span></div>'; return; }
    formTpl(it, box, qs, false);
  };
})();
