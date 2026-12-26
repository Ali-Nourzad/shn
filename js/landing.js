/* صفحه‌ی شروع: ذرات، نمایش‌های زنده و جلوه‌های اسکرول (بدون هیچ کتابخانه‌ی خارجی) */
(function () {
  'use strict';
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (id) { return document.getElementById(id); };
  var S = window.SHN || {};

  /* ===== ۱) متن ذره‌ای ===== */
  var cv = $('lpCv'), hero = $('lpHero');
  if (cv && hero) {
    var ctx = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2), W = 0, H = 0;
    var WORDS = ['س.ح.ن', 'محتوا', 'گفتگو', 'بازخورد'], wi = 0, P = [], mouse = { x: -999, y: -999, on: false }, running = true, lastSwitch = 0, accent = '#eab463', accent2 = '#ffffff', heroCol = null;

    try { heroCol = localStorage.getItem('shn_hero') || null; } catch (e) {}
    function readAccent() {
      try {
        var cs = getComputedStyle(document.documentElement), c = cs.getPropertyValue('--accent').trim(), tx = cs.getPropertyValue('--text').trim();
        accent = heroCol || c || accent;
        accent2 = tx || '#fff';
      } catch (e) {}
    }
    document.addEventListener('shn:theme', function () { readAccent(); });
    /* انتخاب رنگ نوشته‌ی ذره‌ای */
    (function () {
      var box = $('lpPick'); if (!box) return;
      var cols = ['#eab463', '#ff6b6b', '#4ade80', '#38bdf8', '#a78bfa', '#f472b6', '#ffffff'];
      function mark() { box.querySelectorAll('.sw').forEach(function (b) { b.classList.toggle('on', (b.dataset.c || '') === (heroCol || '')); }); }
      function set(c) { heroCol = c; try { if (c) localStorage.setItem('shn_hero', c); else localStorage.removeItem('shn_hero'); } catch (e) {} readAccent(); mark(); }
      var auto = document.createElement('button'); auto.type = 'button'; auto.className = 'sw auto'; auto.dataset.c = ''; auto.title = 'هم‌رنگ تم سایت'; auto.onclick = function () { set(null); }; box.appendChild(auto);
      cols.forEach(function (c) { var b = document.createElement('button'); b.type = 'button'; b.className = 'sw'; b.dataset.c = c; b.style.background = c; b.onclick = function () { set(c); }; box.appendChild(b); });
      var ci = document.createElement('input'); ci.type = 'color'; ci.title = 'رنگ دلخواه'; ci.value = heroCol && /^#[0-9a-f]{6}$/i.test(heroCol) ? heroCol : '#eab463'; ci.oninput = function () { set(ci.value); }; box.appendChild(ci);
      mark();
    })();
    function targetsFor(word) {
      var oc = document.createElement('canvas'), fs = Math.min(W * 0.36, H * 0.34, 260);
      oc.width = W; oc.height = Math.ceil(fs * 1.6);
      var o = oc.getContext('2d'); o.fillStyle = '#fff'; o.textAlign = 'center'; o.textBaseline = 'middle';
      o.direction = 'rtl'; o.font = fs + 'px Lalezar, YekanBakh, Tahoma, sans-serif';
      /* اگر متن عریض است کوچکش می‌کنیم */
      var mw = o.measureText(word).width; if (mw > W * 0.86) { fs *= (W * 0.86) / mw; o.font = fs + 'px Lalezar, YekanBakh, Tahoma, sans-serif'; }
      o.fillText(word, W / 2, oc.height / 2);
      var step = W < 520 ? 4 : 5, data = o.getImageData(0, 0, oc.width, oc.height).data, pts = [], oy = H * 0.12;
      for (var y = 0; y < oc.height; y += step) for (var x = 0; x < oc.width; x += step) if (data[(y * oc.width + x) * 4 + 3] > 140) pts.push([x, y + oy]);
      return pts;
    }
    function assign(word, burst) {
      var pts = targetsFor(word), n = Math.max(pts.length, 700);
      while (P.length < n) P.push({ x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, tx: 0, ty: 0, s: 1 + Math.random() * 1.2, w: Math.random() < .28, free: false });
      if (P.length > n) P.length = n;
      /* نگاشت منسجم: چیدن هر دو فهرست بر اساس x */
      pts.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      var idx = P.map(function (_, i) { return i; }).sort(function (a, b) { return P[a].x - P[b].x; });
      for (var i = 0; i < P.length; i++) {
        var p = P[idx[i]], t = pts[Math.floor(i * pts.length / P.length)] || null;
        if (i < pts.length || t) { p.tx = t[0]; p.ty = t[1]; p.free = false; }
        if (burst) { var a = Math.random() * 6.28, f = 4 + Math.random() * 9; p.vx += Math.cos(a) * f; p.vy += Math.sin(a) * f; }
      }
    }
    function resize() {
      var r = hero.getBoundingClientRect(); W = Math.round(r.width); H = Math.round(r.height);
      cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      readAccent(); assign(WORDS[wi], false);
      if (RM) { for (var i = 0; i < P.length; i++) { P[i].x = P[i].tx; P[i].y = P[i].ty; } draw(); }
    }
    function step(now) {
      if (!running) return;
      if (!RM && now - lastSwitch > 4600) { lastSwitch = now; wi = (wi + 1) % WORDS.length; assign(WORDS[wi], true); }
      ctx.clearRect(0, 0, W, H);
      var mr = 110, mr2 = mr * mr;
      for (var i = 0; i < P.length; i++) {
        var p = P[i], dx = p.tx - p.x, dy = p.ty - p.y;
        p.vx += dx * 0.045; p.vy += dy * 0.045;
        if (mouse.on) { var mx = p.x - mouse.x, my = p.y - mouse.y, d2 = mx * mx + my * my; if (d2 < mr2) { var d = Math.sqrt(d2) || 1, f = (1 - d / mr) * 5.5; p.vx += mx / d * f; p.vy += my / d * f; } }
        p.vx *= 0.82; p.vy *= 0.82; p.x += p.vx; p.y += p.vy;
      }
      draw(); requestAnimationFrame(step);
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < P.length; i++) {
        var p = P[i], sp = Math.min(1, Math.abs(p.vx) + Math.abs(p.vy));
        ctx.globalAlpha = p.w ? .95 : .82; ctx.fillStyle = p.w ? (heroCol ? heroCol : accent2) : accent;
        var s = (W < 520 ? 1.9 : 2.5) * p.s * (1 + sp * .5);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    }
    hero.addEventListener('pointermove', function (e) { var r = hero.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.on = true; });
    hero.addEventListener('pointerleave', function () { mouse.on = false; });
    new IntersectionObserver(function (en) { var v = en[0].isIntersecting; if (v && !running) { running = true; requestAnimationFrame(step); } running = v; }, { threshold: 0 }).observe(hero);
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resize, 150); });
    var go = function () { resize(); if (!RM) requestAnimationFrame(step); };
    (document.fonts && document.fonts.load ? document.fonts.load('100px Lalezar', 'س.ح.ن').then(go, go) : go());
    /* پارالاکس نرم کف شبکه‌ای */
    var grid = $('lpGrid');
    if (grid && !RM) hero.addEventListener('pointermove', function (e) { var r = hero.getBoundingClientRect(); grid.style.marginInlineStart = ((e.clientX - r.left) / r.width - .5) * -40 + 'px'; });
  }

  /* ===== ۲) نمایش زنده: شکلک‌ها ===== */
  var df = $('dFaces');
  if (df && S.faceSvg) {
    var fh = ''; [1, 2, 3].forEach(function (k) { fh += '<button type="button" class="d-face s' + k + '" data-k="' + k + '" aria-label="نمره ' + k + '">' + S.faceSvg(k, 34) + '</button>'; });
    df.innerHTML = fh;
    df.addEventListener('click', function (e) { var b = e.target.closest('.d-face'); if (!b) return; df.classList.add('has'); df.querySelectorAll('.d-face').forEach(function (x) { x.classList.toggle('on', x === b); }); });
    setTimeout(function () { var b = df.querySelector('.s3'); if (b && !df.classList.contains('has')) b.click(); }, 1800);
  }

  /* ===== ۳) نمایش زنده: گفتگو ===== */
  var dc = $('dChat');
  if (dc) {
    var LINES = [[0, 'سلام، سرود جدید رو دیدی؟'], [1, 'آره، عالی بود! نمره‌اش رو دادم'], [0, 'پس برای بقیه هم منتشرش می‌کنم']];
    var loop = function () {
      dc.innerHTML = ''; var t = 0;
      LINES.forEach(function (l) {
        setTimeout(function () {
          var ty = document.createElement('div'); ty.className = 'd-typing'; ty.innerHTML = '<i></i><i></i><i></i>'; if (!l[0]) ty.style.alignSelf = 'flex-start'; dc.appendChild(ty);
          setTimeout(function () { ty.remove(); var b = document.createElement('div'); b.className = 'd-b' + (l[0] ? '' : ' me'); b.textContent = l[1]; dc.appendChild(b); requestAnimationFrame(function () { b.classList.add('in'); }); }, 900);
        }, t); t += 2100;
      });
      setTimeout(loop, t + 3200);
    };
    var started = false; new IntersectionObserver(function (en) { if (en[0].isIntersecting && !started) { started = true; loop(); } }, { threshold: .3 }).observe(dc);
  }

  /* ===== ۴) نمایش زنده: رنگ تم (فقط روی همان کارت) ===== */
  var ds = $('dTheme');
  if (ds) {
    [37, 200, 150, 340, 263].forEach(function (h, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'd-sw' + (i === 0 ? ' on' : ''); b.style.background = 'hsl(' + h + ' 85% 62%)'; b.setAttribute('aria-label', 'رنگ ' + (i + 1));
      b.onclick = function () { ds.querySelectorAll('.d-sw').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); var c = ds.closest('.lp-card'); c.style.setProperty('--accent', 'hsl(' + h + ' 85% 62%)'); c.style.setProperty('--soft', 'hsla(' + h + ',85%,62%,.16)'); };
      ds.appendChild(b);
    });
  }

  /* ===== ۵) افکت نور دنبال‌کننده روی کارت‌ها + دکمه‌های مغناطیسی ===== */
  if (!RM) {
    document.querySelectorAll('.lp-card').forEach(function (c) {
      c.addEventListener('pointermove', function (e) { var r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
    });
    document.querySelectorAll('.lp-btn').forEach(function (b) {
      b.addEventListener('pointermove', function (e) { var r = b.getBoundingClientRect(); b.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * .14) + 'px,' + ((e.clientY - r.top - r.height / 2) * .22) + 'px)'; });
      b.addEventListener('pointerleave', function () { b.style.transform = ''; });
    });
  }

  /* ===== ۶) ورود تدریجی در اسکرول + نوار پیشرفت ===== */
  var rv = document.querySelectorAll('.lp-rv, .lp-steps');
  if ('IntersectionObserver' in window && !RM) {
    var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }); }, { threshold: .15 });
    rv.forEach(function (e) { io.observe(e); });
  } else rv.forEach(function (e) { e.classList.add('in'); });
  var bar = $('lpProg');
  if (bar) window.addEventListener('scroll', function () { var h = document.documentElement; bar.style.transform = 'scaleX(' + (h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)) + ')'; }, { passive: true });
  /* پیمایش نرم لینک‌های داخلی */
  document.querySelectorAll('a[href^="#"]').forEach(function (a) { a.addEventListener('click', function (e) { var t = document.querySelector(a.getAttribute('href')); if (t) { e.preventDefault(); t.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'start' }); } }); });
})();
