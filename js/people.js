/* افراد: مدیریت کامل کاربران (افزودن/ویرایش/حذف/مسدودسازی/دسترسی به صفحه‌ها) + کارمندان و کدها */
(function () {
  'use strict';
  var E = window.E, S = E.S, $ = S.$, sb = E.sb;
  var ST = { people: [], access: {}, q: '', f: 'all' };

  async function load() {
    var r = await Promise.all([sb.from('profiles').select('*').order('created_at', { ascending: false }), sb.from('page_access').select('user_id,page_id'), E.loadPages()]);
    if (r[0].error) throw r[0].error; if (r[1].error) throw r[1].error;
    ST.people = r[0].data || []; ST.access = {};
    (r[1].data || []).forEach(function (a) { (ST.access[a.user_id] = ST.access[a.user_id] || []).push(a.page_id); });
  }
  function accessInfo(p) {
    var total = E.sections().length;
    if (p.access_all) return { txt: 'همه‌ی صفحه‌ها', cls: 'ok' };
    var n = (ST.access[p.id] || []).filter(function (id) { return E.byId(id); }).length;
    return { txt: n ? S.toFa(n) + ' از ' + S.toFa(total) + ' صفحه' : 'بدون دسترسی', cls: n ? 'acc' : 'bad' };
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
      p_password: o.password || null, p_confirm: !!o.confirm
    });
  }

  E.views.people = async function (sub) {
    await load();
    var app = $('app');
    app.innerHTML = E.crumbs([{ t: 'افراد' }]) +
      '<div class="page-head fade"><div><h1>افراد</h1><p class="sub">کاربران و کارمندان سایت را مدیریت کنید.</p></div></div>' +
      '<div class="seg fade" style="max-width:380px"><button type="button" data-s="users" class="' + (sub === 'users' ? 'on' : '') + '">کاربران</button><button type="button" data-s="staff" class="' + (sub === 'staff' ? 'on' : '') + '">کارمندان و کدها</button></div>' +
      '<div id="pbody"></div>';
    app.querySelectorAll('.seg button').forEach(function (b) { b.onclick = function () { location.hash = '#/people' + (b.dataset.s === 'staff' ? '/staff' : ''); }; });
    if (sub === 'staff') await staffView(); else usersView();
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
        '<div class="avatar">' + S.esc(S.initials(p)) + '</div>' +
        '<div class="who-t" style="min-width:0"><div class="nm">' + S.esc(S.fullName(p)) + '</div><div class="em">' + S.esc(p.email || '') + '</div></div>' +
        '<div class="ph">' + S.esc(p.phone || '—') + '<div class="muted" style="direction:rtl;font-size:11.5px">عضویت: ' + S.fmtDate(p.created_at) + '</div></div>' +
        '<div class="tags"><span class="badge ' + a.cls + '">' + ic('lock') + S.esc(a.txt) + '</span>' + (p.status === 'blocked' ? '<span class="badge bad">مسدود</span>' : '<span class="badge ok">فعال</span>') + '</div>' +
        '<div class="acts">' +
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
        '<label class="check" id="rAll"><input type="radio" name="am" value="all"><span><b>همه‌ی صفحه‌ها</b><br><span class="muted" style="font-size:12px">هر صفحه‌ای که بعداً ساخته شود هم دیده می‌شود.</span></span></label>' +
        '<label class="check" id="rSel"><input type="radio" name="am" value="sel"><span><b>فقط صفحه‌های انتخاب‌شده</b><br><span class="muted" style="font-size:12px">کاربر فقط همین‌ها را می‌بیند.</span></span></label>' +
        '<div id="pg" style="margin-top:12px"></div></div><div class="msg" id="mmsg" aria-live="polite"></div>';
    var $$ = function (s) { return w.querySelector(s); };
    if (p) { $$('#mf').value = p.first_name || ''; $$('#ml').value = p.last_name || ''; $$('#mp').value = p.phone || ''; $$('#me').value = p.email || ''; $$('#ms').value = p.status; }
    if (p && p.id === E.me.id) $$('#ms').disabled = true;

    function drawPages() {
      var pg = $$('#pg'); $$('#rAll').classList.toggle('sel', accAll); $$('#rSel').classList.toggle('sel', !accAll);
      $$('#rAll input').checked = accAll; $$('#rSel input').checked = !accAll;
      if (accAll) { pg.innerHTML = ''; return; }
      if (!sections.length) { pg.innerHTML = '<div class="empty" style="padding:22px">هنوز صفحه‌ای نساخته‌اید.<br><a href="#/pages" class="btn sm" style="margin-top:10px" id="goPages">ساخت صفحه</a></div>'; var g = pg.querySelector('#goPages'); if (g) g.onclick = function () { mm.close(); }; return; }
      pg.innerHTML = '<div style="display:flex;gap:8px;margin-bottom:10px"><button type="button" class="btn sm" id="selAll">انتخاب همه</button><button type="button" class="btn sm ghost" id="selNone">هیچ‌کدام</button><span class="muted" style="margin-inline-start:auto;align-self:center;font-size:12px">' + S.toFa(chosen.length) + ' از ' + S.toFa(sections.length) + '</span></div>';
      sections.forEach(function (s) {
        var l = document.createElement('label'), on = chosen.indexOf(s.id) >= 0;
        l.className = 'check' + (on ? ' sel' : '');
        l.innerHTML = '<input type="checkbox"' + (on ? ' checked' : '') + '>' + ic(s.icon || 'folder') + '<span>' + S.esc(s.title) + '</span>';
        l.querySelector('input').onchange = function () {
          var i = chosen.indexOf(s.id); if (this.checked && i < 0) chosen.push(s.id); if (!this.checked && i >= 0) chosen.splice(i, 1); drawPages();
        };
        pg.appendChild(l);
      });
      pg.querySelector('#selAll').onclick = function () { chosen = sections.map(function (s) { return s.id; }); drawPages(); };
      pg.querySelector('#selNone').onclick = function () { chosen = []; drawPages(); };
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
        var res = await saveRpc(base, { first_name: first, last_name: last, phone: phone, email: email, status: $$('#ms').value, access_all: accAll, pages: chosen, password: pw, confirm: isNew });
        if (res.error) throw res.error;
        S.toast(isNew ? 'کاربر ساخته شد.' : 'تغییرات ذخیره شد.', 'success'); m.close(); refresh();
      } catch (e) { m.setBusy(false); err(S.errMsg(e)); }
    }
  }

  /* ================= کارمندان و کدها ================= */
  async function staffView() {
    var cr = await sb.from('employee_codes').select('*').order('created_at', { ascending: false });
    if (cr.error) throw cr.error;
    var codes = cr.data || [], staff = ST.people.filter(function (p) { return p.role === 'employee'; });
    var box = $('pbody');
    box.innerHTML =
      '<div class="panel fade"><div class="page-head" style="margin-bottom:12px"><h2 style="margin:0">کارمندان</h2></div><div class="people" id="slist"></div></div>' +
      '<div class="panel fade"><div class="page-head" style="margin-bottom:12px"><div><h2 style="margin:0">کدهای کارمند</h2><p class="sub" style="font-size:12.5px">کسی که ثبت‌نام کرده با یکی از این کدها (در قسمت ورود کارمند) به کارمند تبدیل می‌شود.</p></div>' +
      '<button class="btn primary" id="addC" type="button">' + ic('plus') + '<span>ساخت کد</span></button></div><div id="clist"></div></div>';
    var sl = $('slist');
    staff.forEach(function (p) {
      var me = p.id === E.me.id, row = document.createElement('div'); row.className = 'person';
      row.style.gridTemplateColumns = 'auto minmax(0,1fr) auto';
      row.innerHTML = '<div class="avatar">' + S.esc(S.initials(p)) + '</div><div class="who-t" style="min-width:0"><div class="nm">' + S.esc(S.fullName(p)) + (me ? ' <span class="badge acc">شما</span>' : '') + '</div><div class="em">' + S.esc(p.email || '') + '</div></div>' +
        '<div class="acts">' + (me ? '' : '<button class="btn sm" data-a="demote" type="button">' + ic('user') + '<span>تبدیل به کاربر</span></button><button class="btn sm icon danger" data-a="del" type="button" aria-label="حذف">' + ic('trash') + '</button>') + '</div>';
      row.querySelectorAll('[data-a]').forEach(function (b) {
        b.onclick = async function () {
          if (b.dataset.a === 'demote') {
            if (!(await S.confirmBox('«' + S.fullName(p) + '» دیگر کارمند نباشد و کاربر عادی شود؟', { okText: 'تبدیل کن' }))) return;
            var r = await saveRpc(p, { role: 'user' }); if (r.error) return S.toast(S.errMsg(r.error), 'error');
            S.toast('به کاربر عادی تبدیل شد.', 'success'); refresh();
          } else {
            if (!(await S.confirmBox('حساب «' + S.fullName(p) + '» برای همیشه حذف شود؟', { okText: 'حذف کامل', danger: true }))) return;
            var d = await sb.rpc('admin_delete_person', { p_id: p.id }); if (d.error) return S.toast(S.errMsg(d.error), 'error');
            S.toast('حذف شد.', 'success'); refresh();
          }
        };
      });
      sl.appendChild(row);
    });
    var cl = $('clist');
    if (!codes.length) cl.innerHTML = '<div class="empty" style="padding:24px">هنوز کدی نساخته‌اید.</div>';
    codes.forEach(function (c) {
      var left = c.max_uses === 0 ? 'نامحدود' : S.toFa(Math.max(0, c.max_uses - c.uses)) + ' بار مانده', dead = c.max_uses !== 0 && c.uses >= c.max_uses;
      var row = document.createElement('div'); row.className = 'code-row';
      row.innerHTML = '<div><code>' + S.esc(c.code) + '</code><div class="muted" style="font-size:11.5px">ساخته‌شده: ' + S.fmtDate(c.created_at) + '</div></div>' +
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="badge ' + (dead ? 'bad' : 'ok') + '">' + (dead ? 'مصرف‌شده' : left) + '</span>' +
        '<button class="btn sm icon" data-a="copy" type="button" aria-label="کپی">' + ic('copy') + '</button><button class="btn sm icon danger" data-a="del" type="button" aria-label="حذف">' + ic('trash') + '</button></div>';
      row.querySelector('[data-a=copy]').onclick = async function () {
        try { await navigator.clipboard.writeText(c.code); S.toast('کد کپی شد.', 'success'); } catch (e) { S.toast('کپی خودکار نشد؛ کد را دستی کپی کنید.', 'error'); }
      };
      row.querySelector('[data-a=del]').onclick = async function () {
        if (!(await S.confirmBox('این کد حذف شود؟', { danger: true, okText: 'حذف' }))) return;
        var d = await sb.from('employee_codes').delete().eq('id', c.id); if (d.error) return S.toast(S.errMsg(d.error), 'error');
        S.toast('کد حذف شد.', 'success'); refresh();
      };
      cl.appendChild(row);
    });
    $('addC').onclick = codeModal;
  }

  function genCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '', a = new Uint32Array(10);
    (window.crypto || window.msCrypto).getRandomValues(a);
    for (var i = 0; i < 10; i++) { out += chars[a[i] % chars.length]; if (i === 4) out += '-'; }
    return out;
  }
  function codeModal() {
    var w = document.createElement('div');
    w.innerHTML = '<div class="field"><label>کد</label><div style="display:flex;gap:8px"><input id="cc" class="ltr" autocomplete="off" style="flex:1"><button type="button" class="btn" id="cg">ساخت خودکار</button></div></div>' +
      '<div class="field"><label>تعداد دفعات قابل استفاده</label><select id="cm"><option value="1">یک‌بار مصرف (پیشنهادی)</option><option value="5">۵ بار</option><option value="0">نامحدود</option></select></div><div class="msg" id="cmsg"></div>';
    w.querySelector('#cc').value = genCode();
    w.querySelector('#cg').onclick = function () { w.querySelector('#cc').value = genCode(); };
    S.modal({
      title: 'ساخت کد کارمند', body: w, actions: [
        { label: 'ثبت کد', cls: 'primary', icon: 'check', onClick: async function (m) {
          var code = w.querySelector('#cc').value.trim(), msg = w.querySelector('#cmsg');
          if (code.length < 4) { msg.className = 'msg error'; msg.textContent = 'کد باید حداقل ۴ کاراکتر باشد.'; return; }
          m.setBusy(true);
          var r = await sb.from('employee_codes').insert({ code: code, max_uses: parseInt(w.querySelector('#cm').value, 10) });
          if (r.error) { m.setBusy(false); msg.className = 'msg error'; msg.textContent = S.errMsg(r.error); return; }
          S.toast('کد ثبت شد.', 'success'); m.close(); refresh();
        } },
        { label: 'انصراف', onClick: function (m) { m.close(); } }
      ]
    });
  }
})();
