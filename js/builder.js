/* صفحه‌های کاربر: ساخت و مدیریت بخش‌ها و محتوای داخل آن‌ها */
(function () {
  'use strict';
  var E = window.E, S = E.S, $ = S.$, sb = E.sb;
  var PICK = ['folder', 'book', 'file', 'star', 'home', 'grid', 'mic', 'image', 'shield', 'key', 'link', 'users', 'card', 'list', 'info', 'clock',
    'heart', 'camera', 'music', 'game', 'gift', 'bulb', 'smile', 'cloud', 'sun', 'moon', 'leaf', 'flag', 'bell', 'cart', 'coffee', 'map',
    'globe', 'award', 'calendar', 'tag', 'bookmark', 'film', 'code', 'tool', 'puzzle', 'rocket', 'flame', 'paw', 'pen', 'headset', 'chat', 'text'];

  /* ---------- تصویر: آماده، بارگذاری، یا لینک ---------- */
  var PALS = [['#f6d365', '#fda085'], ['#a1c4fd', '#c2e9fb'], ['#84fab0', '#8fd3f4'], ['#fbc2eb', '#a6c1ee'], ['#ffecd2', '#fcb69f'], ['#c3cfe2', '#e0c3fc'], ['#fddb92', '#d1fdff'], ['#9be15d', '#00e3ae'],
    ['#ff9a9e', '#fecfef'], ['#cfd9df', '#e2ebf0'], ['#f093fb', '#f5576c'], ['#43e97b', '#38f9d7'], ['#fa709a', '#fee140'], ['#30cfd0', '#667eea'], ['#d4fc79', '#96e6a1'], ['#2c3e50', '#4ca1af']];
  var SHAPES = 6;
  function presetSvg(i) {
    var p = PALS[i % PALS.length], k = Math.floor(i / PALS.length) % SHAPES, d = '';
    var w = 'fill="#fff" fill-opacity=".28"', w2 = 'fill="#fff" fill-opacity=".18"';
    if (k === 0) d = '<circle cx="80" cy="60" r="70" ' + w + '/><circle cx="310" cy="190" r="90" ' + w2 + '/>';
    else if (k === 1) d = '<path d="M0 150Q100 90 200 150T400 130V240H0z" ' + w + '/><path d="M0 190Q100 140 200 190T400 180V240H0z" ' + w2 + '/>';
    else if (k === 2) d = '<path d="M0 240L130 70l110 170z" ' + w + '/><path d="M150 240L280 40l120 200z" ' + w2 + '/>';
    else if (k === 3) d = '<rect x="-20" y="30" width="460" height="22" transform="rotate(-18 200 120)" ' + w + '/><rect x="-20" y="90" width="460" height="40" transform="rotate(-18 200 120)" ' + w2 + '/><rect x="-20" y="170" width="460" height="22" transform="rotate(-18 200 120)" ' + w + '/>';
    else if (k === 4) { for (var y = 0; y < 5; y++) for (var x = 0; x < 8; x++) d += '<circle cx="' + (30 + x * 48) + '" cy="' + (28 + y * 46) + '" r="7" ' + (((x + y) % 2) ? w : w2) + '/>'; }
    else d = '<rect x="60" y="40" width="130" height="130" rx="34" transform="rotate(14 125 105)" ' + w + '/><circle cx="290" cy="130" r="62" ' + w2 + '/>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 240" width="400" height="240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + p[0] + '"/><stop offset="1" stop-color="' + p[1] + '"/></linearGradient></defs><rect width="400" height="240" fill="url(#g)"/>' + d + '</svg>');
  }
  var PRESET_COUNT = PALS.length * 3;
  var MAX_IMG = 420 * 1024;
  function rasterize(src, maxSide) {
    return new Promise(function (res, rej) {
      var im = new Image();
      im.onload = function () {
        var w = im.naturalWidth || 400, h = im.naturalHeight || 240, k = Math.min(1, maxSide / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        var q = 0.85, out = c.toDataURL('image/jpeg', q);
        while (out.length * 0.75 > MAX_IMG && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
        if (out.length * 0.75 > MAX_IMG) return rej(new Error('big'));
        res(out);
      };
      im.onerror = function () { rej(new Error('bad')); };
      im.src = src;
    });
  }
  function imagePicker(initial, label) {
    var val = initial || '', node = document.createElement('div'); node.className = 'field';
    node.innerHTML = '<label>' + label + ' <span class="muted">(اختیاری)</span></label><div class="img-picker"><div class="img-prev" data-r="prev"></div>' +
      '<div class="presets" data-r="pre" hidden></div>' +
      '<input data-r="url" type="url" dir="ltr" placeholder="یا نشانی تصویر را بچسبانید: https://..."><div class="muted" data-r="st" style="font-size:12px"></div></div>';
    var $$ = function (r) { return node.querySelector('[data-r=' + r + ']'); }, prev = $$('prev'), pre = $$('pre'), url = $$('url'), st = $$('st');
    var fi = document.createElement('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.hidden = true;
    function draw() {
      var u = S.safeUrl(val, true);
      prev.innerHTML = (u ? '<img alt="" src="' + S.esc(u) + '">' : '<div class="none">بدون تصویر</div>') +
        '<button type="button" class="btn sm" data-b="up">' + ic('image') + '<span>بارگذاری عکس</span></button>' +
        '<button type="button" class="btn sm" data-b="pre">' + ic('grid') + '<span>تصاویر آماده</span></button>' + (val ? '<button type="button" class="btn sm ghost danger" data-b="clr">' + ic('trash') + '<span>حذف تصویر</span></button>' : '');
      prev.querySelector('[data-b=up]').onclick = function () { fi.click(); };
      prev.querySelector('[data-b=pre]').onclick = function () { pre.hidden = !pre.hidden; if (!pre.hidden && !pre.children.length) fillPresets(); };
      var c = prev.querySelector('[data-b=clr]'); if (c) c.onclick = function () { val = ''; url.value = ''; st.textContent = ''; draw(); };
      url.value = /^https?:/i.test(val) ? val : '';
    }
    function fillPresets() {
      for (var i = 0; i < PRESET_COUNT; i++) (function (i) {
        var b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<img alt="" src="' + presetSvg(i) + '">'; b.setAttribute('aria-label', 'تصویر آماده ' + (i + 1));
        b.onclick = async function () { st.textContent = 'در حال آماده‌سازی…'; try { val = await rasterize(presetSvg(i), 640); st.textContent = ''; pre.hidden = true; draw(); } catch (e) { st.textContent = 'خطا در انتخاب تصویر.'; } };
        pre.appendChild(b);
      })(i);
    }
    fi.onchange = async function () {
      var f = fi.files[0]; if (!f) return; fi.value = '';
      if (!/^image\//.test(f.type)) { st.textContent = 'فقط فایل تصویری انتخاب کنید.'; return; }
      if (f.size > 25 * 1024 * 1024) { st.textContent = 'حجم عکس بیش از ۲۵ مگابایت است.'; return; }
      st.textContent = 'در حال بارگذاری…';
      /* مثل ویدیو: خود فایل در فضای فایل ذخیره می‌شود (بدون کاهش کیفیت)؛ اگر نشد، نسخه‌ی کوچک‌شده داخل دیتابیس */
      try {
        var ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg';
        var path = 'i/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
        var up = await sb.storage.from('media').upload(path, f, { onProgress: function (p) { st.textContent = 'در حال بارگذاری… ' + S.toFa(Math.round(p * 100)) + '٪'; } });
        if (up && up.error) throw up.error;
        val = window.SHN_PUBURL('files/media/' + path); st.textContent = 'عکس بارگذاری شد.'; draw();
      } catch (e) {
        st.textContent = 'بارگذاری مستقیم نشد؛ نسخه‌ی کوچک‌شده ذخیره می‌شود…';
        var fr = new FileReader();
        fr.onload = async function () { try { val = await rasterize(fr.result, 900); st.textContent = 'تصویر آماده است.'; draw(); } catch (e2) { st.textContent = 'حجم تصویر زیاد است.'; } };
        fr.readAsDataURL(f);
      }
    };
    url.oninput = function () { var v = url.value.trim(); if (!v) { if (/^https?:/i.test(val)) { val = ''; draw(); } return; } val = v; var u = S.safeUrl(v); st.textContent = u ? '' : 'نشانی باید با http یا https شروع شود.'; if (u) { var im = prev.querySelector('img'); if (im) im.src = u; else { var n = prev.querySelector('.none'); if (n) n.outerHTML = '<img alt="" src="' + S.esc(u) + '">'; } } };
    node.appendChild(fi); draw();
    return { node: node, get: function () { return val; }, valid: function () { return !val || !!S.safeUrl(val, true); } };
  }
  var TYPES = [
    ['page', 'صفحه‌ی جدید', 'یک صفحه‌ی داخلی که می‌شود داخلش هم محتوا گذاشت'],
    ['card', 'کارت', 'عنوان، توضیح و تصویر'],
    ['writing', 'نوشته', 'متن بلند'],
    ['link', 'دکمه‌ی لینک', 'دکمه‌ای که یک نشانی را باز می‌کند'],
    ['dropdown', 'منوی کشویی', 'فهرستی از گزینه‌ها که باز و بسته می‌شود'],
    ['audio', 'صوت', 'ضبط با میکروفون یا انتخاب فایل'],
    ['image', 'عکس', 'یک عکس از دستگاه یا لینک؛ با توضیح اختیاری'],
    ['video', 'ویدیو', 'بارگذاری فایل ویدیو یا لینک (آپارات، یوتیوب، فایل mp4)'],
    ['riddle', 'معما', 'صورت معما و جواب؛ جواب اول پنهان است و کاربر با دکمه می‌بیند'],
    ['note', 'یادداشت', 'کاربر چیزی می‌نویسد و ثبت می‌کند؛ شما همه‌ی یادداشت‌ها را می‌بینید'],
    ['question', 'سوال', 'یک سوال (نوشتاری یا گزینه‌ای) که کاربران جواب می‌دهند'],
    ['survey', 'نظرسنجی', 'فرمی با چند سوال: تک‌گزینه‌ای، چندگزینه‌ای، متنی، امتیاز']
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
      '<button class="btn" id="nextB" type="button" hidden></button><button class="btn primary" id="addB" type="button">' + ic('plus') + '<span>' + (cur ? 'افزودن محتوا' : 'صفحه‌ی جدید') + '</span></button></div></div>' +
      '<div id="blist"></div>';
    var box = $('blist');
    if (cur) {
      $('upB').onclick = function () { location.hash = cur.parent_id ? '#/pages/' + cur.parent_id : '#/pages'; };
      $('editCur').onclick = function () { editor(cur.kind, cur, cur.parent_id); };
    }
    $('addB').onclick = function () { if (!cur) editor('page', null, null); else typePicker(cur.id); };
    var numbered = list.filter(function (x) { return x.num !== null && x.num !== undefined; });
    if (cur && numbered.length) {
      var last = numbered[numbered.length - 1], nb = $('nextB'); nb.hidden = false;
      nb.innerHTML = ic('plus') + '<span>افزودن شماره‌ی ' + S.toFa(last.num + 1) + '</span>';
      nb.onclick = function () { editor(last.kind, null, cur.id, { num: last.num + 1 }); };
    }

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
        '<a href="#/pages/' + s.id + '" style="display:flex;flex-direction:column;gap:12px;flex:1">' + (S.safeUrl(s.image, true) ? '<img class="tile-img" alt="" src="' + S.esc(S.safeUrl(s.image, true)) + '">' : '<div class="tile-ic">' + ic(s.icon || 'folder') + '</div>') + '<h3>' + S.esc(s.title) + '</h3>' + (s.body ? '<p>' + S.esc(s.body) + '</p>' : '') +
        '<div class="meta"><span>' + S.toFa(E.kids(s.id).length) + ' مورد</span><span class="badge acc">' + ic('users') + S.toFa(n) + ' کاربر دسترسی دارند</span></div></a>';
      wireRow(t, s, i, list);
      box.appendChild(t);
    });
  }

  /* یک ردیف از محتوای داخل صفحه */
  function row(it, i, list) {
    var el = document.createElement('div'); el.className = 'item ed fade';
    var prev = it.kind === 'link' ? it.url : it.kind === 'dropdown' ? (it.options || []).join('، ') : it.kind === 'audio' ? (it.media ? 'فایل صوتی ذخیره شده' : 'بدون فایل') : it.kind === 'image' ? (it.image ? 'عکس ذخیره شده' : 'بدون عکس') : it.kind === 'video' ? (it.media || it.url || 'بدون ویدیو') : it.kind === 'riddle' ? 'جواب: ' + (it.body || '') : it.kind === 'survey' ? S.toFa((it.options || []).length) + ' سوال' : it.body;
    var st = E.stats && E.stats[it.id], pic = S.safeUrl(it.image, true);
    el.innerHTML = (pic ? '<img class="item-thumb" alt="" loading="lazy" src="' + S.esc(pic) + '">' : '<div class="item-ic">' + ic(it.kind === 'page' ? (it.icon || 'folder') : S.KIND_ICON[it.kind]) + '</div>') + '<div class="item-main"><div class="kind">' + S.esc(S.KIND[it.kind]) + '</div><h3>' + (it.num !== null && it.num !== undefined ? '<span class="num">' + S.toFa(it.num) + '</span>' : '') + S.esc(it.title) + '</h3>' +
      (prev ? '<div class="prev">' + S.esc(String(prev)) + '</div>' : '') + '</div>' +
      '<div class="tools">' + (it.kind !== 'page' ? '<button class="btn sm" data-a="rt" type="button" title="نمره‌ها">' + (st ? S.faceSvg(S.faceOfAvg(st.total / st.cnt), 18) + '<span>' + S.toFa((st.total / st.cnt).toFixed(1)) + ' (' + S.toFa(st.cnt) + ')</span>' : '<span class="muted">بدون نمره</span>') + '</button>' : '') + (it.kind === 'note' || it.kind === 'question' || it.kind === 'survey' ? '<button class="btn sm" data-a="res" type="button">' + ic('list') + '<span>پاسخ‌ها</span></button>' : '') + (it.kind === 'page' ? '<a class="btn sm" href="#/pages/' + it.id + '">' + ic('forward') + '<span>باز کردن</span></a>' : '') +
      (it.num !== null && it.num !== undefined ? '' : '<button class="btn sm icon ghost" data-a="up" aria-label="بالا" type="button">' + ic('up') + '</button><button class="btn sm icon ghost" data-a="down" aria-label="پایین" type="button">' + ic('down') + '</button>') +
      '<button class="btn sm icon" data-a="mv" aria-label="جابجایی" title="جابجایی به پوشه‌ی دیگر" type="button">' + ic('share') + '</button>' + '<button class="btn sm icon" data-a="edit" aria-label="ویرایش" type="button">' + ic('edit') + '</button><button class="btn sm icon danger" data-a="del" aria-label="حذف" type="button">' + ic('trash') + '</button></div>';
    wireRow(el, it, i, list);
    el.draggable = true;
    el.addEventListener('dragstart', function (e) { dragId = it.id; try { e.dataTransfer.setData('text/plain', it.id); e.dataTransfer.effectAllowed = 'move'; } catch (x) {} el.classList.add('dragging'); });
    el.addEventListener('dragend', function () { dragId = null; el.classList.remove('dragging'); });
    if (it.kind === 'page') {
      el.addEventListener('dragover', function (e) { if (dragId && dragId !== it.id) { e.preventDefault(); el.classList.add('drop'); } });
      el.addEventListener('dragleave', function () { el.classList.remove('drop'); });
      el.addEventListener('drop', function (e) { e.preventDefault(); el.classList.remove('drop'); if (dragId && dragId !== it.id) moveItem(dragId, it.id); });
    }
    return el;
  }
  function wireRow(el, it, i, list) {
    el.querySelectorAll('[data-a]').forEach(function (b) {
      b.onclick = async function (e) {
        e.preventDefault(); e.stopPropagation();
        var a = b.dataset.a;
        if (a === 'edit') return editor(it.kind, it, it.parent_id);
        if (a === 'mv') return moveModal(it);
        if (a === 'res') return resultsModal(it);
        if (a === 'rt') return ratingsModal(it);
        if (a === 'del') {
          var extra = it.kind === 'page' && E.kids(it.id).length ? ' تمام محتوای داخل آن هم پاک می‌شود.' : '';
          if (!(await S.confirmBox('«' + it.title + '» حذف شود؟' + extra, { danger: true, okText: 'حذف', title: 'حذف' }))) return;
          var r = await sb.from('pages').delete().eq('id', it.id);
          if (r.error) return S.toast(S.errMsg(r.error), 'error');
          S.toast('حذف شد.', 'success'); return E.render();
        }
        var j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= list.length || (list[j].num !== null && list[j].num !== undefined)) return;
        var o = list[j], r1 = await sb.from('pages').update({ sort: o.sort }).eq('id', it.id), r2 = await sb.from('pages').update({ sort: it.sort }).eq('id', o.id);
        if (r1.error || r2.error) return S.toast(S.errMsg(r1.error || r2.error), 'error');
        E.render();
      };
    });
  }

  /* ---------- جابجایی آیتم‌ها بین پوشه‌ها ---------- */
  var dragId = null;
  function isInside(id, ancestorId) { var n = E.byId(id), g = 0; while (n && g++ < 30) { if (n.id === ancestorId) return true; n = n.parent_id ? E.byId(n.parent_id) : null; } return false; }
  function descendantsByLevel(id) {
    var levels = [], cur = [id];
    for (var g = 0; g < 30; g++) { var nx = []; cur.forEach(function (x) { E.kids(x).forEach(function (k) { nx.push(k.id); }); }); if (!nx.length) break; levels.push(nx); cur = nx; }
    return levels;
  }
  async function moveItem(srcId, targetId) {
    var it = E.byId(srcId); if (!it) return;
    var tgt = targetId ? E.byId(targetId) : null;
    if (targetId && !tgt) return S.toast('مقصد پیدا نشد.', 'error');
    if (tgt && tgt.kind !== 'page') return S.toast('فقط داخل پوشه می‌شود جابجا کرد.', 'error');
    if (targetId && isInside(targetId, srcId)) return S.toast('یک پوشه را نمی‌شود داخل خودش یا زیرمجموعه‌اش برد.', 'error');
    if (!targetId && it.kind !== 'page') return S.toast('فقط پوشه‌ها می‌توانند در سطح اول (بخش) باشند.', 'error');
    if ((it.parent_id || null) === (targetId || null)) return S.toast('همین حالا در همین پوشه است.', 'info');
    var oldParent = it.parent_id || null, oldNum = it.num, hadNum = oldNum !== null && oldNum !== undefined;
    var sib = E.kids(targetId || null), maxNum = 0; sib.forEach(function (x) { if (x.num !== null && x.num !== undefined && x.num > maxNum) maxNum = x.num; });
    var r = await sb.from('pages').update({ parent_id: targetId || null, num: null, sort: Date.now() }).eq('id', it.id);
    if (r.error) return S.toast(S.errMsg(r.error), 'error');
    /* «بخش» زیرمجموعه‌ها هم عوض می‌شود (هر سطح در یک درخواست؛ تریگر از روی پدر درستش می‌کند) */
    var levels = descendantsByLevel(it.id);
    for (var i = 0; i < levels.length; i++) {
      var rr = await sb.from('pages').update({ root_id: it.id }).in('id', levels[i]);
      if (rr.error) { S.toast(S.errMsg(rr.error), 'error'); break; }
    }
    /* شماره‌ی آیتم: در مقصد آخرین شماره می‌شود و جای خالی مبدأ بسته می‌شود */
    if (hadNum) {
      await sb.from('pages').update({ num: maxNum + 1, sort: (maxNum + 1) * 1000 }).eq('id', it.id);
      if (oldParent) {
        var rest = E.kids(oldParent).filter(function (x) { return x.id !== it.id && x.num !== null && x.num !== undefined && x.num > oldNum; }).sort(function (a, b) { return a.num - b.num; });
        for (var k = 0; k < rest.length; k++) await sb.from('pages').update({ num: rest[k].num - 1, sort: (rest[k].num - 1) * 1000 }).eq('id', rest[k].id);
      }
    }
    S.toast('«' + (it.title || S.KIND[it.kind]) + '» جابجا شد.', 'success');
    E.render();
  }
  function moveModal(it) {
    var w = document.createElement('div'); w.className = 'mv-box';
    var cur = it.parent_id || null, chosen = undefined, modal;
    function order(parent, out, d) { E.kids(parent).forEach(function (k) { if (k.kind === 'page' && k.id !== it.id) { out.push([k, d]); order(k.id, out, d + 1); } }); return out; }
    var list = order(null, [], 0);
    w.innerHTML = '<p class="mv-hint">«' + S.esc(it.title || S.KIND[it.kind]) + '» را به کدام پوشه ببرم؟ دسترسی کاربران بر اساس «بخش» است؛ بعد از جابجایی، دسترسی بخشِ مقصد اعمال می‌شود.</p>' +
      '<input class="input" id="mvQ" placeholder="جستجوی پوشه…" autocomplete="off"><div class="mv-list" id="mvL"></div>';
    var L = w.querySelector('#mvL');
    var okB = document.createElement('button'); okB.type = 'button'; okB.className = 'btn primary'; okB.disabled = true; okB.innerHTML = ic('check') + '<span>جابجا کن</span>';
    var noB = document.createElement('button'); noB.type = 'button'; noB.className = 'btn ghost'; noB.textContent = 'انصراف';
    function draw() {
      var q = w.querySelector('#mvQ').value.trim(), h = '';
      if (it.kind === 'page' && !q) h += '<button type="button" class="mv-row' + (chosen === null ? ' on' : '') + '" data-id=""><span class="mv-ic">' + ic('home') + '</span><b>سطح اول (به‌عنوان بخش مستقل)</b>' + (cur === null ? '<em>همین‌جا</em>' : '') + '</button>';
      list.forEach(function (x) {
        var p = x[0]; if (q && (p.title || '').indexOf(q) < 0) return;
        h += '<button type="button" class="mv-row' + (chosen === p.id ? ' on' : '') + '" data-id="' + p.id + '" style="padding-inline-start:' + (12 + (q ? 0 : x[1] * 18)) + 'px"><span class="mv-ic">' + ic(p.icon || 'folder') + '</span><b>' + S.esc(p.title || 'بدون عنوان') + '</b>' + (cur === p.id ? '<em>همین‌جا</em>' : '') + '</button>';
      });
      L.innerHTML = h || '<div class="empty">پوشه‌ای پیدا نشد.</div>';
      L.querySelectorAll('.mv-row').forEach(function (b) { b.onclick = function () { chosen = b.dataset.id || null; okB.disabled = false; draw(); }; });
    }
    w.querySelector('#mvQ').oninput = draw;
    modal = S.modal({ title: 'جابجایی', body: w });
    if (modal.foot) { modal.foot.appendChild(noB); modal.foot.appendChild(okB); }
    noB.onclick = function () { modal.close(); };
    okB.onclick = function () { if (chosen === undefined) return; modal.close(); moveItem(it.id, chosen); };
    draw();
  }


  /* نمره‌های کاربران به یک محتوا */
  async function ratingsModal(it) {
    var w = document.createElement('div'); w.className = 'rs-box'; w.innerHTML = '<div class="skel" style="height:60px"></div>';
    S.modal({ title: 'نمره‌ها: ' + (it.title || S.KIND[it.kind] + (it.num ? ' ' + S.toFa(it.num) : '')), body: w, wide: true, footer: false });
    var r = await sb.from('page_ratings').select('*').eq('page_id', it.id).order('updated_at', { ascending: false });
    if (r.error) { w.innerHTML = '<div class="empty">' + S.esc(S.errMsg(r.error)) + '</div>'; return; }
    var rows = r.data || [];
    if (!rows.length) { w.innerHTML = '<div class="empty">' + ic('info') + 'هنوز کسی نمره نداده است.</div>'; return; }
    var pr = await sb.from('profiles').select('id,first_name,last_name,email').in('id', rows.map(function (x) { return x.user_id; })), names = {};
    (pr.data || []).forEach(function (p) { names[p.id] = S.fullName(p); });
    var tot = 0, c = { 1: 0, 2: 0, 3: 0 }; rows.forEach(function (x) { tot += x.score; c[x.score]++; });
    var avg = tot / rows.length, h = '<div class="rt-sum">' + S.faceSvg(S.faceOfAvg(avg), 34) + '<div><b>میانگین: ' + S.toFa(avg.toFixed(2)) + ' از ۳</b><small>' + S.toFa(rows.length) + ' نمره</small></div></div><div class="rt-cnt">';
    [1, 2, 3].forEach(function (k) { h += '<span>' + S.faceSvg(k, 20) + S.toFa(c[k]) + '</span>'; });
    h += '</div><div class="rt-list">';
    rows.forEach(function (x) { h += '<div class="rt-row">' + S.faceSvg(x.score, 20) + '<span>' + S.esc(names[x.user_id] || 'کاربر') + '</span><small>' + S.fmtDate(x.updated_at) + '</small></div>'; });
    w.innerHTML = h + '</div>';
  }

  /* پاسخ‌های کاربران به یادداشت / سوال / نظرسنجی */
  async function resultsModal(it) {
    var w = document.createElement('div'); w.className = 'rs-box'; w.innerHTML = '<div class="skel" style="height:60px"></div>';
    S.modal({ title: 'پاسخ‌ها: ' + (it.title || S.KIND[it.kind]), body: w, wide: true, footer: false });
    var isNote = it.kind === 'note';
    var r = await (isNote ? sb.from('user_notes').select('*').eq('page_id', it.id).order('created_at', { ascending: false }) : sb.from('page_answers').select('*').eq('page_id', it.id).order('updated_at', { ascending: false }));
    if (r.error) { w.innerHTML = '<div class="empty">' + S.esc(S.errMsg(r.error)) + '</div>'; return; }
    var rows = r.data || [];
    if (!rows.length) { w.innerHTML = '<div class="empty">' + ic('info') + 'هنوز کسی پاسخی نداده است.</div>'; return; }
    var pr = await sb.from('profiles').select('id,first_name,last_name,email').in('id', rows.map(function (x) { return x.user_id; })), names = {};
    (pr.data || []).forEach(function (p) { names[p.id] = S.fullName(p); });
    var h = '<div class="muted">' + S.toFa(rows.length) + (isNote ? ' یادداشت' : ' پاسخ') + '</div>';
    var qs = it.kind === 'survey' ? (it.options || []) : [{ q: it.title, t: (it.options || []).length ? 'one' : 'text', o: it.options || [] }];
    if (!isNote) {
      qs.forEach(function (q, i) {
        h += '<div class="rs-item"><b>' + S.toFa(i + 1) + '. ' + S.esc(q.q) + '</b>';
        if (q.t === 'text') rows.forEach(function (x) { var v = (x.answer || [])[i]; if (v) h += '<small>' + S.esc(names[x.user_id] || 'کاربر') + ': <span style="color:var(--text)">' + S.esc(v) + '</span></small>'; });
        else {
          var opts = q.t === 'rate' ? ['۱', '۲', '۳', '۴', '۵'] : (q.o || []), cnt = opts.map(function () { return 0; }), tot = 0;
          rows.forEach(function (x) { var v = (x.answer || [])[i]; if (v === null || v === undefined) return; tot++; (Array.isArray(v) ? v : [v]).forEach(function (j) { var k = q.t === 'rate' ? j - 1 : j; if (cnt[k] !== undefined) cnt[k]++; }); });
          opts.forEach(function (o, k) { var pc = tot ? Math.round(cnt[k] * 100 / tot) : 0; h += '<small>' + S.esc(o) + ' — ' + S.toFa(cnt[k]) + ' (' + S.toFa(pc) + '٪)</small><div class="rs-bar"><i style="width:' + pc + '%"></i></div>'; });
        }
        h += '</div>';
      });
      h += '<div class="muted" style="margin-top:6px">پاسخ هر نفر:</div>';
      rows.forEach(function (x) {
        var parts = qs.map(function (q, i) { var v = (x.answer || [])[i]; if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return ''; var t = q.t === 'text' ? v : q.t === 'rate' ? S.toFa(v) : (Array.isArray(v) ? v : [v]).map(function (j) { return (q.o || [])[j]; }).join('، '); return S.toFa(i + 1) + ') ' + t; }).filter(Boolean);
        h += '<div class="rs-item"><b>' + S.esc(names[x.user_id] || 'کاربر') + '</b><small>' + S.esc(parts.join(' | ')) + '</small></div>'; });
    } else {
      rows.forEach(function (x) { h += '<div class="rs-item"><b>' + S.esc(names[x.user_id] || 'کاربر') + '</b><div>' + S.esc(x.body).replace(/\n/g, '<br>') + '</div><small>' + S.fmtDate(x.created_at) + '</small></div>'; });
    }
    w.innerHTML = h;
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
  function editor(kind, item, parentId, opts) {
    opts = opts || {};
    var imgPick = null;
    var isNew = !item, isRoot = !parentId && (isNew || !item.parent_id);
    var w = document.createElement('div'), media = item ? item.media : '', f = '';
    var tname = isRoot ? 'صفحه' : S.KIND[kind];
    f += '<div class="field"><label>' + (kind === 'writing' ? 'عنوان نوشته' : kind === 'riddle' ? 'صورت معما' : kind === 'question' ? 'متن سوال' : 'عنوان') + '</label><input id="eT" maxlength="' + (kind === 'riddle' || kind === 'question' ? 400 : 120) + '" autocomplete="off"></div>';
    if (kind === 'riddle') f += '<div class="field"><label>جواب</label><textarea id="eB" style="min-height:90px"></textarea><div class="hint">جواب اول پنهان است و کاربر با زدن «نمایش جواب» آن را می‌بیند.</div></div>';
    else if (kind === 'writing') f += '<div class="field"><label>متن</label><textarea id="eB" style="min-height:200px"></textarea></div>';
    else f += '<div class="field"><label>توضیح <span class="muted">(اختیاری)</span></label><textarea id="eB" style="min-height:76px"></textarea></div>';
    if (!isRoot) f += '<div class="field"><label>شماره <span class="muted">(اختیاری)</span></label><input id="eN" inputmode="numeric" autocomplete="off" placeholder="مثلاً ۲۴" style="max-width:160px"><div class="hint">با شماره می‌توانید مثلاً «جک ۲۴» را بسازید؛ آیتم‌های شماره‌دار به ترتیب شماره چیده می‌شوند و عنوانشان می‌تواند خالی باشد.</div></div>';
    if (kind === 'page') f += '<div class="field"><label>آیکون</label><div class="icon-pick" id="eI"></div></div><div id="eImgBox"></div>';
    if (kind === 'card' || kind === 'image') f += '<div id="eImgBox"></div>';
    if (kind === 'link') f += '<div class="field"><label>نشانی لینک</label><input id="eU" type="url" placeholder="https://..."></div>';
    if (kind === 'dropdown') f += '<div class="field"><label>گزینه‌ها (هر گزینه در یک خط)</label><textarea id="eO" style="min-height:130px"></textarea></div>';
    if (kind === 'question') f += '<div class="field"><label>گزینه‌ها <span class="muted">(اختیاری، هر گزینه در یک خط)</span></label><textarea id="eO" style="min-height:100px"></textarea><div class="hint">اگر گزینه‌ای ننویسید، کاربر پاسخ را تایپ می‌کند.</div></div>';
    if (kind === 'video') f += '<div class="field"><label>نشانی ویدیو <span class="muted">(آپارات، یوتیوب یا فایل mp4)</span></label><input id="eU" class="ltr" type="url" placeholder="https://www.aparat.com/v/..."></div>' +
      '<div class="field"><label>یا فایل ویدیو از دستگاه</label><div class="rec"><label class="btn" style="margin:0;cursor:pointer">' + ic('plus') + '<span>انتخاب فایل ویدیو</span><input type="file" id="vFile" accept="video/*" hidden></label><button type="button" class="btn ghost sm" id="vClear" hidden>برداشتن فایل</button><span id="vSt" class="muted" style="font-size:12px"></span></div><div class="hint">حداکثر ۵۰ مگابایت. ویدیوی بزرگ‌تر را در آپارات بارگذاری و لینکش را بگذارید.</div></div>';
    if (kind === 'survey') f += '<div class="field"><label>سوال‌های نظرسنجی</label><div id="qList"></div><button type="button" class="btn sm" id="qAdd">' + ic('plus') + '<span>افزودن سوال</span></button></div>';
    if (kind === 'audio') f += '<div class="field"><label>فایل صوتی</label><div class="rec"><button type="button" class="btn" id="rStart">' + ic('rec') + '<span>شروع ضبط</span></button><button type="button" class="btn" id="rStop" disabled>' + ic('stop') + '<span>پایان</span></button>' +
      '<label class="btn" style="margin:0;cursor:pointer">' + ic('plus') + '<span>انتخاب فایل</span><input type="file" id="rFile" accept="audio/*" hidden></label><span id="rSt" class="muted" style="font-size:12px"></span></div><audio id="rPrev" controls hidden style="width:100%"></audio>' +
      '<div class="hint">حداکثر حدود ۲٫۵ مگابایت (چند دقیقه صدا).</div></div>';
    f += '<div class="msg" id="eMsg" aria-live="polite"></div>';
    w.innerHTML = f;
    var $$ = function (s) { return w.querySelector(s); };
    var icon = item ? item.icon : 'folder';
    if (opts.num !== undefined && $$('#eN')) $$('#eN').value = S.toFa(opts.num);
    if (item && $$('#eN') && item.num !== null && item.num !== undefined) $$('#eN').value = S.toFa(item.num);
    if ($$('#eImgBox')) { imgPick = imagePicker(item ? item.image : '', kind === 'page' ? 'تصویر صفحه (جای آیکون نمایش داده می‌شود)' : kind === 'image' ? 'عکس' : 'تصویر'); $$('#eImgBox').appendChild(imgPick.node); }
    if (item) {
      $$('#eT').value = item.title; $$('#eB').value = item.body || '';
      if ($$('#eU')) $$('#eU').value = item.url || '';
      if ($$('#eO') && kind !== 'survey') $$('#eO').value = (item.options || []).join('\n');
    }
    if (kind === 'page') {
      var pick = $$('#eI');
      var draw = function () { pick.innerHTML = ''; PICK.forEach(function (n) { var b = document.createElement('button'); b.type = 'button'; b.className = n === icon ? 'on' : ''; b.innerHTML = ic(n); b.setAttribute('aria-label', n); b.onclick = function () { icon = n; draw(); }; pick.appendChild(b); }); };
      draw();
    }
    var survey = (item && Array.isArray(item.options) && kind === 'survey') ? item.options.map(function (q) { return { q: q.q, t: q.t, o: (q.o || []).slice() }; }) : [{ q: '', t: 'one', o: ['', ''] }];
    if (kind === 'survey') wireSurvey();
    function wireSurvey() {
      var box = $$('#qList');
      function draw() {
        box.innerHTML = '';
        survey.forEach(function (q, i) {
          var d = document.createElement('div'); d.className = 'qb';
          d.innerHTML = '<div class="qb-top"><b>' + S.toFa(i + 1) + '</b><input maxlength="300" placeholder="متن سوال" value="' + S.esc(q.q) + '"><select aria-label="نوع">' +
            Object.keys(S.QTYPES).map(function (k) { return '<option value="' + k + '"' + (k === q.t ? ' selected' : '') + '>' + S.QTYPES[k] + '</option>'; }).join('') + '</select>' +
            '<button type="button" class="btn sm icon danger" aria-label="حذف سوال">' + ic('trash') + '</button></div>' +
            (q.t === 'one' || q.t === 'many' ? '<textarea style="min-height:84px" placeholder="گزینه‌ها (هر گزینه در یک خط)">' + S.esc((q.o || []).join('\n')) + '</textarea>' : '');
          d.querySelector('input').oninput = function () { q.q = this.value; };
          d.querySelector('select').onchange = function () { q.t = this.value; if ((q.t === 'one' || q.t === 'many') && !(q.o || []).length) q.o = ['', '']; draw(); };
          var ta = d.querySelector('textarea'); if (ta) ta.oninput = function () { q.o = this.value.split('\n'); };
          d.querySelector('button').onclick = function () { survey.splice(i, 1); if (!survey.length) survey.push({ q: '', t: 'one', o: ['', ''] }); draw(); };
          box.appendChild(d);
        });
      }
      $$('#qAdd').onclick = function () { survey.push({ q: '', t: 'one', o: ['', ''] }); draw(); };
      draw();
    }
    if (kind === 'video') wireVideo();
    function wireVideo() {
      var st = $$('#vSt'), clr = $$('#vClear');
      if (item && item.media) { st.textContent = 'فایل ویدیو ذخیره شده است.'; clr.hidden = false; }
      clr.onclick = function () { media = ''; clr.hidden = true; st.textContent = 'فایل برداشته شد.'; };
      $$('#vFile').onchange = async function () {
        var f = this.files[0]; if (!f) return; this.value = '';
        if (!/^video\//.test(f.type)) { st.textContent = 'فقط فایل ویدیویی انتخاب کنید.'; return; }
        if (f.size > 50 * 1024 * 1024) { st.textContent = 'حجم ویدیو بیش از ۵۰ مگابایت است؛ در آپارات بارگذاری کنید و لینکش را بگذارید.'; return; }
        var ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'mp4';
        var path = 'v/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
        st.textContent = 'در حال بارگذاری…';
        try {
          var up = await sb.storage.from('media').upload(path, f, { onProgress: function (p) { st.textContent = 'در حال بارگذاری… ' + S.toFa(Math.round(p * 100)) + '٪'; } });
          if (up && up.error) throw up.error;
          media = window.SHN_PUBURL('files/media/' + path); st.textContent = 'ویدیو بارگذاری شد.'; clr.hidden = false;
        } catch (e) { st.textContent = /bucket/i.test(String(e && e.message)) ? 'فضای فایل آماده نیست؛ به مدیر سایت خبر دهید.' : S.errMsg(e); }
      };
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
      actions: [{ label: 'ذخیره', cls: 'primary', icon: 'check', onClick: function (x) { return save(x, false); } }].concat(isNew && !isRoot ? [{ label: 'ذخیره و بعدی', icon: 'plus', onClick: function (x) { save(x, true); } }] : [], [{ label: 'انصراف', onClick: function (x) { x.close(); } }])
    });
    function err(t) { var e = $$('#eMsg'); e.className = 'msg error'; e.textContent = t; }
    async function save(x, again) {
      var title = $$('#eT').value.trim(), num = null;
      if ($$('#eN')) {
        var nv = S.faDigits($$('#eN').value.trim());
        if (nv) { if (!/^\d{1,9}$/.test(nv)) return err('شماره باید یک عدد صحیح باشد.'); num = parseInt(nv, 10); }
        if (num !== null && E.kids(parentId).some(function (k) { return k.num === num && (!item || k.id !== item.id); })) return err('شماره‌ی ' + S.toFa(num) + ' در این صفحه قبلاً استفاده شده است.');
      }
      if (!title && num === null) return err('عنوان یا شماره را وارد کنید.');
      if ((kind === 'riddle' || kind === 'question') && !title) return err(kind === 'riddle' ? 'صورت معما را بنویسید.' : 'متن سوال را بنویسید.');
      if (kind === 'riddle' && !$$('#eB').value.trim()) return err('جواب معما را بنویسید.');
      var row = { title: title, body: $$('#eB').value.trim() };
      if ($$('#eN')) row.num = num;
      if (kind === 'page') row.icon = icon;
      if (imgPick) { if (!imgPick.valid()) return err('نشانی تصویر باید با http یا https شروع شود.'); row.image = imgPick.get(); if (kind === 'image' && !row.image) return err('یک عکس انتخاب کنید.'); }
      if (kind === 'link') { var u = $$('#eU').value.trim(); if (!S.safeUrl(u)) return err('نشانی لینک معتبر نیست (با https:// شروع شود).'); row.url = u; }
      if (kind === 'question') row.options = $$('#eO').value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
      if (kind === 'video') {
        var vu = $$('#eU').value.trim();
        if (vu && !S.safeUrl(vu)) return err('نشانی ویدیو معتبر نیست (با https:// شروع شود).');
        if (!vu && !media) return err('نشانی ویدیو را بنویسید یا فایل ویدیو انتخاب کنید.');
        row.url = vu; row.media = media || '';
      }
      if (kind === 'survey') {
        var qs = survey.map(function (q) { return { q: (q.q || '').trim(), t: q.t, o: (q.o || []).map(function (x) { return x.trim(); }).filter(Boolean) }; }).filter(function (q) { return q.q; });
        if (!qs.length) return err('حداقل یک سوال بنویسید.');
        if (qs.some(function (q) { return (q.t === 'one' || q.t === 'many') && q.o.length < 2; })) return err('سوال‌های گزینه‌ای حداقل دو گزینه لازم دارند.');
        row.options = qs;
      }
      if (kind === 'dropdown') { row.options = $$('#eO').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); if (!row.options.length) return err('حداقل یک گزینه بنویسید.'); }
      if (kind === 'audio') { if (!media) return err('یک فایل صوتی ضبط یا انتخاب کنید.'); row.media = media; }
      x.setBusy(true);
      var r;
      if (isNew) { row.kind = kind; row.parent_id = parentId || null; row.sort = Date.now(); r = await sb.from('pages').insert(row); }
      else r = await sb.from('pages').update(row).eq('id', item.id);
      if (r.error) { x.setBusy(false); return err(S.errMsg(r.error)); }
      S.toast('ذخیره شد.', 'success'); x.close();
      if (again) { await E.loadPages(); E.render(); return editor(kind, null, parentId, { num: num !== null ? num + 1 : undefined }); }
      E.render();
    }
  }
})();
