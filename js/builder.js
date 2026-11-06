/* صفحه‌های کاربر: ساخت و مدیریت بخش‌ها و محتوای داخل آن‌ها */
(function () {
  'use strict';
  var E = window.E, S = E.S, $ = S.$, sb = E.sb;
  var PICK = ['folder', 'book', 'file', 'star', 'home', 'grid', 'mic', 'image', 'shield', 'key', 'link', 'users', 'card', 'list', 'info', 'clock'];
  var TYPES = [
    ['page', 'صفحه‌ی جدید', 'یک صفحه‌ی داخلی که می‌شود داخلش هم محتوا گذاشت'],
    ['card', 'کارت', 'عنوان، توضیح و تصویر'],
    ['writing', 'نوشته', 'متن بلند'],
    ['link', 'دکمه‌ی لینک', 'دکمه‌ای که یک نشانی را باز می‌کند'],
    ['dropdown', 'منوی کشویی', 'فهرستی از گزینه‌ها که باز و بسته می‌شود'],
    ['audio', 'صوت', 'ضبط با میکروفون یا انتخاب فایل']
  ];
  var MAX_AUDIO = 2.5 * 1024 * 1024;

  E.views.pages = async function (id) {
    await E.loadPages();
    var cur = id ? E.byId(id) : null, app = $('app');
    if (id && !cur) { app.innerHTML = '<div class="empty">' + ic('folder') + 'این صفحه پیدا نشد.<br><a class="btn primary" style="margin-top:14px" href="#/pages">بازگشت</a></div>'; return; }
    var path = cur ? E.chain(cur.id) : [];
    var crumbs = [{ t: 'صفحه‌های کاربر', href: '#/pages' }].concat(path.map(function (n) { return { t: n.title, href: '#/pages/' + n.id }; }));
    var list = E.kids(cur ? cur.id : null);
    app.innerHTML = E.crumbs(crumbs) +
      '<div class="page-head fade"><div><h1>' + (cur ? S.esc(cur.title) : 'صفحه‌های کاربر') + '</h1><p class="sub">' +
      (cur ? (cur.body ? S.esc(cur.body) : 'محتوای این صفحه را اینجا بسازید.') : 'هر صفحه یک «بخش» در پنل کاربر است؛ در بخش «افراد» تعیین می‌کنید هر کاربر کدام‌ها را ببیند.') + '</p></div>' +
      '<div class="head-actions">' + (cur ? '<button class="btn ghost" id="upB" type="button">' + ic('back') + '<span>بازگشت</span></button><button class="btn" id="editCur" type="button">' + ic('edit') + '<span>ویرایش این صفحه</span></button>' : '') +
      '<button class="btn primary" id="addB" type="button">' + ic('plus') + '<span>' + (cur ? 'افزودن محتوا' : 'صفحه‌ی جدید') + '</span></button></div></div>' +
      '<div id="blist"></div>';
    var box = $('blist');
    if (cur) {
      $('upB').onclick = function () { location.hash = cur.parent_id ? '#/pages/' + cur.parent_id : '#/pages'; };
      $('editCur').onclick = function () { editor(cur.kind, cur, cur.parent_id); };
    }
    $('addB').onclick = function () { if (!cur) editor('page', null, null); else typePicker(cur.id); };

    if (!list.length) {
      box.innerHTML = '<div class="empty fade">' + ic(cur ? 'plus' : 'grid') + (cur ? 'این صفحه هنوز خالی است. با «افزودن محتوا» شروع کنید.' : 'هنوز صفحه‌ای نساخته‌اید.<br>مثلاً «کتابخانه» یا «آموزش‌ها» بسازید.') + '</div>';
      return;
    }
    if (!cur) { await sectionsGrid(box, list); return; }
    box.className = 'items';
    list.forEach(function (it, i) { box.appendChild(row(it, i, list)); });
  };

  /* فهرست بخش‌ها با تعداد کاربران دارای دسترسی */
  async function sectionsGrid(box, list) {
    var pr = await sb.from('profiles').select('id,role,status,access_all'), ar = await sb.from('page_access').select('user_id,page_id');
    var users = ((pr.data) || []).filter(function (p) { return p.role === 'user'; }), acc = ar.data || [];
    box.className = 'cards';
    list.forEach(function (s, i) {
      var n = users.filter(function (u) { return u.access_all || acc.some(function (a) { return a.user_id === u.id && a.page_id === s.id; }); }).length;
      var t = document.createElement('div'); t.className = 'tile fade';
      t.innerHTML = '<div class="tile-tools"><button class="btn sm icon ghost" data-a="up" aria-label="بالا" type="button">' + ic('up') + '</button><button class="btn sm icon ghost" data-a="down" aria-label="پایین" type="button">' + ic('down') + '</button>' +
        '<button class="btn sm icon" data-a="edit" aria-label="ویرایش" type="button">' + ic('edit') + '</button><button class="btn sm icon danger" data-a="del" aria-label="حذف" type="button">' + ic('trash') + '</button></div>' +
        '<a href="#/pages/' + s.id + '" style="display:flex;flex-direction:column;gap:12px;flex:1"><div class="tile-ic">' + ic(s.icon || 'folder') + '</div><h3>' + S.esc(s.title) + '</h3>' + (s.body ? '<p>' + S.esc(s.body) + '</p>' : '') +
        '<div class="meta"><span>' + S.toFa(E.kids(s.id).length) + ' مورد</span><span class="badge acc">' + ic('users') + S.toFa(n) + ' کاربر دسترسی دارند</span></div></a>';
      wireRow(t, s, i, list);
      box.appendChild(t);
    });
  }

  /* یک ردیف از محتوای داخل صفحه */
  function row(it, i, list) {
    var el = document.createElement('div'); el.className = 'item ed fade';
    var prev = it.kind === 'link' ? it.url : it.kind === 'dropdown' ? (it.options || []).join('، ') : it.kind === 'audio' ? (it.media ? 'فایل صوتی ذخیره شده' : 'بدون فایل') : it.body;
    el.innerHTML = '<div class="item-ic">' + ic(it.kind === 'page' ? (it.icon || 'folder') : S.KIND_ICON[it.kind]) + '</div><div class="item-main"><div class="kind">' + S.esc(S.KIND[it.kind]) + '</div><h3>' + S.esc(it.title) + '</h3>' +
      (prev ? '<div class="prev">' + S.esc(String(prev).slice(0, 140)) + '</div>' : '') + '</div>' +
      '<div class="tools">' + (it.kind === 'page' ? '<a class="btn sm" href="#/pages/' + it.id + '">' + ic('forward') + '<span>باز کردن</span></a>' : '') +
      '<button class="btn sm icon ghost" data-a="up" aria-label="بالا" type="button">' + ic('up') + '</button><button class="btn sm icon ghost" data-a="down" aria-label="پایین" type="button">' + ic('down') + '</button>' +
      '<button class="btn sm icon" data-a="edit" aria-label="ویرایش" type="button">' + ic('edit') + '</button><button class="btn sm icon danger" data-a="del" aria-label="حذف" type="button">' + ic('trash') + '</button></div>';
    wireRow(el, it, i, list);
    return el;
  }
  function wireRow(el, it, i, list) {
    el.querySelectorAll('[data-a]').forEach(function (b) {
      b.onclick = async function (e) {
        e.preventDefault(); e.stopPropagation();
        var a = b.dataset.a;
        if (a === 'edit') return editor(it.kind, it, it.parent_id);
        if (a === 'del') {
          var extra = it.kind === 'page' && E.kids(it.id).length ? ' تمام محتوای داخل آن هم پاک می‌شود.' : '';
          if (!(await S.confirmBox('«' + it.title + '» حذف شود؟' + extra, { danger: true, okText: 'حذف', title: 'حذف' }))) return;
          var r = await sb.from('pages').delete().eq('id', it.id);
          if (r.error) return S.toast(S.errMsg(r.error), 'error');
          S.toast('حذف شد.', 'success'); return E.render();
        }
        var j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= list.length) return;
        var o = list[j], r1 = await sb.from('pages').update({ sort: o.sort }).eq('id', it.id), r2 = await sb.from('pages').update({ sort: it.sort }).eq('id', o.id);
        if (r1.error || r2.error) return S.toast(S.errMsg(r1.error || r2.error), 'error');
        E.render();
      };
    });
  }

  /* انتخاب نوع */
  function typePicker(parentId) {
    var w = document.createElement('div'); w.className = 'type-grid';
    TYPES.forEach(function (t) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'type-btn';
      b.innerHTML = ic(S.KIND_ICON[t[0]]) + '<b>' + t[1] + '</b><span>' + t[2] + '</span>';
      b.onclick = function () { m.close(); editor(t[0], null, parentId); };
      w.appendChild(b);
    });
    var m = S.modal({ title: 'چه چیزی اضافه کنیم؟', body: w, footer: false, focus: false });
  }

  /* ویرایشگر مشترک */
  function editor(kind, item, parentId) {
    var isNew = !item, isRoot = !parentId && (isNew || !item.parent_id);
    var w = document.createElement('div'), media = item ? item.media : '', f = '';
    var tname = isRoot ? 'صفحه' : S.KIND[kind];
    f += '<div class="field"><label>' + (kind === 'writing' ? 'عنوان نوشته' : 'عنوان') + '</label><input id="eT" maxlength="120" autocomplete="off"></div>';
    if (kind === 'writing') f += '<div class="field"><label>متن</label><textarea id="eB" style="min-height:200px"></textarea></div>';
    else f += '<div class="field"><label>توضیح <span class="muted">(اختیاری)</span></label><textarea id="eB" style="min-height:76px"></textarea></div>';
    if (kind === 'page') f += '<div class="field"><label>آیکون</label><div class="icon-pick" id="eI"></div></div>';
    if (kind === 'card') f += '<div class="field"><label>نشانی تصویر <span class="muted">(اختیاری)</span></label><input id="eImg" type="url" placeholder="https://..."></div>';
    if (kind === 'link') f += '<div class="field"><label>نشانی لینک</label><input id="eU" type="url" placeholder="https://..."></div>';
    if (kind === 'dropdown') f += '<div class="field"><label>گزینه‌ها (هر گزینه در یک خط)</label><textarea id="eO" style="min-height:130px"></textarea></div>';
    if (kind === 'audio') f += '<div class="field"><label>فایل صوتی</label><div class="rec"><button type="button" class="btn" id="rStart">' + ic('rec') + '<span>شروع ضبط</span></button><button type="button" class="btn" id="rStop" disabled>' + ic('stop') + '<span>پایان</span></button>' +
      '<label class="btn" style="margin:0;cursor:pointer">' + ic('plus') + '<span>انتخاب فایل</span><input type="file" id="rFile" accept="audio/*" hidden></label><span id="rSt" class="muted" style="font-size:12px"></span></div><audio id="rPrev" controls hidden style="width:100%"></audio>' +
      '<div class="hint">حداکثر حدود ۲٫۵ مگابایت (چند دقیقه صدا).</div></div>';
    f += '<div class="msg" id="eMsg" aria-live="polite"></div>';
    w.innerHTML = f;
    var $$ = function (s) { return w.querySelector(s); };
    var icon = item ? item.icon : 'folder';
    if (item) {
      $$('#eT').value = item.title; $$('#eB').value = item.body || '';
      if ($$('#eImg')) $$('#eImg').value = item.image || ''; if ($$('#eU')) $$('#eU').value = item.url || '';
      if ($$('#eO')) $$('#eO').value = (item.options || []).join('\n');
    }
    if (kind === 'page') {
      var pick = $$('#eI');
      var draw = function () { pick.innerHTML = ''; PICK.forEach(function (n) { var b = document.createElement('button'); b.type = 'button'; b.className = n === icon ? 'on' : ''; b.innerHTML = ic(n); b.setAttribute('aria-label', n); b.onclick = function () { icon = n; draw(); }; pick.appendChild(b); }); };
      draw();
    }
    if (kind === 'audio') wireAudio();
    function wireAudio() {
      var st = $$('#rSt'), prev = $$('#rPrev'), rec = null, chunks = [], stream = null;
      function show(url) { if (url) { prev.src = url; prev.hidden = false; } }
      if (media) { show(media); st.textContent = 'فایل فعلی ذخیره شده است.'; }
      function setData(blob) {
        if (blob.size > MAX_AUDIO) { st.textContent = 'حجم فایل زیاد است (بیش از ۲٫۵ مگابایت).'; return; }
        var fr = new FileReader(); fr.onload = function () { media = fr.result; show(media); st.textContent = 'آماده‌ی ذخیره.'; }; fr.readAsDataURL(blob);
      }
      $$('#rFile').onchange = function () { if (this.files[0]) setData(this.files[0]); };
      $$('#rStart').onclick = async function () {
        if (!navigator.mediaDevices || !window.MediaRecorder) { st.textContent = 'ضبط در این مرورگر پشتیبانی نمی‌شود؛ فایل انتخاب کنید.'; return; }
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          var mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(function (t) { return MediaRecorder.isTypeSupported(t); });
          rec = new MediaRecorder(stream, mime ? { mimeType: mime } : {}); chunks = [];
          rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
          rec.onstop = function () { stream.getTracks().forEach(function (t) { t.stop(); }); setData(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })); };
          rec.start(); $$('#rStart').disabled = true; $$('#rStop').disabled = false; st.innerHTML = '<span class="dot" style="display:inline-block"></span> در حال ضبط…';
        } catch (e) { st.textContent = 'اجازه‌ی میکروفون داده نشد.'; }
      };
      $$('#rStop').onclick = function () { if (rec && rec.state === 'recording') rec.stop(); $$('#rStart').disabled = false; $$('#rStop').disabled = true; };
    }
    var m = S.modal({
      title: (isNew ? 'ساخت ' : 'ویرایش ') + tname, body: w, wide: true, onClose: function () { try { var a = w.querySelector('#rStop'); a && !a.disabled && a.click(); } catch (e) {} },
      actions: [{ label: 'ذخیره', cls: 'primary', icon: 'check', onClick: save }, { label: 'انصراف', onClick: function (x) { x.close(); } }]
    });
    function err(t) { var e = $$('#eMsg'); e.className = 'msg error'; e.textContent = t; }
    async function save(x) {
      var title = $$('#eT').value.trim(); if (!title) return err('عنوان را وارد کنید.');
      var row = { title: title, body: $$('#eB').value.trim() };
      if (kind === 'page') row.icon = icon;
      if (kind === 'card') { var im = $$('#eImg').value.trim(); if (im && !S.safeUrl(im)) return err('نشانی تصویر باید با http یا https شروع شود.'); row.image = im; }
      if (kind === 'link') { var u = $$('#eU').value.trim(); if (!S.safeUrl(u)) return err('نشانی لینک معتبر نیست (با https:// شروع شود).'); row.url = u; }
      if (kind === 'dropdown') { row.options = $$('#eO').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); if (!row.options.length) return err('حداقل یک گزینه بنویسید.'); }
      if (kind === 'audio') { if (!media) return err('یک فایل صوتی ضبط یا انتخاب کنید.'); row.media = media; }
      x.setBusy(true);
      var r;
      if (isNew) { row.kind = kind; row.parent_id = parentId || null; row.sort = Date.now(); r = await sb.from('pages').insert(row); }
      else r = await sb.from('pages').update(row).eq('id', item.id);
      if (r.error) { x.setBusy(false); return err(S.errMsg(r.error)); }
      S.toast('ذخیره شد.', 'success'); x.close(); E.render();
    }
  }
})();
