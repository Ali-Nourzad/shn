/* پنل کارمند — هسته: مسیریابی، منوی خروج هوشمند، صفحه‌ی خانه */
(function () {
  'use strict';
  var S = SHN, $ = S.$, sb = S.sb;
  var E = window.E = { me: null, views: {}, pages: [], S: S, sb: sb };

  /* ---------- دسترسی به داده ---------- */
  E.loadPages = async function () {
    var r = await S.fetchPages();
    if (r.error) throw r.error;
    E.pages = r.data || []; try { E.stats = await S.fetchStats(); } catch (e) { E.stats = {}; } return E.pages;
  };
  E.byId = function (id) { return E.pages.find(function (x) { return x.id === id; }); };
  E.kids = function (id) { return E.pages.filter(function (x) { return (x.parent_id || null) === (id || null); }).sort(S.cmpPages); };
  E.chain = function (id) { var o = [], n = E.byId(id), g = 0; while (n && g++ < 20) { o.unshift(n); n = n.parent_id ? E.byId(n.parent_id) : null; } return o; };
  E.sections = function () { return E.kids(null); };
  E.busy = function (btn, on) { if (btn) btn.disabled = !!on; };

  /* ---------- مسیر ---------- */
  E.parse = function () {
    var h = location.hash.replace(/^#\/?/, ''), p = h.split('/');
    if (p[0] === 'people') return { k: 'people', sub: p[1] === 'staff' && E.me && (E.me.is_owner || E.me.is_root) ? 'staff' : 'users' };
    if (p[0] === 'pages') return { k: 'pages', id: p[1] || null };
    if (p[0] === 'chat') return { k: 'chat', id: p[1] || null };
    return { k: 'home' };
  };

  E.crumbs = function (arr) {
    var h = '<nav class="crumbs" aria-label="مسیر"><a href="#/">' + ic('home') + ' پنل</a>';
    arr.forEach(function (c, i) {
      h += ic('forward') + (i === arr.length - 1 || !c.href ? '<span class="cur">' + S.esc(c.t) + '</span>' : '<a href="' + c.href + '">' + S.esc(c.t) + '</a>');
    });
    return h + '</nav>';
  };

  async function render() {
    var r = E.parse();
    document.querySelectorAll('#nav a').forEach(function (a) { a.classList.toggle('on', a.dataset.k === r.k); });
    var app = $('app');
    /* پیام‌رسان بازِ فعلی با عوض‌شدن گفتگو دوباره ساخته نمی‌شود */
    if (r.k === 'chat' && S.chat.active()) { if (r.id) S.chat.open(r.id); else S.chat.showEmpty(); return; }
    if (r.k !== 'chat') S.chat.unmount();
    var sameView = E._lastHash === location.hash && r.k !== 'chat', keepY = window.scrollY;
    E._lastHash = location.hash;
    if (!sameView) app.innerHTML = '<div class="cards"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
    try {
      if (r.k === 'chat') await E.views.chat(r.id);
      else if (r.k === 'people') await E.views.people(r.sub);
      else if (r.k === 'pages') await E.views.pages(r.id);
      else await E.views.home();
    } catch (e) {
      app.innerHTML = '<div class="empty">' + ic('warn') + S.esc(S.errMsg(e)) + '<br><button class="btn primary" style="margin-top:14px" onclick="location.reload()">تلاش دوباره</button></div>';
    }
    window.scrollTo(0, sameView ? keepY : 0);
  }
  E.render = render;

  /* ---------- منوی خروج متناسب با صفحه‌ای که در آن هستید ---------- */
  function exitItems() {
    var r = E.parse(), out = [];
    if (r.k === 'chat') {
      if (r.id) out.push({ icon: 'back', label: 'بستن این گفتگو', onClick: function () { location.hash = '#/chat'; } });
      out.push({ icon: 'home', label: 'خروج از «پیام‌ها»', onClick: function () { location.hash = '#/'; } });
    }
    if (r.k === 'people') out.push({ icon: 'back', label: 'خروج از «افراد»', onClick: function () { location.hash = '#/'; } });
    if (r.k === 'pages' && !r.id) out.push({ icon: 'back', label: 'خروج از «صفحه‌های کاربر»', onClick: function () { location.hash = '#/'; } });
    if (r.k === 'pages' && r.id) {
      var path = E.chain(r.id), cur = path[path.length - 1];
      if (cur) {
        out.push({ icon: 'back', label: 'خروج از «' + cur.title + '»', onClick: function () { location.hash = cur.parent_id ? '#/pages/' + cur.parent_id : '#/pages'; } });
        if (path.length > 1) out.push({ icon: 'grid', label: 'خروج به فهرست صفحه‌ها', onClick: function () { location.hash = '#/pages'; } });
        out.push({ icon: 'home', label: 'خروج به پنل', onClick: function () { location.hash = '#/'; } });
      }
    }
    if (out.length) out.push({ sep: true });
    return out;
  }
  function menuItems() {
    var pal = document.createElement('div'); pal.appendChild(S.paletteNode());
    return exitItems().concat([
      { sep: true, label: 'رنگ‌بندی سایت' }, { node: pal }, { sep: true },
      ].concat(E.me && E.me.is_root ? [{ icon: 'key', label: 'تغییر کد ورود مدیر اصلی', onClick: rootCode }] : [], E.me && (E.me.is_root || E.me.is_owner) ? [{ icon: 'database', label: 'مدیریت داده‌ها (استودیو)', onClick: function () { location.href = '/studio/index.html'; } }] : [], [
      { icon: 'eye', label: 'دیدن پنل کاربر (پیش‌نمایش)', onClick: function () { location.href = 'user-dashboard.html?preview=all'; } },
      { icon: 'phone', label: 'تماس با پشتیبانی', onClick: function () { S.supportModal('call'); } },
      { sep: true },
      { icon: 'logout', label: 'خروج از حساب', danger: true, onClick: function () { S.signOut(); } }
    ]));
  }
  function rootCode() {
    var w = document.createElement('div');
    w.innerHTML = '<div class="field"><label>کد جدید (حداقل ۸ کاراکتر)</label><input id="rc" class="ltr" autocomplete="off" spellcheck="false"></div><div class="hint">بعد از تغییر باید با کد جدید دوباره وارد شوید. کد را جای امنی نگه دارید.</div><div class="msg"></div>';
    S.modal({ title: 'تغییر کد مدیر اصلی', body: w, actions: [
      { label: 'ذخیره', cls: 'primary', icon: 'check', onClick: async function (m) {
        var v = w.querySelector('#rc').value.trim(), g = w.querySelector('.msg');
        if (v.length < 8) { g.className = 'msg error'; g.textContent = 'کد باید حداقل ۸ کاراکتر باشد.'; return; }
        m.setBusy(true); var r = await sb.rpc('root_set_code', { p_code: v }); m.setBusy(false);
        if (r.error) { g.className = 'msg error'; g.textContent = S.errMsg(r.error); return; }
        S.toast('کد تغییر کرد. دوباره وارد شوید.', 'success'); m.close(); setTimeout(function () { S.signOut(); }, 900);
      } },
      { label: 'انصراف', onClick: function (m) { m.close(); } }] });
  }

  /* ---------- پیام‌رسان ---------- */
  E.views.chat = async function (id) {
    var app = $('app'); app.innerHTML = '';
    await S.chat.mount(app, {
      staff: true, me: E.me, chatId: id,
      onOpen: function (i) { location.hash = '#/chat/' + i; },
      onBack: function () { if (location.hash !== '#/chat') location.hash = '#/chat'; }
    });
  };

  /* ---------- خانه ---------- */
  E.views.home = async function () {
    var res = await Promise.all([sb.from('profiles').select('id,role,status,access_all'), E.loadPages()]);
    if (res[0].error) throw res[0].error;
    var ppl = res[0].data || [], users = ppl.filter(function (p) { return p.role === 'user'; });
    var free = ppl.filter(function (p) { return p.role === 'employee' && p.status === 'active'; }).length;
    var app = $('app');
    app.innerHTML =
      '<div class="page-head fade"><div><h1>خوش آمدید' + (E.me.first_name ? '، ' + S.esc(E.me.first_name) : '') + '</h1><p class="sub">همه‌چیز را از اینجا مدیریت کنید.</p></div></div>' +
      '<div class="stats fade">' +
        '<div class="stat"><b>' + S.toFa(users.length) + '</b><span>کاربر ثبت‌شده</span></div>' +
        '<div class="stat"><b>' + S.toFa(users.filter(function (u) { return u.status === 'blocked'; }).length) + '</b><span>کاربر مسدود</span></div>' +
        '<div class="stat"><b>' + S.toFa(E.sections().length) + '</b><span>صفحه‌ی کاربر</span></div>' +
        '<div class="stat"><b>' + S.toFa(free) + '</b><span>کارمند فعال</span></div></div>' +
      '<div class="cards">' +
        '<a class="tile fade" href="#/chat"><div class="tile-ic">' + ic('chat') + '</div><h3>پیام‌ها</h3><p>پیام‌های کاربران به پشتیبانی، گفتگو و گروه با همکاران، ارسال عکس، ویدیو، فایل و پیام صوتی.</p></a>' +
        '<a class="tile fade" href="#/people"><div class="tile-ic">' + ic('users') + '</div><h3>افراد</h3><p>افزودن، ویرایش و حذف کاربران؛ تعیین اینکه هر کاربر کدام صفحه‌ها را ببیند؛ مدیریت کارمندان.</p></a>' +
        '<a class="tile fade" href="#/pages"><div class="tile-ic">' + ic('grid') + '</div><h3>صفحه‌های کاربر</h3><p>ساخت صفحه، کارت، نوشته، دکمه، منوی کشویی و صوت برای پنل کاربران.</p></a>' +
      '</div>';
  };

  /* ---------- شروع ---------- */
  E.start = async function () {
    if (!sb) return S.fatal(S.connectError);
    var g = await S.requireRole('employee');
    if (g.profile.status === 'blocked') { await S.signOut(); return; }
    E.me = g.profile;
    $('whoName').textContent = S.fullName(E.me); $('whoAv').textContent = ''; $('whoAv').setAttribute('style', S.avatarStyle(E.me.id, E.me.role)); $('who').hidden = false;
    var mm = S.mountMenu($('menuBtn'), menuItems);
    S.chat.watch(function (n) { var b = $('navChat'); if (!b) return; b.hidden = !n; b.textContent = S.toFa(n > 99 ? '99+' : n); });
    window.addEventListener('hashchange', function () { mm.close(); render(); });
    render();
  };
})();
