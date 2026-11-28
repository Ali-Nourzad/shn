/* پنل کاربر: فقط صفحه‌هایی را می‌بیند که کارمند اجازه داده (سرور با RLS فیلتر می‌کند) */
(function () {
  'use strict';
  var S = SHN, $ = S.$, sb = S.sb, app = $('app');
  var me = null, items = [], hidden = {}, loaded = false;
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
    hidden = {};
    try {
      var uid = PV ? (PV === 'all' ? null : PV) : (me && me.id);
      if (uid) {
        var hr = await sb.from('user_hidden').select('page_id').eq('user_id', uid);
        (hr.data || []).forEach(function (x) { if (byId(x.page_id)) hidden[x.page_id] = true; });
      }
    } catch (e) { /* قابلیت هنوز فعال نشده */ }
  }

  function route() {
    if (/^#\/support/.test(location.hash)) return { id: null, support: true };
    var mm = location.hash.match(/^#\/mine(?:\/p\/(.+))?$/); if (mm) return { id: null, mine: true, mid: mm[1] || null };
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
    if (r.mine) { if (PV) { location.hash = '#/'; return; } renderMine(r.mid); return; }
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
    window.scrollTo(0, 0); updateFab();
  }
  function goUp() { var c = route().id && byId(route().id); location.hash = c && c.parent_id ? '#/p/' + c.parent_id : '#/'; }

  /* منوی سربرگ — گزینه‌های خروج بسته به صفحه‌ای که در آن هستید */
  function menuItems() {
    var pal = document.createElement('div'); pal.appendChild(S.paletteNode());
    var out = [], cur = route().id && byId(route().id);
    if (route().mine) { out.push({ icon: 'home', label: 'سایت اصلی', onClick: function () { location.hash = '#/'; } }); out.push({ sep: true }); }
    if (route().support) { out.push({ icon: 'back', label: 'خروج از پشتیبانی', onClick: function () { location.hash = '#/'; } }); out.push({ sep: true }); }
    if (cur) {
      var path = chain(cur.id);
      out.push({ icon: 'back', label: 'خروج از «' + cur.title + '»', onClick: goUp });
      if (path.length > 1) out.push({ icon: 'home', label: 'خروج از بخش «' + path[0].title + '»', onClick: function () { location.hash = '#/'; } });
      out.push({ sep: true });
    }
    if (!PV) out.push({ icon: 'user', label: 'حساب من', onClick: profileModal });
    if (!PV) out.push({ icon: 'grid', label: 'صفحه‌ی من', onClick: function () { location.hash = '#/mine'; } });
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
  /* ================= صفحه‌ی من =================
     نسخه‌ی شخصی همه‌ی سایت: همه‌چیز هست و کاربر می‌گوید چه چیزهایی نباشد.
     صفحه‌ی اصلی دست‌نخورده می‌ماند. */
  var saving = false;
  function isGone(id) {
    var map = {}; items.forEach(function (x) { map[x.id] = x; });
    for (var n = map[id], g = 0; n && g++ < 30; n = n.parent_id ? map[n.parent_id] : null) if (hidden[n.id]) return true;
    return false;
  }
  var mKids = function (id) { return kids(id).filter(function (x) { return !isGone(x.id); }); };
  var mRoots = function () { return roots().filter(function (x) { return !isGone(x.id); }); };
  function errText(e) {
    var m = String((e && e.message) || e || '');
    return /set_my_hidden|user_hidden|schema cache|does not exist|PGRST202/i.test(m)
      ? 'صفحه‌ی من هنوز فعال نشده است (فایل supabase/schema.sql را در Supabase اجرا کنید).' : S.errMsg(e);
  }
  async function saveHidden(map) {
    var ids = Object.keys(map).filter(function (k) { return map[k]; });
    var r = await sb.rpc('set_my_hidden', { p_ids: ids });
    if (r.error) throw r.error;
    hidden = {}; ids.forEach(function (k) { hidden[k] = true; });
  }
  function snack(msg, undo) {
    var box = $('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    var t = document.createElement('div'); t.className = 'toast snack';
    var sp = document.createElement('span'); sp.textContent = msg; t.appendChild(sp);
    if (undo) { var b = document.createElement('button'); b.type = 'button'; b.className = 'snack-undo'; b.textContent = 'برگردان'; b.onclick = function () { t.remove(); undo(); }; t.appendChild(b); }
    box.appendChild(t); setTimeout(function () { t.remove(); }, 6000);
  }
  function itemName(it) { return it.title || (it.num !== null && it.num !== undefined ? S.KIND[it.kind] + ' ' + S.toFa(it.num) : S.KIND[it.kind] || 'مورد'); }
  function addHideBtn(el, it) {
    var b = document.createElement('span'); b.className = 'hide-x'; b.setAttribute('role', 'button'); b.tabIndex = 0;
    b.title = 'این را از صفحه‌ی من بردار'; b.setAttribute('aria-label', 'این را از صفحه‌ی من بردار'); b.innerHTML = ic('eye-off');
    var go = async function (e) {
      e.stopPropagation(); e.preventDefault();
      if (saving) return; saving = true;
      var before = Object.assign({}, hidden), next = Object.assign({}, hidden); next[it.id] = true;
      try { await saveHidden(next); renderMine(route().mid); snack('«' + itemName(it) + '» از صفحه‌ی من برداشته شد.', async function () { try { await saveHidden(before); renderMine(route().mid); } catch (x) { S.toast(errText(x), 'error'); } }); }
      catch (x) { S.toast(errText(x), 'error'); }
      saving = false;
    };
    b.onclick = go; b.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') go(e); };
    el.appendChild(b);
  }

  /* مربع گوشه‌گرد شبیه آیکون برنامه‌های گوشی */
  function appTile(it) {
    var t = document.createElement('div'); t.className = 'app fade'; t.dataset.id = it.id;
    var pic = S.safeUrl(it.image, true), num = it.num !== null && it.num !== undefined;
    var face = pic ? '<img alt="" loading="lazy" src="' + S.esc(pic) + '">' :
      (num ? '<b class="app-num">' + S.toFa(num ? it.num : '') + '</b>' : '<span class="app-ic">' + ic(it.kind === 'page' ? (it.icon || 'folder') : S.KIND_ICON[it.kind]) + '</span>');
    t.innerHTML = '<div class="app-box"><button type="button" class="app-face" aria-label="' + S.esc(itemName(it)) + '">' + face + '</button></div><span class="app-name">' + S.esc(it.title || S.KIND[it.kind]) + '</span>';
    var img = t.querySelector('img'); if (img) img.onerror = function () { img.replaceWith(Object.assign(document.createElement('span'), { className: 'app-ic', innerHTML: ic(it.icon || S.KIND_ICON[it.kind] || 'folder') })); };
    t.querySelector('.app-face').onclick = function () { location.hash = '#/mine/p/' + it.id; };
    addHideBtn(t.querySelector('.app-box'), it);
    return t;
  }
  function mineCrumbs(path) {
    var h = '<nav class="crumbs" aria-label="مسیر"><a href="#/mine">' + ic('grid') + ' صفحه‌ی من</a>';
    path.forEach(function (n, i) { h += ic('forward') + (i === path.length - 1 ? '<span class="cur">' + S.esc(n.title) + '</span>' : '<a href="#/mine/p/' + n.id + '">' + S.esc(n.title) + '</a>'); });
    return h + '</nav>';
  }
  function renderMine(mid) {
    S.chat.unmount();
    var cur = mid ? byId(mid) : null;
    if (mid && (!cur || isGone(mid))) { location.hash = '#/mine'; return; }
    var hiddenN = Object.keys(hidden).length;
    var list = cur ? mKids(cur.id) : mRoots();
    var head;
    var acts = '<div class="mine-act"><button class="btn primary" id="mManage" type="button">' + ic('sliders') + '<span>انتخاب موردها' + (hiddenN ? ' · ' + S.toFa(hiddenN) + ' مخفی' : '') + '</span></button>' +
      '<a class="btn ghost" href="#/">' + ic('home') + '<span>سایت اصلی</span></a></div>';
    if (!cur) {
      head = '<section class="mine-head fade"><div><span class="eyebrow">نسخه‌ی شخصی شما</span><h1>صفحه‌ی من</h1><p class="sub">همه‌ی بخش‌ها اینجاست. هر چیزی را که نمی‌خواهید ببینید با دکمه‌ی چشم یا «انتخاب موردها» بردارید؛ سایت اصلی تغییری نمی‌کند.</p></div>' + acts + '</section>';
    } else {
      head = mineCrumbs(chain(cur.id)) + '<section class="mine-head fade"><div><h1>' + S.esc(cur.title) + '</h1>' + (cur.body ? '<p class="sub">' + S.esc(cur.body) + '</p>' : '') + '</div>' + acts + '</section>';
    }
    app.innerHTML = head + '<div id="mineBody"></div>';
    var box = $('mineBody');
    var pages = list.filter(function (x) { return x.kind === 'page'; }), rest = list.filter(function (x) { return x.kind !== 'page'; });
    if (!list.length) {
      box.innerHTML = '<div class="empty fade">' + ic('eye-off') + (hiddenN ? 'همه‌ی موردهای اینجا را برداشته‌اید. از «انتخاب موردها» برگردانید.' : (cur ? 'هنوز محتوایی در این صفحه گذاشته نشده است.' : 'هنوز صفحه‌ای برای شما فعال نشده است.')) + '</div>';
    } else {
      if (pages.length) {
        var g = document.createElement('div'); g.className = 'app-grid'; pages.forEach(function (p) { g.appendChild(appTile(p)); }); box.appendChild(g);
      }
      if (rest.length) {
        var allNum = rest.length > 5 && rest.every(function (x) { return x.num !== null && x.num !== undefined; });
        var il = document.createElement('div');
        il.className = 'items' + (allNum ? ' compact' : '') + (rest.filter(function (x) { return x.kind === 'card'; }).length >= 2 ? ' mosaic' : '');
        if (pages.length) il.style.marginTop = '26px';
        rest.forEach(function (it) { var el = S.renderItem(it, function () {}); el.classList.add('fade'); addHideBtn(el, it); il.appendChild(el); });
        box.appendChild(il);
      }
    }
    $('mManage').onclick = managerModal;
    window.scrollTo(0, 0); updateFab();
  }

  /* انتخاب موردها: درخت همه‌ی بخش‌ها و آیتم‌ها با کلید روشن/خاموش (روشن = در صفحه‌ی من هست) */
  function managerModal() {
    var draft = Object.assign({}, hidden), open = {}, q = '';
    var w = document.createElement('div'); w.className = 'cust';
    w.innerHTML = '<p class="muted cust-note">همه‌چیز به‌صورت پیش‌فرض در «صفحه‌ی من» هست. هر چیزی را که نمی‌خواهید ببینید خاموش کنید و هر وقت خواستید دوباره روشنش کنید. چیزهایی که دسترسی‌شان از طرف کارمند بسته شده اینجا نیستند.</p>' +
      '<label class="searchbox">' + ic('search') + '<input id="cq" type="search" placeholder="جستجو در بخش‌ها و آیتم‌ها…" autocomplete="off"></label>' +
      '<div class="cust-sum" id="csum"></div><div class="cust-tree" id="ctree"></div><div class="msg"></div>';
    var tree = w.querySelector('#ctree'), sum = w.querySelector('#csum');
    var kidsOf = {}; items.forEach(function (x) { var k = x.parent_id || ''; (kidsOf[k] = kidsOf[k] || []).push(x); });
    Object.keys(kidsOf).forEach(function (k) { kidsOf[k].sort(k === '' ? function (a, b) { return a.sort - b.sort; } : S.cmpPages); });
    var amap = {}; items.forEach(function (x) { amap[x.id] = x; });
    function above(it) { for (var n = it.parent_id && amap[it.parent_id], g = 0; n && g++ < 30; n = n.parent_id && amap[n.parent_id]) if (draft[n.id]) return true; return false; }
    function under(id) { var c = 0, st = (kidsOf[id] || []).slice(); while (st.length) { var x = st.pop(); if (draft[x.id]) c++; (kidsOf[x.id] || []).forEach(function (y) { st.push(y); }); } return c; }
    function label(it) { return (it.num !== null && it.num !== undefined ? S.toFa(it.num) + (it.title ? ' · ' : '') : '') + (it.title || (it.num == null ? S.KIND[it.kind] : '')); }
    function row(it, depth, showPath) {
      var r = document.createElement('div'), hk = (kidsOf[it.id] || []).length, off = !!draft[it.id], dim = above(it);
      r.className = 'cust-row' + (off ? ' off' : '') + (dim ? ' dim' : ''); r.style.paddingInlineStart = (depth * 18 + 8) + 'px';
      var ex = document.createElement('button'); ex.type = 'button'; ex.className = 'cust-ex' + (open[it.id] ? ' open' : ''); ex.disabled = !hk || showPath;
      ex.innerHTML = hk && !showPath ? ic('chevron') : ''; ex.setAttribute('aria-label', 'باز کردن');
      var cb = document.createElement('label'); cb.className = 'cust-sw';
      var inp = document.createElement('input'); inp.type = 'checkbox'; inp.checked = !off; inp.setAttribute('aria-label', 'نمایش ' + label(it));
      cb.appendChild(inp); cb.appendChild(document.createElement('i'));
      var tx = document.createElement('div'), u = hk ? under(it.id) : 0; tx.className = 'cust-tx';
      tx.innerHTML = '<b>' + S.esc(label(it)) + '</b><small>' + S.esc(S.KIND[it.kind] || '') + (showPath ? ' · ' + S.esc(pathTitle(it)) : '') + (hk ? ' · ' + S.toFa(hk) + ' مورد' : '') + (u ? ' · <span class="cust-hc">' + S.toFa(u) + ' برداشته</span>' : '') + (dim ? ' · با بخش بالاتر برداشته شده' : '') + '</small>';
      r.appendChild(ex); r.appendChild(cb); r.appendChild(tx);
      inp.onchange = function () { if (inp.checked) delete draft[it.id]; else draft[it.id] = true; draw(); };
      ex.onclick = function () { open[it.id] = !open[it.id]; draw(); };
      tx.onclick = function () { if (hk && !showPath) { open[it.id] = !open[it.id]; draw(); } };
      return r;
    }
    function bulk(id) {
      var bar = document.createElement('div'); bar.className = 'cust-bulk';
      var a = document.createElement('button'); a.type = 'button'; a.className = 'btn sm'; a.textContent = 'همه را نشان بده';
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = 'همه را بردار';
      a.onclick = function () { (kidsOf[id] || []).forEach(function (x) { delete draft[x.id]; }); draw(); };
      b.onclick = function () { (kidsOf[id] || []).forEach(function (x) { draft[x.id] = true; }); draw(); };
      bar.appendChild(a); bar.appendChild(b); return bar;
    }
    function walk(id, depth, out) {
      (kidsOf[id] || []).forEach(function (it) {
        out.appendChild(row(it, depth, false));
        if (open[it.id] && (kidsOf[it.id] || []).length) {
          var holder = document.createElement('div'); holder.className = 'cust-sub'; holder.style.paddingInlineStart = (depth * 18 + 30) + 'px';
          holder.appendChild(bulk(it.id)); out.appendChild(holder); walk(it.id, depth + 1, out);
        }
      });
    }
    function draw() {
      var n = Object.keys(draft).length;
      sum.innerHTML = n ? '<b>' + S.toFa(n) + '</b> مورد برداشته شده است' : 'همه‌چیز در صفحه‌ی من هست';
      tree.innerHTML = '';
      if (q) {
        var ql = q.toLowerCase(), hits = items.filter(function (x) { return (x.title || '').toLowerCase().indexOf(ql) >= 0 || (x.body || '').toLowerCase().indexOf(ql) >= 0 || (x.num !== null && x.num !== undefined && String(x.num) === S.faDigits(q)); }).slice(0, 80);
        if (!hits.length) tree.innerHTML = '<div class="empty" style="padding:22px">چیزی پیدا نشد.</div>';
        hits.forEach(function (x) { tree.appendChild(row(x, 0, true)); });
        return;
      }
      if (!(kidsOf[''] || []).length) { tree.innerHTML = '<div class="empty" style="padding:22px">هنوز چیزی برای شما فعال نشده است.</div>'; return; }
      walk('', 0, tree);
    }
    w.querySelector('#cq').oninput = function (e) { q = e.target.value.trim(); draw(); };
    draw();
    S.modal({
      title: 'انتخاب موردهای صفحه‌ی من', wide: true, body: w, actions: [
        { label: 'ذخیره', cls: 'primary', icon: 'check', onClick: async function (m) {
          m.setBusy(true);
          try { await saveHidden(draft); renderMine(route().mid); S.toast('صفحه‌ی من ذخیره شد.', 'success'); m.close(); }
          catch (e) { m.setBusy(false); var g = w.querySelector('.msg'); g.className = 'msg error'; g.textContent = errText(e); }
        } },
        { label: 'نمایش همه', onClick: function () { draft = {}; draw(); } },
        { label: 'انصراف', cls: 'ghost', onClick: function (m) { m.close(); } }
      ]
    });
  }

  function updateFab() {
    var b = document.getElementById('custFab'); if (b) b.hidden = !!route().mine;
  }
  function mountFab() {
    if (PV || document.getElementById('custFab')) return;
    var b = document.createElement('a'); b.id = 'custFab'; b.className = 'cust-fab'; b.href = '#/mine';
    b.setAttribute('aria-label', 'صفحه‌ی من'); b.innerHTML = ic('grid') + '<span>صفحه‌ی من</span>';
    document.body.appendChild(b); updateFab();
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
    if (!PV && me.status !== 'blocked') mountFab();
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
