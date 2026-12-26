/* س.ح.ن — هسته‌ی مشترک: اتصال به سرور سایت، ابزارها، تم، پنجره‌ها، منو */
(function () {
  'use strict';
  /* سرور همین سایت (بدون سرویس خارجی) */
  var SUPABASE_URL = location.origin;
  var SUPABASE_KEY = 'shn-local';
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
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { realtime: false });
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
      [/bucket not found|storage.*not found/i, 'فضای فایل گفتگو آماده نیست؛ به مدیر سایت خبر دهید.'],
      [/payload too large|exceeded the maximum/i, 'حجم فایل از حد مجاز (۵۰ مگابایت) بیشتر است.'],
      [/not_found/i, 'مورد پیدا نشد.'],
      [/owner_only/i, 'فقط «کارمند اصلی» یا «مدیر اصلی» می‌تواند این کار را انجام دهد.'],
      [/owner_protected/i, 'کارمند اصلی یا مدیر اصلی را نمی‌شود حذف کرد؛ اول مسئولیت را به کارمند دیگری بدهید.'],
      [/forbidden/i, 'اجازه‌ی این کار را ندارید.'],
      [/cannot_delete_self/i, 'حساب خودتان را نمی‌توانید حذف کنید.'],
      [/duplicate key|unique/i, 'این مورد قبلاً ثبت شده است.'],
      [/code_too_short/i, 'کد باید حداقل ۸ کاراکتر باشد.'],
      [/relation .* does not exist|could not find the (table|function)|schema cache/i, 'جدول‌های پایگاه داده ساخته نشده‌اند؛ به مدیر سایت خبر دهید.'],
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
  /* یک مجموعه‌رنگ برای هر سه کار (رنگ اصلی، پس‌زمینه، نوشته) */
  var COLORS = [
    { n: 'طلایی (لوگو)', h: 37, s: 76, l: 65 }, { n: 'ارغوانی', h: 290, s: 70, l: 60 }, { n: 'صورتی', h: 330, s: 80, l: 62 }, { n: 'قرمز', h: 0, s: 78, l: 58 },
    { n: 'نارنجی', h: 25, s: 90, l: 55 }, { n: 'زرد', h: 48, s: 95, l: 55 }, { n: 'لیمویی', h: 85, s: 70, l: 52 }, { n: 'سبز', h: 145, s: 60, l: 48 },
    { n: 'فیروزه‌ای', h: 175, s: 75, l: 45 }, { n: 'آبی یخی', h: 195, s: 65, l: 72 }, { n: 'آبی', h: 215, s: 85, l: 60 }, { n: 'نیلی', h: 235, s: 75, l: 62 },
    { n: 'قهوه‌ای', h: 25, s: 45, l: 42 }, { n: 'خاکستری', h: 220, s: 8, l: 65 }, { n: 'سفید', h: 0, s: 0, l: 100, fixed: 100 }, { n: 'مشکی', h: 0, s: 0, l: 0, fixed: 0 }, { n: 'بنفش', h: 263, s: 85, l: 65 }
  ];
  var ACC_ADJ = [18, -5, 0, -12, -20];
  var BG_L = [6, 13, 26, 86, 96];            /* تیره → روشن */
  var TX_L = [96, 84, 68, 32, 14];           /* روشن → تیره */
  var SLIDER = { a: ['ملایم', 'پررنگ'], b: ['تیره', 'روشن'], t: ['روشن', 'تیره'] };
  var DEF = { a: { i: 0, s: 2 }, b: { i: -1, s: 0 }, t: { i: -1, s: 1 } };
  var theme = JSON.parse(JSON.stringify(DEF));
  try {
    var st = JSON.parse(localStorage.getItem('shn_theme2') || 'null');
    if (st && st.a && st.b && st.t) theme = st;
  } catch (e) {}
  function hexToHsl(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return null;
    var n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0, l = (mx + mn) / 2, sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    return { h: Math.round(h), s: Math.round(sat * 100), l: Math.round(l * 100) };
  }
  function hslHex(h, s, l) {
    s /= 100; l /= 100; var k = function (n) { return (n + h / 30) % 12; }, a = s * Math.min(l, 1 - l), f = function (n) { var v = l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return ('0' + Math.round(v * 255).toString(16)).slice(-2); };
    return '#' + f(0) + f(8) + f(4);
  }
  function pick(key) {   /* رنگِ انتخاب‌شده‌ی یک بخش (هم از پالت، هم دلخواه) */
    var c = theme[key]; if (c.hex) { var x = hexToHsl(c.hex); return x ? { h: x.h, s: x.s, l: x.l, custom: true } : null; }
    return c.i >= 0 ? COLORS[c.i] : null;
  }
  function applyTheme() {
    var r = document.documentElement.style, A = pick('a') || COLORS[0], B = pick('b'), T = pick('t');
    var al = A.fixed !== undefined ? A.fixed : Math.max(25, Math.min(82, A.l + ACC_ADJ[theme.a.s]));
    var bgL = null, light = false, bh, bs;
    if (B) { bgL = B.fixed !== undefined ? B.fixed : BG_L[theme.b.s]; bh = B.h; bs = B.fixed !== undefined ? 0 : Math.min(B.s, 70); light = bgL > 55; }
    else { bh = A.h; bs = Math.min(A.s, 22); bgL = 8; }
    if (light && A.fixed === undefined && al > 60) al = Math.min(al, 48);
    r.setProperty('--accent', 'hsl(' + A.h + ' ' + A.s + '% ' + al + '%)');
    r.setProperty('--hue', String(A.h));
    r.setProperty('--accent-ink', al > 60 ? '#14151d' : '#ffffff');
    r.setProperty('--soft', 'hsla(' + A.h + ',' + A.s + '%,' + al + '%,.16)');
    var cs = Math.min(bs, 28);
    if (light) {
      r.setProperty('--bg', 'hsl(' + bh + ' ' + bs + '% ' + bgL + '%)');
      r.setProperty('--card', 'hsl(' + bh + ' ' + cs + '% ' + Math.min(100, bgL + 3) + '%)');
      r.setProperty('--card2', 'hsl(' + bh + ' ' + cs + '% ' + (bgL - 5) + '%)');
      r.setProperty('--border', 'hsl(' + bh + ' ' + cs + '% ' + (bgL - 15) + '%)');
    } else {
      r.setProperty('--bg', 'hsl(' + bh + ' ' + bs + '% ' + bgL + '%)');
      r.setProperty('--card', 'hsl(' + bh + ' ' + cs + '% ' + (bgL + 4.5) + '%)');
      r.setProperty('--card2', 'hsl(' + bh + ' ' + cs + '% ' + (bgL + 8) + '%)');
      r.setProperty('--border', 'hsl(' + bh + ' ' + cs + '% ' + (bgL + 17) + '%)');
    }
    var text;
    if (T) text = T.fixed !== undefined ? hslHex(0, 0, T.fixed) : 'hsl(' + T.h + ' ' + Math.min(T.s + 10, 100) + '% ' + TX_L[theme.t.s] + '%)';
    else text = light ? '#16171f' : '#f4f4f8';
    r.setProperty('--text', text);
    r.setProperty('--muted', T ? 'color-mix(in srgb,' + text + ' 62%,var(--bg))' : (light ? '#5d6073' : '#a3a6b8'));
    document.documentElement.classList.toggle('light', light);
    r.colorScheme = light ? 'light' : 'dark';
    try { localStorage.setItem('shn_theme2', JSON.stringify(theme)); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('shn:theme')); } catch (e) {}
    document.querySelectorAll('[data-tcolor]').forEach(function (b) { var k = b.getAttribute('data-tcolor'); b.style.background = cssOf(k); });
    document.querySelectorAll('.pal2').forEach(function (w) { if (w._sync) w._sync(); });
    document.querySelectorAll('.pal2').forEach(function (w) { if (w._upd) w._upd(); });
  }
  function cssOf(key) {   /* رنگ نمایشی هر بخش برای نقطه‌ها */
    var cs = getComputedStyle(document.documentElement);
    return key === 'a' ? cs.getPropertyValue('--accent') : key === 'b' ? cs.getPropertyValue('--bg') : cs.getPropertyValue('--text');
  }
  /* ---------- تم ذخیره‌شده‌ی کاربر (روی سرور) ---------- */
  var savedTheme = null;   /* JSON تمِ ذخیره‌شده؛ null = هنوز ذخیره نشده */
  function validTheme(t) { return t && t.a && t.b && t.t && typeof t.a.i === 'number' && typeof t.b.i === 'number' && typeof t.t.i === 'number'; }
  async function syncTheme(uid) {
    try {
      var r = await sb.from('user_prefs').select('theme').eq('user_id', uid).maybeSingle();
      var t = r && r.data && r.data.theme;
      if (validTheme(t)) { theme = t; savedTheme = JSON.stringify(t); applyTheme(); }
    } catch (e) { /* قابلیت هنوز فعال نشده؛ تم محلی می‌ماند */ }
  }
  async function saveTheme() {
    var r = await sb.rpc('set_my_theme', { p_theme: theme });
    if (r.error) throw r.error;
    savedTheme = JSON.stringify(theme); applyTheme();
  }
  async function restoreSavedTheme() {
    if (!savedTheme) { theme = JSON.parse(JSON.stringify(DEF)); } else { theme = JSON.parse(savedTheme); }
    applyTheme();
  }
  applyTheme();
  /* منوی رنگ: سه زبانه (رنگ اصلی/پس‌زمینه/نوشته) با یک پالت مشترک */
  function paletteNode() {
    var w = document.createElement('div'); w.className = 'palette-wrap pal2'; var cur = 'a';
    var TABS = [['a', 'رنگ اصلی'], ['b', 'پس‌زمینه'], ['t', 'نوشته']];
    w.innerHTML = '<div class="pal-tabs" role="tablist">' + TABS.map(function (t) { return '<button type="button" role="tab" data-k="' + t[0] + '"><i data-tcolor="' + t[0] + '"></i><span>' + t[1] + '</span></button>'; }).join('') + '</div>' +
      '<div class="pal-grid"></div>' +
      '<div class="pal-ctl"><label class="pal-range"><span data-r="lo"></span><input type="range" min="0" max="4" step="1"><span data-r="hi"></span></label>' +
      '<label class="pal-custom" title="رنگ دلخواه"><input type="color"><span>دلخواه</span></label><button type="button" class="pal-reset" data-r="reset"></button></div>';
    var grid = w.querySelector('.pal-grid'), rng = w.querySelector('input[type=range]'), col = w.querySelector('input[type=color]'), rs = w.querySelector('[data-r=reset]');
    COLORS.forEach(function (c, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'dot'; b.title = c.n; b.setAttribute('aria-label', c.n); b.setAttribute('data-i', i);
      b.style.background = 'hsl(' + c.h + ' ' + c.s + '% ' + (c.fixed !== undefined ? c.fixed : c.l) + '%)';
      b.onclick = function () { theme[cur].i = i; delete theme[cur].hex; applyTheme(); }; grid.appendChild(b);
    });
    w.querySelectorAll('.pal-tabs button').forEach(function (t) { t.onclick = function () { cur = t.getAttribute('data-k'); w._sync(); }; });
    rng.oninput = function () { theme[cur].s = +rng.value; applyTheme(); };
    col.oninput = function () { theme[cur].hex = col.value; theme[cur].i = -2; applyTheme(); };
    rs.onclick = function () { theme[cur] = JSON.parse(JSON.stringify(DEF[cur])); applyTheme(); };
    w._sync = function () {
      w.querySelectorAll('.pal-tabs button').forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-k') === cur); t.setAttribute('aria-selected', t.getAttribute('data-k') === cur); });
      var c = theme[cur];
      grid.querySelectorAll('.dot').forEach(function (d) { d.classList.toggle('on', !c.hex && +d.getAttribute('data-i') === c.i); });
      var pc = pick(cur), fixed = pc && pc.fixed !== undefined;
      rng.value = c.s; rng.disabled = !pc || fixed || cur === 'a' && false;
      w.querySelector('[data-r=lo]').textContent = SLIDER[cur][0]; w.querySelector('[data-r=hi]').textContent = SLIDER[cur][1];
      col.value = c.hex || (pc ? hslHex(pc.h, pc.s, pc.l) : '#888888');
      w.querySelector('.pal-custom').classList.toggle('on', !!c.hex);
      rs.textContent = cur === 'a' ? 'پیش‌فرض' : 'خودکار';
      rs.classList.toggle('on', cur !== 'a' ? c.i === -1 && !c.hex : c.i === 0 && !c.hex);
    };
    var sv = document.createElement('div'); sv.className = 'pal-save';
    sv.innerHTML = '<span class="pal-state"></span><span class="pal-btns"><button type="button" class="btn sm ghost" data-r="undo">برگرد به ذخیره‌شده</button><button type="button" class="btn sm primary" data-r="save">ذخیره به‌عنوان تم من</button></span>';
    w.appendChild(sv);
    var stEl = sv.querySelector('.pal-state'), bSave = sv.querySelector('[data-r=save]'), bUndo = sv.querySelector('[data-r=undo]');
    w._upd = function () {
      var now = JSON.stringify(theme), dirty = now !== savedTheme;
      stEl.textContent = savedTheme === null ? (dirty && now !== JSON.stringify(DEF) ? 'تغییرات ذخیره نشده است' : 'هنوز تمی ذخیره نشده') : (dirty ? 'تغییرات ذخیره نشده است' : 'تم شما ذخیره شده است');
      stEl.className = 'pal-state' + (savedTheme !== null && !dirty ? ' ok' : dirty && now !== JSON.stringify(DEF) ? ' warn' : '');
      bSave.disabled = !dirty; bUndo.disabled = !dirty;
    };
    bSave.onclick = async function () {
      bSave.disabled = true;
      try { await saveTheme(); toast('تم شما ذخیره شد و از این به بعد برای همه‌ی صفحه‌ها اعمال می‌شود.', 'success'); }
      catch (e) { toast(/set_my_theme|user_prefs|schema cache|PGRST202/i.test(String(e && e.message)) ? 'ذخیره‌ی تم هنوز فعال نشده است (به مدیر سایت خبر دهید).' : errMsg(e), 'error'); bSave.disabled = false; }
    };
    bUndo.onclick = restoreSavedTheme;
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
    /* جای‌گذاری هوشمند: منو هرگز از صفحه بیرون نمی‌زند و اگر بلند باشد اسکرول می‌خورد */
    function place() {
      pop.style.left = ''; pop.style.right = ''; pop.style.top = ''; pop.style.bottom = ''; pop.style.maxHeight = ''; pop.style.overflowY = 'auto'; pop.style.overscrollBehavior = 'contain';
      var vw = window.innerWidth, vh = window.innerHeight, b = btn.getBoundingClientRect(), r = pop.getBoundingClientRect(), pad = 10;
      var below = vh - r.top - pad, above = b.top - pad;
      if (r.height > below && above > below) { pop.style.top = 'auto'; pop.style.bottom = 'calc(100% + 10px)'; pop.style.maxHeight = Math.max(140, above - 4) + 'px'; }
      else pop.style.maxHeight = Math.max(140, below) + 'px';
      r = pop.getBoundingClientRect();
      var cur = parseFloat(getComputedStyle(pop).left) || 0;
      if (r.left < pad) pop.style.left = (cur + pad - r.left) + 'px';
      else if (r.right > vw - pad) pop.style.left = (cur - (r.right - (vw - pad))) + 'px';
    }
    btn.onclick = function (e) { e.stopPropagation(); if (pop.hidden) { render(); pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); place(); } else close(); };
    window.addEventListener('resize', function () { if (!pop.hidden) place(); });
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
    await syncTheme(s.user.id);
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
    if (/^https?:\/\//i.test(u) || /^mailto:|^tel:/i.test(u) || /^\/storage\/v1\/object\/public\//.test(u)) return u;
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
  var KIND = { page: 'صفحه', card: 'کارت', writing: 'نوشته', link: 'دکمه‌ی لینک', dropdown: 'کشویی', audio: 'صوت', image: 'عکس', video: 'ویدیو', riddle: 'معما', note: 'یادداشت', question: 'سوال', survey: 'نظرسنجی' };
  var KIND_ICON = { page: 'folder', card: 'card', writing: 'text', link: 'link', dropdown: 'list', audio: 'mic', image: 'image', video: 'film', riddle: 'puzzle', note: 'pen', question: 'info', survey: 'list' };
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
    } else if (window.SHN_TPL && window.SHN_TPL[it.kind]) {
      window.SHN_TPL[it.kind](it, el);
    }
    if (it.kind !== 'page' && S_rateHook) { var rb = S_rateHook(it); if (rb) (el.querySelector('.item-main') || el).appendChild(rb); }
    return el;
  }
  var S_rateHook = null;
  /* شکلک نمره: ۱ ناراحت (قرمز)، ۲ عادی (نارنجی)، ۳ خوشحال (سبز) */
  var FACE = { 1: ['#dc2626', 'M8 16.2c1-1.3 2.4-2 4-2s3 .7 4 2'], 2: ['#d97706', 'M8.5 15h7'], 3: ['#16a34a', 'M8 14c1 1.8 2.4 2.7 4 2.7s3-.9 4-2.7'] };
  function faceSvg(score, size) {
    var f = FACE[score] || FACE[2];
    return '<svg class="face" viewBox="0 0 24 24" width="' + (size || 22) + '" height="' + (size || 22) + '" fill="none" stroke="' + f[0] + '" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.3"/><circle cx="9" cy="10" r=".6" fill="' + f[0] + '"/><circle cx="15" cy="10" r=".6" fill="' + f[0] + '"/><path d="' + f[1] + '"/></svg>';
  }
  function faceOfAvg(avg) { return avg < 1.67 ? 1 : avg < 2.34 ? 2 : 3; }

  window.SHN = {
    fetchPages: async function () {   /* سقف ۱۰۰۰ ردیفی PostgREST: صفحه‌به‌صفحه می‌خوانیم */
      var out = [], from = 0, N = 1000;
      for (;;) {
        var r = await sb.from('pages').select('*').order('sort', { ascending: true }).order('id', { ascending: true }).range(from, from + N - 1);
        if (r.error) return r;
        out = out.concat(r.data || []); if ((r.data || []).length < N) break; from += N;
      }
      return { data: out, error: null };
    },
    faceSvg: faceSvg, faceOfAvg: faceOfAvg, setRateHook: function (f) { S_rateHook = f; },
    fetchStats: async function () {
      var out = {}, from = 0, N = 1000;
      for (;;) {
        var r = await sb.from('page_rating_stats').select('*').order('page_id', { ascending: true }).range(from, from + N - 1);
        if (r.error) return out;
        (r.data || []).forEach(function (x) { out[x.page_id] = x; }); if ((r.data || []).length < N) break; from += N;
      }
      return out;
    },
    sb: sb, URL: SUPABASE_URL, KEY: SUPABASE_KEY, connectError: connectError, $: $, esc: esc, toFa: toFa, faDigits: faDigits, errMsg: errMsg, fmtDate: fmtDate,
    toast: toast, modal: modal, confirmBox: confirmBox, paletteNode: paletteNode, saveTheme: saveTheme, supportModal: supportModal, mountMenu: mountMenu,
    getSession: getSession, getProfile: getProfile, requireRole: requireRole, signOut: signOut, initials: initials, fullName: fullName, avatarUri: avatarUri, avatarStyle: avatarStyle,
    employeeCreds: employeeCreds, sha256hex: sha256hex, renderItem: renderItem, cmpPages: cmpPages, safeUrl: safeUrl, KIND: KIND, KIND_ICON: KIND_ICON, SUPPORT: SUPPORT, fatal: fatal
  };
  document.addEventListener('DOMContentLoaded', function () { window.icInit && icInit(); });
})();
