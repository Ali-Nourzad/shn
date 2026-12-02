/* افراد: مدیریت کامل کاربران (افزودن/ویرایش/حذف/مسدودسازی/دسترسی به صفحه‌ها) + کارمندان و کدها */
(function () {
  'use strict';
  var E = window.E, S = E.S, $ = S.$, sb = E.sb;
  var ST = { people: [], access: {}, deny: {}, q: '', f: 'all' };

  async function load() {
    var r = await Promise.all([sb.from('profiles').select('*').order('created_at', { ascending: false }), sb.from('page_access').select('user_id,page_id'), E.loadPages(), sb.from('page_deny').select('user_id,page_id')]);
    if (r[0].error) throw r[0].error; if (r[1].error) throw r[1].error; if (r[3].error) throw r[3].error;
    ST.people = r[0].data || []; ST.access = {};
    (r[1].data || []).forEach(function (a) { (ST.access[a.user_id] = ST.access[a.user_id] || []).push(a.page_id); });
    ST.deny = {}; (r[3].data || []).forEach(function (a) { (ST.deny[a.user_id] = ST.deny[a.user_id] || []).push(a.page_id); });
  }
  function accessInfo(p) {
    var total = E.sections().length;
    var hid = (ST.deny[p.id] || []).filter(function (id) { return E.byId(id); }).length, hs = hid ? ' · ' + S.toFa(hid) + ' مورد مخفی' : '';
    if (p.access_all) return { txt: 'همه‌ی صفحه‌ها' + hs, cls: 'ok' };
    var n = (ST.access[p.id] || []).filter(function (id) { return E.byId(id); }).length;
    return { txt: (n ? S.toFa(n) + ' از ' + S.toFa(total) + ' صفحه' : 'بدون دسترسی') + hs, cls: n ? 'acc' : 'bad' };
  }

  /* مشترک: ذخیره از راه RPC */
  function saveRpc(p, o) {
    o = o || {};
    var acc = o.access_all !== undefined ? o.access_all : p.access_all;
    var pages = o.pages !== undefined ? o.pages : (ST.access[p.id] || []);
    return sb.rpc('admin_save_person', {
      p_id: p.id, p_first: o.first_name !== undefined ? o.first_name : p.first_name, p_last: o.last_name !== undefined ? o.last_name : p.last_name,
      p_phone: o.phone !== undefined ? o.phone : p.phone, p_email: o.email !== undefined ? o.email : p.email,
      p_role: o.role || p.role, p_status: o.status || p.status, p_access_all: acc, p_pages: pages,
      p_password: o.password || null, p_confirm: !!o.confirm,
      p_deny: o.deny !== undefined ? o.deny : (ST.deny[p.id] || [])
    });
  }

  E.views.people = async function (sub) {
    await load();
    var app = $('app');
    app.innerHTML = E.crumbs([{ t: 'افراد' }]) +
      '<div class="page-head fade"><div><h1>افراد</h1><p class="sub">کاربران و کارمندان سایت را مدیریت کنید.</p></div></div>' +
      '<div class="seg fade" style="max-width:380px' + (E.me.is_owner || E.me.is_root ? '' : ';display:none') + '"><button type="button" data-s="users" class="' + (sub === 'users' ? 'on' : '') + '">کاربران</button>' + (E.me.is_owner || E.me.is_root ? '<button type="button" data-s="staff" class="' + (sub === 'staff' ? 'on' : '') + '">کارمندان</button>' : '') + '</div>' +
      '<div id="pbody"></div>';
    app.querySelectorAll('.seg button').forEach(function (b) { b.onclick = function () { location.hash = '#/people' + (b.dataset.s === 'staff' ? '/staff' : ''); }; });
    if (sub === 'staff' && (E.me.is_owner || E.me.is_root)) await staffView(); else usersView();
  };

  /* ================= کاربران ================= */
  function usersView() {
    var users = ST.people.filter(function (p) { return p.role === 'user'; });
    var box = $('pbody');
    box.innerHTML =
      '<div class="stats fade">' +
        '<div class="stat"><b>' + S.toFa(users.length) + '</b><span>همه‌ی کاربران</span></div>' +
        '<div class="stat"><b>' + S.toFa(users.filter(function (u) { return u.status === 'active'; }).length) + '</b><span>فعال</span></div>' +
        '<div class="stat"><b>' + S.toFa(users.filter(function (u) { return u.status === 'blocked'; }).length) + '</b><span>مسدود</span></div>' +
        '<div class="stat"><b>' + S.toFa(users.filter(function (u) { return !u.access_all; }).length) + '</b><span>با دسترسی محدود</span></div></div>' +
      '<div class="toolbar"><div class="search">' + ic('search') + '<input id="q" type="search" placeholder="جست‌وجوی نام، ایمیل یا تلفن…" value="' + S.esc(ST.q) + '"></div>' +
      '<select id="flt" aria-label="فیلتر"><option value="all">همه</option><option value="active">فعال</option><option value="blocked">مسدود</option><option value="limited">دسترسی محدود</option></select>' +
      '<button class="btn primary" id="addU" type="button">' + ic('plus') + '<span>افزودن کاربر</span></button></div><div class="people" id="plist"></div>';
    $('flt').value = ST.f;
    $('q').oninput = function () { ST.q = this.value; list(); };
    $('flt').onchange = function () { ST.f = this.value; list(); };
    $('addU').onclick = function () { personModal(null, 'info'); };
    list();
  }

  function list() {
    var q = S.faDigits(ST.q).trim().toLowerCase();
    var rows = ST.people.filter(function (p) { return p.role === 'user'; }).filter(function (p) {
      if (ST.f === 'active' && p.status !== 'active') return false;
      if (ST.f === 'blocked' && p.status !== 'blocked') return false;
      if (ST.f === 'limited' && p.access_all) return false;
      if (!q) return true;
      return (S.fullName(p) + ' ' + (p.email || '') + ' ' + (p.phone || '')).toLowerCase().indexOf(q) >= 0;
    });
    var box = $('plist');
    if (!rows.length) { box.innerHTML = '<div class="empty">' + ic('users') + (ST.people.some(function (p) { return p.role === 'user'; }) ? 'کاربری با این مشخصات پیدا نشد.' : 'هنوز کاربری ثبت نشده است. با دکمه‌ی «افزودن کاربر» شروع کنید.') + '</div>'; return; }
    box.innerHTML = '';
    rows.forEach(function (p) {
      var a = accessInfo(p), row = document.createElement('div');
      row.className = 'person fade' + (p.status === 'blocked' ? ' blocked' : '');
      row.innerHTML =
        '<div class="avatar" style="' + S.avatarStyle(p.id, p.role) + '"></div>' +
        '<div class="who-t" style="min-width:0"><div class="nm">' + S.esc(S.fullName(p)) + '</div><div class="em">' + S.esc(p.email || '') + '</div></div>' +
        '<div class="ph">' + S.esc(p.phone || '—') + '<div class="muted" style="direction:rtl;font-size:11.5px">عضویت: ' + S.fmtDate(p.created_at) + '</div></div>' +
        '<div class="tags"><span class="badge ' + a.cls + '">' + ic('lock') + S.esc(a.txt) + '</span>' + (p.status === 'blocked' ? '<span class="badge bad">مسدود</span>' : '<span class="badge ok">فعال</span>') + '</div>' +
        '<div class="acts">' +
          '<button class="btn sm icon" data-a="view" type="button" title="دیدن پنل این کاربر" aria-label="دیدن پنل این کاربر">' + ic('eye') + '</button>' +
          '<button class="btn sm" data-a="access" type="button" title="دسترسی به صفحه‌ها">' + ic('shield') + '<span>دسترسی</span></button>' +
          '<button class="btn sm icon" data-a="edit" type="button" title="ویرایش" aria-label="ویرایش">' + ic('edit') + '</button>' +
          '<button class="btn sm icon" data-a="block" type="button" title="' + (p.status === 'blocked' ? 'رفع مسدودی' : 'مسدود کردن') + '" aria-label="مسدودسازی">' + ic(p.status === 'blocked' ? 'check' : 'ban') + '</button>' +
          '<button class="btn sm icon danger" data-a="del" type="button" title="حذف" aria-label="حذف">' + ic('trash') + '</button></div>';
      row.querySelectorAll('[data-a]').forEach(function (b) { b.onclick = function () { act(b.dataset.a, p); }; });
      box.appendChild(row);
    });
  }

  async function act(a, p) {
    if (a === 'edit') return personModal(p, 'info');
    if (a === 'access') return personModal(p, 'access');
    if (a === 'view') { location.href = 'user-dashboard.html?preview=' + encodeURIComponent(p.id); return; }
    if (a === 'block') {
      var to = p.status === 'blocked' ? 'active' : 'blocked';
      if (to === 'blocked' && !(await S.confirmBox('«' + S.fullName(p) + '» مسدود شود؟ دیگر نمی‌تواند وارد سایت شود.', { okText: 'مسدود کن', danger: true }))) return;
      var r = await saveRpc(p, { status: to });
      if (r.error) return S.toast(S.errMsg(r.error), 'error');
      S.toast(to === 'blocked' ? 'کاربر مسدود شد.' : 'مسدودی برداشته شد.', 'success'); return refresh();
    }
    if (a === 'del') {
      if (!(await S.confirmBox('«' + S.fullName(p) + '» برای همیشه حذف شود؟ حساب ورود و تمام اطلاعاتش پاک می‌شود و برگشت ندارد.', { okText: 'حذف کامل', danger: true, title: 'حذف کاربر' }))) return;
      var d = await sb.rpc('admin_delete_person', { p_id: p.id });
      if (d.error) return S.toast(S.errMsg(d.error), 'error');
      S.toast('کاربر حذف شد.', 'success'); refresh();
    }
  }
  async function refresh() { await load(); var s = E.parse(); if (s.k === 'people') { if (s.sub === 'staff') await staffView(); else usersView(); } }

  /* ---------- پنجره‌ی افزودن/ویرایش (دو زبانه: مشخصات | دسترسی) ---------- */
  function personModal(p, tab) {
    var isNew = !p, sections = E.sections();
    var chosen = p ? (ST.access[p.id] || []).slice() : [], accAll = p ? p.access_all : true;
    var denied = p ? (ST.deny[p.id] || []).slice() : [], openSet = {}, lim = {};
    var w = document.createElement('div');
    w.innerHTML =
      '<div class="seg"><button type="button" data-t="info" class="on">مشخصات</button><button type="button" data-t="access">دسترسی به صفحه‌ها</button></div>' +
      '<div id="paneInfo">' +
        '<div class="row2"><div class="field"><label>نام</label><input id="mf" autocomplete="off"></div><div class="field"><label>نام خانوادگی</label><input id="ml" autocomplete="off"></div></div>' +
        '<div class="field"><label>شماره تلفن</label><input id="mp" type="tel" autocomplete="off" placeholder="0912..."></div>' +
        '<div class="field"><label>ایمیل (نام کاربری ورود)</label><input id="me" type="email" autocomplete="off" placeholder="example@gmail.com"></div>' +
        '<div class="field"><label>' + (isNew ? 'رمز عبور' : 'رمز عبور جدید') + '</label><input id="mw" class="ltr" type="text" autocomplete="new-password" placeholder="' + (isNew ? 'حداقل ۶ کاراکتر' : 'برای تغییر ندادن خالی بگذارید') + '">' +
        '<div class="hint">' + (isNew ? 'رمز را به کاربر بدهید؛ خودش می‌تواند بعداً «فراموشی رمز» بزند.' : 'رمز فعلی قابل نمایش نیست؛ فقط می‌توانید رمز تازه تعیین کنید.') + '</div></div>' +
        '<div class="field"><label>وضعیت حساب</label><select id="ms"><option value="active">فعال</option><option value="blocked">مسدود (اجازه‌ی ورود ندارد)</option></select></div>' +
      '</div>' +
      '<div id="paneAccess" hidden>' +
        '<label class="check" id="rAll"><input type="radio" name="am" value="all"><span><b>همه‌ی صفحه‌ها</b><br><span class="muted" style="font-size:12px">هر صفحه‌ای که بعداً ساخته شود هم دیده می‌شود (مگر آنچه پایین مخفی کنید).</span></span></label>' +
        '<label class="check" id="rSel"><input type="radio" name="am" value="sel"><span><b>فقط صفحه‌های انتخاب‌شده</b><br><span class="muted" style="font-size:12px">کاربر فقط همین‌ها را می‌بیند.</span></span></label>' +
        '<div id="pg" style="margin-top:12px"></div></div><div class="msg" id="mmsg" aria-live="polite"></div>';
    var $$ = function (s) { return w.querySelector(s); };
    if (p) { $$('#mf').value = p.first_name || ''; $$('#ml').value = p.last_name || ''; $$('#mp').value = p.phone || ''; $$('#me').value = p.email || ''; $$('#ms').value = p.status; }
    if (p && p.id === E.me.id) $$('#ms').disabled = true;

    /* درخت دسترسی: هر صفحه و هر آیتم یک تیک دارد؛ برداشتن تیک یعنی کاربر آن را نمی‌بیند */
    var isDen = function (id) { return denied.indexOf(id) >= 0; };
    function rootOn(r) { return (accAll || chosen.indexOf(r.id) >= 0) && !isDen(r.id); }
    function setOn(n, on) {
      if (on) {
        var path = []; for (var x = n; x; x = x.parent_id ? E.byId(x.parent_id) : null) path.push(x);
        for (var q = path.length - 1; q >= 0; q--) {
          var a = path[q], wasOff = isDen(a.id) || (!a.parent_id && !accAll && chosen.indexOf(a.id) < 0);
          var i = denied.indexOf(a.id); if (i >= 0) denied.splice(i, 1);
          if (!a.parent_id && !accAll && chosen.indexOf(a.id) < 0) chosen.push(a.id);
          /* وقتی صفحه‌ای که بسته بود فقط برای یک آیتم باز می‌شود، بقیه‌ی آیتم‌هایش مخفی می‌مانند */
          if (wasOff && q > 0) E.kids(a.id).forEach(function (c) { if (c.id !== path[q - 1].id && denied.indexOf(c.id) < 0) denied.push(c.id); });
        }
      } else if (!n.parent_id && !accAll) {
        var j = chosen.indexOf(n.id); if (j >= 0) chosen.splice(j, 1);
        var k = denied.indexOf(n.id); if (k >= 0) denied.splice(k, 1);
      } else if (!isDen(n.id)) denied.push(n.id);
    }
    function nodeEl(n, parentOn) {
      var on = parentOn && (n.parent_id ? true : (accAll || chosen.indexOf(n.id) >= 0)) && !isDen(n.id);
      var wrap = document.createElement('div'), kids = E.kids(n.id), row = document.createElement('div');
      row.className = 'acc-node' + (on ? '' : ' off');
      var num = n.num !== null && n.num !== undefined ? '<span class="num">' + S.toFa(n.num) + '</span>' : '';
      row.innerHTML = '<input type="checkbox"' + (on ? ' checked' : '') + ' aria-label="دسترسی">' + ic(n.kind === 'page' ? (n.icon || 'folder') : S.KIND_ICON[n.kind]) + '<span class="t">' + num + S.esc(n.title || S.KIND[n.kind]) + '</span>' +
        (kids.length ? '<span class="muted" style="font-size:12px">' + S.toFa(kids.length) + '</span><button type="button" class="tg' + (openSet[n.id] ? ' open' : '') + '" aria-label="باز و بسته">' + ic('chevron') + '</button>' : '');
      row.querySelector('input').onchange = function () { setOn(n, this.checked); drawPages(); };
      var tg = row.querySelector('.tg'); if (tg) tg.onclick = function () { openSet[n.id] = !openSet[n.id]; drawPages(); };
      wrap.appendChild(row);
      if (openSet[n.id] && kids.length) {
        var box = document.createElement('div'), L = lim[n.id] || 40; box.className = 'acc-kids';
        kids.slice(0, L).forEach(function (c) { box.appendChild(nodeEl(c, on)); });
        if (kids.length > L) { var mb = document.createElement('button'); mb.type = 'button'; mb.className = 'btn sm acc-more'; mb.textContent = 'نمایش ' + S.toFa(Math.min(40, kids.length - L)) + ' مورد دیگر'; mb.onclick = function () { lim[n.id] = L + 40; drawPages(); }; box.appendChild(mb); }
        wrap.appendChild(box);
      }
      return wrap;
    }
    function drawPages() {
      var pg = $$('#pg'); $$('#rAll').classList.toggle('sel', accAll); $$('#rSel').classList.toggle('sel', !accAll);
      $$('#rAll input').checked = accAll; $$('#rSel input').checked = !accAll;
      if (!sections.length) { pg.innerHTML = '<div class="empty" style="padding:22px">هنوز صفحه‌ای نساخته‌اید.<br><a href="#/pages" class="btn sm" style="margin-top:10px" id="goPages">ساخت صفحه</a></div>'; var g = pg.querySelector('#goPages'); if (g) g.onclick = function () { mm.close(); }; return; }
      var hid = denied.filter(function (id) { return E.byId(id); }).length;
      pg.innerHTML = '<div style="display:flex;gap:8px;margin-bottom:6px;flex-wrap:wrap;align-items:center">' + (accAll ? '' : '<button type="button" class="btn sm" id="selAll">انتخاب همه‌ی صفحه‌ها</button><button type="button" class="btn sm ghost" id="selNone">هیچ‌کدام</button>') +
        '<button type="button" class="btn sm ghost" id="clrDeny"' + (hid ? '' : ' disabled') + '>نمایش همه‌ی مخفی‌ها</button><span class="muted" style="margin-inline-start:auto;font-size:12px">' + (accAll ? '' : S.toFa(chosen.length) + ' از ' + S.toFa(sections.length) + ' صفحه · ') + S.toFa(hid) + ' مورد مخفی</span></div>' +
        '<div class="hint">با تیک هر صفحه یا آیتم تعیین کنید کاربر آن را ببیند؛ با فلش، محتوای داخل هر صفحه باز می‌شود تا آیتم‌های داخلش را جدا مخفی کنید. آیتم‌های تازه‌ای که بعداً ساخته شوند برای کاربر دیده می‌شوند، مگر صفحه‌ی بالاییشان مخفی باشد.</div><div class="acc-tree" id="tree"></div>';
      var tree = pg.querySelector('#tree'); sections.forEach(function (r) { tree.appendChild(nodeEl(r, true)); });
      var sa = pg.querySelector('#selAll'); if (sa) sa.onclick = function () { chosen = sections.map(function (x) { return x.id; }); drawPages(); };
      var sn = pg.querySelector('#selNone'); if (sn) sn.onclick = function () { chosen = []; drawPages(); };
      pg.querySelector('#clrDeny').onclick = function () { denied = []; drawPages(); };
    }
    $$('#rAll input').onchange = function () { accAll = true; drawPages(); };
    $$('#rSel input').onchange = function () { accAll = false; drawPages(); };
    function setTab(t) {
      w.querySelectorAll('.seg button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); });
      $$('#paneInfo').hidden = t !== 'info'; $$('#paneAccess').hidden = t !== 'access';
    }
    w.querySelectorAll('.seg button').forEach(function (b) { b.onclick = function () { setTab(b.dataset.t); }; });
    drawPages(); setTab(tab || 'info');

    var mm = S.modal({
      title: isNew ? 'افزودن کاربر' : 'ویرایش «' + S.fullName(p) + '»', body: w, wide: true, actions: [
        { label: isNew ? 'ساخت کاربر' : 'ذخیره‌ی تغییرات', cls: 'primary', icon: 'check', onClick: save },
        { label: 'انصراف', onClick: function (m) { m.close(); } }
      ]
    });
    function err(t) { var m = $$('#mmsg'); m.className = 'msg error'; m.textContent = t; }

    async function save(m) {
      var first = $$('#mf').value.trim(), last = $$('#ml').value.trim(), phone = S.faDigits($$('#mp').value.trim()).replace(/[\s-]/g, ''), email = $$('#me').value.trim().toLowerCase(), pw = $$('#mw').value;
      if (!first || !last) { setTab('info'); return err('نام و نام خانوادگی را وارد کنید.'); }
      if (phone && !/^(\+98|0)?9\d{9}$/.test(phone)) { setTab('info'); return err('شماره‌ی تلفن همراه معتبر نیست.'); }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setTab('info'); return err('ایمیل معتبر وارد کنید.'); }
      if (isNew && pw.length < 6) { setTab('info'); return err('رمز عبور باید حداقل ۶ کاراکتر باشد.'); }
      if (!isNew && pw && pw.length < 6) { setTab('info'); return err('رمز جدید باید حداقل ۶ کاراکتر باشد.'); }
      m.setBusy(true); err('');
      try {
        var id = p && p.id;
        if (isNew) {
          /* حساب با یک کلاینت جداگانه ساخته می‌شود تا نشست کارمند عوض نشود */
          var tmp = window.supabase.createClient(S.URL, S.KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'shn-tmp-' + Date.now() } });
          var r = await tmp.auth.signUp({ email: email, password: pw, options: { data: { first_name: first, last_name: last, phone: phone } } });
          if (r.error) throw r.error;
          if (!r.data.user || (r.data.user.identities && !r.data.user.identities.length)) throw new Error('این ایمیل قبلاً ثبت شده است.');
          id = r.data.user.id;
        }
        var base = p || { id: id, role: 'user' };
        var res = await saveRpc(base, { first_name: first, last_name: last, phone: phone, email: email, status: $$('#ms').value, access_all: accAll, pages: chosen, deny: denied.filter(function (id) { return E.byId(id); }), password: pw, confirm: isNew });
        if (res.error) throw res.error;
        S.toast(isNew ? 'کاربر ساخته شد.' : 'تغییرات ذخیره شد.', 'success'); m.close(); refresh();
      } catch (e) { m.setBusy(false); err(S.errMsg(e)); }
    }
  }

  /* ================= کارمندان (هر کارمند = یک کد) ================= */
  async function staffView() {
    var cr = await sb.from('employee_codes').select('*').order('created_at', { ascending: false });
    if (cr.error) throw cr.error;
    var codes = cr.data || [], byUser = {}; codes.forEach(function (c) { byUser[c.user_id] = c; });
    var staff = ST.people.filter(function (p) { return p.role === 'employee'; });
    var box = $('pbody');
    box.innerHTML = '<div class="panel fade"><div class="page-head" style="margin-bottom:12px"><div><h2 style="margin:0">کارمندان</h2>' +
      '<p class="sub" style="font-size:12.5px">هر کارمند فقط با «کد» وارد می‌شود. حذف کد، دسترسی همان کارمند را فوراً می‌بندد.</p></div>' +
      '<button class="btn primary" id="addC" type="button">' + ic('plus') + '<span>کارمند جدید (ساخت کد)</span></button></div><div id="clist"></div></div>';
    var cl = $('clist');
    if (!staff.length) cl.innerHTML = '<div class="empty" style="padding:24px">کارمندی ثبت نشده است.</div>';
    staff.forEach(function (p) {
      var c = byUser[p.id], me = p.id === E.me.id, shown = false;
      var row = document.createElement('div'); row.className = 'code-row';
      row.innerHTML = '<div style="min-width:0"><div style="font-weight:700">' + S.esc(c ? c.label || 'بدون نام' : S.fullName(p)) + (me ? ' <span class="badge acc">شما</span>' : '') + (p.is_root ? ' <span class="badge ok">مدیر اصلی</span>' : '') + (p.is_owner ? ' <span class="badge ok">کارمند اصلی</span>' : '') + '</div>' +
        (c ? '<code class="cv">••••-••••-••••</code>' : '<div class="muted" style="font-size:12px">حساب قدیمی (بدون کد) — ' + S.esc(p.email || '') + '</div>') +
        '<div class="muted" style="font-size:11.5px">ساخته‌شده: ' + S.fmtDate(p.created_at) + (c ? ' · آخرین ورود: ' + (c.last_login_at ? S.fmtDate(c.last_login_at) : 'هنوز نه') : '') + '</div></div>' +
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
        (c ? '<button class="btn sm icon" data-a="eye" type="button" aria-label="نمایش کد">' + ic('eye') + '</button><button class="btn sm icon" data-a="copy" type="button" aria-label="کپی کد">' + ic('copy') + '</button>' : '') +
        (me || p.is_root || p.is_owner || p.status !== 'active' ? '' : '<button class="btn sm" data-a="own" type="button">' + (E.me.is_root ? 'تعیین به‌عنوان کارمند اصلی' : 'واگذاری کارمند اصلی') + '</button>') +
        (E.me.is_root && !me && p.status === 'active' ? '<button class="btn sm" data-a="root" type="button">واگذاری مدیریت اصلی</button>' : '') +
        (me || p.is_owner || p.is_root ? '' : '<button class="btn sm icon danger" data-a="del" type="button" aria-label="حذف کارمند">' + ic('trash') + '</button>') + '</div>';
      var rt = row.querySelector('[data-a=root]');
      if (rt) rt.onclick = async function () {
        if (!(await S.confirmBox('مدیر اصلی به «' + (c ? c.label || S.fullName(p) : S.fullName(p)) + '» واگذار شود؟ از این لحظه فقط او مدیر اصلی است و شما یک کارمند عادی می‌شوید. این کار را فقط خودِ او می‌تواند دوباره انتقال دهد.', { okText: 'واگذار کن', danger: true, title: 'واگذاری مدیریت اصلی' }))) return;
        var t = await sb.rpc('transfer_root', { p_to: p.id }); if (t.error) return S.toast(S.errMsg(t.error), 'error');
        S.toast('مدیریت اصلی واگذار شد.', 'success'); location.hash = '#/home'; location.reload();
      };
      var own = row.querySelector('[data-a=own]');
      if (own) own.onclick = async function () {
        if (!(await S.confirmBox('«کارمند اصلی» به «' + (c ? c.label || S.fullName(p) : S.fullName(p)) + '» داده شود؟ او کارمندان و کدها را مدیریت می‌کند' + (E.me.is_root ? ' و کارمند اصلی قبلی یک کارمند عادی می‌شود.' : ' و شما یک کارمند عادی می‌شوید.'), { okText: 'واگذار کن', danger: true, title: 'واگذاری کارمند اصلی' }))) return;
        var t = await sb.rpc('transfer_ownership', { p_to: p.id }); if (t.error) return S.toast(S.errMsg(t.error), 'error');
        S.toast('کارمند اصلی تعیین شد.', 'success'); if (!E.me.is_root) E.me.is_owner = false; location.hash = '#/people'; location.reload();
      };
      var eye = row.querySelector('[data-a=eye]');
      if (eye) eye.onclick = function () { shown = !shown; row.querySelector('.cv').textContent = shown ? c.code : '••••-••••-••••'; eye.innerHTML = ic(shown ? 'eye-off' : 'eye'); };
      var cp = row.querySelector('[data-a=copy]');
      if (cp) cp.onclick = async function () { try { await navigator.clipboard.writeText(c.code); S.toast('کد کپی شد.', 'success'); } catch (e) { S.toast('کپی خودکار نشد؛ کد را با دکمه‌ی چشم نشان دهید و دستی کپی کنید.', 'error'); } };
      var del = row.querySelector('[data-a=del]');
      if (del) del.onclick = async function () {
        if (!(await S.confirmBox('«' + (c ? c.label || 'این کارمند' : S.fullName(p)) + '» حذف شود؟ کدش از کار می‌افتد و دیگر نمی‌تواند وارد شود.', { okText: 'حذف کارمند', danger: true, title: 'حذف کارمند' }))) return;
        var d = await sb.rpc('admin_delete_person', { p_id: p.id }); if (d.error) return S.toast(S.errMsg(d.error), 'error');
        S.toast('کارمند حذف شد.', 'success'); refresh();
      };
      cl.appendChild(row);
    });
    $('addC').onclick = codeModal;
  }

  function genCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '', a = new Uint32Array(12);
    (window.crypto || window.msCrypto).getRandomValues(a);
    for (var i = 0; i < 12; i++) { out += chars[a[i] % chars.length]; if (i === 3 || i === 7) out += '-'; }
    return out;
  }
  function codeModal() {
    var w = document.createElement('div');
    w.innerHTML = '<div class="field"><label>نام کارمند (برای شناسایی خودتان)</label><input id="cl" maxlength="60" autocomplete="off" placeholder="مثلاً سارا"></div>' +
      '<div class="field"><label>کد ورود</label><div style="display:flex;gap:8px"><input id="cc" class="ltr" autocomplete="off" spellcheck="false" style="flex:1"><button type="button" class="btn" id="cg">ساخت خودکار</button></div>' +
      '<div class="hint">حداقل ۸ کاراکتر (حرف و عدد). هر کسی این کد را داشته باشد وارد پنل مدیریت می‌شود؛ مثل رمز عبور از آن مراقبت کنید.</div></div><div class="msg" id="cmsg"></div>';
    w.querySelector('#cc').value = genCode();
    w.querySelector('#cg').onclick = function () { w.querySelector('#cc').value = genCode(); };
    S.modal({
      title: 'کارمند جدید', body: w, actions: [
        { label: 'ساخت کارمند', cls: 'primary', icon: 'check', onClick: async function (m) {
          var label = w.querySelector('#cl').value.trim(), code = w.querySelector('#cc').value.trim().toUpperCase(), msg = w.querySelector('#cmsg');
          if (!label) { msg.className = 'msg error'; msg.textContent = 'نام کارمند را بنویسید.'; return; }
          if (code.length < 8 || !/^[A-Z0-9-]+$/.test(code)) { msg.className = 'msg error'; msg.textContent = 'کد باید حداقل ۸ کاراکتر و فقط شامل حرف انگلیسی، عدد و خط تیره باشد.'; return; }
          m.setBusy(true);
          var r = await sb.rpc('admin_create_employee', { p_label: label, p_code: code });
          if (r.error) { m.setBusy(false); msg.className = 'msg error'; msg.textContent = S.errMsg(r.error); return; }
          S.toast('کارمند ساخته شد. کد را به او بدهید: ' + code, 'success'); m.close(); refresh();
        } },
        { label: 'انصراف', onClick: function (m) { m.close(); } }
      ]
    });
  }
})();
