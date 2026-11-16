/* س.ح.ن — هسته‌ی مشترک: اتصال Supabase، ابزارها، تم، پنجره‌ها، منو */
(function () {
  'use strict';
  var SUPABASE_URL = 'https://zyziyyhzxsnwzrsubulu.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_RIGsFvG_eSFBmXYAxe8UHA_JQjhVkpR';
  var SUPPORT = ['09122162177', '09122940829'];

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var faDigits = function (s) {
    return String(s == null ? '' : s).replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); })
      .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); });
  };
  var toFa = function (n) { return String(n).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }); };

  /* ---------- اتصال ---------- */
  var sb = null, connectError = '';
  if (window.supabase && window.supabase.createClient) {
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  } else {
    connectError = 'کتابخانه‌ی اتصال به سرور بارگذاری نشد. اینترنت را بررسی کنید.';
  }

  function errMsg(e) {
    var m = (e && (e.message || e.error_description || e.msg)) || String(e || '');
    var map = [
      [/invalid login credentials/i, 'ایمیل یا رمز عبور اشتباه است.'],
      [/already registered|already been registered|user already exists/i, 'این ایمیل قبلاً ثبت شده است.'],
      [/email not confirmed/i, 'ایمیل هنوز تأیید نشده؛ لینک ارسال‌شده به ایمیل را باز کنید.'],
      [/rate limit|too many/i, 'تعداد تلاش‌ها زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید.'],
      [/password should be at least/i, 'رمز عبور باید حداقل ۶ کاراکتر باشد.'],
      [/unable to validate email|invalid email/i, 'ایمیل واردشده معتبر نیست.'],
      [/chat_locked/i, 'این گفتگو قفل شده است و دیگر نمی‌توان در آن پیام فرستاد.'],
      [/empty_message/i, 'پیام خالی است.'],
      [/title_required/i, 'نام گروه را بنویسید.'],
      [/last_admin/i, 'گروه باید حداقل یک مدیر داشته باشد.'],
      [/too_long/i, 'پیام بیش از حد طولانی است.'],
      [/file_forbidden|file_required/i, 'این فایل قابل ارسال نیست.'],
      [/bucket not found|storage.*not found/i, 'باکت خصوصی «chat» در Supabase > Storage ساخته نشده است (schema.sql را دوباره اجرا کنید).'],
      [/payload too large|exceeded the maximum/i, 'حجم فایل از حد مجاز (۵۰ مگابایت) بیشتر است.'],
      [/owner_only/i, 'فقط «مدیر اصلی» می‌تواند این کار را انجام دهد.'],
      [/owner_protected/i, 'مدیر اصلی را نمی‌شود حذف کرد؛ اول مدیریت را به کارمند دیگری بدهید.'],
      [/forbidden/i, 'اجازه‌ی این کار را ندارید.'],
      [/cannot_delete_self/i, 'حساب خودتان را نمی‌توانید حذف کنید.'],
      [/duplicate key|unique/i, 'این مورد قبلاً ثبت شده است.'],
      [/code_too_short/i, 'کد باید حداقل ۸ کاراکتر باشد.'],
      [/relation .* does not exist|could not find the (table|function)|schema cache/i, 'جدول‌های پایگاه داده ساخته نشده‌اند؛ فایل supabase/schema.sql را در Supabase اجرا کنید.'],
      [/failed to fetch|networkerror|load failed/i, 'ارتباط با سرور برقرار نشد.']
    ];
    for (var i = 0; i < map.length; i++) if (map[i][0].test(m)) return map[i][1];
    return m || 'خطای نامشخص';
  }

  /* ---------- تاریخ ---------- */
  function fmtDate(v) {
    if (!v) return '—';
    try { return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(v)); }
    catch (e) { return String(v).slice(0, 10); }
  }

  /* ---------- Toast ---------- */
  function toast(msg, type) {
    var box = $('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    var t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.setAttribute('role', 'status');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 300); }, 3200);
  }

  /* ---------- پنجره (Modal) ---------- */
  var openModals = [];
  function modal(opt) {
    var ov = document.createElement('div');
    ov.className = 'overlay';
    var box = document.createElement('div');
    box.className = 'modal' + (opt.wide ? ' wide' : '');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    box.innerHTML = '<div class="modal-head"><h2>' + esc(opt.title || '') + '</h2>' +
      '<button type="button" class="btn icon ghost" data-close aria-label="بستن">' + ic('close') + '</button></div>' +
      '<div class="modal-body"></div>' + (opt.footer === false ? '' : '<div class="modal-foot"></div>');
    ov.appendChild(box);
    document.body.appendChild(ov);
    var body = box.querySelector('.modal-body');
    if (typeof opt.body === 'string') body.innerHTML = opt.body; else if (opt.body) body.appendChild(opt.body);
    var foot = box.querySelector('.modal-foot');
    var api = { el: box, body: body, foot: foot, close: close, setBusy: setBusy };
    function close() {
      if (!ov.parentNode) return;
      ov.classList.remove('open');
      var i = openModals.indexOf(api); if (i >= 0) openModals.splice(i, 1);
      setTimeout(function () { ov.remove(); }, 180);
      if (opt.onClose) opt.onClose();
    }
    function setBusy(b) { box.querySelectorAll('button').forEach(function (x) { if (!x.hasAttribute('data-close')) x.disabled = b; }); }
    (opt.actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ' + (a.cls || 'ghost'); b.innerHTML = (a.icon ? ic(a.icon) : '') + '<span>' + esc(a.label) + '</span>';
      b.onclick = function () { a.onClick && a.onClick(api, b); };
      if (a.id) b.id = a.id;
      foot && foot.appendChild(b);
    });
    box.querySelector('[data-close]').onclick = close;
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
    openModals.push(api);
    requestAnimationFrame(function () { ov.classList.add('open'); });
    var f = box.querySelector('input:not([type=hidden]),textarea,select');
    if (f && opt.focus !== false) setTimeout(function () { try { f.focus(); } catch (e) {} }, 60);
    return api;
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && openModals.length) openModals[openModals.length - 1].close();
  });

  function confirmBox(message, o) {
    o = o || {};
    return new Promise(function (resolve) {
      var done = false;
      var m = modal({
        title: o.title || 'تأیید', body: '<p class="lead">' + esc(message) + '</p>',
        onClose: function () { if (!done) { done = true; resolve(false); } },
        actions: [
          { label: o.okText || 'تأیید', cls: o.danger ? 'danger' : 'primary', icon: o.danger ? 'trash' : 'check', onClick: function (a) { done = true; resolve(true); a.close(); } },
          { label: 'انصراف', cls: 'ghost', onClick: function (a) { a.close(); } }
        ], focus: false
      });
    });
  }

  /* ---------- تم ---------- */
  var THEMES = [
    { n: 'بنفش', h: 263, s: 85, l: 65 }, { n: 'صورتی', h: 330, s: 80, l: 62 }, { n: 'سبز', h: 145, s: 60, l: 48 },
    { n: 'قرمز', h: 0, s: 78, l: 58 }, { n: 'نارنجی', h: 25, s: 90, l: 55 }, { n: 'زرد', h: 48, s: 95, l: 55 },
    { n: 'فیروزه‌ای', h: 175, s: 75, l: 45 }, { n: 'آبی', h: 215, s: 85, l: 60 }, { n: 'نیلی', h: 235, s: 75, l: 62 },
    { n: 'قهوه‌ای', h: 25, s: 45, l: 42 }, { n: 'آبی یخی', h: 195, s: 65, l: 72 }, { n: 'خاکستری', h: 220, s: 8, l: 65 },
    { n: 'سفید', h: 0, s: 0, l: 97, white: true }
  ];
  var SHADES = ['ملایم', 'مات', 'معمولی', 'تیره', 'پررنگ'], ADJ = [18, -5, 0, -12, -20];
  /* پس‌زمینه‌ی کل سایت: h/s/l = رنگ پس‌زمینه؛ light = روشن (متن تیره می‌شود) */
  var BGS = [
    { n: 'هماهنگ با رنگ اصلی', auto: true }, { n: 'مشکی', h: 0, s: 0, l: 3 }, { n: 'خاکستری تیره', h: 220, s: 8, l: 10 },
    { n: 'سرمه‌ای', h: 225, s: 45, l: 10 }, { n: 'بنفش تیره', h: 270, s: 40, l: 10 }, { n: 'سبز تیره', h: 160, s: 35, l: 8 },
    { n: 'قرمز تیره', h: 350, s: 40, l: 9 }, { n: 'قهوه‌ای تیره', h: 25, s: 30, l: 9 }, { n: 'سفید', h: 0, s: 0, l: 99, light: true },
    { n: 'کرم', h: 40, s: 45, l: 95, light: true }, { n: 'آبی روشن', h: 210, s: 60, l: 96, light: true }, { n: 'صورتی روشن', h: 335, s: 60, l: 96, light: true }
  ];
  /* رنگ نوشته‌ها (خودکار = سفید روی پس‌زمینه‌ی تیره، تیره روی پس‌زمینه‌ی روشن) */
  var TEXTS = [
    { n: 'خودکار', auto: true }, { n: 'سفید', c: '#ffffff' }, { n: 'کرم', c: '#f5ead3' }, { n: 'آبی یخی', c: '#cfeaff' },
    { n: 'سبز روشن', c: '#d3f5df' }, { n: 'صورتی روشن', c: '#ffd9ea' }, { n: 'زرد ملایم', c: '#fff1b8' },
    { n: 'مشکی', c: '#111217' }, { n: 'سرمه‌ای', c: '#1b2440' }, { n: 'قهوه‌ای', c: '#3b2a1e' }, { n: 'سبز تیره', c: '#16372a' }, { n: 'بنفش تیره', c: '#2c1d4d' }
  ];
  var theme = { i: 0, s: 2, b: 0, t: 0 };
  try {
    var st = JSON.parse(localStorage.getItem('shn_theme') || 'null');
    if (st && THEMES[st.i] && SHADES[st.s]) theme = { i: st.i, s: st.s, b: BGS[st.b] ? st.b : 0, t: TEXTS[st.t] ? st.t : 0 };
  } catch (e) {}
  function applyTheme() {
    var t = THEMES[theme.i], bg = BGS[theme.b], tx = TEXTS[theme.t], r = document.documentElement.style;
    var l = t.white ? Math.max(70, Math.min(100, t.l + ADJ[theme.s])) : Math.max(25, Math.min(82, t.l + ADJ[theme.s]));
    var light = !bg.auto && bg.light, bh = bg.auto ? t.h : bg.h, bs = bg.auto ? Math.min(t.s, 22) : bg.s;
    /* روی پس‌زمینه‌ی روشن، رنگ اصلی خیلی روشن (سفید) دیده نمی‌شود؛ تیره‌اش می‌کنیم */
    var al = light && l > 60 ? Math.min(l, t.white ? 22 : 48) : l, ainkDark = al > 60;
    r.setProperty('--accent', 'hsl(' + t.h + ' ' + t.s + '% ' + al + '%)');
    r.setProperty('--accent-ink', ainkDark ? '#14151d' : '#ffffff');
    r.setProperty('--soft', 'hsla(' + t.h + ',' + t.s + '%,' + al + '%,.16)');
    if (light) {
      r.setProperty('--bg', 'hsl(' + bh + ' ' + bs + '% ' + bg.l + '%)');
      r.setProperty('--card', 'hsl(' + bh + ' ' + Math.min(bs, 30) + '% ' + Math.min(100, bg.l + 3) + '%)');
      r.setProperty('--card2', 'hsl(' + bh + ' ' + Math.min(bs, 30) + '% ' + (bg.l - 4) + '%)');
      r.setProperty('--border', 'hsl(' + bh + ' ' + Math.min(bs, 25) + '% ' + (bg.l - 14) + '%)');
    } else {
      var bl = bg.auto ? 8 : bg.l;
      r.setProperty('--bg', 'hsl(' + bh + ' ' + bs + '% ' + bl + '%)');
      r.setProperty('--card', 'hsl(' + bh + ' ' + Math.min(bs, 18) + '% ' + (bl + 4.5) + '%)');
      r.setProperty('--card2', 'hsl(' + bh + ' ' + Math.min(bs, 18) + '% ' + (bl + 8) + '%)');
      r.setProperty('--border', 'hsl(' + bh + ' ' + Math.min(bs, 16) + '% ' + (bl + 16) + '%)');
    }
    var text = tx.auto ? (light ? '#16171f' : '#f4f4f8') : tx.c;
    r.setProperty('--text', text);
    r.setProperty('--muted', tx.auto ? (light ? '#5d6073' : '#a3a6b8') : 'color-mix(in srgb,' + text + ' 62%,var(--bg))');
    document.documentElement.classList.toggle('light', !!light);
    r.colorScheme = light ? 'light' : 'dark';
    try { localStorage.setItem('shn_theme', JSON.stringify(theme)); } catch (e) {}
    document.querySelectorAll('.swatch.ac').forEach(function (b, i) { b.classList.toggle('selected', i === theme.i); });
    document.querySelectorAll('.swatch.bgc').forEach(function (b, i) { b.classList.toggle('selected', i === theme.b); });
    document.querySelectorAll('.swatch.txc').forEach(function (b, i) { b.classList.toggle('selected', i === theme.t); });
    document.querySelectorAll('.shade').forEach(function (b, i) {
      var sl = t.white ? Math.max(70, Math.min(100, t.l + ADJ[i])) : Math.max(25, Math.min(82, t.l + ADJ[i]));
      b.style.background = 'hsl(' + t.h + ' ' + t.s + '% ' + sl + '%)';
      b.classList.toggle('selected', i === theme.s);
    });
  }
  applyTheme();
  function paletteNode() {
    var w = document.createElement('div'); w.className = 'palette-wrap';
    function group(title, list, cls, paint, key) {
      var h = document.createElement('div'); h.className = 'pal-title'; h.textContent = title; w.appendChild(h);
      var p = document.createElement('div'); p.className = 'palette';
      list.forEach(function (t, i) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'swatch ' + cls; b.title = t.n; b.setAttribute('aria-label', t.n);
        paint(b, t); b.onclick = function () { theme[key] = i; applyTheme(); }; p.appendChild(b);
      });
      w.appendChild(p);
    }
    group('رنگ اصلی (دکمه‌ها و تأکیدها)', THEMES, 'ac', function (b, t) { b.style.background = 'hsl(' + t.h + ' ' + t.s + '% ' + t.l + '%)'; }, 'i');
    var s = document.createElement('div'); s.className = 'shades';
    SHADES.forEach(function (n, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'shade'; b.title = n; b.setAttribute('aria-label', n);
      b.onclick = function () { theme.s = i; applyTheme(); }; s.appendChild(b);
    });
    w.appendChild(s);
    group('رنگ پس‌زمینه‌ی سایت', BGS, 'bgc', function (b, t) { b.style.background = t.auto ? 'linear-gradient(135deg,hsl(263 22% 8%) 50%,hsl(175 22% 8%) 50%)' : 'hsl(' + t.h + ' ' + t.s + '% ' + t.l + '%)'; }, 'b');
    group('رنگ نوشته‌ها', TEXTS, 'txc', function (b, t) { b.textContent = 'آ'; var dk = !t.auto && ['#111217','#1b2440','#3b2a1e','#16372a','#2c1d4d'].indexOf(t.c) >= 0; b.style.background = t.auto ? 'var(--bg)' : dk ? '#ececf2' : '#2a2b35'; b.style.color = t.auto ? 'var(--text)' : t.c; b.style.fontWeight = '800'; if (t.auto) b.style.borderStyle = 'dashed'; }, 't');
    setTimeout(applyTheme, 0); return w;
  }

  /* ---------- پشتیبانی ---------- */
  function supportModal(kind) {
    var isMsg = kind === 'message';
    var rows = SUPPORT.map(function (n, i) {
      return '<a class="support-row" href="' + (isMsg ? 'sms:' : 'tel:') + n + '"><span>' +
        (i === 0 ? (isMsg ? 'برای پیام دادن به پشتیبانی' : 'برای تماس با پشتیبانی') : 'اگر پاسخ نگرفتید') +
        '</span><strong dir="ltr">' + n + '</strong></a>';
    }).join('');
    modal({ title: isMsg ? 'پیام به پشتیبانی' : 'تماس با پشتیبانی', body: '<div class="support">' + rows + '</div>', footer: false, focus: false });
  }

  /* ---------- منوی سربرگ ---------- */
  function mountMenu(btn, getItems) {
    var pop = document.createElement('div'); pop.className = 'menu'; pop.hidden = true;
    btn.parentNode.style.position = 'relative'; btn.parentNode.appendChild(pop);
    btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false');
    function close() { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    function render() {
      pop.innerHTML = '';
      getItems().forEach(function (it) {
        if (it.sep) { var s = document.createElement('div'); s.className = 'menu-sep'; if (it.label) { s.className = 'menu-title'; s.textContent = it.label; } pop.appendChild(s); return; }
        if (it.node) { pop.appendChild(it.node); return; }
        var b = document.createElement('button'); b.type = 'button'; b.className = 'menu-item' + (it.danger ? ' danger' : '');
        b.innerHTML = ic(it.icon || 'forward') + '<span>' + esc(it.label) + '</span>';
        b.onclick = function () { if (!it.keepOpen) close(); it.onClick && it.onClick(); };
        pop.appendChild(b);
      });
    }
    btn.onclick = function (e) { e.stopPropagation(); if (pop.hidden) { render(); pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); } else close(); };
    document.addEventListener('click', function (e) { if (!pop.contains(e.target) && !btn.contains(e.target)) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    return { close: close, rerender: render };
  }

  /* ---------- کد کارمند → ایمیل/رمز پنهان (همان فرمولِ تابع employee_email در SQL) ---------- */
  function sha256hex(str) {
    var m = unescape(encodeURIComponent(str)), K = [], H = [], i, j;
    var rr = function (x, n) { return (x >>> n) | (x << (32 - n)); }, p = 2, c = 0;
    function frac(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
    while (c < 64) { var pr = true; for (j = 2; j * j <= p; j++) if (p % j === 0) { pr = false; break; } if (pr) { if (c < 8) H[c] = frac(Math.pow(p, .5)); K[c++] = frac(Math.pow(p, 1 / 3)); } p++; }
    var bytes = [], len = m.length; for (i = 0; i < len; i++) bytes.push(m.charCodeAt(i));
    bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
    var bl = len * 8; for (i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (bl >>> (i * 8)) & 255);
    for (var o = 0; o < bytes.length; o += 64) {
      var w = [], a = H.slice();
      for (i = 0; i < 64; i++) {
        if (i < 16) w[i] = (bytes[o + 4 * i] << 24) | (bytes[o + 4 * i + 1] << 16) | (bytes[o + 4 * i + 2] << 8) | bytes[o + 4 * i + 3];
        else { var s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
        var S1 = rr(a[4], 6) ^ rr(a[4], 11) ^ rr(a[4], 25), ch = (a[4] & a[5]) ^ (~a[4] & a[6]), t1 = (a[7] + S1 + ch + K[i] + w[i]) | 0;
        var S0 = rr(a[0], 2) ^ rr(a[0], 13) ^ rr(a[0], 22), mj = (a[0] & a[1]) ^ (a[0] & a[2]) ^ (a[1] & a[2]), t2 = (S0 + mj) | 0;
        a = [(t1 + t2) | 0, a[0], a[1], a[2], (a[3] + t1) | 0, a[4], a[5], a[6]];
      }
      for (i = 0; i < 8; i++) H[i] = (H[i] + a[i]) | 0;
    }
    return H.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }
  function employeeCreds(code) {
    var c = String(code || '').trim().toUpperCase();
    return { email: 'e' + sha256hex(c).slice(0, 24) + '@staff.shn.invalid', password: 'shn:' + c };
  }

  /* ---------- نشست و نقش ---------- */
  async function getSession() {
    if (!sb) return null;
    try { var r = await sb.auth.getSession(); return r.data && r.data.session; } catch (e) { return null; }
  }
  async function getProfile(uid) {
    var r = await sb.from('profiles').select('*').eq('id', uid).maybeSingle();
    if (r.error) throw r.error;
    return r.data;
  }
  /* نگهبان صفحه: بدون ورود یا با نقش اشتباه به صفحه‌ی اصلی می‌رود */
  async function requireRole(role) {
    var s = await getSession();
    if (!s) { location.replace('index.html'); return new Promise(function () {}); }
    var p;
    try { p = await getProfile(s.user.id); } catch (e) { fatal(errMsg(e)); return new Promise(function () {}); }
    if (!p) { fatal('پروفایل حساب شما پیدا نشد. با پشتیبانی تماس بگیرید.'); return new Promise(function () {}); }
    if (p.role !== role) {
      location.replace(p.role === 'employee' ? 'employee_dashboard.html' : 'user-dashboard.html');
      return new Promise(function () {});
    }
    return { session: s, profile: p };
  }
  function fatal(msg) {
    document.body.innerHTML = '<div class="fatal"><div class="fatal-card">' + ic('warn') + '<h2>مشکلی پیش آمد</h2><p>' + esc(msg) +
      '</p><a class="btn primary" href="index.html">بازگشت به صفحه‌ی اصلی</a></div></div>';
  }
  async function signOut(redirect) {
    try { if (sb) await sb.auth.signOut(); } catch (e) {}
    if (redirect !== false) location.replace('index.html');
  }

  /* ---------- آواتار تصادفی (بدون نوشته): کارمندان تم «شفق» آبی/سبز، کاربران تم «غروب» گرم ---------- */
  var avCache = {};
  function hash32(str) { var h = 2166136261; str = String(str || ''); for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function avatarUri(seed, role) {
    var key = role + '|' + seed; if (avCache[key]) return avCache[key];
    var r = rng(hash32(key)), emp = role === 'employee', f = function (n) { return n.toFixed(1); }, sh = '';
    var h1 = emp ? 178 + r() * 62 : (r() < .5 ? 336 + r() * 24 : r() * 38);          // آبی‌سبز / صورتی‌هلویی
    var h2 = emp ? h1 + 22 + r() * 26 : h1 + 18 + r() * 24;
    var c1 = 'hsl(' + f(h1 % 360) + ',' + (emp ? 62 : 82) + '%,' + (emp ? 80 : 86) + '%)', c2 = 'hsl(' + f(h2 % 360) + ',' + (emp ? 60 : 78) + '%,' + (emp ? 66 : 74) + '%)';
    var a = r() * 360;
    if (emp) {                       // دایره‌ها و حلقه‌های هم‌مرکز
      for (var i = 0; i < 3; i++) sh += '<circle cx="' + f(20 + r() * 60) + '" cy="' + f(20 + r() * 60) + '" r="' + f(14 + r() * 26) + '" fill="#fff" fill-opacity="' + f(.16 + r() * .22) + '"/>';
      sh += '<circle cx="' + f(30 + r() * 40) + '" cy="' + f(30 + r() * 40) + '" r="' + f(16 + r() * 14) + '" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3"/>';
    } else {                         // لکه‌ها و موج‌های نرم
      for (var j = 0; j < 3; j++) sh += '<ellipse cx="' + f(15 + r() * 70) + '" cy="' + f(15 + r() * 70) + '" rx="' + f(16 + r() * 24) + '" ry="' + f(10 + r() * 20) + '" transform="rotate(' + f(r() * 180) + ' 50 50)" fill="#fff" fill-opacity="' + f(.18 + r() * .24) + '"/>';
      sh += '<path d="M0 ' + f(66 + r() * 16) + ' Q 25 ' + f(46 + r() * 20) + ' 50 ' + f(64 + r() * 10) + ' T 100 ' + f(56 + r() * 20) + ' V100 H0Z" fill="#fff" fill-opacity=".32"/>';
    }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" gradientTransform="rotate(' + f(a) + ' .5 .5)"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/>' + sh + '</svg>';
    return (avCache[key] = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29'));
  }
  function avatarStyle(seed, role) { return 'background-image:url(' + avatarUri(seed, role) + ');background-size:cover;background-position:center'; }

  function initials(p) {
    var a = (p.first_name || '').trim()[0] || '', b = (p.last_name || '').trim()[0] || '';
    return (a + b) || (p.email || '?')[0].toUpperCase();
  }
  function fullName(p) { return ((p.first_name || '') + ' ' + (p.last_name || '')).trim() || 'بدون نام'; }

  /* ---------- نمایش آیتم‌های محتوا (مشترک بین پنل کارمند و کاربر) ---------- */
  function safeUrl(u, allowData) {
    u = String(u || '').trim();
    if (!u) return '';
    if (/^https?:\/\//i.test(u) || /^mailto:|^tel:/i.test(u)) return u;
    if (allowData && /^data:(image\/(png|jpe?g|gif|webp)|audio\/[a-z0-9.+-]+)[;,]/i.test(u)) return u;
    return '';
  }
  /* ترتیب: آیتم‌های بدون شماره به ترتیب چیدمان، بعد شماره‌دارها بر اساس شماره */
  function cmpPages(a, b) {
    var an = a.num !== null && a.num !== undefined, bn = b.num !== null && b.num !== undefined;
    if (an && bn) return a.num - b.num;
    if (an !== bn) return an ? 1 : -1;
    return a.sort - b.sort;
  }
  var KIND = { page: 'صفحه', card: 'کارت', writing: 'نوشته', link: 'دکمه‌ی لینک', dropdown: 'کشویی', audio: 'صوت' };
  var KIND_ICON = { page: 'folder', card: 'card', writing: 'text', link: 'link', dropdown: 'list', audio: 'mic' };
  function renderItem(it, onOpen) {
    var el = document.createElement('article');
    el.className = 'item item-' + it.kind;
    var numB = it.num !== null && it.num !== undefined ? '<span class="num">' + toFa(it.num) + '</span>' : '';
    var t = numB + esc(it.title), b = esc(it.body).replace(/\n/g, '<br>');
    var pic = safeUrl(it.image, true);
    if (it.kind === 'page') {
      el.className += ' item-open'; el.tabIndex = 0; el.setAttribute('role', 'button');
      el.innerHTML = (pic ? '<img class="item-thumb" alt="" loading="lazy" src="' + esc(pic) + '">' : '<div class="item-ic">' + ic(it.icon || 'folder') + '</div>') + '<div class="item-main"><h3>' + t + '</h3>' + (b ? '<p>' + b + '</p>' : '') + '</div><span class="item-go">' + ic('forward') + '</span>';
      var th = el.querySelector('img.item-thumb'); if (th) th.onerror = function () { var d = document.createElement('div'); d.className = 'item-ic'; d.innerHTML = ic(it.icon || 'folder'); th.replaceWith(d); };
      var go = function () { onOpen && onOpen(it); };
      el.onclick = go; el.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    } else if (it.kind === 'card') {
      var img = safeUrl(it.image, true);
      el.innerHTML = (img ? '<img class="item-img" alt="" loading="lazy" src="' + esc(img) + '">' : '') + '<div class="item-main"><h3>' + t + '</h3>' + (b ? '<p>' + b + '</p>' : '') + '</div>';
      var im = el.querySelector('img'); if (im) im.onerror = function () { im.remove(); };
    } else if (it.kind === 'writing') {
      el.innerHTML = '<div class="item-main"><h3>' + t + '</h3><div class="writing">' + b + '</div></div>';
    } else if (it.kind === 'link') {
      var u = safeUrl(it.url);
      el.innerHTML = '<div class="item-main"><h3>' + t + '</h3>' + (b ? '<p>' + b + '</p>' : '') + '</div>' +
        (u ? '<a class="btn primary" target="_blank" rel="noopener noreferrer" href="' + esc(u) + '">' + ic('ext') + '<span>باز کردن</span></a>' : '<span class="badge muted">بدون نشانی</span>');
    } else if (it.kind === 'dropdown') {
      var opts = Array.isArray(it.options) ? it.options : [];
      el.innerHTML = '<details><summary><span>' + t + '</span>' + ic('chevron') + '</summary>' + (b ? '<p class="muted">' + b + '</p>' : '') +
        '<ul class="opts">' + opts.map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ul></details>';
    } else if (it.kind === 'audio') {
      var a = safeUrl(it.media, true);
      el.innerHTML = '<div class="item-main"><h3>' + t + '</h3>' + (b ? '<p>' + b + '</p>' : '') + (a ? '<audio controls preload="none" src="' + esc(a) + '"></audio>' : '<span class="badge muted">فایل صوتی ندارد</span>') + '</div>';
    }
    return el;
  }

  window.SHN = {
    sb: sb, URL: SUPABASE_URL, KEY: SUPABASE_KEY, connectError: connectError, $: $, esc: esc, toFa: toFa, faDigits: faDigits, errMsg: errMsg, fmtDate: fmtDate,
    toast: toast, modal: modal, confirmBox: confirmBox, paletteNode: paletteNode, supportModal: supportModal, mountMenu: mountMenu,
    getSession: getSession, getProfile: getProfile, requireRole: requireRole, signOut: signOut, initials: initials, fullName: fullName, avatarUri: avatarUri, avatarStyle: avatarStyle,
    employeeCreds: employeeCreds, sha256hex: sha256hex, renderItem: renderItem, cmpPages: cmpPages, safeUrl: safeUrl, KIND: KIND, KIND_ICON: KIND_ICON, SUPPORT: SUPPORT, fatal: fatal
  };
  document.addEventListener('DOMContentLoaded', function () { window.icInit && icInit(); });
})();
