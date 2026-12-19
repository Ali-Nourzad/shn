/* قالب‌های تعاملی محتوا: ویدیو، معما، یادداشت، سوال، نظرسنجی (نمایش برای کاربر) */
(function () {
  'use strict';
  var S = window.SHN, esc = S.esc, sb = S.sb;
  var T = window.SHN_TPL = {};
  var QTYPES = { one: 'تک‌گزینه‌ای', many: 'چندگزینه‌ای', text: 'متنی', rate: 'امتیاز ۱ تا ۵' };
  S.QTYPES = QTYPES;

  function br(t) { return esc(t).replace(/\n/g, '<br>'); }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function numB(it) { return it.num !== null && it.num !== undefined ? '<span class="num">' + S.toFa(it.num) + '</span>' : ''; }
  var uidP = null;
  function myId() { return uidP || (uidP = S.getSession().then(function (s) { return s && s.user ? s.user.id : null; })); }
  function readonly() { return !!window.SHN_PREVIEW; }
  function say(box, text, type) { box.className = 'tpl-msg ' + (type || ''); box.textContent = text || ''; }

  /* ---------- ویدیو ---------- */
  function videoSrc(it) {
    var u = S.safeUrl(it.media, true) || S.safeUrl(it.url);
    if (!u) return null;
    var m = u.match(/(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([\w-]{11})/i);
    if (m) return { frame: 'https://www.youtube-nocookie.com/embed/' + m[1] };
    m = u.match(/aparat\.com\/v\/([\w]+)/i);
    if (m) return { frame: 'https://www.aparat.com/video/video/embed/videohash/' + m[1] + '/vt/frame' };
    return { file: u };
  }
  T.video = function (it, box) {
    var s = videoSrc(it), b = br(it.body || '');
    var h = '<div class="item-main"><h3>' + numB(it) + esc(it.title) + '</h3>' + (b ? '<p>' + b + '</p>' : '');
    if (!s) h += '<span class="badge muted">ویدیویی ثبت نشده است</span>';
    else if (s.frame) h += '<div class="vid"><iframe loading="lazy" allowfullscreen src="' + esc(s.frame) + '" title="' + esc(it.title || 'ویدیو') + '"></iframe></div>';
    else h += '<div class="vid"><video controls preload="metadata" playsinline src="' + esc(s.file) + '"></video></div>';
    box.innerHTML = h + '</div>';
  };

  T.image = function (it, box) {
    var u = S.safeUrl(it.image, true), b = br(it.body || '');
    var h = '<div class="item-main">' + ((it.title || it.num !== null && it.num !== undefined) ? '<h3>' + numB(it) + esc(it.title) + '</h3>' : '') + (b ? '<p>' + b + '</p>' : '');
    h += u ? '<a class="pic" href="' + esc(u) + '" target="_blank" rel="noopener"><img loading="lazy" alt="' + esc(it.title || 'عکس') + '" src="' + esc(u) + '"></a>' : '<span class="badge muted">عکسی ثبت نشده است</span>';
    box.innerHTML = h + '</div>';
  };

  /* ---------- معما: صورت‌مسئله و جواب پنهان ---------- */
  T.riddle = function (it, box) {
    box.innerHTML = '<div class="item-main"><h3 class="rid-q">' + numB(it) + esc(it.title) + '</h3>' +
      '<button type="button" class="btn sm rid-btn">' + ic('eye') + '<span>نمایش جواب</span></button>' +
      '<div class="rid-a" hidden><b>جواب:</b> ' + br(it.body || '') + '</div></div>';
    var btn = box.querySelector('.rid-btn'), a = box.querySelector('.rid-a');
    btn.onclick = function () {
      var open = a.hidden; a.hidden = !open;
      btn.innerHTML = ic(open ? 'eye-off' : 'eye') + '<span>' + (open ? 'پنهان کردن جواب' : 'نمایش جواب') + '</span>';
    };
  };

  /* ---------- یادداشت: کاربر می‌نویسد و ثبت می‌کند ---------- */
  T.note = function (it, box) {
    box.innerHTML = '<div class="item-main"><h3>' + numB(it) + esc(it.title) + '</h3>' + (it.body ? '<p>' + br(it.body) + '</p>' : '') +
      '<textarea class="tpl-ta" maxlength="5000" placeholder="اینجا بنویسید…"></textarea>' +
      '<div class="tpl-row"><button type="button" class="btn primary sm tpl-save">' + ic('check') + '<span>ثبت یادداشت</span></button><button type="button" class="btn ghost sm tpl-cancel" hidden>انصراف از ویرایش</button><span class="tpl-msg"></span></div>' +
      '<div class="notes"></div></div>';
    var ta = box.querySelector('.tpl-ta'), save = box.querySelector('.tpl-save'), cancel = box.querySelector('.tpl-cancel'), msg = box.querySelector('.tpl-msg'), list = box.querySelector('.notes'), editing = null;
    if (readonly()) { ta.disabled = true; save.disabled = true; say(msg, 'در نمای کارمند فقط پیش‌نمایش است.'); }
    function fmt(v) { try { return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(v)); } catch (e) { return ''; } }
    async function load() {
      var uid = await myId(); if (!uid || readonly()) return;
      var r = await sb.from('user_notes').select('*').eq('page_id', it.id).eq('user_id', uid).order('created_at', { ascending: false });
      list.innerHTML = '';
      (r.data || []).forEach(function (n) {
        var d = el('<div class="note"><div class="note-t">' + br(n.body) + '</div><div class="note-m"><small>' + fmt(n.created_at) + '</small><span><button type="button" class="btn sm icon ghost" data-a="e" aria-label="ویرایش">' + ic('edit') + '</button><button type="button" class="btn sm icon danger" data-a="d" aria-label="حذف">' + ic('trash') + '</button></span></div></div>');
        d.querySelector('[data-a=e]').onclick = function () { editing = n.id; ta.value = n.body; cancel.hidden = false; ta.focus(); };
        d.querySelector('[data-a=d]').onclick = async function () {
          if (!(await S.confirmBox('این یادداشت حذف شود؟', { danger: true, okText: 'حذف', title: 'حذف یادداشت' }))) return;
          var x = await sb.rpc('delete_note', { p_id: n.id }); if (x.error) return say(msg, S.errMsg(x.error), 'error');
          if (editing === n.id) { editing = null; ta.value = ''; cancel.hidden = true; } load();
        };
        list.appendChild(d);
      });
    }
    cancel.onclick = function () { editing = null; ta.value = ''; cancel.hidden = true; };
    save.onclick = async function () {
      var v = ta.value.trim(); if (!v) return say(msg, 'چیزی بنویسید.', 'error');
      save.disabled = true;
      var r = await sb.rpc('save_note', { p_page: it.id, p_id: editing, p_body: v });
      save.disabled = false;
      if (r.error) return say(msg, S.errMsg(r.error), 'error');
      editing = null; ta.value = ''; cancel.hidden = true; say(msg, 'ثبت شد.', 'success'); setTimeout(function () { say(msg, ''); }, 1800); load();
    };
    load();
  };

  /* ---------- سوال و نظرسنجی ---------- */
  function qHtml(q, i) {
    var h = '<fieldset class="qq" data-i="' + i + '"><legend>' + S.toFa(i + 1) + '. ' + esc(q.q) + '</legend>';
    if (q.t === 'text') h += '<textarea class="tpl-ta" maxlength="2000" placeholder="پاسخ شما…"></textarea>';
    else if (q.t === 'rate') { h += '<div class="rate">'; for (var k = 1; k <= 5; k++) h += '<label><input type="radio" name="r' + i + '" value="' + k + '"><span>' + S.toFa(k) + '</span></label>'; h += '</div>'; }
    else (q.o || []).forEach(function (o, j) { h += '<label class="opt"><input type="' + (q.t === 'many' ? 'checkbox' : 'radio') + '" name="q' + i + '" value="' + j + '"><span>' + esc(o) + '</span></label>'; });
    return h + '</fieldset>';
  }
  function readQ(q, i, box) {
    var f = box.querySelector('[data-i="' + i + '"]');
    if (q.t === 'text') return f.querySelector('textarea').value.trim();
    if (q.t === 'rate') { var c = f.querySelector('input:checked'); return c ? parseInt(c.value, 10) : null; }
    var arr = [].map.call(f.querySelectorAll('input:checked'), function (x) { return parseInt(x.value, 10); });
    return q.t === 'many' ? arr : (arr.length ? arr[0] : null);
  }
  function fillQ(q, i, box, v) {
    var f = box.querySelector('[data-i="' + i + '"]'); if (!f || v === null || v === undefined) return;
    if (q.t === 'text') f.querySelector('textarea').value = v;
    else if (q.t === 'rate') { var r = f.querySelector('input[value="' + v + '"]'); if (r) r.checked = true; }
    else (Array.isArray(v) ? v : [v]).forEach(function (j) { var x = f.querySelector('input[value="' + j + '"]'); if (x) x.checked = true; });
  }
  function empty(v) { return v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length); }
  function formTpl(it, box, qs, askAll) {
    box.innerHTML = '<div class="item-main"><h3>' + numB(it) + esc(it.title) + '</h3>' + (it.body ? '<p>' + br(it.body) + '</p>' : '') +
      '<div class="qs">' + qs.map(qHtml).join('') + '</div>' +
      '<div class="tpl-row"><button type="button" class="btn primary sm tpl-save">' + ic('send') + '<span>ثبت پاسخ</span></button><button type="button" class="btn ghost sm tpl-del" hidden>پاک‌کردن پاسخ من</button><span class="tpl-msg"></span></div></div>';
    var save = box.querySelector('.tpl-save'), del = box.querySelector('.tpl-del'), msg = box.querySelector('.tpl-msg');
    if (readonly()) { save.disabled = true; say(msg, 'در نمای کارمند فقط پیش‌نمایش است.'); box.querySelectorAll('input,textarea').forEach(function (x) { x.disabled = true; }); return; }
    (async function () {
      var uid = await myId(); if (!uid) return;
      var r = await sb.from('page_answers').select('answer').eq('page_id', it.id).eq('user_id', uid).maybeSingle();
      if (r.data && Array.isArray(r.data.answer)) { r.data.answer.forEach(function (v, i) { if (qs[i]) fillQ(qs[i], i, box, v); }); del.hidden = false; say(msg, 'پاسخ شما ثبت شده است؛ می‌توانید تغییرش دهید.'); }
    })();
    save.onclick = async function () {
      var ans = qs.map(function (q, i) { return readQ(q, i, box); });
      if (askAll ? ans.some(empty) : ans.every(empty)) return say(msg, askAll ? 'به همه‌ی سوال‌ها جواب بدهید.' : 'پاسخی انتخاب یا نوشته نشده است.', 'error');
      save.disabled = true;
      var r = await sb.rpc('save_answer', { p_page: it.id, p_answer: ans });
      save.disabled = false;
      if (r.error) return say(msg, S.errMsg(r.error), 'error');
      del.hidden = false; say(msg, 'پاسخ شما ثبت شد. سپاسگزاریم.', 'success');
    };
    del.onclick = async function () {
      var r = await sb.rpc('delete_answer', { p_page: it.id }); if (r.error) return say(msg, S.errMsg(r.error), 'error');
      box.querySelectorAll('input').forEach(function (x) { x.checked = false; }); box.querySelectorAll('textarea').forEach(function (x) { x.value = ''; });
      del.hidden = true; say(msg, 'پاسخ شما پاک شد.');
    };
  }
  /* «سوال»: خود عنوان سوال است؛ گزینه‌ها اختیاری (بدون گزینه = پاسخ نوشتاری) */
  T.question = function (it, box) {
    var o = Array.isArray(it.options) ? it.options.filter(Boolean) : [];
    var q = { q: it.title, t: o.length ? 'one' : 'text', o: o };
    formTpl({ id: it.id, title: '', body: it.body, num: it.num }, box, [q], true);
    var lg = box.querySelector('legend'); if (lg) lg.innerHTML = (it.num !== null && it.num !== undefined ? numB(it) : '') + esc(it.title);
  };
  T.survey = function (it, box) {
    var qs = Array.isArray(it.options) ? it.options.filter(function (q) { return q && q.q; }) : [];
    if (!qs.length) { box.innerHTML = '<div class="item-main"><h3>' + esc(it.title) + '</h3><span class="badge muted">سوالی ثبت نشده است</span></div>'; return; }
    formTpl(it, box, qs, false);
  };
})();
