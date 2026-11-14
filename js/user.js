/* پنل کاربر: فقط صفحه‌هایی را می‌بیند که کارمند اجازه داده (سرور با RLS فیلتر می‌کند) */
(function () {
  'use strict';
  var S = SHN, $ = S.$, sb = S.sb, app = $('app');
  var me = null, items = [], loaded = false;

  var byId = function (id) { return items.find(function (x) { return x.id === id; }); };
  var kids = function (id) { return items.filter(function (x) { return x.parent_id === id; }).sort(S.cmpPages); };
  var roots = function () { return items.filter(function (x) { return !x.parent_id; }).sort(function (a, b) { return a.sort - b.sort; }); };
  function chain(id) { var out = [], n = byId(id), g = 0; while (n && g++ < 20) { out.unshift(n); n = n.parent_id ? byId(n.parent_id) : null; } return out; }

  async function load() {
    var r = await sb.from('pages').select('*').order('sort', { ascending: true });
    if (r.error) throw r.error;
    items = r.data || []; loaded = true;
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
    if (!cur) {
      head = '<div class="page-head fade"><div><h1>سلام ' + S.esc(me.first_name || 'دوست عزیز') + '</h1><p class="sub">بخش موردنظر خود را انتخاب کنید.</p></div>' +
        '<div class="head-actions"><a class="btn primary" href="#/support">' + ic('headset') + '<span>گفتگو با پشتیبانی</span></a></div></div>';
    } else {
      head = crumbsHtml(chain(cur.id)) + '<div class="page-head fade"><div><h1>' + S.esc(cur.title) + '</h1>' + (cur.body ? '<p class="sub">' + S.esc(cur.body) + '</p>' : '') + '</div>' +
        '<div class="head-actions"><button class="btn ghost" id="upBtn" type="button">' + ic('back') + '<span>بازگشت</span></button></div></div>';
    }
    app.innerHTML = head + '<div id="list"></div>';
    var box = $('list');
    if (!list.length) {
      box.innerHTML = '<div class="empty fade">' + ic(cur ? 'folder' : 'lock') + (cur ? 'هنوز محتوایی در این صفحه گذاشته نشده است.' : 'هنوز صفحه‌ای برای شما فعال نشده است.<br>پس از اینکه کارمند دسترسی بدهد اینجا نمایش داده می‌شود.') + '</div>';
    } else if (!cur) {
      box.className = 'cards';
      list.forEach(function (p) {
        var t = document.createElement('button'); t.type = 'button'; t.className = 'tile fade';
        var pimg = S.safeUrl(p.image, true);
        t.innerHTML = (pimg ? '<img class="tile-img" alt="" loading="lazy" src="' + S.esc(pimg) + '">' : '<div class="tile-ic">' + ic(p.icon || 'folder') + '</div>') + '<h3>' + S.esc(p.title) + '</h3>' + (p.body ? '<p>' + S.esc(p.body) + '</p>' : '') +
          '<div class="meta"><span>' + S.toFa(kids(p.id).length) + ' مورد</span></div>';
        t.onclick = function () { location.hash = '#/p/' + p.id; };
        box.appendChild(t);
      });
    } else {
      box.className = 'items';
      list.forEach(function (it) { var el = S.renderItem(it, function (x) { location.hash = '#/p/' + x.id; }); el.classList.add('fade'); box.appendChild(el); });
    }
    var up = $('upBtn'); if (up) up.onclick = goUp;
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
    out.push({ icon: 'user', label: 'حساب من', onClick: profileModal });
    out.push({ sep: true, label: 'رنگ‌بندی سایت' }, { node: pal }, { sep: true });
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
  function head() {
    $('hello').textContent = S.fullName(me);
    $('whoName').textContent = S.fullName(me); $('whoAv').textContent = ''; $('whoAv').setAttribute('style', S.avatarStyle(me.id, me.role)); $('who').hidden = false;
  }

  (async function init() {
    if (!sb) return S.fatal(S.connectError);
    var g = await S.requireRole('user'); me = g.profile; head();
    S.mountMenu($('menuBtn'), menuItems);
    if (me.status !== 'blocked') {
      $('supBtn').hidden = false;
      S.chat.watch(function (n) { var b = $('navChat'); if (!b) return; b.hidden = !n; b.textContent = S.toFa(n > 99 ? '99+' : n); });
    }
    try { await load(); } catch (e) { return S.fatal(S.errMsg(e)); }
    render();
    window.addEventListener('hashchange', render);
    /* دسترسی‌ها ممکن است عوض شده باشد؛ هنگام برگشتن به تب دوباره بخوان */
    document.addEventListener('visibilitychange', async function () {
      if (document.hidden) return;
      try { me = await S.getProfile(me.id); await load(); head(); if (!route().support) render(); } catch (e) {}
    });
  })();
})();
