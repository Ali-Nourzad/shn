/* پنل کاربر: فقط صفحه‌هایی را می‌بیند که کارمند اجازه داده (سرور با RLS فیلتر می‌کند) */
(function () {
  'use strict';
  var S = SHN, $ = S.$, sb = S.sb, app = $('app');
  var me = null, items = [], hidden = {}, loaded = false, clips = [];
  /* حالت پیش‌نمایش: کارمند با حساب خودش پنل کاربر را می‌بیند (preview=all یا شناسه‌ی یک کاربر) */
  var PV = new URLSearchParams(location.search).get('preview'), pvUser = null;
  window.SHN_PREVIEW = !!PV;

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
  var query = '', myRate = {};
  var LAB = { 1: 'بد', 2: 'متوسط', 3: 'خوب' };
  S.setRateHook(function (it) {
    if (PV) return null;
    var d = document.createElement('div'); d.className = 'rate'; d.onclick = function (e) { e.stopPropagation(); };
    function paint() {
      d.className = 'rate' + (myRate[it.id] ? ' has' : ''); d.setAttribute('role', 'group');
      d.innerHTML = [1, 2, 3].map(function (k) {
        return '<button type="button" class="rate-b s' + k + (myRate[it.id] === k ? ' on' : '') + '" data-s="' + k + '" aria-pressed="' + (myRate[it.id] === k) + '" title="' + LAB[k] + '" aria-label="' + LAB[k] + '">' + S.faceSvg(k, 30) + '</button>';
      }).join('');
      d.querySelectorAll('button').forEach(function (b) {
        b.onclick = async function (e) {
          e.stopPropagation(); var k = +b.dataset.s, nv = myRate[it.id] === k ? 0 : k;
          d.classList.add('busy');
          var r = await sb.rpc('rate_page', { p_page: it.id, p_score: nv });
          d.classList.remove('busy');
          if (r.error) return S.toast(S.errMsg(r.error), 'error');
          if (nv) myRate[it.id] = nv; else delete myRate[it.id];
          paint();
        };
      });
    }
    paint(); return d;
  });

  async function load() {
    var r = await S.fetchPages();
    if (r.error) throw r.error;
    items = r.data || []; loaded = true;
    if (!PV) { try { var cr = await sb.from('user_clips').select('*').order('created_at', { ascending: false }); clips = cr.error ? [] : (cr.data || []); } catch (e) { clips = []; } } else clips = [];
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
    myRate = {};
    if (!PV && me) { try { var from = 0; for (;;) { var rr = await sb.from('page_ratings').select('page_id,score').order('page_id', { ascending: true }).range(from, from + 999); if (rr.error) break; (rr.data || []).forEach(function (x) { myRate[x.page_id] = x.score; }); if ((rr.data || []).length < 1000) break; from += 1000; } } catch (e) { /* هنوز فعال نشده */ } }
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
    if (!r.mine && editMode) editMode = false;
    if (r.mine) { renderMine(r.mid); return; }
    if (r.id && (!cur || !visible(cur))) {
      app.innerHTML = '<div class="empty fade">' + ic('lock') + 'این صفحه وجود ندارد یا دسترسی شما به آن بسته شده است.<br><a class="btn primary" style="margin-top:14px" href="#/">بازگشت به خانه</a></div>';
      return;
    }
    var list = (cur ? kids(cur.id) : roots()).filter(visible);
    var head = '';
    var total = items.filter(function (x) { return x.parent_id && visible(x); }).length;
    if (!cur) {
      head = '<section class="uhero fade"><div><span class="eyebrow">' + greet() + '</span><h1>' + S.esc(me.first_name || 'دوست عزیز') + '</h1><p class="sub">بخش موردنظر خود را انتخاب کنید یا در همه‌ی محتوا جستجو کنید.</p></div>' +
        '<div class="uhero-stats"><div><b>' + S.toFa(roots().filter(visible).length) + '</b><span>بخش</span></div><div><b>' + S.toFa(total) + '</b><span>مطلب</span></div></div></section>' +
        '<div class="toolbar fade"><label class="searchbox">' + ic('search') + '<input id="q" type="search" placeholder="جستجو در همه‌ی بخش‌ها…" autocomplete="off" value="' + S.esc(query) + '"></label>' +
        (PV ? '' : '<a class="btn primary" href="#/support">' + ic('headset') + '<span>گفتگو با پشتیبانی</span></a>') + '</div>';
    } else {
      var rt = chain(cur.id)[0], ch = kids(cur.id).filter(visible), nn = ch.filter(function (x) { return x.num !== null && x.num !== undefined; }).length;
      var cimg = S.safeUrl(cur.image, true);
      head = crumbsHtml(chain(cur.id)) + '<div class="page-head sect fade">' + (cimg ? '<img class="sect-img" alt="" src="' + S.esc(cimg) + '">' : '<div class="sect-ic">' + ic(cur.icon || 'folder') + '</div>') +
        '<div style="flex:1;min-width:0"><h1>' + S.esc(cur.title) + '</h1>' + (cur.body ? '<p class="sub">' + S.esc(cur.body) + '</p>' : '') + '</div>' +
        '<span class="chip2">' + S.toFa(ch.length) + ' مورد' + (nn ? ' · ' + S.toFa(nn) + ' شماره‌دار' : '') + '</span>' +
        '<button class="btn sm ghost" id="upBtn" type="button">' + ic('back') + '<span>بازگشت</span></button></div>';
    }
    app.innerHTML = (editMode ? editBanner() : '') + head + '<div id="list"></div>';
    var ed = $('edDone'); if (ed) ed.onclick = toggleEdit;
    function renderAll() { var y = window.scrollY; render(); window.scrollTo(0, y); }
    function renderList() {
    var box = $('list'); box.innerHTML = ''; box.className = '';
    if (!cur && query) {
      var q = query.toLowerCase(), hits = items.filter(function (x) { return x.parent_id && visible(x) && ((x.title || '').toLowerCase().indexOf(q) >= 0 || (x.body || '').toLowerCase().indexOf(q) >= 0 || (x.num !== null && x.num !== undefined && String(x.num) === S.faDigits(query))); }).slice(0, 60);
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
          '<div class="meta"><span>' + S.toFa(kids(p.id).filter(visible).length) + ' مورد</span></div>';
        t.onclick = function () { location.hash = '#/p/' + p.id; };
        box.appendChild(t);
      });
    } else {
      var text = isTextual(list);
      var allNum = !text && list.length > 5 && list.every(function (x) { return x.num !== null && x.num !== undefined; });
      box.className = 'items' + (text ? ' cardish' : '') + (allNum ? ' compact' : '') + (!text && list.filter(function (x) { return x.kind === 'card' || x.kind === 'page'; }).length >= 2 ? ' mosaic' : '');
      box.setAttribute('style', hueStyle(hueOf(cur.root_id || cur.id)));
      fillItems(box, list, function (it) { var el = S.renderItem(it, function (x) { location.hash = '#/p/' + x.id; }); el.classList.add('fade'); return el; });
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
  /* فهرست‌های بلند (جوک و معما): دسته‌دسته نمایش داده می‌شود تا صفحه شلوغ نشود */
  var PAGE = 24;
  function isTextual(list) { return list.length > 3 && list.every(function (x) { return x.kind === 'writing' || x.kind === 'riddle' || x.kind === 'question'; }); }
  function fillItems(host, list, make) {
    var shown = 0, more = document.createElement('div'); more.className = 'more-row';
    function next() {
      var frag = document.createDocumentFragment(), end = Math.min(list.length, shown + PAGE);
      for (; shown < end; shown++) frag.appendChild(make(list[shown]));
      host.insertBefore(frag, more.parentNode === host ? more : null);
      var left = list.length - shown;
      if (left > 0) {
        more.innerHTML = '<span class="muted">' + S.toFa(shown) + ' از ' + S.toFa(list.length) + '</span><button type="button" class="btn primary">' + ic('plus') + '<span>نمایش ' + S.toFa(Math.min(PAGE, left)) + ' مورد بعدی</span></button>';
        more.querySelector('button').onclick = next; if (more.parentNode !== host) host.appendChild(more);
      } else if (more.parentNode === host) more.remove();
    }
    next();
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
    if (route().mine) { out.push({ icon: 'home', label: 'سایت اصلی', onClick: function () { location.hash = '#/'; } }); if (canEdit()) out.push({ icon: 'edit', label: editMode ? 'پایان ویرایش' : 'ویرایش صفحه‌ی من', onClick: toggleEdit }); }
    else out.push({ icon: 'heart', label: 'صفحه‌ی من', onClick: function () { location.hash = '#/mine'; } });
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
  /* ================= ویرایش صفحه (دکمه‌ی +) =================
     با دکمه‌ی «+» کنار هر بخش و مورد یک دکمه‌ی برداشتن می‌آید. موردهای برداشته‌شده فقط تا وقتی در حالت ویرایش هستید
     به‌صورت کم‌رنگ می‌مانند (با دکمه‌ی بازگردانی)؛ با خروج از «+» صفحه به حالت عادی برمی‌گردد و آن‌ها دیده نمی‌شوند.
     کارمند هم در «نمای کاربر» می‌تواند صفحه‌ی همان کاربر را به همین شکل مدیریت کند. */
  var editMode = false, saving = false;
  function isGone(id) {
    var map = {}; items.forEach(function (x) { map[x.id] = x; });
    for (var n = map[id], g = 0; n && g++ < 30; n = n.parent_id ? map[n.parent_id] : null) if (hidden[n.id]) return true;
    return false;
  }
  function visible(it) { return !route().mine || editMode || !isGone(it.id); }
  function canEdit() { return !PV || PV !== 'all'; }
  function errText(e) {
    var m = String((e && e.message) || e || '');
    return /set_my_hidden|admin_set_user_hidden|user_hidden|schema cache|does not exist|PGRST202/i.test(m)
      ? 'این قابلیت هنوز فعال نشده است (به مدیر سایت خبر دهید).' : S.errMsg(e);
  }
  async function saveHidden(map) {
    var ids = Object.keys(map).filter(function (k) { return map[k]; });
    var r = (PV && PV !== 'all') ? await sb.rpc('admin_set_user_hidden', { p_user: PV, p_ids: ids }) : await sb.rpc('set_my_hidden', { p_ids: ids });
    if (r.error) throw r.error;
    hidden = {}; ids.forEach(function (k) { hidden[k] = true; });
  }
  function itemName(it) { return it.title || (it.num !== null && it.num !== undefined ? S.KIND[it.kind] + ' ' + S.toFa(it.num) : S.KIND[it.kind] || 'مورد'); }
  /* دکمه‌ی برداشتن/بازگردانی کنار هر مورد (فقط در حالت ویرایش) */
  function decorate(el, it, redraw, host) {
    if (!editMode) return;
    el.classList.add('ed-on');
    var gone = isGone(it.id), own = !!hidden[it.id];
    if (gone) el.classList.add('ed-ghost');
    if (gone && !own) return;           /* با بخش بالاتر برداشته شده؛ از همان بخش برگردانده می‌شود */
    var b = document.createElement('span'); b.className = 'ed-x' + (own ? ' restore' : ''); b.setAttribute('role', 'button'); b.tabIndex = 0;
    var lab = own ? 'بازگردان' : 'بردار'; b.title = lab; b.setAttribute('aria-label', lab + ': ' + itemName(it));
    b.innerHTML = ic(own ? 'plus' : 'close') + '<em>' + lab + '</em>';
    var go = async function (e) {
      e.stopPropagation(); e.preventDefault();
      if (saving) return; saving = true;
      var next = Object.assign({}, hidden); if (own) delete next[it.id]; else next[it.id] = true;
      try { await saveHidden(next); redraw(); } catch (x) { S.toast(errText(x), 'error'); }
      saving = false;
    };
    b.onclick = go; b.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') go(e); };
    (host || el).appendChild(b);
  }
  function editBanner() {
    var n = Object.keys(hidden).length, who = PV && PV !== 'all' ? 'صفحه‌ی «' + S.fullName(pvUser || me) + '»' : 'صفحه‌ی شما';
    return '<div class="edit-bar fade" role="status"><span>' + ic('sliders') + '<b>حالت ویرایش ' + S.esc(who) + '</b> · با «بردار» هر مورد از صفحه‌ی من برداشته می‌شود و با «بازگردان» دوباره می‌آید؛ سایت اصلی تغییری نمی‌کند.' + (n ? ' <i>' + S.toFa(n) + ' مورد برداشته شده</i>' : '') + '</span>' +
      '<button type="button" class="btn sm primary" id="edDone">' + ic('check') + '<span>پایان</span></button></div>';
  }
  function toggleEdit() { if (!route().mine) { location.hash = '#/mine'; return; } editMode = !editMode; renderMine(route().mid); }
  /* دکمه‌ی بالا-راست: در صفحه‌ی اصلی «قلب» (رفتن به صفحه‌ی من)، در صفحه‌ی من «ویرایش» */
  function updateFab() {
    var b = document.getElementById('custFab'); if (!b) return;
    var r = route(), mine = !!r.mine;
    b.hidden = !!r.support || (mine && !canEdit());
    b.classList.toggle('on', mine && editMode);
    if (mine) {
      b.removeAttribute('href'); b.setAttribute('aria-pressed', editMode ? 'true' : 'false');
      b.setAttribute('aria-label', editMode ? 'پایان ویرایش صفحه‌ی من' : 'ویرایش صفحه‌ی من');
      b.innerHTML = ic(editMode ? 'close' : 'edit') + '<span>' + (editMode ? 'پایان ویرایش' : 'ویرایش') + '</span>';
    } else {
      b.setAttribute('href', '#/mine'); b.removeAttribute('aria-pressed'); b.setAttribute('aria-label', 'صفحه‌ی من');
      b.innerHTML = ic('heart') + '<span>صفحه‌ی من</span>';
    }
  }
  function mountFab() {
    if (document.getElementById('custFab')) return;
    var b = document.createElement('a'); b.id = 'custFab'; b.className = 'cust-fab';
    b.onclick = function (e) { if (route().mine) { e.preventDefault(); toggleEdit(); } };
    document.body.appendChild(b); updateFab();
  }

  /* ---------- «صفحه‌ی من»: نسخه‌ی شخصی با آیکون‌های گوشه‌گرد شبیه برنامه‌های گوشی ---------- */
  function appTile(it) {
    var t = document.createElement('div'); t.className = 'app fade'; t.dataset.id = it.id;
    var pic = S.safeUrl(it.image, true), num = it.num !== null && it.num !== undefined;
    var face = pic ? '<img alt="" loading="lazy" src="' + S.esc(pic) + '">' :
      (num ? '<b class="app-num">' + S.toFa(it.num) + '</b>' : '<span class="app-ic">' + ic(it.kind === 'page' ? (it.icon || 'folder') : S.KIND_ICON[it.kind]) + '</span>');
    t.innerHTML = '<div class="app-box"><button type="button" class="app-face" aria-label="' + S.esc(itemName(it)) + '">' + face + '</button></div><span class="app-name">' + S.esc(it.title || S.KIND[it.kind]) + '</span>';
    var img = t.querySelector('img'); if (img) img.onerror = function () { img.replaceWith(Object.assign(document.createElement('span'), { className: 'app-ic', innerHTML: ic(it.icon || S.KIND_ICON[it.kind] || 'folder') })); };
    t.querySelector('.app-face').onclick = function () { location.hash = '#/mine/p/' + it.id; };
    decorate(t, it, redrawMine, t.querySelector('.app-box'));
    return t;
  }
  function redrawMine() { var y = window.scrollY; renderMine(route().mid); window.scrollTo(0, y); }
  function mineCrumbs(path) {
    var h = '<nav class="crumbs" aria-label="مسیر"><a href="#/mine">' + ic('heart') + ' صفحه‌ی من</a>';
    path.forEach(function (n, i) { h += ic('forward') + (i === path.length - 1 ? '<span class="cur">' + S.esc(n.title) + '</span>' : '<a href="#/mine/p/' + n.id + '">' + S.esc(n.title) + '</a>'); });
    return h + '</nav>';
  }
  function renderMine(mid) {
    S.chat.unmount();
    var cur = mid ? byId(mid) : null;
    if (mid && (!cur || (!editMode && isGone(mid)))) { location.hash = '#/mine'; return; }
    var hiddenN = Object.keys(hidden).length, list = (cur ? kids(cur.id) : roots()).filter(visible), head;
    var acts = '<div class="mine-act"><a class="btn ghost" href="#/">' + ic('home') + '<span>سایت اصلی</span></a></div>';
    if (!cur) head = '<section class="mine-head fade"><div><span class="eyebrow">نسخه‌ی شخصی شما</span><h1>صفحه‌ی من</h1><p class="sub">هر چیزی که نمی‌خواهید ببینید را با دکمه‌ی «ویرایش» بالا-راست بردارید. سایت اصلی هیچ تغییری نمی‌کند.</p></div>' + acts + '</section>';
    else head = mineCrumbs(chain(cur.id)) + '<section class="mine-head fade"><div><h1>' + S.esc(cur.title) + '</h1>' + (cur.body ? '<p class="sub">' + S.esc(cur.body) + '</p>' : '') + '</div>' + acts + '</section>';
    app.innerHTML = (editMode ? editBanner() : '') + head + '<div id="mineBody"></div>';
    var ed = $('edDone'); if (ed) ed.onclick = toggleEdit;
    var box = $('mineBody');
    var pages = list.filter(function (x) { return x.kind === 'page'; }), rest = list.filter(function (x) { return x.kind !== 'page'; });
    var cl = clipsFor(cur);
    if (!list.length && !cl.length) {
      box.innerHTML = '<div class="empty fade">' + ic('eye-off') + (hiddenN ? 'همه‌ی موردهای اینجا را برداشته‌اید. با «ویرایش» برشان گردانید.' : (cur ? 'هنوز محتوایی در این صفحه گذاشته نشده است.' : 'هنوز صفحه‌ای برای شما فعال نشده است.')) + '</div>';
    } else {
      if (pages.length) { var g = document.createElement('div'); g.className = 'app-grid'; pages.forEach(function (p) { g.appendChild(appTile(p)); }); box.appendChild(g); }
      if (rest.length) {
        var text = isTextual(rest), allNum = !text && rest.length > 5 && rest.every(function (x) { return x.num !== null && x.num !== undefined; });
        var il = document.createElement('div');
        il.className = 'items' + (text ? ' cardish' : '') + (allNum ? ' compact' : '') + (!text && rest.filter(function (x) { return x.kind === 'card'; }).length >= 2 ? ' mosaic' : '');
        if (pages.length) il.style.marginTop = '26px';
        fillItems(il, rest, function (it) { var el = S.renderItem(it, function () {}); el.classList.add('fade'); decorate(el, it, redrawMine); return el; });
        box.appendChild(il);
      }
    }
    if (cl.length) box.appendChild(clipsSection(cl, !cur));
    window.scrollTo(0, 0); updateFab();
  }

  /* ---------- کلیپ‌های شخصی (برش ویدیو) ---------- */
  function clipsFor(cur) {
    return clips.filter(function (c) { var src = byId(c.page_id); return src && visible(src) && (!cur || src.parent_id === cur.id); });
  }
  function clipsSection(list, all) {
    var sec = document.createElement('section'); sec.className = 'clips-sec';
    sec.innerHTML = '<h2 class="clips-h">' + ic('scissors') + '<span>' + (all ? 'کلیپ‌های من' : 'کلیپ‌های من از این بخش') + '</span><em>' + S.toFa(list.length) + '</em></h2>';
    var box = document.createElement('div'); box.className = 'items'; sec.appendChild(box);
    list.forEach(function (c) { box.appendChild(clipCard(c)); });
    return sec;
  }
  function clipCard(c) {
    var src = byId(c.page_id), vs = src && S.videoSrc(src), el = document.createElement('article'); el.className = 'item vcard clip fade';
    el.innerHTML = '<div class="v-media"></div><div class="item-main v-body"><div class="vhead"><h3>' + S.esc(c.title) + '</h3><button type="button" class="btn icon ghost vmore" aria-label="گزینه‌های کلیپ">' + ic('more') + '</button></div>' +
      '<p>از «' + S.esc((src && src.title) || 'ویدیو') + '»</p><div class="v-meta"><span class="v-chip">' + ic('scissors') + '<span>' + S.fmtT(Number(c.start_s)) + ' تا ' + S.fmtT(Number(c.end_s)) + '</span></span>' +
      (vs && vs.frame && !/youtube/.test(vs.frame) ? '<span class="v-chip muted">پخش از ثانیه‌ی شروع</span>' : '') + '</div></div>';
    var mm = el.querySelector('.v-media');
    if (vs) mm.appendChild(S.clipPlayer(vs, Number(c.start_s), Number(c.end_s), c.title)); else mm.innerHTML = '<div class="v-none">' + ic('film') + '<span>ویدیوی اصلی در دسترس نیست</span></div>';
    S.mountMenu(el.querySelector('.vmore'), function () {
      return [
        { icon: 'edit', label: 'تغییر نام', onClick: function () { renameClip(c); } },
        { icon: 'trash', label: 'حذف کلیپ', danger: true, onClick: async function () {
          if (!(await S.confirmBox('این کلیپ از «صفحه‌ی من» حذف شود؟ ویدیوی اصلی دست نمی‌خورد.', { okText: 'حذف', danger: true }))) return;
          var r = await sb.from('user_clips').delete().eq('id', c.id); if (r.error) return S.toast(S.errMsg(r.error), 'error');
          clips = clips.filter(function (x) { return x.id !== c.id; }); keepScroll(render);
        } }
      ];
    });
    return el;
  }
  function renameClip(c) {
    var body = document.createElement('div'); body.innerHTML = '<label class="field"><span>نام کلیپ</span><input id="rcN" maxlength="120" autocomplete="off"></label>';
    var inp = body.querySelector('input'); inp.value = c.title;
    S.modal({ title: 'تغییر نام کلیپ', body: body, actions: [
      { label: 'ذخیره', cls: 'primary', icon: 'check', onClick: async function (a) {
        var v = inp.value.trim(); if (!v) return;
        var r = await sb.from('user_clips').update({ title: v }).eq('id', c.id); if (r.error) return S.toast(S.errMsg(r.error), 'error');
        c.title = v; a.close(); keepScroll(render);
      } }, { label: 'انصراف', cls: 'ghost', onClick: function (a) { a.close(); } }] });
  }
  function keepScroll(fn) { var y = window.scrollY; fn(); window.scrollTo(0, y); }
  document.addEventListener('shn:clips', async function () {
    try { var cr = await sb.from('user_clips').select('*').order('created_at', { ascending: false }); clips = cr.error ? clips : (cr.data || []); } catch (e) {}
    if (route().mine) keepScroll(render);
  });

  function leavePreview() { location.href = 'employee_dashboard.html' + (PV && PV !== 'all' ? '#/people' : ''); }
  function previewBar() {
    var b = document.getElementById('pvBar') || document.createElement('div'); b.id = 'pvBar'; b.className = 'pv-bar';
    var who = PV === 'all' ? 'یک کاربر با دسترسی به همه‌ی بخش‌ها' : S.fullName(pvUser || me);
    b.innerHTML = '<span>' + ic('eye') + '<b>نمای کاربر</b> · پنل «' + S.esc(who) + '» را می‌بینید' + (PV !== 'all' ? ' و با دکمه‌ی «ویرایش صفحه» صفحه‌ی او را مدیریت می‌کنید.' : '؛ هیچ حسابی ساخته نمی‌شود.') + '</span>' +
      '<span class="pv-act">' + (PV !== 'all' ? '<button type="button" class="btn sm" id="pvTheme">بازنشانی رنگ‌های کاربر</button>' : '') + '<select id="pvSel" aria-label="نمایش به‌عنوان"><option value="all">کاربر نمونه (همه‌ی بخش‌ها)</option></select><button type="button" class="btn sm">بازگشت به پنل کارمند</button></span>';
    b.querySelector('button:last-child').onclick = leavePreview;
    var pt = b.querySelector('#pvTheme');
    if (pt) pt.onclick = async function () { var r = await sb.rpc('admin_reset_user_theme', { p_user: PV }); S.toast(r.error ? errText(r.error) : 'رنگ‌های ذخیره‌شده‌ی کاربر بازنشانی شد.', r.error ? 'error' : 'success'); };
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
    if (me.status !== 'blocked') mountFab();
    if (PV && pvUser) { me = pvUser; head(); previewBar(); }
    if (PV && route().support) location.hash = '#/';
    render();
    window.addEventListener('hashchange', render);
    /* دسترسی‌ها ممکن است عوض شده باشد؛ فقط پس از غیبت طولانی و فقط اگر چیزی واقعاً عوض شده باشد صفحه به‌روز می‌شود.
       با برگشتن سریع به تب، یا وقتی ویدیو/صدایی در حال پخش است، صفحه هرگز دوباره ساخته نمی‌شود. */
    var hiddenAt = 0, busyRefresh = false;
    function mediaPlaying() { return Array.prototype.some.call(document.querySelectorAll('video,audio'), function (m) { return !m.paused && !m.ended; }); }
    document.addEventListener('visibilitychange', async function () {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (busyRefresh || !hiddenAt || Date.now() - hiddenAt < 120000 || mediaPlaying()) return;
      busyRefresh = true;
      try {
        var sigOf = function () { return JSON.stringify([items, clips, me && [me.id, me.status, me.role, me.first_name, me.last_name, me.theme, me.avatar_url]]); }, sig0 = sigOf();
        if (!PV) me = await S.getProfile(me.id); await load(); if (PV && pvUser) me = pvUser;
        if (sigOf() === sig0) return;
        head(); if (!route().support) keepScroll(render);
      } catch (e) {} finally { busyRefresh = false; }
    });
  })();
})();
