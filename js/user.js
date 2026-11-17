/* پنل کاربر: فقط صفحه‌هایی را می‌بیند که کارمند اجازه داده (سرور با RLS فیلتر می‌کند) */
(function () {
  'use strict';
  var S = SHN, $ = S.$, sb = S.sb, app = $('app');
  var me = null, items = [], loaded = false;
  /* حالت پیش‌نمایش: کارمند با حساب خودش پنل کاربر را می‌بیند (preview=all یا شناسه‌ی یک کاربر) */
  var PV = new URLSearchParams(location.search).get('preview'), pvUser = null;

  var byId = function (id) { return items.find(function (x) { return x.id === id; }); };
  var kids = function (id) { return items.filter(function (x) { return x.parent_id === id; }).sort(S.cmpPages); };
  var roots = function () { return items.filter(function (x) { return !x.parent_id; }).sort(function (a, b) { return a.sort - b.sort; }); };
  function chain(id) { var out = [], n = byId(id), g = 0; while (n && g++ < 20) { out.unshift(n); n = n.parent_id ? byId(n.parent_id) : null; } return out; }

  /* هر بخش یک رنگ مخصوص خودش دارد (از روی شناسه) تا صفحه‌ها شبیه هم نباشند */
  var HUES = [263, 12, 172, 38, 200, 330, 100, 285, 350, 218];
  function hueOf(id) { var h = 0, s = String(id || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return HUES[h % HUES.length]; }
  function hueStyle() { return ''; } /* رنگ را خود کاربر از تنظیمات انتخاب می‌کند */
  function greet() { var h = new Date().getHours(); return h < 5 ? 'شب بخیر' : h < 12 ? 'صبح بخیر' : h < 16 ? 'ظهر بخیر' : h < 19 ? 'عصر بخیر' : 'شب بخیر'; }
  function pathTitle(it) { return chain(it.id).slice(0, -1).map(function (n) { return n.title; }).join(' › '); }
  var query = '';

  async function load() {
    var r = await sb.from('pages').select('*').order('sort', { ascending: true });
    if (r.error) throw r.error;
    items = r.data || []; loaded = true;
    if (PV && PV !== 'all') {
      var q = await Promise.all([sb.from('profiles').select('*').eq('id', PV), sb.from('page_access').select('page_id').eq('user_id', PV), sb.from('page_deny').select('page_id').eq('user_id', PV)]);
      pvUser = (q[0].data || [])[0]; if (!pvUser) throw new Error('این کاربر پیدا نشد.');
      var acc = (q[1].data || []).map(function (x) { return x.page_id; }), den = (q[2].data || []).map(function (x) { return x.page_id; });
      var map = {}; items.forEach(function (x) { map[x.id] = x; });
      items = items.filter(function (x) {
        if (!(pvUser.access_all || acc.indexOf(x.root_id) >= 0)) return false;
        for (var n = x, g = 0; n && g++ < 30; n = n.parent_id ? map[n.parent_id] : null) if (den.indexOf(n.id) >= 0) return false;
        return true;
      });
    }
  }

  function route() {
    if (/^#\/support/.test(location.hash)) return { id: null, support: true };
    var m = location.hash.match(/^#\/p\/(.+)$/); return m ? { id: m[1] } : { id: null };
  }

  function crumbsHtml(path) {
    var h = '<nav class="crumbs" aria-label="مسیر"><a href="#/">' + ic('home') + ' خانه</a>';
    path.forEach(function (n, i) {
      h += ic('forward') + (i === path.length - 1 ? '<span class="cur">' + S.esc(n.title) + '</span>' : '<a href="#/p/' + n.id + '">' + S.esc(n.title) + '</a>');
    });
    return h + '</nav>';
  }

  function render() {
    if (me.status === 'blocked') {
      app.innerHTML = '<div class="blocked-box fade">' + ic('ban') + '<h2 style="margin:10px 0">دسترسی شما مسدود شده است</h2><p class="muted" style="margin-bottom:20px">برای رفع مسدودی با پشتیبانی تماس بگیرید.</p>' +
        '<button class="btn primary" id="bSup" type="button">' + ic('phone') + '<span>تماس با پشتیبانی</span></button></div>';
      $('bSup').onclick = function () { S.supportModal('call'); };
      return;
    }
    var r = route(), cur = r.id ? byId(r.id) : null;
    if (r.support) {
      if (S.chat.active()) return;
      app.innerHTML = '';
      S.chat.mount(app, { staff: false, me: me });
      return;
    }
    S.chat.unmount();
    if (r.id && !cur) {
      app.innerHTML = '<div class="empty fade">' + ic('lock') + 'این صفحه وجود ندارد یا دسترسی شما به آن بسته شده است.<br><a class="btn primary" style="margin-top:14px" href="#/">بازگشت به خانه</a></div>';
      return;
    }
    var list = cur ? kids(cur.id) : roots();
    var head = '';
    var total = items.filter(function (x) { return x.parent_id; }).length;
    if (!cur) {
      head = '<section class="uhero fade"><div><span class="eyebrow">' + greet() + '</span><h1>' + S.esc(me.first_name || 'دوست عزیز') + '</h1><p class="sub">بخش موردنظر خود را انتخاب کنید یا در همه‌ی محتوا جستجو کنید.</p></div>' +
        '<div class="uhero-stats"><div><b>' + S.toFa(roots().length) + '</b><span>بخش</span></div><div><b>' + S.toFa(total) + '</b><span>مطلب</span></div></div></section>' +
        '<div class="toolbar fade"><label class="searchbox">' + ic('search') + '<input id="q" type="search" placeholder="جستجو در همه‌ی بخش‌ها…" autocomplete="off" value="' + S.esc(query) + '"></label>' +
        (PV ? '' : '<a class="btn primary" href="#/support">' + ic('headset') + '<span>گفتگو با پشتیبانی</span></a>') + '</div>';
    } else {
      var rt = chain(cur.id)[0], ch = kids(cur.id), nn = ch.filter(function (x) { return x.num !== null && x.num !== undefined; }).length;
      var cimg = S.safeUrl(cur.image, true);
      head = crumbsHtml(chain(cur.id)) + '<div class="page-head sect fade">' + (cimg ? '<img class="sect-img" alt="" src="' + S.esc(cimg) + '">' : '<div class="sect-ic">' + ic(cur.icon || 'folder') + '</div>') +
        '<div style="flex:1;min-width:0"><h1>' + S.esc(cur.title) + '</h1>' + (cur.body ? '<p class="sub">' + S.esc(cur.body) + '</p>' : '') + '</div>' +
        '<span class="chip2">' + S.toFa(ch.length) + ' مورد' + (nn ? ' · ' + S.toFa(nn) + ' شماره‌دار' : '') + '</span>' +
        '<button class="btn sm ghost" id="upBtn" type="button">' + ic('back') + '<span>بازگشت</span></button></div>';
    }
    app.innerHTML = head + '<div id="list"></div>';
    function renderList() {
    var box = $('list'); box.innerHTML = ''; box.className = '';
    if (!cur && query) {
      var q = query.toLowerCase(), hits = items.filter(function (x) { return x.parent_id && ((x.title || '').toLowerCase().indexOf(q) >= 0 || (x.body || '').toLowerCase().indexOf(q) >= 0 || (x.num !== null && x.num !== undefined && String(x.num) === S.faDigits(query))); }).slice(0, 60);
      if (!hits.length) { box.innerHTML = '<div class="empty fade">' + ic('search') + 'چیزی برای «' + S.esc(query) + '» پیدا نشد.</div>'; return; }
      box.className = 'items';
      hits.forEach(function (it) {
        var el = document.createElement('button'); el.type = 'button'; el.className = 'item item-open fade'; el.setAttribute('style', hueStyle(hueOf(it.root_id)));
        el.innerHTML = '<div class="item-ic">' + ic(it.kind === 'page' ? (it.icon || 'folder') : S.KIND_ICON[it.kind]) + '</div><div class="item-main"><h3>' + (it.num !== null && it.num !== undefined ? '<span class="num">' + S.toFa(it.num) + '</span>' : '') + S.esc(it.title) + '</h3><p>' + S.esc(pathTitle(it)) + ' · ' + S.esc(S.KIND[it.kind]) + '</p></div><span class="item-go">' + ic('forward') + '</span>';
        el.onclick = function () { location.hash = '#/p/' + (it.kind === 'page' ? it.id : it.parent_id); };
        box.appendChild(el);
      });
      return;
    }
    if (!list.length) {
      box.innerHTML = '<div class="empty fade">' + ic(cur ? 'folder' : 'lock') + (cur ? 'هنوز محتوایی در این صفحه گذاشته نشده است.' : 'هنوز صفحه‌ای برای شما فعال نشده است.<br>پس از اینکه کارمند دسترسی بدهد اینجا نمایش داده می‌شود.') + '</div>';
    } else if (!cur) {
      box.className = 'cards';
      list.forEach(function (p) {
        var t = document.createElement('button'); t.type = 'button'; t.className = 'tile fade'; t.setAttribute('style', hueStyle(hueOf(p.id)));
        var pimg = S.safeUrl(p.image, true);
        t.innerHTML = (pimg ? '<img class="tile-img" alt="" loading="lazy" src="' + S.esc(pimg) + '">' : '<div class="tile-ic">' + ic(p.icon || 'folder') + '</div>') + '<h3>' + S.esc(p.title) + '</h3>' + (p.body ? '<p>' + S.esc(p.body) + '</p>' : '') +
          '<div class="meta"><span>' + S.toFa(kids(p.id).length) + ' مورد</span></div>';
        t.onclick = function () { location.hash = '#/p/' + p.id; };
        box.appendChild(t);
      });
    } else {
      var allNum = list.length > 5 && list.every(function (x) { return x.num !== null && x.num !== undefined; });
      box.className = 'items' + (allNum ? ' compact' : '') + (list.filter(function (x) { return x.kind === 'card' || x.kind === 'page'; }).length >= 2 ? ' mosaic' : '');
      box.setAttribute('style', hueStyle(hueOf(cur.root_id || cur.id)));
      list.forEach(function (it) { var el = S.renderItem(it, function (x) { location.hash = '#/p/' + x.id; }); el.classList.add('fade'); box.appendChild(el); });
    }
    }
    renderList();
    var up = $('upBtn'); if (up) up.onclick = goUp;
    var qi = $('q');
    if (qi) {
      qi.oninput = function () { query = qi.value.trim(); renderList(); };
      if (query) renderList();
    }
    window.scrollTo(0, 0);
  }
  function goUp() { var c = route().id && byId(route().id); location.hash = c && c.parent_id ? '#/p/' + c.parent_id : '#/'; }

  /* منوی سربرگ — گزینه‌های خروج بسته به صفحه‌ای که در آن هستید */
  function menuItems() {
    var pal = document.createElement('div'); pal.appendChild(S.paletteNode());
    var out = [], cur = route().id && byId(route().id);
    if (route().support) { out.push({ icon: 'back', label: 'خروج از پشتیبانی', onClick: function () { location.hash = '#/'; } }); out.push({ sep: true }); }
    if (cur) {
      var path = chain(cur.id);
      out.push({ icon: 'back', label: 'خروج از «' + cur.title + '»', onClick: goUp });
      if (path.length > 1) out.push({ icon: 'home', label: 'خروج از بخش «' + path[0].title + '»', onClick: function () { location.hash = '#/'; } });
      out.push({ sep: true });
    }
    if (!PV) out.push({ icon: 'user', label: 'حساب من', onClick: profileModal });
    out.push({ sep: true, label: 'رنگ‌بندی سایت' }, { node: pal }, { sep: true });
    if (PV) { out.push({ icon: 'back', label: 'بازگشت به پنل کارمند', onClick: leavePreview }); return out; }
    out.push({ icon: 'phone', label: 'تماس با پشتیبانی', onClick: function () { S.supportModal('call'); } });
    out.push({ icon: 'chat', label: 'گفتگو با پشتیبانی', onClick: function () { location.hash = '#/support'; } });
    out.push({ sep: true });
    out.push({ icon: 'logout', label: 'خروج از حساب', danger: true, onClick: function () { S.signOut(); } });
    return out;
  }

  function profileModal() {
    var w = document.createElement('div');
    w.innerHTML = '<div class="row2"><div class="field"><label>نام</label><input id="pf"></div><div class="field"><label>نام خانوادگی</label><input id="pl"></div></div>' +
      '<div class="field"><label>شماره تلفن</label><input id="pp" type="tel"></div>' +
      '<div class="field"><label>ایمیل</label><input type="email" disabled id="pe"></div><div class="msg"></div>';
    w.querySelector('#pf').value = me.first_name || ''; w.querySelector('#pl').value = me.last_name || '';
    w.querySelector('#pp').value = me.phone || ''; w.querySelector('#pe').value = me.email || '';
    S.modal({
      title: 'حساب من', body: w, actions: [
        { label: 'ذخیره', cls: 'primary', icon: 'check', onClick: async function (m) {
          m.setBusy(true);
          var r = await sb.rpc('update_my_profile', { p_first: w.querySelector('#pf').value.trim(), p_last: w.querySelector('#pl').value.trim(), p_phone: S.faDigits(w.querySelector('#pp').value.trim()) });
          m.setBusy(false);
          if (r.error) { w.querySelector('.msg').className = 'msg error'; w.querySelector('.msg').textContent = S.errMsg(r.error); return; }
          me = await S.getProfile(me.id); head(); render(); S.toast('ذخیره شد.', 'success'); m.close();
        } },
        { label: 'انصراف', onClick: function (m) { m.close(); } }
      ]
    });
  }
  function leavePreview() { location.href = 'employee_dashboard.html' + (PV && PV !== 'all' ? '#/people' : ''); }
  function previewBar() {
    var b = document.getElementById('pvBar') || document.createElement('div'); b.id = 'pvBar'; b.className = 'pv-bar';
    var who = PV === 'all' ? 'یک کاربر با دسترسی به همه‌ی بخش‌ها' : S.fullName(pvUser || me);
    b.innerHTML = '<span>' + ic('eye') + '<b>نمای کاربر</b> · پنل «' + S.esc(who) + '» را می‌بینید؛ هیچ حسابی ساخته نمی‌شود.</span>' +
      '<span class="pv-act"><select id="pvSel" aria-label="نمایش به‌عنوان"><option value="all">کاربر نمونه (همه‌ی بخش‌ها)</option></select><button type="button" class="btn sm">بازگشت به پنل کارمند</button></span>';
    b.querySelector('button').onclick = leavePreview;
    var sel = b.querySelector('#pvSel');
    sb.from('profiles').select('id,first_name,last_name,role,status').eq('role', 'user').then(function (r) {
      (r.data || []).forEach(function (u) { var o = document.createElement('option'); o.value = u.id; o.textContent = 'مثل ' + S.fullName(u); sel.appendChild(o); });
      sel.value = PV;
    });
    sel.onchange = function () { location.href = 'user-dashboard.html?preview=' + encodeURIComponent(sel.value) + location.hash; };
    if (!b.parentNode) document.body.insertBefore(b, document.body.firstChild);
  }
  function head() {
    $('hello').textContent = S.fullName(me);
    $('whoName').textContent = S.fullName(me); $('whoAv').textContent = ''; $('whoAv').setAttribute('style', S.avatarStyle(me.id, me.role)); $('who').hidden = false;
  }

  (async function init() {
    if (!sb) return S.fatal(S.connectError);
    var g = await S.requireRole(PV ? 'employee' : 'user'); me = g.profile;
    if (PV) {
      if (PV === 'all') me = { id: me.id, role: 'user', first_name: 'کاربر', last_name: 'نمونه', status: 'active' };
      previewBar();
    }
    head();
    S.mountMenu($('menuBtn'), menuItems);
    if (PV) { /* بدون پشتیبانی و بدون به‌روزرسانی پروفایل */ }
    else if (me.status !== 'blocked') {
      $('supBtn').hidden = false;
      S.chat.watch(function (n) { var b = $('navChat'); if (!b) return; b.hidden = !n; b.textContent = S.toFa(n > 99 ? '99+' : n); });
    }
    try { await load(); } catch (e) { return S.fatal(S.errMsg(e)); }
    if (PV && pvUser) { me = pvUser; head(); previewBar(); }
    if (PV && route().support) location.hash = '#/';
    render();
    window.addEventListener('hashchange', render);
    /* دسترسی‌ها ممکن است عوض شده باشد؛ هنگام برگشتن به تب دوباره بخوان */
    document.addEventListener('visibilitychange', async function () {
      if (document.hidden) return;
      try { if (!PV) me = await S.getProfile(me.id); await load(); if (PV && pvUser) me = pvUser; head(); if (!route().support) render(); } catch (e) {}
    });
  })();
})();
