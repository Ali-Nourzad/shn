/* پیام‌رسان س.ح.ن
   • کاربر: فقط یک گفتگو با «پشتیبانی»؛ پیامش برای همه‌ی کارمندان دیده می‌شود.
   • کارمند: همه‌ی گفتگوهای پشتیبانی + گفتگوی خصوصی و گروه با سایر کارمندان.
   • متن، تصویر، ویدیو، فایل، پیام صوتی، پاسخ (ریپلای)، فوروارد، ویرایش، حذف، انتخاب چندتایی.
   • به‌روزرسانی با polling سبک (بدون نیاز به Realtime). */
(function () {
  'use strict';
  var S = SHN, sb = S.sb, esc = S.esc, fa = S.toFa;
  var st = null;                 // وضعیت گفتگوی بازشده
  var urls = {};                 // کش لینک‌های امضاشده‌ی Storage
  var curAudio = null;           // فقط یک صوت هم‌زمان پخش شود
  var BASE_TITLE = document.title, watchT = null, watchCb = null, lastTotal = 0;
  var MAX_FILE = 50 * 1024 * 1024, PAGE = 40;

  /* ---------- کمکی‌ها ---------- */
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
  }
  /* آواتار هر گفتگو: کاربر/کارمند → تصویر تصادفیِ تم خودش؛ گروه و پشتیبانیِ دید کاربر → آیکن */
  function chatAv(c, cls) {
    if (c.kind === 'group') return avatar(c.title, 'group', cls);
    if (c.kind === 'support' && !st.staff) return avatar(c.title, 'support', cls);
    return avatar(c.title, 'user', cls, c.peer_id || c.title, c.kind === 'support' ? 'user' : 'employee');
  }
  function hue(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function ini(name) {
    var w = String(name || '?').trim().split(/\s+/); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase();
  }
  function avatar(name, kind, cls, seed, role) {
    cls = cls || '';
    if (seed && role) return '<div class="c-av img ' + cls + '" style="' + S.avatarStyle(seed, role) + '" aria-hidden="true"></div>';
    if (kind === 'support') return '<div class="c-av sup ' + cls + '">' + ic('headset') + '</div>';
    if (kind === 'group') return '<div class="c-av grp ' + cls + '">' + ic('group') + '</div>';
    return '<div class="c-av ' + cls + '" style="--h:' + hue(name) + '">' + esc(ini(name)) + '</div>';
  }
  var tf = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' });
  function hm(t) { try { return tf.format(new Date(t)); } catch (e) { return ''; } }
  function dayStart(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function dayLabel(t) {
    var diff = Math.round((dayStart(Date.now()) - dayStart(t)) / 86400000);
    if (diff === 0) return 'امروز'; if (diff === 1) return 'دیروز';
    try { return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'long' }).format(new Date(t)); } catch (e) { return ''; }
  }
  function listTime(t) {
    if (!t) return '';
    var diff = Math.round((dayStart(Date.now()) - dayStart(t)) / 86400000);
    if (diff === 0) return hm(t); if (diff === 1) return 'دیروز';
    try { return new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' }).format(new Date(t)); } catch (e) { return ''; }
  }
  function sizeFa(n) {
    n = Number(n) || 0;
    if (n < 1024) return fa(n) + ' بایت';
    if (n < 1048576) return fa((n / 1024).toFixed(0)) + ' کیلوبایت';
    return fa((n / 1048576).toFixed(1).replace(/\.0$/, '')) + ' مگابایت';
  }
  function durFa(s) { s = Math.max(0, Math.round(s || 0)); return fa(Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2)); }
  function extOf(n) { var m = /\.([a-z0-9]{1,6})$/i.exec(n || ''); return m ? m[1].toLowerCase() : ''; }
  function kindOf(f) {
    var t = (f.type || '').toLowerCase();
    if (t.indexOf('image/') === 0 && !/svg/.test(t)) return 'image';
    if (t.indexOf('video/') === 0) return 'video';
    if (t.indexOf('audio/') === 0) return 'audio';
    return 'file';
  }
  function linkify(text) {
    return esc(text).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]،؛؟])/g, function (u) {
      return '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>';
    });
  }
  function urlFor(path) {
    var c = urls[path];
    if (c && Date.now() - c.t < 45 * 60000) return c.p;
    var p = sb.storage.from('chat').createSignedUrl(path, 3600).then(function (r) {
      if (r.error) throw r.error; return r.data.signedUrl;
    });
    urls[path] = { t: Date.now(), p: p };
    p.catch(function () { delete urls[path]; });
    return p;
  }
  function dlUrl(u, name) { return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'download=' + encodeURIComponent(name || 'file'); }
  function ctxText(m) {
    if (m.deleted) return 'پیام حذف شده';
    if (m.body) return m.body;
    return ({ image: 'تصویر', video: 'ویدیو', audio: 'پیام صوتی' })[m.kind] || ('فایل' + (m.file_name ? ': ' + m.file_name : ''));
  }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }

  /* ---------- نصب ---------- */
  function mount(root, opts) {
    unmount();
    document.body.classList.add('chat-mode');
    st = {
      root: root, opts: opts || {}, staff: !!(opts && opts.staff), me: opts.me, chats: [], cur: null, curChat: null,
      msgs: [], map: {}, oldest: false, readAt: null, newCount: 0, stick: true, reply: null, editing: null, tray: [],
      selMode: false, sel: {}, tab: 'all', q: '', rec: null, pollT: 0, tick: 0, tmpN: 0, loading: false
    };
    root.innerHTML =
      '<div class="chat-app' + (st.staff ? '' : ' solo') + '">' +
      (st.staff ?
        '<aside class="c-side"><div class="c-side-head"><h2>پیام‌ها</h2><button class="btn sm primary" id="cNew" type="button">' + ic('plus') + '<span>گفتگوی جدید</span></button></div>' +
        '<div class="c-search">' + ic('search') + '<input id="cQ" type="search" placeholder="جستجو در گفتگوها…" autocomplete="off"></div>' +
        '<div class="c-tabs" id="cTabs"></div><div class="c-list" id="cList"></div></aside>' : '') +
      '<section class="c-main" id="cMain"></section></div>';
    st.app = root.firstChild; st.main = $('cMain');
    if (st.staff) {
      $('cNew').onclick = newChatDialog;
      $('cQ').oninput = function () { st.q = this.value.trim().toLowerCase(); renderList(); };
    }
    buildMainShell();
    document.addEventListener('visibilitychange', onVis);
    st.off = sb.realtime.on(function () { pollSoon(); });
    loop();
    return initialLoad();
  }
  function $(id) { return document.getElementById(id); }
  function unmount() {
    if (!st) return;
    clearTimeout(st.pollT); clearTimeout(st.soonT); recCancel(true); if (st.off) st.off();
    st.tray.forEach(function (t) { if (t.url) URL.revokeObjectURL(t.url); });
    if (curAudio) { try { curAudio.pause(); } catch (e) {} curAudio = null; }
    document.removeEventListener('visibilitychange', onVis);
    document.body.classList.remove('chat-mode');
    st = null;
  }
  function onVis() { if (!document.hidden && st) { pollNow(); } }

  async function initialLoad() {
    try {
      if (!st.staff) {
        var r = await sb.rpc('support_chat'); if (r.error) throw r.error;
        await loadChats();
        await open(r.data);
      } else {
        await loadChats();
        if (st.opts.chatId) await open(st.opts.chatId); else showEmptyMain();
      }
    } catch (e) {
      st.main.innerHTML = '<div class="c-hello">' + ic('warn') + '<h3>مشکلی پیش آمد</h3><p>' + esc(S.errMsg(e)) + '</p><button class="btn primary" onclick="location.reload()">تلاش دوباره</button></div>';
    }
  }

  /* ---------- فهرست گفتگوها ---------- */
  async function loadChats() {
    var r = await sb.rpc('my_chats'); if (r.error) throw r.error;
    if (!st) return;
    st.chats = (r.data || []).map(function (c) { c.unread = Number(c.unread) || 0; c.members = Number(c.members) || 0; return c; });
    if (st.cur) {
      var was = !!(st.curChat && st.curChat.locked);
      st.curChat = chatById(st.cur) || st.curChat;
      if (st.curChat && !!st.curChat.locked !== was) { renderHead(); renderComposer(); }
    }
    renderList(); emitTotal();
  }
  function chatById(id) { for (var i = 0; i < st.chats.length; i++) if (st.chats[i].id === id) return st.chats[i]; return null; }
  function total() { return st ? st.chats.reduce(function (a, c) { return a + c.unread; }, 0) : 0; }
  function emitTotal() { var n = total(); setTotal(n); }
  function setTotal(n) {
    lastTotal = n;
    document.title = (n ? '(' + fa(n > 99 ? '99+' : n) + ') ' : '') + BASE_TITLE;
    watchCb && watchCb(n);
  }
  function renderList() {
    if (!st || !st.staff) return;
    var tabs = [['all', 'همه'], ['support', 'پشتیبانی'], ['group', 'گروه‌ها'], ['direct', 'خصوصی']];
    if (st.me && st.me.is_root) tabs.push(['watch', 'نظارت']);
    var cnt = { all: 0, support: 0, group: 0, direct: 0 };
    st.chats.forEach(function (c) { if (c.watch) return; cnt.all += c.unread; cnt[c.kind] += c.unread; });
    $('cTabs').innerHTML = tabs.map(function (t) {
      return '<button type="button" data-t="' + t[0] + '" class="' + (st.tab === t[0] ? 'on' : '') + '">' + t[1] + (cnt[t[0]] ? '<span class="n">' + fa(cnt[t[0]]) + '</span>' : '') + '</button>';
    }).join('');
    $('cTabs').querySelectorAll('button').forEach(function (b) { b.onclick = function () { st.tab = b.dataset.t; renderList(); }; });
    var rows = st.chats.filter(function (c) {
      if (st.tab === 'watch') { if (!c.watch) return false; }
      else if (c.watch || (st.tab !== 'all' && c.kind !== st.tab)) return false;
      if (st.q && (c.title + ' ' + (c.sub || '') + ' ' + c.last_text).toLowerCase().indexOf(st.q) < 0) return false;
      return true;
    });
    var box = $('cList');
    if (!rows.length) {
      box.innerHTML = '<div class="c-empty">' + ic('chat') + (st.q ? 'گفتگویی پیدا نشد.' : st.tab === 'support' ? 'هنوز کاربری پیام نفرستاده است.' : 'هنوز گفتگویی ندارید.<br>با «گفتگوی جدید» شروع کنید.') + '</div>';
      return;
    }
    box.innerHTML = '';
    rows.forEach(function (c) {
      var b = document.createElement('button'); b.type = 'button';
      b.className = 'c-row' + (c.id === st.cur ? ' on' : '') + (c.unread ? ' unread' : '');
      b.innerHTML = chatAv(c) + (c.locked ? '' : '') + '<div class="mid"><div class="t"><b>' + esc(c.title) + '</b><time>' + esc(listTime(c.last_text ? c.last_at : '')) + '</time></div>' +
        '<div class="b"><span>' + (c.locked ? '<span class="lk">' + ic('lock') + '</span>' : '') + (c.last_text ? esc((c.last_sender && c.kind !== 'direct' ? c.last_sender + ': ' : '') + c.last_text) : 'بدون پیام') + '</span>' +
        (c.unread ? '<em class="bd" style="font-style:normal">' + fa(c.unread > 99 ? '99+' : c.unread) + '</em>' : '') + '</div></div>';
      b.onclick = function () { go(c.id); };
      box.appendChild(b);
    });
  }
  function go(id) {
    if (st.opts.onOpen) st.opts.onOpen(id);   // آدرس صفحه به‌روز می‌شود (و در صورت نیاز open صدا زده می‌شود)
    else open(id);
  }

  /* ---------- قاب اصلی ---------- */
  function buildMainShell() {
    st.main.innerHTML =
      '<div class="c-head" id="cHead"></div>' +
      '<div class="c-scroll" id="cScroll"></div>' +
      '<button class="c-jump" id="cJump" type="button" aria-label="رفتن به آخرین پیام" hidden>' + ic('arrowdown') + '<span class="bd" id="cJumpN" hidden></span></button>' +
      '<div class="c-comp" id="cComp" hidden></div>';
    var sc = $('cScroll');
    sc.onscroll = function () {
      st.stick = atBottom();
      if (st.stick) { st.newCount = 0; $('cJump').hidden = true; markRead(); }
      else $('cJump').hidden = false;
      if (sc.scrollTop < 60 && !st.oldest && !st.loading && st.msgs.length) loadOlder();
    };
    $('cJump').onclick = function () { toBottom(true); };
    sc.addEventListener('dragover', function (e) { if (st.cur && canSend()) e.preventDefault(); });
    sc.addEventListener('drop', function (e) {
      if (!st.cur || !canSend() || !e.dataTransfer || !e.dataTransfer.files.length) return;
      e.preventDefault(); addFiles(e.dataTransfer.files);
    });
    st.main.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-back]') : null;
      if (t) { st.opts.onBack ? st.opts.onBack() : null; }
    });
  }
  function showEmptyMain() {
    st.cur = null; st.curChat = null; st.app.classList.remove('in-chat');
    $('cHead').hidden = true; $('cComp').hidden = true; $('cJump').hidden = true;
    $('cScroll').innerHTML = '<div class="c-hello">' + ic('chat') + '<h3>پیام‌رسان س.ح.ن</h3><p>یک گفتگو را از فهرست انتخاب کنید یا گفتگوی تازه‌ای شروع کنید.</p></div>';
    renderList();
  }
  function canSend() { return st && st.curChat && !st.curChat.locked && !st.selMode; }
  function atBottom() { var sc = $('cScroll'); return sc.scrollHeight - sc.scrollTop - sc.clientHeight < 140; }
  function toBottom(smooth) {
    var sc = $('cScroll'); if (!sc) return;
    sc.scrollTo({ top: sc.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    st.stick = true; st.newCount = 0; $('cJump').hidden = true; $('cJumpN').hidden = true;
  }

  async function open(id) {
    if (!st) return;
    if (!chatById(id)) { try { await loadChats(); } catch (e) {} }
    var c = chatById(id);
    if (!c) {
      if (st.staff) { showEmptyMain(); S.toast('این گفتگو وجود ندارد.', 'error'); return; }
    }
    if (st.cur === id && st.curChat) { renderHead(); return; }
    clearTimeout(st.pollT);
    exitSelect(true); st.reply = null; st.editing = null; clearTray(); recCancel(true);
    st.cur = id; st.curChat = c; st.msgs = []; st.map = {}; st.oldest = false; st.newCount = 0; st.readAt = null; st.stick = true;
    st.app.classList.add('in-chat');
    $('cHead').hidden = false;
    renderHead(); renderComposer();
    $('cScroll').innerHTML = '<div class="c-hello"><div class="skel" style="height:60px;width:220px"></div></div>';
    try {
      var rr = await sb.from('chat_reads').select('last_read_at').eq('chat_id', id).maybeSingle();
      st.readAt = rr.data ? rr.data.last_read_at : null;
      var r = await sb.from('messages').select('*').eq('chat_id', id).order('created_at', { ascending: false }).limit(PAGE);
      if (r.error) throw r.error;
      if (st.cur !== id) return;
      var rows = (r.data || []).reverse();
      st.oldest = rows.length < PAGE;
      rows = rows.filter(function (x) { return !x.deleted; });
      rows.forEach(function (m) { st.msgs.push(m); st.map[m.id] = m; });
      buildList(); toBottom(false);
      markRead();
    } catch (e) {
      $('cScroll').innerHTML = '<div class="c-hello">' + ic('warn') + '<p>' + esc(S.errMsg(e)) + '</p></div>';
    }
    renderList();
    schedule();
    if (!isTouch()) { var ta = $('cTa'); ta && ta.focus(); }
  }
  function isTouch() { return window.matchMedia && matchMedia('(pointer:coarse)').matches; }

  function renderHead() {
    var h = $('cHead'), c = st.curChat; if (!c) return;
    if (st.selMode) {
      var n = Object.keys(st.sel).length, mineAll = n > 0 && Object.keys(st.sel).every(function (k) { var m = st.map[k]; return m && (m.sender_id === st.me.id || st.me.is_root) && !m.deleted; });
      h.innerHTML = '<div class="c-sel-bar"><button class="btn icon ghost" id="sCancel" type="button" aria-label="لغو">' + ic('close') + '</button><b>' + fa(n) + ' پیام انتخاب شد</b>' +
        (st.staff ? '<button class="btn sm" id="sFwd" type="button" ' + (n ? '' : 'disabled') + '>' + ic('share') + '<span>فوروارد</span></button>' : '') +
        '<button class="btn sm danger" id="sDel" type="button" ' + (mineAll ? '' : 'disabled title="فقط پیام‌های خودتان را می‌توانید حذف کنید"') + '>' + ic('trash') + '<span>حذف</span></button></div>';
      $('sCancel').onclick = function () { exitSelect(); };
      if (st.staff) $('sFwd').onclick = function () { forwardDialog(selectedMsgs()); };
      $('sDel').onclick = function () { deleteMsgs(selectedMsgs()); };
      return;
    }
    var sub = c.locked ? 'قفل‌شده · طرف مقابل حذف شده است' : c.kind === 'support' ? (st.staff ? (c.sub ? c.sub + ' · ' : '') + 'گفتگوی پشتیبانی' : 'پیام شما برای همه‌ی همکاران پشتیبانی ارسال می‌شود')
      : c.kind === 'group' ? fa(c.members) + ' عضو' : 'گفتگوی خصوصی';
    h.innerHTML = (st.staff ? '<button class="btn icon ghost back" id="cBack" type="button" aria-label="بازگشت">' + ic('back') + '</button>' : '') +
      chatAv(c) + '<div class="who2"><b>' + esc(c.title) + '</b><span>' + esc(sub) + '</span></div>' +
      (st.staff ? '<button class="btn icon ghost" id="cInfo" type="button" aria-label="اطلاعات گفتگو">' + ic('info') + '</button>' : '');
    if (st.staff) {
      $('cBack').onclick = function () { st.app.classList.remove('in-chat'); st.opts.onBack && st.opts.onBack(); };
      $('cInfo').onclick = infoDialog;
    }
  }

  /* ---------- نمایش پیام‌ها ---------- */
  function buildList() {
    var sc = $('cScroll'); sc.innerHTML = ''; sc.classList.toggle('sel-mode', st.selMode);
    if (!st.oldest) { var mb = document.createElement('button'); mb.type = 'button'; mb.className = 'btn sm ghost c-more'; mb.id = 'cOlder'; mb.textContent = 'پیام‌های قدیمی‌تر'; mb.onclick = loadOlder; sc.appendChild(mb); }
    var sp = document.createElement('div'); sp.className = 'spacer'; sc.appendChild(sp);
    if (!st.msgs.length) { sc.appendChild(helloNode()); return; }
    var prev = null, divDone = false;
    st.msgs.forEach(function (m) {
      if (!prev || dayStart(prev.created_at) !== dayStart(m.created_at)) sc.appendChild(el('<div class="day">' + esc(dayLabel(m.created_at)) + '</div>'));
      if (!divDone && st.readAt && m.created_at > st.readAt && m.sender_id !== st.me.id && !m._tmp) {
        divDone = true; sc.appendChild(el('<div class="unread-div" id="uDiv">پیام‌های خوانده‌نشده</div>'));
      }
      sc.appendChild(msgNode(m)); prev = m;
    });
  }
  function helloNode() {
    var c = st.curChat;
    var d = document.createElement('div'); d.className = 'c-hello'; d.id = 'cHello';
    d.innerHTML = c.kind === 'support' && !st.staff
      ? ic('headset') + '<h3>پشتیبانی س.ح.ن</h3><p>پیام، عکس، ویدیو، فایل یا پیام صوتی بفرستید. پیام شما برای همه‌ی همکاران پشتیبانی ارسال می‌شود و هر کدام که آزاد باشد پاسخ می‌دهد.</p>'
      : ic('chat') + '<h3>شروع گفتگو</h3><p>هنوز پیامی ارسال نشده است.</p>';
    return d;
  }
  function msgNode(m) {
    var mine = m.sender_id === st.me.id, c = st.curChat;
    var row = document.createElement('div'); row.className = 'cm' + (mine ? ' mine' : '') + (st.sel[m.id] ? ' sel' : ''); row.dataset.id = m.id;
    var h = hue(m.sender_name), b = '', av = '';
    if (!mine && c.kind !== 'direct') av = '<div class="cm-av">' + avatar(m.sender_name, 'user', 'sm', m.sender_id || m.sender_name, m.sender_role === 'employee' ? 'employee' : 'user') + '</div>';
    if (m.deleted) {
      row.innerHTML = '<div class="sel-box">' + ic('check') + '</div>' + (!mine && c.kind !== 'direct' ? '<div class="cm-av"></div>' : '') + '<div class="bub deleted">این پیام حذف شد<div class="meta">' + esc(hm(m.created_at)) + '</div></div>';
      bindRow(row, m); return row;
    }
    if (!mine && c.kind !== 'direct') {
      var supLbl = !st.staff && m.sender_role === 'employee';
      b += '<span class="nm" style="--h:' + h + '">' + esc(m.sender_name) + (supLbl ? '<i>پشتیبانی</i>' : '') + '</span>';
    }
    if (m.fwd_name) b += '<div class="fwd">' + ic('share') + '<span>فوروارد از ' + esc(m.fwd_name) + '</span></div>';
    if (m.reply_to) b += '<button type="button" class="quote" data-q="' + esc(m.reply_to) + '"><b>' + esc(m.reply_name || '') + '</b><span>' + esc(m.reply_text || '') + '</span></button>';
    if (m.kind === 'image') b += '<div class="media" data-media="img"><div class="ld"></div></div>';
    else if (m.kind === 'video') b += '<div class="media vid" data-media="vid"><div class="ld"></div></div>';
    else if (m.kind === 'audio') b += audioHtml(m);
    else if (m.kind === 'file') b += fileHtml(m);
    if (m.body) b += '<div class="tx" dir="auto">' + linkify(m.body) + '</div>';
    var meta = '';
    if (m.edited) meta += '<span>ویرایش‌شده</span>';
    meta += '<span>' + esc(hm(m.created_at)) + '</span>';
    if (m._tmp && m._state === 'sending') meta += ic('clock');
    if (m._state === 'failed') meta = '<span class="retry" data-retry="1">ارسال نشد؛ تلاش دوباره</span>';
    b += '<div class="meta">' + meta + '</div>';
    row.innerHTML = '<div class="sel-box">' + ic('check') + '</div>' + av + '<div class="bub' + (m._state === 'failed' ? ' failed' : '') + '">' + b +
      (m._tmp ? '' : '<button type="button" class="mact" aria-label="گزینه‌ها">' + ic('chevron') + '</button>') + '</div>';
    hydrate(row, m); bindRow(row, m);
    return row;
  }
  function audioHtml(m) {
    var bars = '', seed = hue(m.id || 'x') + 7;
    for (var i = 0; i < 30; i++) { var v = 8 + Math.abs(Math.sin((i + 1) * seed * 0.37) * 20 + Math.cos(i * 1.3) * 4); bars += '<i style="height:' + Math.min(30, v).toFixed(0) + 'px"></i>'; }
    return '<div class="aud" data-aud="1"><button type="button" class="ap" aria-label="پخش">' + ic('play') + '</button><div class="wave">' + bars + '</div><span class="ad">' + durFa(m.duration) + '</span></div>';
  }
  function fileHtml(m) {
    var ex = extOf(m.file_name);
    return '<div class="filecard"><div class="fi">' + (ex ? esc(ex.slice(0, 4)) : ic('file')) + '</div><div class="fm"><b dir="auto">' + esc(m.file_name || 'فایل') + '</b><span>' + sizeFa(m.file_size) + '</span></div>' +
      (m._tmp ? '' : '<a class="dl" data-dl="1" href="#" aria-label="دانلود" target="_blank" rel="noopener">' + ic('download') + '</a>') + '</div>';
  }
  /* پر کردن رسانه‌ها (لینک امضاشده را به‌صورت تنبل می‌گیرد) */
  function hydrate(row, m) {
    var md = row.querySelector('[data-media]');
    if (md) {
      var isImg = md.dataset.media === 'img';
      if (m._local) { fillMedia(md, m, m._local, isImg); }
      else if (m.file_path) {
        urlFor(m.file_path).then(function (u) { fillMedia(md, m, u, isImg); }).catch(function () { md.classList.add('err'); md.querySelector('.ld').textContent = 'بارگذاری نشد'; });
      }
      if (m._tmp && m._state === 'sending') md.insertAdjacentHTML('beforeend', '<div class="bar-up"><i style="--p:' + Math.round((m._prog || 0) * 100) + '%"></i></div>');
    }
    var fc = row.querySelector('.filecard');
    if (fc && m._tmp && m._state === 'sending') fc.insertAdjacentHTML('beforeend', '<span class="adur">' + fa(Math.round((m._prog || 0) * 100)) + '٪</span>');
    var dl = row.querySelector('[data-dl]');
    if (dl && m.file_path) dl.onclick = function (e) { e.preventDefault(); urlFor(m.file_path).then(function (u) { window.open(dlUrl(u, m.file_name), '_blank', 'noopener'); }, function (er) { S.toast(S.errMsg(er), 'error'); }); };
    var au = row.querySelector('[data-aud]');
    if (au) setupAudio(au, m);
  }
  function fillMedia(md, m, u, isImg) {
    var ld = md.querySelector('.ld'); if (!ld) return;
    if (isImg) {
      var im = new Image(); im.alt = m.file_name || 'تصویر'; im.decoding = 'async';
      im.onload = function () { ld.remove(); if (st && st.stick) toBottom(false); };
      im.onerror = function () { im.remove(); md.classList.add('err'); ld.textContent = 'بارگذاری نشد'; };
      im.src = u; md.insertBefore(im, ld);
      md.onclick = function () { lightbox(m, u); };
    } else {
      var v = document.createElement('video'); v.controls = true; v.preload = 'metadata'; v.setAttribute('playsinline', '');
      v.onloadedmetadata = function () { ld.remove(); if (st && st.stick) toBottom(false); };
      v.onerror = function () { md.classList.add('err'); ld.textContent = 'بارگذاری نشد'; };
      v.src = u; md.insertBefore(v, ld);
    }
  }
  function setupAudio(box, m) {
    var btn = box.querySelector('.ap'), bars = box.querySelectorAll('.wave i'), dur = box.querySelector('.ad'), au = null, speed = 1;
    function paint(p) { var n = Math.round(p * bars.length); bars.forEach(function (b, i) { b.classList.toggle('on', i < n); }); }
    function setIcon(playing) { btn.innerHTML = ic(playing ? 'pause' : 'play'); }
    async function ensure() {
      if (au) return au;
      var u = m._local || await urlFor(m.file_path);
      au = new Audio(u); au.preload = 'metadata';
      au.ontimeupdate = function () { var d = au.duration || m.duration || 1; paint(au.currentTime / d); dur.textContent = durFa(au.paused && au.currentTime === 0 ? d : au.currentTime); };
      au.onended = function () { setIcon(false); paint(0); dur.textContent = durFa(m.duration || au.duration); };
      au.onpause = function () { setIcon(false); };
      au.onplay = function () { setIcon(true); };
      return au;
    }
    btn.onclick = async function (e) {
      e.stopPropagation();
      try {
        var a = await ensure();
        if (curAudio && curAudio !== a) curAudio.pause();
        curAudio = a;
        if (a.paused) { a.playbackRate = speed; await a.play(); } else a.pause();
      } catch (er) { S.toast('پخش صدا ممکن نشد.', 'error'); }
    };
    box.querySelector('.wave').onclick = async function (e) {
      e.stopPropagation();
      var a; try { a = await ensure(); } catch (er) { return; }
      var r = this.getBoundingClientRect(), p = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      var d = a.duration || m.duration; if (!d || !isFinite(d)) return;
      a.currentTime = p * d; paint(p);
    };
  }
  function bindRow(row, m) {
    var mact = row.querySelector('.mact');
    if (mact) mact.onclick = function (e) { e.stopPropagation(); showMenu(m, mact); };
    var bub = row.querySelector('.bub');
    if (bub && !m._tmp && !m.deleted) bub.oncontextmenu = function (e) { if (st.selMode) return; e.preventDefault(); showMenu(m, null, e); };
    var q = row.querySelector('.quote');
    if (q) q.onclick = function (e) { e.stopPropagation(); jumpTo(m.reply_to); };
    var rt = row.querySelector('[data-retry]');
    if (rt) rt.onclick = function (e) { e.stopPropagation(); retry(m); };
    row.onclick = function (e) {
      if (!st.selMode || m._tmp) return;
      e.preventDefault(); toggleSel(m.id);
    };
  }
  function replaceNode(m) {
    var old = st.main.querySelector('.cm[data-id="' + (window.CSS && CSS.escape ? CSS.escape(m.id) : m.id) + '"]');
    var n = msgNode(m);
    if (old) old.parentNode.replaceChild(n, old); else return false;
    return true;
  }
  function appendNode(m) {
    var sc = $('cScroll'), h = $('cHello'); if (h) h.remove();
    var idx = st.msgs.indexOf(m), prev = idx > 0 ? st.msgs[idx - 1] : null;
    if (!prev || dayStart(prev.created_at) !== dayStart(m.created_at)) sc.appendChild(el('<div class="day">' + esc(dayLabel(m.created_at)) + '</div>'));
    sc.appendChild(msgNode(m));
  }
  async function loadOlder() {
    if (st.loading || st.oldest || !st.msgs.length) return;
    st.loading = true;
    var id = st.cur, first = st.msgs.find(function (m) { return !m._tmp; });
    try {
      var r = await sb.from('messages').select('*').eq('chat_id', id).lt('created_at', first.created_at).order('created_at', { ascending: false }).limit(PAGE);
      if (r.error || st.cur !== id) { st.loading = false; return; }
      var rows = (r.data || []).reverse();
      if (rows.length < PAGE) st.oldest = true;
      rows = rows.filter(function (x) { return !x.deleted; });
      var sc = $('cScroll'), before = sc.scrollHeight - sc.scrollTop;
      st.msgs = rows.concat(st.msgs); rows.forEach(function (m) { st.map[m.id] = m; });
      buildList(); sc.scrollTop = sc.scrollHeight - before;
    } catch (e) {}
    st.loading = false;
  }
  async function jumpTo(id) {
    for (var i = 0; i < 6 && !st.map[id] && !st.oldest; i++) { await loadOlder(); }
    var n = st.main.querySelector('.cm[data-id="' + id + '"]');
    if (!n) { S.toast('پیام اصلی پیدا نشد.', 'error'); return; }
    n.scrollIntoView({ block: 'center', behavior: 'smooth' }); n.classList.add('hl'); setTimeout(function () { n.classList.remove('hl'); }, 1500);
  }

  /* ---------- دریافت پیام‌های تازه (polling) ---------- */
  function schedule() { clearTimeout(st && st.pollT); if (st) st.pollT = setTimeout(loop, window.SHN_POLL_MS || (sb.realtime.connected() ? 8000 : 2500)); }
  /* با هر خبر از Realtime بلافاصله پیام‌ها و فهرست را تازه می‌کند (بدون رفرش) */
  function pollSoon() { if (!st) return; clearTimeout(st.soonT); st.soonT = setTimeout(function () { if (st) pollNow(true); }, 80); }
  function loop() { if (!st) return; pollNow().then(schedule, schedule); }
  async function pollNow(force) {
    if (!st) return;
    st.tick++;
    var tasks = [];
    if (st.cur && !document.hidden) tasks.push(pollMsgs());
    if (force || st.tick % 3 === 0 || !st.cur) tasks.push(loadChats().catch(function () {}));
    await Promise.all(tasks);
  }
  async function pollMsgs() {
    var id = st.cur; if (!id) return;
    var cur = '';
    st.msgs.forEach(function (m) { if (!m._tmp && m.updated_at > cur) cur = m.updated_at; });
    var since = new Date((cur ? Date.parse(cur) : Date.now() - 60000) - 5000).toISOString();
    var r = await sb.from('messages').select('*').eq('chat_id', id).gte('updated_at', since).order('updated_at', { ascending: true }).limit(200);
    if (!st || st.cur !== id || r.error || !r.data || !r.data.length) return;
    var incoming = merge(r.data);
    if (incoming && !document.hidden) markRead();
  }
  /* پیام‌های دریافتی را ادغام می‌کند؛ اگر پیام تازه‌ی دیگران آمده باشد true برمی‌گرداند */
  function merge(rows) {
    var fresh = [], changed = false, theirs = false, reorder = false;
    rows.forEach(function (m) {
      var old = st.map[m.id];
      if (m.deleted) {   /* پیام حذف‌شده هیچ اثری نمی‌ماند */
        if (old) { var di = st.msgs.indexOf(old); if (di >= 0) st.msgs.splice(di, 1); delete st.map[m.id]; var dn = st.main.querySelector('.cm[data-id="' + m.id + '"]'); if (dn) dn.remove(); reorder = true; changed = true; }
        return;
      }
      if (old) {
        if (old.updated_at === m.updated_at && !old._tmp) return;
        var i = st.msgs.indexOf(old); st.msgs[i] = m; st.map[m.id] = m;
        if (!replaceNode(m)) reorder = true; changed = true;
      } else {
        if (m.sender_id === st.me.id) { var t = tmpMatch(m); if (t) { removeTmp(t); } }
        fresh.push(m);
      }
    });
    if (fresh.length) {
      var wasBottom = st.stick;
      fresh.forEach(function (m) {
        st.msgs.push(m); st.map[m.id] = m;
        if (m.sender_id !== st.me.id) theirs = true;
      });
      var sorted = st.msgs.slice().sort(function (a, b) { return a._tmp === b._tmp ? (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0) : (a._tmp ? 1 : -1); });
      var same = sorted.every(function (m, i) { return m === st.msgs[i]; });
      st.msgs = sorted;
      if (!same || reorder) { buildList(); }
      else fresh.forEach(function (m) { appendNode(m); });
      var mineNew = fresh.some(function (m) { return m.sender_id === st.me.id; });
      if (mineNew || wasBottom) toBottom(false);
      else { st.newCount += fresh.filter(function (m) { return m.sender_id !== st.me.id; }).length; var jn = $('cJumpN'); jn.textContent = fa(st.newCount); jn.hidden = !st.newCount; $('cJump').hidden = false; }
    } else if (reorder) buildList();
    if (changed || fresh.length) renderHead();
    return theirs;
  }
  function tmpMatch(m) {
    return st.msgs.find(function (t) { return t._tmp && t._realId === m.id; });
  }
  function removeTmp(t) {
    var i = st.msgs.indexOf(t); if (i >= 0) st.msgs.splice(i, 1); delete st.map[t.id];
    var n = st.main.querySelector('.cm[data-id="' + t.id + '"]'); if (n) n.remove();
  }
  var readT = 0;
  function markRead() {
    if (!st || !st.cur || document.hidden) return;
    clearTimeout(readT);
    var id = st.cur;
    readT = setTimeout(async function () {
      if (!st || st.cur !== id) return;
      var c = chatById(id);
      if (c && c.unread) { c.unread = 0; renderList(); emitTotal(); }
      await sb.rpc('mark_read', { p_chat: id });
    }, 350);
  }

  /* ---------- نوار نوشتن ---------- */
  function renderComposer() {
    var c = $('cComp'); c.hidden = false;
    if (st.curChat && st.curChat.locked) {
      c.innerHTML = '<div class="c-blocked">' + ic('lock') + '<p>این گفتگو قفل شده است؛ طرف مقابل حذف شده و دیگر نمی‌توان پیام فرستاد.</p>' +
        (st.staff ? '<button class="btn danger" id="cRemove" type="button">' + ic('trash') + '<span>حذف این گفتگو</span></button>' : '') + '</div>';
      var rb = $('cRemove'); if (rb) rb.onclick = removeLocked;
      return;
    }
    if (st.curChat && st.curChat.watch) { c.innerHTML = '<div class="c-blocked">' + ic('eye') + '<p>نظارت مدیر اصلی: این گفتگو فقط خواندنی است. (حذف پیام از منوی پیام ممکن است.)</p></div>'; return; }
    c.innerHTML =
      '<div id="cCtx"></div><div class="c-tray" id="cTray" hidden></div>' +
      '<div class="c-row2" id="cRow"><button class="c-round" id="cAtt" type="button" aria-label="پیوست فایل" title="پیوست">' + ic('clip') + '</button>' +
      '<textarea id="cTa" rows="1" placeholder="پیام خود را بنویسید…" maxlength="4000"></textarea>' +
      '<button class="c-round" id="cMic" type="button" aria-label="ضبط پیام صوتی" title="ضبط پیام صوتی">' + ic('mic') + '</button>' +
      '<button class="c-round go" id="cSend" type="button" aria-label="ارسال" hidden>' + ic('send') + '</button></div>' +
      '<div class="c-rec" id="cRec" hidden><button class="c-round" id="cRecX" type="button" aria-label="لغو ضبط">' + ic('trash') + '</button><span class="dot"></span><span class="tm" id="cRecT">۰:۰۰</span>' +
      '<div class="lv"><i id="cLv"></i></div><button class="c-round go" id="cRecOk" type="button" aria-label="ارسال صدا">' + ic('send') + '</button></div>' +
      '<input type="file" id="cFile" multiple hidden>';
    var ta = $('cTa');
    ta.oninput = function () { grow(); sync(); };
    ta.onkeydown = function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !isTouch()) { e.preventDefault(); submit(); }
      if (e.key === 'Escape') { if (st.editing) cancelEdit(); else if (st.reply) { st.reply = null; renderCtx(); } }
    };
    ta.onpaste = function (e) {
      var fs = e.clipboardData && e.clipboardData.files; if (fs && fs.length) { e.preventDefault(); addFiles(fs); }
    };
    $('cAtt').onclick = function () { $('cFile').click(); };
    $('cFile').onchange = function () { addFiles(this.files); this.value = ''; };
    $('cSend').onclick = submit;
    $('cMic').onclick = recStart;
    $('cRecX').onclick = function () { recCancel(); };
    $('cRecOk').onclick = function () { recStop(true); };
    renderCtx(); renderTray(); sync();
  }
  function grow() { var t = $('cTa'); t.style.height = 'auto'; t.style.height = Math.min(150, t.scrollHeight + 2) + 'px'; }
  function sync() {
    var has = $('cTa').value.trim().length > 0 || st.tray.length > 0;
    $('cSend').hidden = !has; $('cMic').hidden = has;
  }
  function renderCtx() {
    var b = $('cCtx'); if (!b) return;
    var m = st.editing || st.reply;
    if (!m) { b.innerHTML = ''; return; }
    b.innerHTML = '<div class="c-ctx">' + ic(st.editing ? 'edit' : 'reply', 'lead') + '<div class="m"><b>' + (st.editing ? 'ویرایش پیام' : 'پاسخ به ' + esc(m.sender_name)) + '</b><span>' + esc(ctxText(m)) + '</span></div>' +
      '<button type="button" class="btn icon sm ghost" id="cCtxX" aria-label="لغو">' + ic('close') + '</button></div>';
    $('cCtxX').onclick = function () { st.editing ? cancelEdit() : (st.reply = null, renderCtx()); };
  }
  function cancelEdit() { st.editing = null; $('cTa').value = ''; grow(); sync(); renderCtx(); }
  function startReply(m) { st.editing = null; st.reply = m; renderCtx(); $('cTa').focus(); }
  function startEdit(m) {
    st.reply = null; st.editing = m; renderCtx();
    var t = $('cTa'); t.value = m.body || ''; grow(); sync(); t.focus();
  }

  /* پیوست‌ها */
  function addFiles(list) {
    Array.prototype.forEach.call(list, function (f) {
      if (f.size > MAX_FILE) { S.toast('«' + f.name + '» بیشتر از ۵۰ مگابایت است.', 'error'); return; }
      if (!f.size) return;
      var t = { file: f, url: kindOf(f) === 'image' ? URL.createObjectURL(f) : '' };
      st.tray.push(t);
    });
    renderTray(); sync();
  }
  function clearTray() { if (!st) return; st.tray.forEach(function (t) { if (t.url) URL.revokeObjectURL(t.url); }); st.tray = []; }
  function renderTray() {
    var tr = $('cTray'); if (!tr) return;
    tr.hidden = !st.tray.length; tr.innerHTML = '';
    st.tray.forEach(function (t, i) {
      var k = kindOf(t.file), ex = extOf(t.file.name);
      var c = el('<div class="chip">' + (t.url ? '<img alt="">' : '<div class="fi">' + (k === 'video' ? ic('video') : k === 'audio' ? ic('mic') : ex ? esc(ex.slice(0, 4)) : ic('file')) + '</div>') +
        '<div class="m"><b dir="auto">' + esc(t.file.name) + '</b><span>' + sizeFa(t.file.size) + '</span></div><button type="button" class="x" aria-label="حذف">' + ic('close') + '</button></div>');
      if (t.url) c.querySelector('img').src = t.url;
      c.querySelector('.x').onclick = function () { if (t.url) URL.revokeObjectURL(t.url); st.tray.splice(i, 1); renderTray(); sync(); };
      tr.appendChild(c);
    });
  }

  /* ---------- ارسال ---------- */
  async function submit() {
    if (!st || !st.cur) return;
    var ta = $('cTa'), text = ta.value.trim();
    if (st.editing) {
      var m = st.editing;
      if (!text && m.kind === 'text') { S.toast('پیام نمی‌تواند خالی باشد.', 'error'); return; }
      if (text === (m.body || '')) { cancelEdit(); return; }
      var r = await sb.rpc('edit_message', { p_id: m.id, p_body: text });
      if (r.error) { S.toast(S.errMsg(r.error), 'error'); return; }
      m.body = text; m.edited = true; m.updated_at = new Date().toISOString(); replaceNode(m);
      cancelEdit(); pollNow(); return;
    }
    var files = st.tray.map(function (t) { return t.file; }), reply = st.reply;
    if (!text && !files.length) return;
    st.reply = null; renderCtx();
    ta.value = ''; grow(); clearTray(); renderTray(); sync();
    if (!files.length) { sendMsg({ kind: 'text', body: text, reply_to: reply ? reply.id : null }, reply); return; }
    files.forEach(function (f, i) { sendFile(f, i === 0 ? text : '', i === 0 ? reply : null); });
  }
  function tmpBase(fields, reply) {
    st.tmpN++;
    var now = new Date().toISOString();
    return Object.assign({
      id: 'tmp-' + st.tmpN + '-' + uid().slice(0, 6), chat_id: st.cur, sender_id: st.me.id,
      sender_name: S.fullName(st.me), sender_role: st.staff ? 'employee' : 'user', body: '', reply_to: null,
      reply_name: reply ? reply.sender_name : null, reply_text: reply ? ctxText(reply) : null, created_at: now, updated_at: now,
      _tmp: true, _state: 'sending', _prog: 0
    }, fields);
  }
  function addTmp(t) {
    st.msgs.push(t); st.map[t.id] = t; appendNode(t); toBottom(false);
  }
  function sendMsg(fields, reply) {
    var t = tmpBase(fields, reply); addTmp(t); return post(t);
  }
  async function post(t) {
    var chatId = t.chat_id;
    t._state = 'sending'; if (st && st.cur === chatId) replaceNode(t);
    var row = { chat_id: chatId, kind: t.kind, body: t.body || '', reply_to: t.reply_to || null };
    ['file_path', 'file_name', 'file_size', 'file_mime', 'duration', 'fwd_name'].forEach(function (k) { if (t[k] != null) row[k] = t[k]; });
    var r = await sb.from('messages').insert(row).select().single();
    if (!st) return;
    if (r.error || !r.data) { t._state = 'failed'; t._err = r.error; if (st.cur === chatId) replaceNode(t); S.toast(S.errMsg(r.error || {}), 'error'); return; }
    t._realId = r.data.id;
    if (st.cur !== chatId) return;
    if (st.map[r.data.id]) { removeTmp(t); }
    else {
      var i = st.msgs.indexOf(t);
      if (i >= 0) { st.msgs[i] = r.data; st.map[r.data.id] = r.data; delete st.map[t.id]; replaceNode0(t.id, r.data); }
    }
    if (t._local) { try { URL.revokeObjectURL(t._local); } catch (e) {} }
    pollNow();
  }
  function replaceNode0(oldId, m) {
    var old = st.main.querySelector('.cm[data-id="' + oldId + '"]'), n = msgNode(m);
    if (old) old.parentNode.replaceChild(n, old);
  }
  async function sendFile(file, caption, reply) {
    var chatId = st.cur, kind = kindOf(file);
    var ex = extOf(file.name) || (file.type.split('/')[1] || 'bin').split(';')[0].replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'bin';
    var path = chatId + '/' + uid() + '.' + ex;
    var t = tmpBase({ kind: kind, body: caption || '', file_path: path, file_name: file.name || ('file.' + ex), file_size: file.size, file_mime: (file.type || '').split(';')[0], duration: file._dur || null, reply_to: reply ? reply.id : null }, reply);
    t._file = file; t._local = (kind === 'image' || kind === 'video' || kind === 'audio') ? URL.createObjectURL(file) : '';
    addTmp(t); return uploadAndPost(t);
  }
  async function uploadAndPost(t) {
    var file = t._file, chatId = t.chat_id;
    t._state = 'sending'; t._prog = 0;
    if (!t._uploaded) {
      var node = function () { return st && st.main.querySelector('.cm[data-id="' + t.id + '"]'); };
      var up = await sb.storage.from('chat').upload(t.file_path, file, { onProgress: function (p) {
        t._prog = p; var n = node(); if (!n) return;
        var bar = n.querySelector('.bar-up i'); if (bar) bar.style.setProperty('--p', Math.round(p * 100) + '%');
        var ad = n.querySelector('.filecard .adur'); if (ad) ad.textContent = fa(Math.round(p * 100)) + '٪';
      } });
      if (!st) return;
      if (up.error) { t._state = 'failed'; if (st.cur === chatId) replaceNode(t); S.toast(S.errMsg(up.error), 'error'); return; }
      t._uploaded = true;
    }
    return post(t);
  }
  function retry(t) {
    if (!t._tmp) return;
    if (t._file) uploadAndPost(t); else post(t);
  }

  /* ---------- ضبط صدا ---------- */
  async function recStart() {
    if (!st || !st.cur) return;
    if (!navigator.mediaDevices || !window.MediaRecorder) { S.toast('مرورگر شما از ضبط صدا پشتیبانی نمی‌کند.', 'error'); return; }
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { S.toast('اجازه‌ی استفاده از میکروفون داده نشد.', 'error'); return; }
    var types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'], mime = '';
    for (var i = 0; i < types.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(types[i])) { mime = types[i]; break; }
    var rec; try { rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); } catch (e) { stream.getTracks().forEach(function (t) { t.stop(); }); S.toast('ضبط صدا شروع نشد.', 'error'); return; }
    var R = st.rec = { rec: rec, stream: stream, chunks: [], t0: Date.now(), mime: rec.mimeType || mime || 'audio/webm', timer: 0, ctx: null };
    rec.ondataavailable = function (e) { if (e.data && e.data.size) R.chunks.push(e.data); };
    rec.start(250);
    $('cRow').hidden = true; $('cRec').hidden = false;
    try {
      var AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(), an = ctx.createAnalyser(), src = ctx.createMediaStreamSource(stream);
      an.fftSize = 256; src.connect(an); R.ctx = ctx; var buf = new Uint8Array(an.frequencyBinCount);
      R.an = function () { an.getByteTimeDomainData(buf); var s = 0; for (var k = 0; k < buf.length; k++) { var v = (buf[k] - 128) / 128; s += v * v; } return Math.min(1, Math.sqrt(s / buf.length) * 3.2); };
    } catch (e) {}
    R.timer = setInterval(function () {
      var s = (Date.now() - R.t0) / 1000; var t = $('cRecT'); if (t) t.textContent = durFa(s);
      var lv = $('cLv'); if (lv && R.an) lv.style.setProperty('--l', Math.round(R.an() * 100) + '%');
      if (s >= 300) recStop(true);
    }, 120);
  }
  function recCleanup() {
    var R = st && st.rec; if (!R) return;
    clearInterval(R.timer); R.stream.getTracks().forEach(function (t) { t.stop(); });
    try { R.ctx && R.ctx.close(); } catch (e) {}
    st.rec = null;
    var a = $('cRow'), b = $('cRec'); if (a) a.hidden = false; if (b) b.hidden = true;
  }
  function recCancel(silent) {
    var R = st && st.rec; if (!R) return;
    R.rec.onstop = null; try { R.rec.stop(); } catch (e) {} recCleanup();
  }
  function recStop(send) {
    var R = st && st.rec; if (!R) return;
    var secs = Math.max(1, Math.round((Date.now() - R.t0) / 1000)), reply = st.reply, chatId = st.cur;
    R.rec.onstop = function () {
      var type = (R.mime || 'audio/webm').split(';')[0], blob = new Blob(R.chunks, { type: type });
      recCleanup();
      if (!send || blob.size < 600 || !st || st.cur !== chatId) return;
      var ex = type.indexOf('mp4') >= 0 ? 'm4a' : type.indexOf('ogg') >= 0 ? 'ogg' : 'webm';
      var f = new File([blob], 'voice-' + Date.now() + '.' + ex, { type: type }); f._dur = secs;
      st.reply = null; renderCtx(); sendFile(f, '', reply);
    };
    try { R.rec.stop(); } catch (e) { recCleanup(); }
  }

  /* ---------- منوی پیام ---------- */
  var openMenu = null;
  function closeMenu() { if (openMenu) { openMenu.remove(); openMenu = null; document.removeEventListener('mousedown', outside, true); } }
  function outside(e) { if (openMenu && !openMenu.contains(e.target)) closeMenu(); }
  function showMenu(m, anchor, evt) {
    closeMenu();
    var mine = m.sender_id === st.me.id, items = [];
    if (!st.curChat.locked) items.push(['reply', 'پاسخ', function () { startReply(m); }]);
    if (st.staff) items.push(['share', 'فوروارد', function () { forwardDialog([m]); }]);  // فوروارد به گفتگوهای دیگر آزاد است
    if (m.kind === 'text' || m.body) items.push(['copy', 'کپی متن', function () {
      (navigator.clipboard ? navigator.clipboard.writeText(m.body) : Promise.reject()).then(function () { S.toast('کپی شد.', 'success'); }, function () { S.toast('کپی نشد.', 'error'); });
    }]);
    if (m.file_path) items.push(['download', 'دانلود', function () { urlFor(m.file_path).then(function (u) { window.open(dlUrl(u, m.file_name), '_blank', 'noopener'); }); }]);
    if (mine && !st.curChat.locked) items.push(['edit', 'ویرایش', function () { startEdit(m); }]);
    if (st.staff || mine) items.push(['select', 'انتخاب', function () { enterSelect(m.id); }]);
    if (mine || st.me.is_root) items.push(['trash', 'حذف', function () { deleteMsgs([m]); }, true]);
    var menu = document.createElement('div'); menu.className = 'mmenu';
    items.forEach(function (it) {
      var b = document.createElement('button'); b.type = 'button'; if (it[3]) b.className = 'danger';
      b.innerHTML = ic(it[0]) + '<span>' + it[1] + '</span>'; b.onclick = function () { closeMenu(); it[2](); }; menu.appendChild(b);
    });
    document.body.appendChild(menu); openMenu = menu;
    var x, y;
    if (evt) { x = evt.clientX; y = evt.clientY; } else { var r = anchor.getBoundingClientRect(); x = r.left; y = r.bottom + 4; }
    var w = menu.offsetWidth, h = menu.offsetHeight;
    x = Math.max(8, Math.min(x, innerWidth - w - 8)); y = Math.max(8, Math.min(y, innerHeight - h - 8));
    menu.style.left = x + 'px'; menu.style.top = y + 'px';
    setTimeout(function () { document.addEventListener('mousedown', outside, true); }, 0);
    $('cScroll').addEventListener('scroll', closeMenu, { once: true });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  /* ---------- انتخاب چندتایی ---------- */
  function enterSelect(id) { st.selMode = true; st.sel = {}; if (id) st.sel[id] = true; applySel(); }
  function exitSelect(quiet) {
    if (!st) return; st.selMode = false; st.sel = {};
    if (!quiet) applySel();
  }
  function toggleSel(id) { if (st.sel[id]) delete st.sel[id]; else st.sel[id] = true; if (!Object.keys(st.sel).length) { exitSelect(); return; } applySel(); }
  function applySel() {
    var sc = $('cScroll'); sc.classList.toggle('sel-mode', st.selMode);
    sc.querySelectorAll('.cm').forEach(function (r) { r.classList.toggle('sel', !!st.sel[r.dataset.id]); });
    $('cComp').hidden = st.selMode; renderHead();
  }
  function selectedMsgs() { return st.msgs.filter(function (m) { return st.sel[m.id] && !m.deleted; }); }

  /* ---------- حذف ---------- */
  async function deleteMsgs(list) {
    list = list.filter(function (m) { return (m.sender_id === st.me.id || st.me.is_root) && !m._tmp && !m.deleted; });
    if (!list.length) return;
    var ok = await S.confirmBox(list.length > 1 ? 'این ' + fa(list.length) + ' پیام برای همه حذف شود؟' : 'این پیام برای همه حذف شود؟', { title: 'حذف پیام', danger: true, okText: 'حذف' });
    if (!ok) return;
    for (var i = 0; i < list.length; i++) {
      var r = await sb.rpc('delete_message', { p_id: list[i].id });
      if (r.error) { S.toast(S.errMsg(r.error), 'error'); break; }
      var m = list[i], di = st.msgs.indexOf(m); if (di >= 0) st.msgs.splice(di, 1); delete st.map[m.id];
      var dn = st.main.querySelector('.cm[data-id="' + m.id + '"]'); if (dn) dn.remove();
    }
    buildList(); renderHead();
    exitSelect(); pollNow();
  }

  /* ---------- فوروارد ---------- */
  function forwardDialog(list) {
    list = list.filter(function (m) { return !m.deleted && !m._tmp; });
    if (!list.length) return;
    var chosen = {}, w = document.createElement('div');
    w.innerHTML = '<div class="c-search" style="margin:0 0 10px">' + ic('search') + '<input id="fq" type="search" placeholder="جستجو…" autocomplete="off"></div><div class="pick" id="fl"></div><div class="muted" style="font-size:12px;margin-top:8px">' + fa(list.length) + ' پیام فوروارد می‌شود.</div>';
    function draw() {
      var q = w.querySelector('#fq').value.trim().toLowerCase(), box = w.querySelector('#fl'); box.innerHTML = '';
      st.chats.filter(function (c) { return !c.locked && (!q || c.title.toLowerCase().indexOf(q) >= 0); }).forEach(function (c) {
        var lab = document.createElement('label'); lab.className = 'check' + (chosen[c.id] ? ' sel' : '');
        lab.innerHTML = '<input type="checkbox"' + (chosen[c.id] ? ' checked' : '') + '>' + chatAv(c) + '<div class="who3"><b>' + esc(c.title) + '</b><span>' + (c.kind === 'support' ? 'گفتگوی پشتیبانی' : c.kind === 'group' ? 'گروه' : 'خصوصی') + '</span></div>';
        lab.querySelector('input').onchange = function () { if (this.checked) chosen[c.id] = true; else delete chosen[c.id]; lab.classList.toggle('sel', this.checked); };
        box.appendChild(lab);
      });
    }
    w.querySelector('#fq').oninput = draw; draw();
    S.modal({ title: 'فوروارد به…', body: w, actions: [
      { label: 'ارسال', cls: 'primary', icon: 'send', onClick: async function (m) {
        var ids = Object.keys(chosen); if (!ids.length) { S.toast('حداقل یک گفتگو را انتخاب کنید.', 'error'); return; }
        m.setBusy(true);
        var fail = 0;
        for (var a = 0; a < ids.length; a++) {
          for (var b = 0; b < list.length; b++) {
            var s = list[b], row = { chat_id: ids[a], kind: s.kind, body: s.body || '', fwd_name: s.fwd_name || s.sender_name };
            ['file_path', 'file_name', 'file_size', 'file_mime', 'duration'].forEach(function (k) { if (s[k] != null) row[k] = s[k]; });
            var r = await sb.from('messages').insert(row);
            if (r.error) { fail++; S.toast(S.errMsg(r.error), 'error'); }
          }
        }
        m.setBusy(false); m.close(); exitSelect();
        if (!fail) S.toast('فوروارد شد.', 'success');
        if (st) { loadChats(); pollNow(); }
      } },
      { label: 'انصراف', onClick: function (m) { m.close(); } }
    ] });
  }

  /* ---------- نمایش تصویر ---------- */
  function lightbox(m, u) {
    var d = document.createElement('div'); d.className = 'lightbox';
    d.innerHTML = '<img alt=""><div class="lb-t"><button type="button" aria-label="بستن">' + ic('close') + '</button><a href="#" aria-label="دانلود" target="_blank" rel="noopener">' + ic('download') + '</a></div>';
    d.querySelector('img').src = u;
    d.querySelector('a').href = dlUrl(u, m.file_name);
    function close() { d.remove(); document.removeEventListener('keydown', key); }
    function key(e) { if (e.key === 'Escape') close(); }
    d.onclick = function (e) { if (e.target === d || e.target.closest('button')) close(); };
    document.addEventListener('keydown', key); document.body.appendChild(d);
  }

  /* ---------- لیست کارمندان (برای گروه/گفتگوی خصوصی) ---------- */
  async function employees() {
    var r = await sb.from('profiles').select('id,first_name,last_name,email,role,status').eq('role', 'employee').eq('status', 'active');
    if (r.error) throw r.error;
    return (r.data || []).filter(function (p) { return p.id !== st.me.id; });
  }
  function pickRows(box, people, chosen, single, onPick) {
    box.innerHTML = '';
    if (!people.length) { box.innerHTML = '<div class="c-empty">کارمند دیگری وجود ندارد.<br>از بخش «افراد > کارمندان» کد تازه بسازید.</div>'; return; }
    people.forEach(function (p) {
      var nm = S.fullName(p), lab = document.createElement(single ? 'button' : 'label');
      lab.className = 'check' + (chosen && chosen[p.id] ? ' sel' : ''); if (single) { lab.type = 'button'; lab.style.width = '100%'; lab.style.textAlign = 'right'; }
      lab.innerHTML = (single ? '' : '<input type="checkbox"' + (chosen[p.id] ? ' checked' : '') + '>') + avatar(nm, 'user', '', p.id, 'employee') + '<div class="who3"><b>' + esc(nm) + '</b><span>کارمند</span></div>';
      if (single) lab.onclick = function () { onPick(p); };
      else lab.querySelector('input').onchange = function () { if (this.checked) chosen[p.id] = true; else delete chosen[p.id]; lab.classList.toggle('sel', this.checked); };
      box.appendChild(lab);
    });
  }
  async function newChatDialog() {
    var people; try { people = await employees(); } catch (e) { S.toast(S.errMsg(e), 'error'); return; }
    var w = document.createElement('div'), chosen = {}, tab = 'direct';
    w.innerHTML = '<div class="seg"><button type="button" data-t="direct" class="on">گفتگوی خصوصی</button><button type="button" data-t="group">گروه جدید</button></div>' +
      '<div id="gName" hidden class="field"><label>نام گروه</label><input id="gT" maxlength="80" placeholder="مثلاً: تیم پشتیبانی شب"></div>' +
      '<div class="pick" id="pl"></div>';
    var pl = w.querySelector('#pl'), mo;
    function draw() {
      w.querySelector('#gName').hidden = tab !== 'group';
      pickRows(pl, people, chosen, tab === 'direct', async function (p) {
        var r = await sb.rpc('chat_direct', { p_other: p.id });
        if (r.error) { S.toast(S.errMsg(r.error), 'error'); return; }
        mo.close(); await loadChats(); go(r.data);
      });
      mo.foot.hidden = tab === 'direct';
    }
    mo = S.modal({ title: 'گفتگوی جدید', body: w, actions: [
      { label: 'ساخت گروه', cls: 'primary', icon: 'plus', onClick: async function (m) {
        var t = w.querySelector('#gT').value.trim(); if (!t) { S.toast('نام گروه را بنویسید.', 'error'); return; }
        m.setBusy(true);
        var r = await sb.rpc('chat_create_group', { p_title: t, p_members: Object.keys(chosen) });
        m.setBusy(false);
        if (r.error) { S.toast(S.errMsg(r.error), 'error'); return; }
        m.close(); await loadChats(); go(r.data);
      } },
      { label: 'انصراف', onClick: function (m) { m.close(); } }
    ] });
    w.querySelectorAll('.seg button').forEach(function (b) {
      b.onclick = function () { tab = b.dataset.t; w.querySelectorAll('.seg button').forEach(function (x) { x.classList.toggle('on', x === b); }); draw(); };
    });
    draw();
  }

  async function removeLocked() {
    var c = st.curChat; if (!c) return;
    if (!await S.confirmBox('گفتگوی «' + c.title + '» با همه‌ی پیام‌ها و فایل‌هایش برای همیشه حذف شود؟', { title: 'حذف گفتگو', danger: true, okText: 'حذف گفتگو' })) return;
    var r = await sb.rpc('chat_remove', { p_chat: c.id }); if (r.error) { S.toast(S.errMsg(r.error), 'error'); return; }
    S.toast('گفتگو حذف شد.', 'success'); await leftChat();
  }
  /* ---------- اطلاعات گفتگو ---------- */
  async function infoDialog() {
    var c = st.curChat; if (!c) return;
    var w = document.createElement('div');
    if (c.kind === 'support') {
      w.innerHTML = '<div class="info-top">' + chatAv(c, 'lg') + '<h3>' + esc(c.title) + '</h3><p dir="auto">' + esc(c.sub || '') + '</p></div>' +
        (c.locked ? '<p class="muted" style="font-size:12.5px;line-height:2">این کاربر حذف شده است؛ گفتگو قفل است و فقط تاریخچه‌ی آن باقی مانده.</p>' :
        '<p class="muted" style="font-size:12.5px;line-height:2">این گفتگوی پشتیبانی است؛ پیام‌های این کاربر برای همه‌ی کارمندان دیده می‌شود و هر کارمندی می‌تواند پاسخ دهد.</p>' +
        '<a class="btn wide" style="margin-top:12px" href="employee_dashboard.html#/people">' + ic('users') + '<span>مدیریت کاربر در بخش «افراد»</span></a>') +
        (c.locked ? '<button class="btn danger wide" id="rmL" type="button" style="margin-top:12px">' + ic('trash') + '<span>حذف این گفتگو</span></button>' : '');
      var mi0 = S.modal({ title: 'اطلاعات کاربر', body: w, footer: false, focus: false });
      var rl = w.querySelector('#rmL'); if (rl) rl.onclick = function () { mi0.close(); removeLocked(); };
      return;
    }
    if (c.kind === 'direct') {
      w.innerHTML = '<div class="info-top">' + chatAv(c, 'lg') + '<h3>' + esc(c.title) + '</h3><p>' + (c.locked ? 'این همکار حذف شده است؛ گفتگو قفل است.' : 'گفتگوی خصوصی بین شما و این همکار') + '</p></div>' +
        (c.locked ? '<button class="btn danger wide" id="rmL" type="button">' + ic('trash') + '<span>حذف این گفتگو</span></button>' : '');
      var mi1 = S.modal({ title: 'اطلاعات گفتگو', body: w, footer: false, focus: false });
      var rl1 = w.querySelector('#rmL'); if (rl1) rl1.onclick = function () { mi1.close(); removeLocked(); };
      return;
    }
    var mi = S.modal({ title: 'اطلاعات گروه', body: w, footer: false, focus: false });
    async function draw() {
      var r = await sb.rpc('chat_members_info', { p_chat: c.id }); if (r.error) { w.innerHTML = esc(S.errMsg(r.error)); return; }
      var mem = r.data || [], meRow = mem.find(function (x) { return x.user_id === st.me.id; }), admin = !!(meRow && meRow.is_admin);
      w.innerHTML = '<div class="info-top">' + avatar(c.title, 'group', 'lg') + '<h3>' + esc(c.title) + '</h3><p>' + fa(mem.length) + ' عضو</p></div>' +
        (admin ? '<div class="field"><label>نام گروه</label><div style="display:flex;gap:8px"><input id="rn" maxlength="80" value="' + esc(c.title) + '"><button class="btn" id="rnB" type="button">' + ic('check') + '<span>ذخیره</span></button></div></div>' : '') +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin:6px 0"><b>اعضا</b>' + (admin ? '<button class="btn sm" id="addM" type="button">' + ic('userplus') + '<span>افزودن عضو</span></button>' : '') + '</div><div id="ml"></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><button class="btn danger" id="leave" type="button">' + ic('logout') + '<span>ترک گروه</span></button>' + (admin ? '<button class="btn danger" id="delG" type="button">' + ic('trash') + '<span>حذف گروه</span></button>' : '') + '</div>';
      var ml = w.querySelector('#ml');
      mem.forEach(function (p) {
        var row = el('<div class="mem">' + avatar(p.name, 'user', 'sm', p.user_id, p.role) + '<div class="who3"><b>' + esc(p.name) + (p.user_id === st.me.id ? ' (شما)' : '') + '</b><span>' + (p.is_admin ? 'مدیر گروه' : 'عضو') + '</span></div></div>');
        if (admin && p.user_id !== st.me.id) {
          var a = el('<button type="button" class="btn icon sm ghost" title="' + (p.is_admin ? 'برداشتن از مدیریت' : 'مدیر کردن') + '">' + ic('shield') + '</button>');
          a.onclick = async function () { var q = await sb.rpc('chat_set_admin', { p_chat: c.id, p_user: p.user_id, p_admin: !p.is_admin }); if (q.error) S.toast(S.errMsg(q.error), 'error'); draw(); };
          var x = el('<button type="button" class="btn icon sm ghost" title="حذف از گروه">' + ic('close') + '</button>');
          x.onclick = async function () {
            if (!await S.confirmBox('«' + p.name + '» از گروه حذف شود؟', { danger: true, okText: 'حذف' })) return;
            var q = await sb.rpc('chat_remove_member', { p_chat: c.id, p_user: p.user_id }); if (q.error) S.toast(S.errMsg(q.error), 'error'); await loadChats(); draw();
          };
          row.appendChild(a); row.appendChild(x);
        }
        ml.appendChild(row);
      });
      if (admin) {
        w.querySelector('#rnB').onclick = async function () {
          var q = await sb.rpc('chat_rename', { p_chat: c.id, p_title: w.querySelector('#rn').value }); if (q.error) { S.toast(S.errMsg(q.error), 'error'); return; }
          S.toast('ذخیره شد.', 'success'); await loadChats(); renderHead(); draw();
        };
        w.querySelector('#addM').onclick = function () { addMembersDialog(c, mem, function () { loadChats().then(function () { renderHead(); draw(); }); }); };
        w.querySelector('#delG').onclick = async function () {
          if (!await S.confirmBox('گروه «' + c.title + '» با همه‌ی پیام‌هایش برای همیشه حذف شود؟', { title: 'حذف گروه', danger: true, okText: 'حذف گروه' })) return;
          var q = await sb.rpc('chat_delete', { p_chat: c.id }); if (q.error) { S.toast(S.errMsg(q.error), 'error'); return; }
          mi.close(); leftChat();
        };
      }
      w.querySelector('#leave').onclick = async function () {
        if (!await S.confirmBox('از گروه «' + c.title + '» خارج می‌شوید؟', { title: 'ترک گروه', danger: true, okText: 'ترک گروه' })) return;
        var q = await sb.rpc('chat_leave', { p_chat: c.id }); if (q.error) { S.toast(S.errMsg(q.error), 'error'); return; }
        mi.close(); leftChat();
      };
    }
    draw();
  }
  async function leftChat() { await loadChats(); showEmptyMain(); st.opts.onBack && st.opts.onBack(); }
  async function addMembersDialog(c, mem, done) {
    var have = {}; mem.forEach(function (p) { have[p.user_id] = true; });
    var people; try { people = (await employees()).filter(function (p) { return !have[p.id]; }); } catch (e) { S.toast(S.errMsg(e), 'error'); return; }
    var w = document.createElement('div'), chosen = {};
    w.innerHTML = '<div class="pick" id="pl"></div>'; pickRows(w.querySelector('#pl'), people, chosen, false);
    S.modal({ title: 'افزودن عضو', body: w, actions: [
      { label: 'افزودن', cls: 'primary', icon: 'plus', onClick: async function (m) {
        var ids = Object.keys(chosen); if (!ids.length) { S.toast('کسی انتخاب نشده است.', 'error'); return; }
        m.setBusy(true); var r = await sb.rpc('chat_add_members', { p_chat: c.id, p_members: ids }); m.setBusy(false);
        if (r.error) { S.toast(S.errMsg(r.error), 'error'); return; }
        m.close(); done();
      } }, { label: 'انصراف', onClick: function (m) { m.close(); } }
    ] });
  }

  /* ---------- شمارنده‌ی خوانده‌نشده برای بقیه‌ی صفحه‌ها ---------- */
  function watch(cb) {
    watchCb = cb; clearInterval(watchT);
    async function tick() {
      if (document.hidden || st) return;       // وقتی پیام‌رسان باز است خودش به‌روز می‌کند
      var r = await sb.rpc('unread_total'); if (!r.error) setTotal(Number(r.data) || 0);
    }
    tick(); watchT = setInterval(tick, 9000);
    var off = sb.realtime.on(function () { setTimeout(tick, 80); });
    return function () { clearInterval(watchT); watchCb = null; off(); };
  }

  window.SHN.chat = {
    mount: mount, unmount: unmount, open: function (id) { return st ? open(id) : null; },
    showEmpty: function () { if (st) showEmptyMain(); },
    active: function () { return !!st; }, watch: watch, total: function () { return lastTotal; }
  };
})();
