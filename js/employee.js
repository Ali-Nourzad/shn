/* پنل کارمند — هسته: مسیریابی، منوی خروج هوشمند، صفحه‌ی خانه */
(function () {
  'use strict';
  var S = SHN, $ = S.$, sb = S.sb;
  var E = window.E = { me: null, views: {}, pages: [], S: S, sb: sb };

  /* ---------- دسترسی به داده ---------- */
  E.loadPages = async function () {
    var r = await sb.from('pages').select('*').order('sort', { ascending: true });
    if (r.error) throw r.error;
    E.pages = r.data || []; return E.pages;
  };
  E.byId = function (id) { return E.pages.find(function (x) { return x.id === id; }); };
  E.kids = function (id) { return E.pages.filter(function (x) { return (x.parent_id || null) === (id || null); }).sort(function (a, b) { return a.sort - b.sort; }); };
  E.chain = function (id) { var o = [], n = E.byId(id), g = 0; while (n && g++ < 20) { o.unshift(n); n = n.parent_id ? E.byId(n.parent_id) : null; } return o; };
  E.sections = function () { return E.kids(null); };
  E.busy = function (btn, on) { if (btn) btn.disabled = !!on; };

  /* ---------- مسیر ---------- */
  E.parse = function () {
    var h = location.hash.replace(/^#\/?/, ''), p = h.split('/');
    if (p[0] === 'people') return { k: 'people', sub: p[1] === 'staff' ? 'staff' : 'users' };
    if (p[0] === 'pages') return { k: 'pages', id: p[1] || null };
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
    app.innerHTML = '<div class="cards"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
    try {
      if (r.k === 'people') await E.views.people(r.sub);
      else if (r.k === 'pages') await E.views.pages(r.id);
      else await E.views.home();
    } catch (e) {
      app.innerHTML = '<div class="empty">' + ic('warn') + S.esc(S.errMsg(e)) + '<br><button class="btn primary" style="margin-top:14px" onclick="location.reload()">تلاش دوباره</button></div>';
    }
    window.scrollTo(0, 0);
  }
  E.render = render;

  /* ---------- منوی خروج متناسب با صفحه‌ای که در آن هستید ---------- */
  function exitItems() {
    var r = E.parse(), out = [];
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
      { icon: 'phone', label: 'تماس با پشتیبانی', onClick: function () { S.supportModal('call'); } },
      { sep: true },
      { icon: 'logout', label: 'خروج از حساب', danger: true, onClick: function () { S.signOut(); } }
    ]);
  }

  /* ---------- خانه ---------- */
  E.views.home = async function () {
    var res = await Promise.all([sb.from('profiles').select('id,role,status,access_all'), E.loadPages(), sb.from('employee_codes').select('id,uses,max_uses')]);
    if (res[0].error) throw res[0].error;
    var ppl = res[0].data || [], users = ppl.filter(function (p) { return p.role === 'user'; });
    var codes = res[2].data || [], free = codes.filter(function (c) { return !c.max_uses || c.uses < c.max_uses; }).length;
    var app = $('app');
    app.innerHTML =
      '<div class="page-head fade"><div><h1>خوش آمدید' + (E.me.first_name ? '، ' + S.esc(E.me.first_name) : '') + '</h1><p class="sub">همه‌چیز را از اینجا مدیریت کنید.</p></div></div>' +
      '<div class="stats fade">' +
        '<div class="stat"><b>' + S.toFa(users.length) + '</b><span>کاربر ثبت‌شده</span></div>' +
        '<div class="stat"><b>' + S.toFa(users.filter(function (u) { return u.status === 'blocked'; }).length) + '</b><span>کاربر مسدود</span></div>' +
        '<div class="stat"><b>' + S.toFa(E.sections().length) + '</b><span>صفحه‌ی کاربر</span></div>' +
        '<div class="stat"><b>' + S.toFa(free) + '</b><span>کد کارمند فعال</span></div></div>' +
      '<div class="cards">' +
        '<a class="tile fade" href="#/people"><div class="tile-ic">' + ic('users') + '</div><h3>افراد</h3><p>افزودن، ویرایش و حذف کاربران؛ تعیین اینکه هر کاربر کدام صفحه‌ها را ببیند؛ مدیریت کارمندان و کدها.</p></a>' +
        '<a class="tile fade" href="#/pages"><div class="tile-ic">' + ic('grid') + '</div><h3>صفحه‌های کاربر</h3><p>ساخت صفحه، کارت، نوشته، دکمه، منوی کشویی و صوت برای پنل کاربران.</p></a>' +
      '</div>';
  };

  /* ---------- شروع ---------- */
  E.start = async function () {
    if (!sb) return S.fatal(S.connectError);
    var g = await S.requireRole('employee');
    if (g.profile.status === 'blocked') { await S.signOut(); return; }
    E.me = g.profile;
    $('whoName').textContent = S.fullName(E.me); $('whoAv').textContent = S.initials(E.me); $('who').hidden = false;
    var mm = S.mountMenu($('menuBtn'), menuItems);
    window.addEventListener('hashchange', function () { mm.close(); render(); });
    render();
  };
})();
