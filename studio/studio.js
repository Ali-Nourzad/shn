/* S.H.N Studio - vanilla JS front-end. No dependencies. */
(function () {
'use strict';

/* ==========================================================================
   1. Utilities
   ========================================================================== */
var $ = function (s, r) { return (r || document).querySelector(s); };
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function addKids(n, kids) {
  for (var i = 0; i < kids.length; i++) {
    var k = kids[i];
    if (k == null || k === false) continue;
    if (Array.isArray(k)) addKids(n, k);
    else n.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
  }
}
function el(tag, props) {
  var n = document.createElement(tag);
  if (props) {
    for (var k in props) {
      var v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
      else if (k === 'value') n.value = v;
      else if (k === 'checked' || k === 'disabled') n[k] = true;
      else n.setAttribute(k, v === true ? '' : v);
    }
  }
  addKids(n, Array.prototype.slice.call(arguments, 2));
  return n;
}
function icon(name, cls) {
  var s = document.createElement('span');
  s.style.display = 'inline-flex';
  s.innerHTML = '<svg class="ic ' + (cls || '') + '" aria-hidden="true" focusable="false"><use href="#i-' + name + '"/></svg>';
  return s.firstChild;
}
function btn(label, o) {
  o = o || {};
  var b = el('button', {
    type: 'button', class: 'btn ' + (o.cls || ''), title: o.title, 'aria-label': o.aria || o.title || (label || undefined),
    onclick: o.onclick, disabled: o.disabled
  });
  if (o.icon) b.appendChild(icon(o.icon));
  if (label) b.appendChild(el('span', { text: label }));
  return b;
}
function iconBtn(name, label, onclick, cls) {
  return el('button', { type: 'button', class: 'btn icon ' + (cls || ''), title: label, 'aria-label': label, onclick: onclick }, icon(name));
}
function fa(n) {
  if (n == null || n === '' || isNaN(Number(n))) return '-';
  return Number(n).toLocaleString('fa-IR');
}
function fmtBytes(n) {
  n = Number(n);
  if (!isFinite(n)) return '-';
  var u = ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت', 'ترابایت'], i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return n.toLocaleString('fa-IR', { maximumFractionDigits: i ? 1 : 0 }) + ' ' + u[i];
}
function fmtDate(s) {
  if (!s) return '-';
  var d = new Date(s);
  if (isNaN(d)) return String(s);
  try { return d.toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return d.toLocaleString(); }
}
function fmtUptime(sec) {
  sec = Number(sec) || 0;
  var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60);
  var out = [];
  if (d) out.push(fa(d) + ' روز');
  if (h) out.push(fa(h) + ' ساعت');
  if (!d) out.push(fa(m) + ' دقیقه');
  return out.join(' و ');
}
function lsGet(k, def) { try { var v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
function debounce(fn, ms) { var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); }; }
function copyText(text) {
  function done(ok) { toast(ok ? 'کپی شد' : 'کپی انجام نشد', ok ? 'ok' : 'err'); return ok; }
  if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(function () { return done(true); }, function () { return legacy(); });
  }
  return Promise.resolve(legacy());
  function legacy() {
    var ta = el('textarea', { style: { position: 'fixed', opacity: '0', top: '0' } });
    ta.value = text; document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove(); return done(ok);
  }
}
function saveBlob(name, blob) {
  var a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function jsonSafe(v) { try { return JSON.stringify(v, null, 2); } catch (e) { return String(v); } }

/* toast */
function toast(msg, kind) {
  var box = $('#toasts');
  var t = el('div', { class: 'toast ' + (kind || 'ok'), role: kind === 'err' ? 'alert' : 'status' },
    icon(kind === 'err' ? 'alert' : 'check'), el('span', { text: msg }));
  box.appendChild(t);
  setTimeout(function () { t.remove(); }, kind === 'err' ? 6500 : 2600);
}

/* modal */
var modalStack = [];
function openModal(o) {
  var prevFocus = document.activeElement;
  var m = { closed: false };
  var close = function (result) {
    if (m.closed) return; m.closed = true;
    back.remove();
    modalStack = modalStack.filter(function (x) { return x !== m; });
    if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* ignore */ } }
    if (o.onClose) o.onClose(result);
  };
  var head = el('div', { class: 'modal-head' }, el('h3', { id: 'mh' + Date.now(), text: o.title || '' }),
    iconBtn('x', 'بستن', function () { close(); }, 'ghost sm'));
  var box = el('div', { class: 'modal' + (o.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title || 'پنجره' },
    head, el('div', { class: 'modal-body' }, o.body), o.footer ? el('div', { class: 'modal-foot' }, o.footer) : null);
  var back = el('div', { class: 'modal-back', onmousedown: function (e) { if (e.target === back) close(); } }, box);
  document.body.appendChild(back);
  m.el = box; m.close = close; modalStack.push(m);
  var f = box.querySelector('[autofocus],input:not([type=checkbox]):not([disabled]),textarea,select') || box.querySelector('.modal-foot .btn');
  if (f) setTimeout(function () { try { f.focus(); } catch (e) { /* ignore */ } }, 20);
  return m;
}
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') {
    if (popEl) { closePopover(); return; }
    var m = modalStack[modalStack.length - 1];
    if (m) { m.close(); e.stopPropagation(); }
  }
});
function confirmDlg(o) {
  return new Promise(function (resolve) {
    var settled = false;
    var m;
    var ok = btn(o.okText || 'تأیید', { cls: o.danger ? 'solid-danger' : 'primary', onclick: function () { settled = true; m.close(true); } });
    var cancel = btn('انصراف', { onclick: function () { m.close(false); } });
    m = openModal({
      title: o.title || 'تأیید', body: el('div', null, el('p', { style: { margin: '0 0 6px' }, text: o.message || '' }), o.extra || null),
      footer: [ok, cancel], onClose: function (r) { resolve(settled && r === true); }
    });
    setTimeout(function () { cancel.focus(); }, 30);
  });
}

/* popover */
var popEl = null, popCleanup = null;
function closePopover() {
  if (popEl) { popEl.remove(); popEl = null; }
  if (popCleanup) { popCleanup(); popCleanup = null; }
}
function openPopover(anchor, content) {
  closePopover();
  var p = el('div', { class: 'popover', role: 'dialog' }, content);
  document.body.appendChild(p);
  var r = anchor.getBoundingClientRect(), pw = p.offsetWidth, ph = p.offsetHeight;
  var left = document.documentElement.dir === 'rtl' ? r.right - pw : r.left;
  left = Math.max(8, Math.min(left, window.innerWidth - pw - 8));
  var top = r.bottom + 6;
  if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 6);
  p.style.left = left + 'px'; p.style.top = top + 'px';
  popEl = p;
  var onDown = function (e) { if (!p.contains(e.target) && !anchor.contains(e.target)) closePopover(); };
  setTimeout(function () { document.addEventListener('mousedown', onDown, true); }, 0);
  popCleanup = function () { document.removeEventListener('mousedown', onDown, true); };
  var f = p.querySelector('input,select'); if (f) f.focus();
  return p;
}

/* ==========================================================================
   2. Theme
   ========================================================================== */
function effectiveTheme() {
  var t = document.documentElement.getAttribute('data-theme');
  if (t) return t;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
function initTheme() {
  var t = null;
  try { t = localStorage.getItem('studio-theme'); } catch (e) { /* ignore */ }
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
}
function toggleTheme(btnEl) {
  var n = effectiveTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', n);
  try { localStorage.setItem('studio-theme', n); } catch (e) { /* ignore */ }
  if (btnEl) paintThemeBtn(btnEl);
}
function paintThemeBtn(b) {
  clear(b);
  var dark = effectiveTheme() === 'dark';
  b.appendChild(icon(dark ? 'sun' : 'moon'));
  b.title = dark ? 'تم روشن' : 'تم تیره';
  b.setAttribute('aria-label', b.title);
}
initTheme();

/* ==========================================================================
   3. Auth + API
   ========================================================================== */
var AUTH_KEY = 'shn-auth';
function ApiError(msg, status, auth, data) { this.message = msg; this.status = status; this.auth = !!auth; this.data = data; }
ApiError.prototype = Object.create(Error.prototype);
function getAuth() {
  try { var a = JSON.parse(localStorage.getItem(AUTH_KEY)); return a && a.access_token ? a : null; } catch (e) { return null; }
}
function setAuth(a) { try { localStorage.setItem(AUTH_KEY, JSON.stringify(a)); } catch (e) { /* ignore */ } }
var refreshing = null;
function refreshToken() {
  if (refreshing) return refreshing;
  var p = (function () {
    var a = getAuth();
    if (!a || !a.refresh_token) return Promise.reject(new ApiError('نشست یافت نشد', 401, true));
    return fetch('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: a.refresh_token })
    }).then(function (r) {
      if (!r.ok) throw new ApiError('نشست منقضی شده است', 401, true);
      return r.json();
    }).then(function (d) {
      var now = Math.floor(Date.now() / 1000);
      var n = Object.assign({}, a, {
        access_token: d.access_token, refresh_token: d.refresh_token || a.refresh_token,
        expires_at: d.expires_at || (now + (d.expires_in || 3600)), user: d.user || a.user
      });
      setAuth(n); return n;
    });
  })();
  refreshing = p;
  var clr = function () { refreshing = null; };
  p.then(clr, clr);
  return p;
}
function ensureFresh() {
  var a = getAuth();
  if (!a) { showScreen('login'); return Promise.reject(new ApiError('وارد نشده‌اید', 401, true)); }
  if (a.expires_at && a.expires_at - 60 < Date.now() / 1000) {
    return refreshToken().catch(function (e) { showScreen('login'); throw e; });
  }
  return Promise.resolve(a);
}
function token() { var a = getAuth(); return a ? a.access_token : ''; }
function netErr() { return new ApiError('خطای شبکه؛ اتصال اینترنت را بررسی کنید.', 0); }

function api(path, o) {
  o = o || {};
  var attempt = 0;
  function run() {
    return ensureFresh().then(function (a) {
      var h = { Authorization: 'Bearer ' + a.access_token }, payload;
      if (o.body !== undefined) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(o.body); }
      return fetch(path, { method: o.method || (o.body !== undefined ? 'POST' : 'GET'), headers: h, body: payload }).catch(function () { throw netErr(); });
    }).then(function (res) {
      if (res.status === 401) {
        if (attempt++ === 0) return refreshToken().then(run, function () { showScreen('login'); throw new ApiError('نشست منقضی شده است', 401, true); });
        showScreen('login'); throw new ApiError('نشست منقضی شده است', 401, true);
      }
      return res.text().then(function (txt) {
        var data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { /* not json */ }
        if (!res.ok) throw new ApiError((data && data.error) || ('خطا در درخواست (' + res.status + ')'), res.status, false, data);
        return data;
      });
    });
  }
  return run();
}
function fail(e) { if (e && e.auth) return; toast((e && e.message) || 'خطای ناشناخته', 'err'); }
function fileUrl(bucket, name, dl) {
  return window.SHN_PUBURL('files/' + bucket + '/' + name);
}
function openDownload(url) {
  if (url.indexOf('/studio/api/export') >= 0) {
    fetch('/studio/api/export', { headers: { Authorization: 'Bearer ' + token() } }).then(function (r) { return r.blob(); }).then(function (b) {
      var u = URL.createObjectURL(b), x = el('a', { href: u, download: 'shn-export.json' }); document.body.appendChild(x); x.click(); x.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000);
    }).catch(function (e) { toast('دانلود ناموفق بود', 'err'); });
    return;
  }
  var a = el('a', { href: url, download: '', target: '_blank', rel: 'noopener' }); document.body.appendChild(a); a.click(); a.remove();
}

/* ==========================================================================
   4. State, shell
   ========================================================================== */
var me = null, tables = [], isRoot = false;
var viewCleanup = null;
var $app = $('#app'), shell, $view, $side;
var treeFilter = '', collapsed = {};

function showScreen(kind, msg) {
  closePopover();
  modalStack.slice().forEach(function (m) { m.close(); });
  shell = null;
  var cfg = {
    login: { ic: 'lock', h: 'ورود لازم است', p: 'برای استفاده از مدیریت داده‌ها ابتدا وارد حساب کاربری خود شوید.', a: [['رفتن به صفحه ورود', '/', true]] },
    forbidden: { ic: 'lock', h: 'دسترسی ندارید', p: 'حساب شما اجازه ورود به بخش مدیریت داده‌ها را ندارد.', a: [['بازگشت به پنل', '/employee_dashboard.html', true], ['صفحه اصلی', '/', false]], bad: true },
    error: { ic: 'alert', h: 'خطا در بارگذاری', p: msg || 'ارتباط با سرور برقرار نشد.', a: [['تلاش دوباره', null, true]], bad: true }
  }[kind];
  clear($app).appendChild(el('div', { class: 'screen' }, el('div', { class: 'box' + (cfg.bad ? ' bad' : ''), role: 'alert' },
    icon(cfg.ic), el('h1', { text: cfg.h }), el('p', { text: cfg.p }),
    el('div', { class: 'btns' }, cfg.a.map(function (x) {
      return x[1] ? el('a', { class: 'btn' + (x[2] ? ' primary' : ''), href: x[1], text: x[0] })
        : el('button', { type: 'button', class: 'btn primary', text: x[0], onclick: function () { location.reload(); } });
    })))));
}

function buildShell() {
  var themeBtn = el('button', { type: 'button', class: 'btn icon ghost' });
  paintThemeBtn(themeBtn);
  themeBtn.addEventListener('click', function () { toggleTheme(themeBtn); });
  var menuBtn = el('button', { type: 'button', class: 'btn icon ghost menu-btn', 'aria-label': 'منو', onclick: function () { shell.classList.toggle('drawer-open'); } }, icon('menu'));
  var roleName = isRoot ? 'مدیر اصلی' : 'کارمند اصلی';
  var top = el('header', { class: 'topbar' },
    menuBtn,
    el('div', { class: 'brand' }, icon('logo'), el('span', { class: 't', text: 'مدیریت داده‌ها · س.ح.ن' })),
    el('div', { class: 'spacer' }),
    el('span', { class: 'hide-sm', style: { color: 'var(--muted)', fontSize: '13px' }, text: me.name || '' }),
    el('span', { class: 'badge ' + (isRoot ? 'green' : 'blue'), text: roleName }),
    themeBtn,
    el('a', { class: 'btn sm', href: '/employee_dashboard.html', 'aria-label': 'بازگشت به پنل' }, icon('back'), el('span', { class: 'hide-sm', text: 'بازگشت به پنل' })));
  $side = el('nav', { class: 'sidebar', 'aria-label': 'منوی اصلی' });
  $view = el('main', { class: 'main', id: 'main' });
  shell = el('div', { class: 'shell' }, top,
    el('div', { class: 'body' }, $side, $view), el('div', { class: 'scrim', onclick: function () { shell.classList.remove('drawer-open'); } }));
  clear($app).appendChild(shell);
}

function loadTables() {
  return api('/studio/api/tables').then(function (t) { tables = t || []; renderSide(); }).catch(function (e) { fail(e); });
}
function navLink(href, ic, label, key) {
  return el('a', { class: 'nav-item', href: href, 'data-key': key }, icon(ic), el('span', { class: 'name', text: label }));
}
function renderSide() {
  if (!$side) return;
  var keepScroll = $side.firstChild ? $side.firstChild.scrollTop : 0;
  clear($side);
  var sc = el('div', { class: 'side-scroll' });
  sc.appendChild(el('div', { class: 'nav-label', text: 'عمومی' }));
  sc.appendChild(navLink('#/overview', 'home', 'نمای کلی', 'overview'));
  if (isRoot) sc.appendChild(navLink('#/sql', 'terminal', 'ویرایشگر SQL', 'sql'));
  sc.appendChild(navLink('#/storage', 'folder', 'فایل‌ها', 'storage'));
  if (isRoot) sc.appendChild(navLink('#/backups', 'archive', 'پشتیبان‌گیری', 'backups'));
  sc.appendChild(el('div', { class: 'nav-label', text: 'جدول‌ها' }));
  var s = el('div', { class: 'side-search' }, icon('search'),
    el('input', { type: 'search', placeholder: 'فیلتر جدول‌ها…', 'aria-label': 'فیلتر جدول‌ها', value: treeFilter, oninput: function (e) { treeFilter = e.target.value; renderTree(); } }));
  sc.appendChild(s);
  sc.appendChild(el('div', { id: 'tree' }));
  $side.appendChild(sc);
  renderTree();
  sc.scrollTop = keepScroll;
  markActive();
}
function renderTree() {
  var tree = $('#tree'); if (!tree) return;
  clear(tree);
  var q = treeFilter.trim().toLowerCase(), groups = {}, order = [];
  tables.forEach(function (t) {
    if (q && (t.schema + '.' + t.name).toLowerCase().indexOf(q) < 0) return;
    if (!groups[t.schema]) { groups[t.schema] = []; order.push(t.schema); }
    groups[t.schema].push(t);
  });
  if (!order.length) { tree.appendChild(el('div', { class: 'nav-label', text: tables.length ? 'نتیجه‌ای یافت نشد' : 'جدولی وجود ندارد' })); return; }
  order.sort(function (a, b) { return (a === 'public' ? -1 : b === 'public' ? 1 : a.localeCompare(b)); });
  order.forEach(function (sch) {
    var open = !collapsed[sch] || q;
    tree.appendChild(el('button', {
      type: 'button', class: 'schema-head', 'aria-expanded': open ? 'true' : 'false',
      onclick: function () { collapsed[sch] = !collapsed[sch]; renderTree(); markActive(); }
    }, icon('chev-down'), el('span', { text: sch }), el('span', { class: 'cnt', text: fa(groups[sch].length) })));
    if (!open) return;
    groups[sch].forEach(function (t) {
      tree.appendChild(el('a', { class: 'nav-item tbl-item', href: tableHref(t.schema, t.name), 'data-key': 'table:' + t.schema + '.' + t.name, title: t.schema + '.' + t.name },
        icon('table'), el('span', { class: 'name', text: t.name }), el('span', { class: 'cnt', text: fa(t.rows) })));
    });
  });
}
function tableHref(s, n) { return '#/tables/' + encodeURIComponent(s) + '/' + encodeURIComponent(n); }
function markActive() {
  var key = currentKey;
  Array.prototype.forEach.call(document.querySelectorAll('.nav-item[data-key]'), function (a) {
    var on = a.getAttribute('data-key') === key;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

/* ==========================================================================
   5. Router
   ========================================================================== */
var currentKey = '';
function parseHash() {
  var h = location.hash.replace(/^#\/?/, '');
  return h.split('/').filter(Boolean).map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } });
}
function route() {
  if (!shell) return;
  var p = parseHash(), page = p[0] || 'overview';
  if (viewCleanup) { try { viewCleanup(); } catch (e) { /* ignore */ } viewCleanup = null; }
  closePopover();
  shell.classList.remove('drawer-open');
  clear($view);
  if ((page === 'sql' || page === 'backups') && !isRoot) { page = 'overview'; location.replace('#/overview'); }
  if (page === 'tables' && p[1] && p[2]) { currentKey = 'table:' + p[1] + '.' + p[2]; viewCleanup = viewTable(p[1], p[2]) || null; }
  else if (page === 'tables') { currentKey = 'tables'; viewTableList(); }
  else if (page === 'sql') { currentKey = 'sql'; viewCleanup = viewSql() || null; }
  else if (page === 'storage') { currentKey = 'storage'; viewStorage(); }
  else if (page === 'backups') { currentKey = 'backups'; viewBackups(); }
  else { currentKey = 'overview'; viewOverview(); }
  markActive();
  document.title = 'مدیریت داده‌ها · س.ح.ن';
}
window.addEventListener('hashchange', route);

function scrollView(children) {
  var d = el('div', { class: 'view-scroll' }, children);
  $view.appendChild(d); return d;
}
function pageHead(title, sub, actions) {
  return el('div', { class: 'page-head' }, el('h1', { text: title }), sub ? el('span', { class: 'sub', text: sub }) : null, el('div', { class: 'spacer' }), actions || null);
}
function emptyState(ic, title, text) {
  return el('div', { class: 'empty' }, icon(ic), el('b', { text: title }), text ? el('span', { text: text }) : null);
}

/* ==========================================================================
   6. Overview
   ========================================================================== */
function viewOverview() {
  var host = scrollView([pageHead('نمای کلی', 'وضعیت پایگاه‌داده و فایل‌ها'), el('div', { class: 'cards' }, [1, 2, 3, 4].map(function () {
    return el('div', { class: 'card' }, el('div', { class: 'skel' }, el('i', { style: { width: '50%' } })), el('div', { class: 'skel', style: { marginTop: '12px' } }, el('i', { style: { width: '80%', height: '20px' } })));
  }))]);
  api('/studio/api/info').then(function (d) {
    if (currentKey !== 'overview') return;
    var c = d.counts || {};
    var cards = [
      ['database', 'حجم پایگاه‌داده', d.dbSize || '-', true],
      ['folder', 'حجم فایل‌ها', d.storageSize || '-', true],
      ['user', 'کاربران', fa(c.users)],
      ['file', 'صفحه‌ها', fa(c.pages)],
      ['terminal', 'پیام‌ها', fa(c.messages)],
      ['archive', 'فایل‌ها', fa(c.files)],
      ['history', 'مدت فعالیت سرور', fmtUptime(d.uptimeSec)]
    ];
    var cardEls = cards.map(function (x) {
      return el('div', { class: 'card' }, el('div', { class: 'lbl' }, icon(x[0]), x[1]), el('div', { class: 'val' + (x[3] ? ' ' : ''), dir: x[3] ? 'ltr' : null, style: x[3] ? { textAlign: 'right' } : null, text: x[2] }));
    });
    var pgShort = String(d.version || '-').split(' ').slice(0, 2).join(' ');
    cardEls.push(el('div', { class: 'card' }, el('div', { class: 'lbl' }, icon('database'), 'نسخه PostgreSQL'), el('div', { class: 'val sm', title: d.version || '', text: pgShort })));
    cardEls.push(el('div', { class: 'card' }, el('div', { class: 'lbl' }, icon('terminal'), 'نسخه Node'), el('div', { class: 'val sm', text: d.nodeVersion || '-' })));
    cardEls.push(el('div', { class: 'card' }, el('div', { class: 'lbl' }, icon('folder'), 'پوشه داده'), el('div', { class: 'val sm', title: d.dataDir || '', text: d.dataDir || '-' })));
    var quick = el('div', { class: 'quick' },
      el('a', { href: '#/tables/public/' + encodeURIComponent((tables.filter(function (t) { return t.schema === 'public'; })[0] || { name: '' }).name) }, icon('table'), el('span', null, 'ویرایشگر جدول', el('small', { text: 'مشاهده و ویرایش ردیف‌ها' }))),
      isRoot ? el('a', { href: '#/sql' }, icon('terminal'), el('span', null, 'ویرایشگر SQL', el('small', { text: 'اجرای کوئری دلخواه' }))) : null,
      el('a', { href: '#/storage' }, icon('folder'), el('span', null, 'فایل‌ها', el('small', { text: 'مرور، پیش‌نمایش و بارگذاری' }))),
      isRoot ? el('a', { href: '#/backups' }, icon('archive'), el('span', null, 'پشتیبان‌گیری', el('small', { text: 'نسخه پشتیبان و خروجی کامل' }))) : null);
    var tabs = tables.slice().sort(function (a, b) { return (b.rows || 0) - (a.rows || 0); }).slice(0, 12);
    var tbl = el('table', { class: 'list-table' }, el('thead', null, el('tr', null, ['جدول', 'ردیف‌ها', 'حجم'].map(function (h) { return el('th', { text: h }); }))),
      el('tbody', null, tabs.map(function (t) {
        return el('tr', null, el('td', null, el('a', { href: tableHref(t.schema, t.name), class: 'mono ltr', text: t.schema + '.' + t.name })), el('td', { text: fa(t.rows) }), el('td', { class: 'td-ltr', text: t.size || '-' }));
      })));
    clear(host).appendChild(el('div', null, pageHead('نمای کلی', 'وضعیت پایگاه‌داده و فایل‌ها',
      btn('بازخوانی', { icon: 'refresh', onclick: function () { loadTables(); route(); } })),
      el('div', { class: 'cards' }, cardEls),
      el('div', { class: 'section' }, el('h2', null, icon('eye'), 'دسترسی سریع'), el('div', { class: 'pad' }, quick)),
      el('div', { class: 'section' }, el('h2', null, icon('table'), 'بزرگ‌ترین جدول‌ها'), tabs.length ? el('div', { class: 'table-wrap' }, tbl) : emptyState('table', 'جدولی وجود ندارد'))));
  }).catch(function (e) { fail(e); clear(host).appendChild(el('div', { class: 'err-box', text: e.message || 'خطا' })); });
}

function viewTableList() {
  var rows = tables.map(function (t) {
    return el('tr', null, el('td', null, el('a', { class: 'mono ltr', href: tableHref(t.schema, t.name), text: t.schema + '.' + t.name })),
      el('td', { text: fa(t.rows) }), el('td', { text: fa((t.columns || []).length) }), el('td', { class: 'td-ltr', text: t.size || '-' }));
  });
  scrollView([pageHead('جدول‌ها', fa(tables.length) + ' جدول'), el('div', { class: 'section' }, rows.length ?
    el('div', { class: 'table-wrap' }, el('table', { class: 'list-table' }, el('thead', null, el('tr', null, ['جدول', 'ردیف‌ها', 'ستون‌ها', 'حجم'].map(function (h) { return el('th', { text: h }); }))), el('tbody', null, rows)))
    : emptyState('table', 'جدولی وجود ندارد'))]);
}

/* ==========================================================================
   7. Cell helpers (types, rendering, viewer)
   ========================================================================== */
var T = {
  json: function (t) { return /^jsonb?$/.test(t) || /^_/.test(t) || /\[\]$/.test(t) || t === 'ARRAY'; },
  bool: function (t) { return t === 'bool' || t === 'boolean'; },
  int: function (t) { return /^(int[248]?|integer|smallint|bigint|serial[248]?|bigserial|smallserial)$/.test(t); },
  num: function (t) { return /^(numeric|decimal|float[48]?|real|double precision|money)/.test(t); },
  text: function (t) { return /^(text|varchar|character varying|char|character|bpchar|citext|name)/.test(t); }
};
var DATA_IMG = /^data:image\/[a-z0-9.+-]+[;,]/i;
function isDataImg(v) { return typeof v === 'string' && DATA_IMG.test(v); }
function valToText(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'object') return jsonSafe(v);
  return String(v);
}
function cellShort(v) {
  if (v !== null && typeof v === 'object') { try { return JSON.stringify(v); } catch (e) { return String(v); } }
  return String(v);
}
function paintCell(td, col, v) {
  clear(td);
  td.classList.toggle('txt', !!(col && T.text(col.type)));
  if (v === null || v === undefined) { td.appendChild(el('span', { class: 'null', text: 'NULL' })); return; }
  if (isDataImg(v)) { td.appendChild(el('img', { class: 'thumb', src: v, alt: 'تصویر', loading: 'lazy' })); td.appendChild(document.createTextNode(' ')); td.appendChild(el('span', { class: 'null', text: 'image' })); return; }
  if (typeof v === 'boolean') { td.appendChild(el('span', { class: v ? 'bool-t' : 'bool-f', text: String(v) })); return; }
  var s = cellShort(v);
  if (s.length > 300) s = s.slice(0, 300) + '…';
  td.textContent = s;
  td.setAttribute('dir', col && T.text(col.type) && typeof v === 'string' ? 'auto' : 'ltr');
  td.setAttribute('title', s.length > 80 ? s.slice(0, 200) : '');
}
function showViewer(title, v) {
  var body;
  if (isDataImg(v)) {
    body = el('img', { class: 'viewer-img', src: v, alt: title });
  } else {
    var txt = v === null || v === undefined ? 'NULL' : (typeof v === 'object' ? jsonSafe(v) : String(v));
    if (typeof v === 'string' && /^\s*[\[{]/.test(v)) { try { txt = JSON.stringify(JSON.parse(v), null, 2); } catch (e) { /* keep */ } }
    body = el('pre', { class: 'viewer', dir: 'auto', text: txt });
  }
  var copy = v === null || v === undefined ? 'NULL' : (isDataImg(v) ? v : (typeof v === 'object' ? jsonSafe(v) : String(v)));
  var m = openModal({ title: title, wide: true, body: body, footer: [btn('کپی', { icon: 'copy', cls: 'primary', onclick: function () { copyText(copy); } }), btn('بستن', { onclick: function () { m.close(); } })] });
}
function parseInput(col, raw, isNull) {
  if (isNull) return null;
  var t = col.type;
  if (T.json(t)) {
    if (raw.trim() === '') return null;
    try { return JSON.parse(raw); } catch (e) { throw new Error('مقدار JSON معتبر نیست: ' + e.message); }
  }
  if (T.bool(t)) { return raw === 'true' ? true : raw === 'false' ? false : null; }
  if (T.int(t) || T.num(t)) {
    var s = raw.trim(); if (s === '') return null;
    if (isNaN(Number(s))) throw new Error('مقدار عددی معتبر نیست: ' + s);
    return (Math.abs(Number(s)) > 9007199254740991 || s.replace(/[-.]/g, '').length > 15) ? s : Number(s);
  }
  if (T.text(t)) return raw;
  return raw.trim() === '' ? null : raw;
}
function rawForEdit(col, v) {
  if (v === null || v === undefined) return '';
  if (T.json(col.type)) return jsonSafe(v);
  return String(v);
}
function sameValue(a, b) {
  if (a === b) return true;
  if (a !== null && b !== null && typeof a === 'object') return JSON.stringify(a) === JSON.stringify(b);
  if (a !== null && b !== null && (typeof a === 'number' || typeof b === 'number')) return String(a) === String(b);
  return false;
}
/* builds an input control for a column; returns {node, get(), isNull(), setNull(b), onTouch} */
function fieldControl(col, initial, opts) {
  opts = opts || {};
  var t = col.type, nullState = initial === null || initial === undefined ? !!opts.startNull : false, input, touched = false, onTouch = opts.onTouch || function () {};
  if (T.bool(t)) {
    input = el('select', { 'aria-label': col.name }, [['', opts.insert ? '— (پیش‌فرض/خالی)' : '—'], ['true', 'true'], ['false', 'false']].map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
    input.value = initial === true ? 'true' : initial === false ? 'false' : '';
  } else if (T.text(t) || T.json(t)) {
    input = el('textarea', { 'aria-label': col.name, rows: 2, spellcheck: 'false', dir: T.text(t) ? 'auto' : 'ltr' });
    input.value = rawForEdit(col, initial);
    if (opts.placeholder) input.placeholder = opts.placeholder;
  } else {
    input = el('input', { type: 'text', 'aria-label': col.name, spellcheck: 'false', autocomplete: 'off' });
    input.value = rawForEdit(col, initial);
    if (opts.placeholder) input.placeholder = opts.placeholder;
  }
  var nullBtn = el('button', {
    type: 'button', class: 'btn sm', 'aria-pressed': 'false', title: 'مقدار NULL (متفاوت از رشته خالی)', text: 'NULL',
    onclick: function () { setNull(!nullState); touched = true; onTouch(); }
  });
  function setNull(b) { nullState = b; nullBtn.setAttribute('aria-pressed', b ? 'true' : 'false'); input.disabled = b; }
  setNull(nullState);
  input.addEventListener('input', function () { touched = true; onTouch(); });
  input.addEventListener('change', function () { touched = true; onTouch(); });
  var node = el('div', { class: opts.cls || 'row' }, input, col.nullable !== false ? nullBtn : null);
  return {
    node: node, input: input, isNull: function () { return nullState; }, touched: function () { return touched; },
    value: function () { return parseInput(col, input.value, nullState); }, raw: function () { return input.value; }
  };
}

/* ==========================================================================
   8. Table editor
   ========================================================================== */
var OPS = [['eq', '='], ['neq', '≠'], ['gt', '>'], ['gte', '≥'], ['lt', '<'], ['lte', '≤'], ['like', 'شامل (like)'], ['isnull', 'خالی است (NULL)'], ['notnull', 'خالی نیست']];
var OP_SYM = { eq: '=', neq: '!=', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', isnull: 'is null', notnull: 'not null' };
var tableStates = {};

function viewTable(schema, name) {
  var meta = tables.filter(function (t) { return t.schema === schema && t.name === name; })[0];
  if (!meta) {
    scrollView([pageHead('جدول یافت نشد', schema + '.' + name), emptyState('table', 'این جدول وجود ندارد', 'از فهرست کنار صفحه یک جدول انتخاب کنید.')]);
    return;
  }
  var key = schema + '.' + name;
  var ts = tableStates[key] || (tableStates[key] = { page: 1, pageSize: 50, sort: null, search: '', filters: [], hidden: {}, req: 0 });
  ts.rows = []; ts.total = 0; ts.selected = {}; ts.loading = true; ts.err = null; ts.editTd = null;
  var cols = meta.columns || [];
  var pk = meta.pk || [];
  var canWrite = isRoot && pk.length > 0;
  var dead = false;

  function pkOf(row) { var o = {}; pk.forEach(function (k) { o[k] = row[k]; }); return o; }
  function rowKey(row) { return JSON.stringify(pk.map(function (k) { return row[k]; })); }
  function visCols() { return cols.filter(function (c) { return !ts.hidden[c.name]; }); }

  /* --- toolbar --- */
  var titleEl = el('h1', null, el('span', { class: 'sch', text: schema + '.' }), el('span', { text: name }), el('span', { class: 'badge', id: 'tcount' }));
  var searchInput = el('input', { type: 'search', placeholder: 'جستجو در همه ستون‌های متنی…', 'aria-label': 'جستجو', value: ts.search });
  searchInput.addEventListener('input', debounce(function () { ts.search = searchInput.value.trim(); ts.page = 1; load(); }, 350));
  var chipsBox = el('div', { class: 'chips' });
  var filterBtn = btn('فیلتر', { icon: 'filter', onclick: function () { openFilterPop(filterBtn); } });
  var colBtn = btn('ستون‌ها', { icon: 'columns', onclick: function () { openColsPop(colBtn); } });
  var refreshBtn = btn('', { icon: 'refresh', title: 'بازخوانی', cls: 'icon', onclick: function () { load(); } });
  var newBtn = canWrite ? btn('ردیف جدید', { icon: 'plus', cls: 'primary', onclick: openInsert }) : null;
  var bulkBtn = btn('', { icon: 'trash', cls: 'danger hide', onclick: bulkDelete });
  var toolbar = el('div', { class: 'toolbar' }, titleEl, el('div', { class: 'spacer' }), bulkBtn, refreshBtn, colBtn, newBtn);
  var toolbar2 = el('div', { class: 'toolbar' }, el('div', { class: 'search-box' }, icon('search'), searchInput), filterBtn, chipsBox);
  var gridWrap = el('div', { class: 'grid-wrap' });
  var foot = el('div', { class: 'grid-foot' });
  var banners = [];
  if (!isRoot) banners.push(el('div', { class: 'banner' }, icon('lock'), 'فقط‌خواندنی - شما اجازه تغییر داده‌ها را ندارید.'));
  else if (!pk.length) banners.push(el('div', { class: 'banner info' }, icon('lock'), 'این جدول کلید اصلی ندارد؛ فقط‌خواندنی است.'));
  $view.appendChild(el('div', { class: 'view' }, banners, toolbar, toolbar2, gridWrap, foot));
  renderChips();

  /* --- data --- */
  function body() {
    return {
      schema: schema, table: name, page: ts.page, pageSize: ts.pageSize, sort: ts.sort, search: ts.search,
      filters: ts.filters.map(function (f) {
        var o = { col: f.col, op: f.op };
        if (f.op !== 'isnull' && f.op !== 'notnull') o.val = (f.op === 'like' && f.val.indexOf('%') < 0) ? '%' + f.val + '%' : f.val;
        return o;
      })
    };
  }
  function load() {
    var req = ++ts.req;
    ts.loading = true; ts.err = null; renderGrid(); renderFoot();
    return api('/studio/api/rows', { method: 'POST', body: body() }).then(function (d) {
      if (dead || req !== ts.req) return;
      ts.rows = d.rows || []; ts.total = Number(d.total) || 0; ts.loading = false; ts.selected = {};
      var maxPage = Math.max(1, Math.ceil(ts.total / ts.pageSize));
      if (ts.page > maxPage) { ts.page = maxPage; return load(); }
      renderGrid(); renderFoot();
    }).catch(function (e) {
      if (dead || req !== ts.req) return;
      ts.loading = false; ts.err = e.message; ts.rows = []; fail(e); renderGrid(); renderFoot();
    });
  }

  /* --- rendering --- */
  function renderChips() {
    clear(chipsBox);
    ts.filters.forEach(function (f, i) {
      chipsBox.appendChild(el('span', { class: 'chip' }, el('b', { text: f.col }), ' ' + OP_SYM[f.op] + ' ', (f.op === 'isnull' || f.op === 'notnull') ? '' : el('span', { text: f.val }),
        el('button', { type: 'button', 'aria-label': 'حذف فیلتر', onclick: function () { ts.filters.splice(i, 1); ts.page = 1; renderChips(); load(); } }, icon('x'))));
    });
    filterBtn.setAttribute('aria-pressed', ts.filters.length ? 'true' : 'false');
  }
  function renderGrid() {
    var vc = visCols();
    var table = el('table', { class: 'grid' });
    var tr = el('tr');
    if (canWrite) {
      var all = el('input', { type: 'checkbox', 'aria-label': 'انتخاب همه' });
      all.checked = ts.rows.length > 0 && ts.rows.every(function (r) { return ts.selected[rowKey(r)]; });
      all.addEventListener('change', function () {
        ts.rows.forEach(function (r) { if (all.checked) ts.selected[rowKey(r)] = true; else delete ts.selected[rowKey(r)]; });
        renderGrid(); renderBulk();
      });
      tr.appendChild(el('th', { class: 'col-sel' }, all));
    }
    tr.appendChild(el('th', { class: 'col-act', 'aria-label': 'عملیات' }));
    vc.forEach(function (c) {
      var s = ts.sort && ts.sort.col === c.name ? ts.sort.dir : null;
      var b = el('button', { type: 'button', class: 'th-btn', title: 'مرتب‌سازی بر اساس ' + c.name,
        'aria-label': 'مرتب‌سازی ' + c.name, onclick: function () {
          if (!s) ts.sort = { col: c.name, dir: 'asc' }; else if (s === 'asc') ts.sort = { col: c.name, dir: 'desc' }; else ts.sort = null;
          ts.page = 1; load();
        } },
        c.pk ? el('span', { class: 'pk', title: 'کلید اصلی' }, icon('key')) : null,
        el('span', { class: 'nm', text: c.name }), el('span', { class: 'type-badge', text: c.type }),
        s ? icon(s === 'asc' ? 'chev-up' : 'chev-down') : null);
      tr.appendChild(el('th', { 'aria-sort': s ? (s === 'asc' ? 'ascending' : 'descending') : 'none' }, b));
    });
    table.appendChild(el('thead', null, tr));
    var tb = el('tbody');
    var span = vc.length + (canWrite ? 2 : 1);
    if (ts.loading) {
      for (var i = 0; i < 10; i++) {
        var sr = el('tr', { class: 'skel' });
        for (var j = 0; j < span; j++) sr.appendChild(el('td', null, el('i', { style: { width: (30 + ((i * 7 + j * 13) % 60)) + '%' } })));
        tb.appendChild(sr);
      }
    } else if (ts.err) {
      tb.appendChild(el('tr', null, el('td', { colspan: span, style: { height: 'auto' } }, el('div', { class: 'err-box', text: ts.err }))));
    } else if (!ts.rows.length) {
      var filtered = ts.search || ts.filters.length;
      tb.appendChild(el('tr', null, el('td', { colspan: span, style: { height: 'auto' } }, filtered ? emptyState('search', 'نتیجه‌ای یافت نشد', 'جستجو یا فیلترها را تغییر دهید.') : emptyState('table', 'این جدول خالی است', canWrite ? 'با «ردیف جدید» اولین ردیف را اضافه کنید.' : ''))));
    } else {
      ts.rows.forEach(function (row) { tb.appendChild(buildRow(row, vc)); });
    }
    table.appendChild(tb);
    clear(gridWrap).appendChild(table);
    renderBulk();
  }
  function buildRow(row, vc) {
    var k = pk.length ? rowKey(row) : null;
    var tr = el('tr', { class: k && ts.selected[k] ? 'sel' : '' });
    if (canWrite) {
      var cb = el('input', { type: 'checkbox', 'aria-label': 'انتخاب ردیف' });
      cb.checked = !!ts.selected[k];
      cb.addEventListener('change', function () {
        if (cb.checked) ts.selected[k] = true; else delete ts.selected[k];
        tr.classList.toggle('sel', cb.checked); renderBulk();
        var hdr = gridWrap.querySelector('thead input[type=checkbox]');
        if (hdr) hdr.checked = ts.rows.every(function (r) { return ts.selected[rowKey(r)]; });
      });
      tr.appendChild(el('td', { class: 'col-sel' }, cb));
    }
    var acts = el('div', { class: 'row-acts' },
      iconBtn('copy', 'کپی به‌صورت JSON', function () { copyText(jsonSafe(row)); }, 'ghost sm'),
      canWrite ? iconBtn('trash', 'حذف ردیف', function () { deleteRows([row]); }, 'ghost sm') : null);
    tr.appendChild(el('td', { class: 'col-act' }, acts));
    vc.forEach(function (c) { tr.appendChild(buildCell(row, c)); });
    return tr;
  }
  function buildCell(row, c) {
    var td = el('td', { class: 'cell' });
    paintCell(td, c, row[c.name]);
    var timer = null;
    td.addEventListener('click', function (e) {
      if (td.classList.contains('editing') || e.target.closest('.cell-editor')) return;
      clearTimeout(timer);
      timer = setTimeout(function () { showViewer(c.name, row[c.name]); }, canWrite ? 260 : 0);
    });
    td.addEventListener('dblclick', function () {
      if (!canWrite) return;
      clearTimeout(timer);
      startEdit(td, row, c);
    });
    td.tabIndex = 0;
    td.addEventListener('keydown', function (e) {
      if (e.target !== td) return;
      if (e.key === 'Enter') { e.preventDefault(); if (canWrite) startEdit(td, row, c); else showViewer(c.name, row[c.name]); }
    });
    return td;
  }
  function renderBulk() {
    var n = Object.keys(ts.selected).length;
    bulkBtn.classList.toggle('hide', n === 0);
    clear(bulkBtn); bulkBtn.appendChild(icon('trash')); bulkBtn.appendChild(el('span', { text: 'حذف ' + fa(n) + ' ردیف' }));
  }
  function renderFoot() {
    clear(foot);
    $('#tcount', toolbar).textContent = fa(ts.total) + ' ردیف';
    var pages = Math.max(1, Math.ceil(ts.total / ts.pageSize));
    var from = ts.total ? (ts.page - 1) * ts.pageSize + 1 : 0, to = Math.min(ts.total, ts.page * ts.pageSize);
    var sizeSel = el('select', { 'aria-label': 'تعداد در صفحه', onchange: function () { ts.pageSize = Number(sizeSel.value); ts.page = 1; load(); } },
      [25, 50, 100, 250].map(function (n) { return el('option', { value: n, text: fa(n) + ' ردیف' }); }));
    sizeSel.value = String(ts.pageSize);
    var dis = ts.loading;
    var go = function (p) { return function () { ts.page = p; load(); }; };
    foot.appendChild(el('div', { class: 'pager' },
      iconBtn('chevs-r', 'صفحه اول', go(1), 'sm'), iconBtn('chev-r', 'صفحه قبل', go(ts.page - 1), 'sm'),
      el('span', { class: 'pg', text: 'صفحه ' + fa(ts.page) + ' از ' + fa(pages) }),
      iconBtn('chev-l', 'صفحه بعد', go(ts.page + 1), 'sm'), iconBtn('chevs-l', 'صفحه آخر', go(pages), 'sm')));
    var bs = foot.querySelectorAll('.pager button');
    bs[0].disabled = bs[1].disabled = dis || ts.page <= 1;
    bs[2].disabled = bs[3].disabled = dis || ts.page >= pages;
    foot.appendChild(el('span', { class: 'range', text: fa(from) + '–' + fa(to) + ' از ' + fa(ts.total) }));
    foot.appendChild(el('div', { class: 'spacer' }));
    foot.appendChild(sizeSel);
  }

  /* --- popovers --- */
  function openColsPop(anchor) {
    var box = el('div', null, el('div', { class: 'field-label', text: 'ستون‌های نمایش‌داده‌شده' }));
    cols.forEach(function (c) {
      var cb = el('input', { type: 'checkbox' }); cb.checked = !ts.hidden[c.name];
      cb.addEventListener('change', function () {
        if (!cb.checked && visCols().length <= 1) { cb.checked = true; return; }
        if (cb.checked) delete ts.hidden[c.name]; else ts.hidden[c.name] = true;
        renderGrid();
      });
      box.appendChild(el('label', { class: 'col-check' }, cb, el('span', { text: c.name }), el('span', { class: 'type-badge', text: c.type })));
    });
    openPopover(anchor, box);
  }
  function openFilterPop(anchor) {
    var colSel = el('select', { 'aria-label': 'ستون' }, cols.map(function (c) { return el('option', { value: c.name, text: c.name }); }));
    var opSel = el('select', { 'aria-label': 'عملگر' }, OPS.map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
    var val = el('input', { type: 'text', placeholder: 'مقدار', 'aria-label': 'مقدار', dir: 'ltr', autocomplete: 'off' });
    var apply = function () {
      var op = opSel.value, noVal = op === 'isnull' || op === 'notnull';
      if (!noVal && val.value === '') { val.focus(); return; }
      ts.filters.push({ col: colSel.value, op: op, val: noVal ? '' : val.value });
      ts.page = 1; closePopover(); renderChips(); load();
    };
    opSel.addEventListener('change', function () { val.disabled = opSel.value === 'isnull' || opSel.value === 'notnull'; });
    val.addEventListener('keydown', function (e) { if (e.key === 'Enter') apply(); });
    var box = el('div', { style: { minWidth: '280px' } }, el('div', { class: 'field-label', text: 'افزودن فیلتر' }),
      el('div', { class: 'pop-row' }, colSel), el('div', { class: 'pop-row' }, opSel), el('div', { class: 'pop-row' }, val),
      el('div', { class: 'pop-row' }, btn('اعمال فیلتر', { cls: 'primary', onclick: apply }),
        ts.filters.length ? btn('پاک‌کردن همه', { onclick: function () { ts.filters = []; ts.page = 1; closePopover(); renderChips(); load(); } }) : null));
    openPopover(anchor, box);
  }

  /* --- inline edit --- */
  function cancelEdit() {
    if (!ts.editTd) return;
    var e = ts.editTd; ts.editTd = null;
    e.td.classList.remove('editing'); paintCell(e.td, e.col, e.row[e.col.name]);
  }
  function startEdit(td, row, col) {
    if (ts.editTd && ts.editTd.td === td) return;
    cancelEdit();
    var orig = row[col.name];
    td.classList.add('editing'); clear(td); td.removeAttribute('title');
    var ctl = fieldControl(col, orig, { cls: 'cell-editor' });
    var saving = false;
    function save() {
      if (saving) return;
      var v;
      try { v = ctl.value(); } catch (e) { toast(e.message, 'err'); return; }
      if (sameValue(v, orig)) { cancelEdit(); return; }
      saving = true; ctl.input.disabled = true;
      var ch = {}; ch[col.name] = v;
      api('/studio/api/row/update', { body: { schema: schema, table: name, pk: pkOf(row), changes: ch } }).then(function (d) {
        var nr = (d && d.row) || Object.assign({}, row, ch);
        var idx = ts.rows.indexOf(row); if (idx >= 0) ts.rows[idx] = nr;
        ts.editTd = null; toast('ذخیره شد');
        renderGrid();
      }).catch(function (e) { saving = false; ctl.input.disabled = ctl.isNull(); fail(e); ctl.input.focus(); });
    }
    ctl.input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelEdit(); }
      else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); }
    });
    var saveB = iconBtn('check', 'ذخیره', save, 'sm primary');
    var cancelB = iconBtn('x', 'انصراف', cancelEdit, 'sm ghost');
    ctl.node.appendChild(saveB); ctl.node.appendChild(cancelB);
    td.appendChild(ctl.node);
    ts.editTd = { td: td, row: row, col: col };
    ctl.input.focus(); if (ctl.input.select && ctl.input.tagName !== 'SELECT') ctl.input.select();
  }

  /* --- insert --- */
  function openInsert() {
    var fields = cols.map(function (c) {
      var hasDef = c.default != null && c.default !== '';
      var required = !c.nullable && !hasDef;
      var ctl = fieldControl(c, null, { insert: true, placeholder: hasDef ? 'پیش‌فرض: ' + c.default : (c.nullable ? 'خالی = NULL' : '') });
      var wrap = el('div', { class: 'fld' },
        el('div', { class: 'top' }, el('b', { text: c.name }), el('span', { class: 'type-badge', text: c.type }),
          c.pk ? el('span', { class: 'badge warn', text: 'کلید اصلی' }) : null, required ? el('span', { class: 'badge red', text: 'الزامی' }) : null,
          hasDef ? el('span', { class: 'badge', text: 'دارای پیش‌فرض' }) : null),
        ctl.node, hasDef ? el('div', { class: 'note', text: 'اگر خالی بماند، مقدار پیش‌فرض (' + c.default + ') استفاده می‌شود.' }) : null);
      return { col: c, ctl: ctl, hasDef: hasDef, required: required, wrap: wrap };
    });
    var form = el('div', { class: 'form-grid' }, fields.map(function (f) { return f.wrap; }));
    var saveB = btn('افزودن ردیف', { icon: 'plus', cls: 'primary' });
    var m = openModal({ title: 'ردیف جدید در ' + name, wide: true, body: form, footer: [saveB, btn('انصراف', { onclick: function () { m.close(); } })] });
    saveB.addEventListener('click', function () {
      var row = {};
      try {
        fields.forEach(function (f) {
          var c = f.col, filled = f.ctl.touched() && (f.ctl.isNull() || f.ctl.raw() !== '' || (T.text(c.type) && f.ctl.touched()));
          if (f.ctl.isNull()) { row[c.name] = null; return; }
          if (f.ctl.raw() === '' && !(T.text(c.type) && f.ctl.touched() && !f.hasDef && f.required)) {
            if (f.required && !f.hasDef) {
              if (T.text(c.type)) { row[c.name] = ''; return; }
              throw new Error('فیلد «' + c.name + '» الزامی است.');
            }
            return;
          }
          if (filled || f.ctl.raw() !== '') row[c.name] = f.ctl.value();
        });
      } catch (e) { toast(e.message, 'err'); return; }
      saveB.disabled = true;
      api('/studio/api/row/insert', { body: { schema: schema, table: name, row: row } }).then(function () {
        m.close(); toast('ردیف افزوده شد'); load(); refreshCounts();
      }).catch(function (e) { saveB.disabled = false; fail(e); });
    });
  }

  /* --- delete --- */
  function deleteRows(rowsToDel) {
    var n = rowsToDel.length;
    var preview = el('pre', { class: 'viewer', style: { maxHeight: '140px', marginTop: '8px' }, text: rowsToDel.slice(0, 5).map(function (r) { return JSON.stringify(pkOf(r)); }).join('\n') + (n > 5 ? '\n…' : '') });
    return confirmDlg({ title: 'حذف ردیف', danger: true, okText: 'حذف', message: 'آیا از حذف ' + fa(n) + ' ردیف مطمئن هستید؟ این کار قابل بازگشت نیست.', extra: preview }).then(function (ok) {
      if (!ok) return;
      var done = 0, errs = 0, lastErr = '';
      return rowsToDel.reduce(function (p, r) {
        return p.then(function () {
          return api('/studio/api/row/delete', { body: { schema: schema, table: name, pk: pkOf(r) } }).then(function () { done++; }, function (e) { errs++; lastErr = e.message; if (e.auth) throw e; });
        });
      }, Promise.resolve()).then(function () {
        if (done) toast(fa(done) + ' ردیف حذف شد');
        if (errs) toast(fa(errs) + ' ردیف حذف نشد: ' + lastErr, 'err');
        load(); refreshCounts();
      }, function () { /* auth */ });
    });
  }
  function bulkDelete() {
    var sel = ts.rows.filter(function (r) { return ts.selected[rowKey(r)]; });
    if (sel.length) deleteRows(sel);
  }
  function refreshCounts() { loadTables(); }

  load();
  return function () { dead = true; ts.req++; ts.editTd = null; };
}

/* ==========================================================================
   9. Static result grid (SQL)
   ========================================================================== */
var MAX_RENDER = 1000;
function staticGrid(fields, rows) {
  var table = el('table', { class: 'grid res' });
  table.appendChild(el('thead', null, el('tr', null, el('th', { class: 'col-sel', style: { minWidth: '44px' }, text: '#' }),
    fields.map(function (f) { return el('th', null, el('div', { class: 'th-in' }, el('span', { class: 'th-btn' }, el('span', { class: 'nm', text: f })))); }))));
  var tb = el('tbody');
  rows.slice(0, MAX_RENDER).forEach(function (r, i) {
    var tr = el('tr', null, el('td', { class: 'col-sel', style: { color: 'var(--faint)', fontSize: '11px' }, text: fa(i + 1) }));
    fields.forEach(function (f) {
      var td = el('td', { class: 'cell' }); var v = r[f]; paintCell(td, null, v);
      td.addEventListener('click', function () { showViewer(f, v); });
      tr.appendChild(td);
    });
    tb.appendChild(tr);
  });
  table.appendChild(tb);
  return table;
}
function toCSV(fields, rows) {
  var q = function (v) {
    if (v === null || v === undefined) return '';
    var s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '﻿' + [fields.map(q).join(',')].concat(rows.map(function (r) { return fields.map(function (f) { return q(r[f]); }).join(','); })).join('\r\n');
}

/* ==========================================================================
   10. SQL editor
   ========================================================================== */
var SQL_EXAMPLES = [
  ['تعداد ردیف‌ها در هر جدول', "select table_schema, table_name,\n  (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text::int as rows\nfrom information_schema.tables\nwhere table_schema = 'public' and table_type = 'BASE TABLE'\norder by rows desc;"],
  ['آخرین پیام‌ها', 'select *\nfrom public.messages\norder by created_at desc\nlimit 50;'],
  ['فهرست کاربران', 'select id, email, created_at, last_sign_in_at\nfrom auth.users\norder by created_at desc\nlimit 100;'],
  ['حجم جدول‌ها', "select relname as table_name, pg_size_pretty(pg_total_relation_size(relid)) as size\nfrom pg_stat_user_tables\norder by pg_total_relation_size(relid) desc;"]
];
var DANGER_RE = /\b(drop|truncate|delete|update|alter)\b/i;

function viewSql() {
  var HIST_KEY = 'studio-sql-history', SNIP_KEY = 'studio-sql-snippets';
  var history = lsGet(HIST_KEY, []), snippets = lsGet(SNIP_KEY, []);
  if (!Array.isArray(history)) history = []; if (!Array.isArray(snippets)) snippets = [];
  var last = null, running = false, sideTab = 'history';

  var editor = el('textarea', { class: 'editor input', spellcheck: 'false', 'aria-label': 'ویرایشگر SQL', placeholder: 'select * from public.pages limit 10;', autocapitalize: 'off', autocomplete: 'off', wrap: 'off' });
  var gutter = el('pre', { class: 'gutter', 'aria-hidden': 'true' });
  editor.value = lsGet('studio-sql-draft', '') || 'select now();';
  function syncGutter() {
    var n = editor.value.split('\n').length, s = '';
    for (var i = 1; i <= n; i++) s += i + '\n';
    gutter.textContent = s; gutter.scrollTop = editor.scrollTop;
  }
  editor.addEventListener('input', function () { syncGutter(); lsSet('studio-sql-draft', editor.value); });
  editor.addEventListener('scroll', function () { gutter.scrollTop = editor.scrollTop; });
  editor.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); }
    else if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      var s = editor.selectionStart, en = editor.selectionEnd;
      editor.value = editor.value.slice(0, s) + '  ' + editor.value.slice(en);
      editor.selectionStart = editor.selectionEnd = s + 2; editor.dispatchEvent(new Event('input'));
    }
  });
  var runBtn = btn('اجرا', { icon: 'play', cls: 'primary', onclick: run, title: 'Ctrl + Enter' });
  var hint = el('span', { class: 'badge mono', text: 'Ctrl/⌘ + Enter' });
  var saveSnip = btn('ذخیره کوئری', { icon: 'bookmark', onclick: saveSnippet });
  var clearBtn = btn('پاک‌کردن', { icon: 'x', cls: 'ghost', onclick: function () { editor.value = ''; editor.dispatchEvent(new Event('input')); editor.focus(); } });
  var resBar = el('div', { class: 'res-bar' }, el('span', { style: { color: 'var(--muted)' }, text: 'هنوز کوئری‌ای اجرا نشده است.' }));
  var resBody = el('div', { class: 'grid-wrap' }, emptyState('terminal', 'نتیجه اینجا نمایش داده می‌شود', 'کوئری را بنویسید و Ctrl+Enter را بزنید.'));
  var examples = el('div', { class: 'examples' }, el('span', { class: 'lbl', text: 'نمونه‌ها:' }),
    SQL_EXAMPLES.map(function (x) { return btn(x[0], { cls: 'sm', onclick: function () { editor.value = x[1]; editor.dispatchEvent(new Event('input')); editor.focus(); } }); }));
  var sideList = el('div', { class: 'side-list' });
  function tabBtn(id, label, ic) {
    var b = el('button', { type: 'button', class: 'tab', role: 'tab', 'aria-selected': id === sideTab ? 'true' : 'false', onclick: function () { sideTab = id; renderSide2(); } }, icon(ic), label);
    b.dataset.id = id; return b;
  }
  var tabs = el('div', { class: 'tabs', role: 'tablist' }, tabBtn('history', 'تاریخچه', 'history'), tabBtn('snips', 'ذخیره‌شده‌ها', 'bookmark'));
  function renderSide2() {
    Array.prototype.forEach.call(tabs.children, function (b) { b.setAttribute('aria-selected', b.dataset.id === sideTab ? 'true' : 'false'); });
    clear(sideList);
    var list = sideTab === 'history' ? history : snippets;
    if (!list.length) { sideList.appendChild(emptyState(sideTab === 'history' ? 'history' : 'bookmark', sideTab === 'history' ? 'تاریخچه خالی است' : 'کوئری ذخیره‌شده‌ای نیست')); return; }
    list.forEach(function (it, i) {
      var use = function () { editor.value = it.q; editor.dispatchEvent(new Event('input')); editor.focus(); };
      var del = iconBtn('trash', 'حذف', function (e) {
        e.stopPropagation();
        list.splice(i, 1); lsSet(sideTab === 'history' ? HIST_KEY : SNIP_KEY, list); renderSide2();
      }, 'ghost sm');
      sideList.appendChild(el('div', { class: 'side-item', style: { cursor: 'pointer' }, role: 'button', tabindex: '0', onclick: use, onkeydown: function (e) { if (e.key === 'Enter') use(); } },
        el('div', { class: 'body-c' }, sideTab === 'history' ? el('span', { class: 't', text: fmtDate(it.t) }) : el('span', { class: 'nm', text: it.name }), el('div', { class: 'q', text: it.q })), del));
    });
  }
  function pushHistory(q) {
    history = history.filter(function (h) { return h.q !== q; });
    history.unshift({ q: q, t: new Date().toISOString() });
    history = history.slice(0, 30); lsSet(HIST_KEY, history);
    if (sideTab === 'history') renderSide2();
  }
  function saveSnippet() {
    var q = editor.value.trim(); if (!q) { toast('کوئری خالی است', 'err'); return; }
    var inp = el('input', { type: 'text', placeholder: 'نام کوئری', 'aria-label': 'نام کوئری', style: { width: '100%' } });
    var ok = function () {
      var n = inp.value.trim(); if (!n) { inp.focus(); return; }
      snippets = snippets.filter(function (s) { return s.name !== n; }); snippets.unshift({ name: n, q: q }); lsSet(SNIP_KEY, snippets);
      m.close(); sideTab = 'snips'; renderSide2(); toast('ذخیره شد');
    };
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') ok(); });
    var m = openModal({ title: 'ذخیره کوئری', body: el('div', null, el('label', { class: 'field-label', text: 'نام' }), inp), footer: [btn('ذخیره', { cls: 'primary', icon: 'save', onclick: ok }), btn('انصراف', { onclick: function () { m.close(); } })] });
  }
  function exportRes(kind) {
    if (!last) return;
    if (kind === 'csv') saveBlob('query-result.csv', new Blob([toCSV(last.fields, last.rows)], { type: 'text/csv;charset=utf-8' }));
    else saveBlob('query-result.json', new Blob([JSON.stringify(last.rows, null, 2)], { type: 'application/json' }));
  }
  function run() {
    if (running) return;
    var q = editor.value.trim(); if (!q) { toast('کوئری خالی است', 'err'); return; }
    var go = function () {
      running = true; runBtn.disabled = true;
      clear(resBar).appendChild(el('span', { text: 'در حال اجرا…' }));
      api('/studio/api/sql', { body: { query: q } }).then(function (d) {
        pushHistory(q);
        if (d && d.error) throw Object.assign(new ApiError(d.error, 200), { position: d.position });
        showResult(d || {}); if (!/^\s*(select|with|explain|show)\b/i.test(q)) { try { loadTables(); } catch (e) {} }
      }).catch(function (e) {
        if (e.auth) return;
        last = null; showError(e);
      }).then(function () { running = false; runBtn.disabled = false; });
    };
    if (DANGER_RE.test(q)) {
      confirmDlg({ title: 'تأیید اجرای دستور حساس', danger: true, okText: 'اجرا کن', message: 'این کوئری شامل دستوری مانند drop / truncate / delete / update / alter است و می‌تواند داده‌ها را تغییر دهد یا حذف کند. ادامه می‌دهید؟' })
        .then(function (ok) { if (ok) go(); });
    } else go();
  }
  function showError(e) {
    var pos = e.data && e.data.position != null ? e.data.position : e.position;
    clear(resBar).appendChild(el('span', { class: 'badge red', text: 'خطا' }));
    var txt = e.message || 'خطا';
    if (pos != null) {
      var before = editor.value.slice(0, Number(pos) - 1).split('\n');
      txt += '\n(خط ' + before.length + '، ستون ' + (before[before.length - 1].length + 1) + ')';
    }
    clear(resBody).appendChild(el('div', { class: 'sql-err', role: 'alert', text: txt }));
  }
  function showResult(d) {
    var fields = d.fields || (d.rows && d.rows[0] ? Object.keys(d.rows[0]) : []);
    var rows = d.rows || [];
    last = { fields: fields, rows: rows };
    clear(resBar).appendChild(el('span', { class: 'badge green', text: d.command || 'OK' }));
    resBar.appendChild(el('span', { text: fa(d.rowCount != null ? d.rowCount : rows.length) + ' ردیف' }));
    if (d.ms != null) resBar.appendChild(el('span', { style: { color: 'var(--muted)' }, text: fa(d.ms) + ' میلی‌ثانیه' }));
    if (rows.length > MAX_RENDER) resBar.appendChild(el('span', { class: 'badge warn', text: 'فقط ' + fa(MAX_RENDER) + ' ردیف اول نمایش داده می‌شود (خروجی کامل است)' }));
    resBar.appendChild(el('div', { class: 'spacer' }));
    resBar.appendChild(btn('CSV', { icon: 'download', cls: 'sm', onclick: function () { exportRes('csv'); }, disabled: !fields.length }));
    resBar.appendChild(btn('JSON', { icon: 'download', cls: 'sm', onclick: function () { exportRes('json'); }, disabled: !fields.length }));
    clear(resBody);
    if (!fields.length) resBody.appendChild(emptyState('check', 'دستور با موفقیت اجرا شد', 'خروجی جدولی ندارد.'));
    else if (!rows.length) resBody.appendChild(emptyState('table', 'نتیجه‌ای برنگشت', 'ستون‌ها: ' + fields.join(', ')));
    else resBody.appendChild(staticGrid(fields, rows));
  }

  var main = el('div', { class: 'sql-main' },
    el('div', { class: 'sql-bar' }, runBtn, hint, el('div', { class: 'spacer' }), saveSnip, clearBtn),
    examples, el('div', { class: 'editor-wrap' }, gutter, editor), resBar, el('div', { class: 'res-area' }, resBody));
  resBody.style.flex = '1';
  var side = el('div', { class: 'sql-side' }, tabs, sideList);
  $view.appendChild(el('div', { class: 'view' }, el('div', { class: 'sql-layout' }, main, side)));
  syncGutter(); renderSide2();
}

/* ==========================================================================
   11. Storage browser
   ========================================================================== */
var stState = { bucket: null, prefix: '', filter: '' };
function mimeKind(mime, name) {
  var m = (mime || '').toLowerCase(), n = (name || '').toLowerCase();
  if (m.indexOf('image/') === 0 || /\.(png|jpe?g|gif|webp|svg|avif|bmp|ico)$/.test(n)) return 'image';
  if (m.indexOf('video/') === 0 || /\.(mp4|webm|mov|mkv|m4v)$/.test(n)) return 'video';
  if (m.indexOf('audio/') === 0 || /\.(mp3|wav|ogg|m4a|aac|flac)$/.test(n)) return 'audio';
  return 'file';
}
function viewStorage() {
  var host = scrollView([pageHead('فایل‌ها', 'مرور و مدیریت فایل‌های ذخیره‌شده'), el('div', { class: 'spinner', style: { margin: '40px auto' } })]);
  var data = null;

  function fetchData(bucket) {
    return api('/studio/api/storage' + (bucket ? '?bucket=' + encodeURIComponent(bucket) : '')).then(function (d) {
      data = d;
      var ids = (d.buckets || []).map(function (b) { return b.id; });
      if (!bucket || ids.indexOf(stState.bucket) < 0) { stState.bucket = bucket || ids[0] || null; stState.prefix = ''; }
      if (currentKey === 'storage') draw();
    }).catch(function (e) { fail(e); clear(host).appendChild(el('div', { class: 'err-box', text: e.message || 'خطا' })); });
  }
  function currentBucket() { return (data.buckets || []).filter(function (b) { return b.id === stState.bucket; })[0]; }

  function draw() {
    var buckets = data.buckets || [];
    if (!buckets.length) { clear(host).appendChild(el('div', null, pageHead('فایل‌ها'), emptyState('folder', 'باکتی وجود ندارد'))); return; }
    var bucket = currentBucket() || buckets[0];
    var prefix = stState.prefix;
    var tabs = el('div', { class: 'bucket-tabs', role: 'tablist' }, buckets.map(function (b) {
      return el('button', { type: 'button', class: 'bucket', role: 'tab', 'aria-selected': b.id === stState.bucket ? 'true' : 'false',
        onclick: function () { stState.bucket = b.id; stState.prefix = ''; stState.filter = ''; data = null; clear(host).appendChild(el('div', { class: 'spinner', style: { margin: '40px auto' } })); fetchData(b.id); } },
        el('b', null, icon('folder'), b.id, el('span', { class: 'badge ' + (b.public ? 'green' : ''), text: b.public ? 'عمومی' : 'خصوصی' })),
        el('small', { text: fa(b.count) + ' فایل · ' + fmtBytes(b.bytes) }));
    }));

    var crumbs = el('div', { class: 'crumbs', 'aria-label': 'مسیر' });
    var parts = prefix.split('/').filter(Boolean);
    crumbs.appendChild(el('button', { type: 'button', text: bucket.id + ' /', onclick: function () { stState.prefix = ''; draw(); } }));
    parts.forEach(function (p, i) {
      crumbs.appendChild(el('button', { type: 'button', text: p, onclick: function () { stState.prefix = parts.slice(0, i + 1).join('/') + '/'; draw(); } }));
      if (i < parts.length - 1) crumbs.appendChild(el('span', { class: 'sep', text: '/' }));
    });

    var q = stState.filter.trim().toLowerCase();
    var folders = {}, files = [];
    (data.objects || []).forEach(function (o) {
      if (o.name.indexOf(prefix) !== 0) return;
      var rest = o.name.slice(prefix.length), i = rest.indexOf('/');
      if (i >= 0) { var f = rest.slice(0, i); (folders[f] = folders[f] || { n: 0, bytes: 0 }); folders[f].n++; folders[f].bytes += Number(o.size) || 0; }
      else if (rest) files.push({ o: o, rest: rest });
    });
    var rowsEls = [];
    Object.keys(folders).sort().forEach(function (f) {
      if (q && f.toLowerCase().indexOf(q) < 0) return;
      rowsEls.push(el('tr', null,
        el('td', null, el('div', { class: 'fname dir' }, icon('folder'), el('button', { type: 'button', text: f + '/', onclick: function () { stState.prefix = prefix + f + '/'; draw(); } }))),
        el('td', { class: 'td-ltr', text: fmtBytes(folders[f].bytes) }), el('td', { text: 'پوشه · ' + fa(folders[f].n) + ' فایل' }), el('td', { text: '-' }), el('td')));
    });
    files.sort(function (a, b) { return a.rest.localeCompare(b.rest); }).forEach(function (x) {
      var o = x.o;
      if (q && x.rest.toLowerCase().indexOf(q) < 0) return;
      var kind = mimeKind(o.mime, o.name);
      var acts = el('div', { class: 'acts' },
        kind !== 'file' ? iconBtn('eye', 'پیش‌نمایش', function () { preview(bucket, o, kind); }, 'ghost sm') : null,
        iconBtn('download', 'دانلود', function () { ensureFresh().then(function () { openDownload(fileUrl(bucket.id, o.name, true)); }); }, 'ghost sm'),
        bucket.public ? iconBtn('link', 'کپی نشانی عمومی', function () { copyText(window.SHN_PUBURL('files/' + bucket.id + '/' + o.name)); }, 'ghost sm') : null,
        isRoot ? iconBtn('trash', 'حذف', function () { delFile(bucket, o); }, 'ghost sm') : null);
      rowsEls.push(el('tr', null,
        el('td', null, el('div', { class: 'fname', title: o.name }, icon(kind === 'image' ? 'image' : kind === 'video' ? 'video' : kind === 'audio' ? 'music' : 'file'),
          kind !== 'file' ? el('button', { type: 'button', text: x.rest, onclick: function () { preview(bucket, o, kind); } }) : el('span', { text: x.rest }))),
        el('td', { class: 'td-ltr', text: fmtBytes(o.size) }), el('td', { class: 'td-ltr', text: o.mime || '-' }), el('td', { text: fmtDate(o.created_at) }), el('td', null, acts)));
    });

    var table = rowsEls.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'list-table' },
      el('thead', null, el('tr', null, ['نام', 'اندازه', 'نوع', 'تاریخ', ''].map(function (h) { return el('th', { text: h }); }))), el('tbody', null, rowsEls)))
      : emptyState('folder', q ? 'نتیجه‌ای یافت نشد' : 'این پوشه خالی است');

    var filterIn = el('input', { type: 'search', placeholder: 'فیلتر نام…', 'aria-label': 'فیلتر نام فایل', value: stState.filter });
    filterIn.addEventListener('input', debounce(function () { stState.filter = filterIn.value; var pos = filterIn.selectionStart; draw(); var n = $('input[type=search]', host); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } } }, 250));

    var upload = isRoot ? uploadBox(bucket, prefix) : null;
    clear(host).appendChild(el('div', null,
      pageHead('فایل‌ها', fa((data.objects || []).length) + ' فایل در «' + bucket.id + '»', btn('بازخوانی', { icon: 'refresh', onclick: function () { fetchData(stState.bucket); } })),
      !isRoot ? el('div', { class: 'banner', style: { borderRadius: '8px', marginBottom: '14px' } }, icon('lock'), 'فقط‌خواندنی') : null,
      tabs, upload, crumbs,
      el('div', { class: 'section' }, el('div', { class: 'pad', style: { borderBottom: '1px solid var(--border)', padding: '10px 14px' } }, el('div', { class: 'search-box' }, icon('search'), filterIn)), table)));
  }

  function uploadBox(bucket, prefix) {
    var path = el('input', { type: 'text', value: prefix, placeholder: 'مسیر، مثلا folder/file.mp4', 'aria-label': 'مسیر فایل', autocomplete: 'off' });
    var file = el('input', { type: 'file', 'aria-label': 'انتخاب فایل' });
    var bar = el('i'), prog = el('div', { class: 'progress hide' }, bar), status = el('span', { style: { color: 'var(--muted)', fontSize: '13px' } });
    var go = btn('بارگذاری', { icon: 'upload', cls: 'primary' });
    file.addEventListener('change', function () {
      var f = file.files[0]; if (!f) return;
      if (!path.value || path.value.slice(-1) === '/') path.value = (path.value || prefix) + f.name;
    });
    go.addEventListener('click', function () {
      var f = file.files[0]; if (!f) { toast('ابتدا یک فایل انتخاب کنید', 'err'); return; }
      var p = path.value.trim().replace(/^\/+/, '');
      if (!p || p.slice(-1) === '/') p += f.name;
      go.disabled = true; prog.classList.remove('hide'); bar.style.width = '0'; status.textContent = '';
      uploadXhr(bucket.id, p, f, function (pct) { bar.style.width = pct + '%'; status.textContent = fa(Math.round(pct)) + '٪'; }).then(function () {
        toast('فایل بارگذاری شد'); fetchData(bucket.id);
      }).catch(function (e) { go.disabled = false; prog.classList.add('hide'); fail(e); });
    });
    return el('div', { class: 'section' }, el('h2', null, icon('upload'), 'بارگذاری فایل'),
      el('div', { class: 'upload-box' }, el('div', { class: 'upload-row' }, file), el('div', { class: 'upload-row' }, path, go), prog, status));
  }
  function uploadXhr(bucket, p, f, onProg) {
    return ensureFresh().then(function (a) {
      return window.SHN_NET.ready().then(function (m) { return m.studioUpload(a.access_token, bucket, p, f, function (x) { onProg(x * 100); }); });
    });
  }
  function preview(bucket, o, kind) {
    ensureFresh().then(function () {
      var url = fileUrl(bucket.id, o.name);
      var node = kind === 'image' ? el('img', { class: 'media-prev', src: url, alt: o.name, style: { background: 'var(--panel3)' } })
        : kind === 'video' ? el('video', { class: 'media-prev', src: url, controls: true, preload: 'metadata' })
        : el('audio', { src: url, controls: true, style: { width: '100%' } });
      var m = openModal({ title: o.name, wide: true, body: node, footer: [btn('دانلود', { icon: 'download', cls: 'primary', onclick: function () { openDownload(fileUrl(bucket.id, o.name, true)); } }), btn('بستن', { onclick: function () { m.close(); } })],
        onClose: function () { if (node.pause) node.pause(); } });
    });
  }
  function delFile(bucket, o) {
    confirmDlg({ title: 'حذف فایل', danger: true, okText: 'حذف', message: 'فایل «' + o.name + '» برای همیشه حذف می‌شود. ادامه می‌دهید؟' }).then(function (ok) {
      if (!ok) return;
      api('/studio/api/storage/delete', { body: { bucket: bucket.id, name: o.name } }).then(function () { toast('فایل حذف شد'); fetchData(bucket.id); }).catch(fail);
    });
  }
  fetchData(stState.bucket);
}

/* ==========================================================================
   12. Backups
   ========================================================================== */
function viewBackups() {
  var host = scrollView([pageHead('پشتیبان‌گیری'), el('div', { class: 'spinner', style: { margin: '40px auto' } })]);
  function load() {
    return api('/studio/api/info').then(function (d) { if (currentKey === 'backups') draw(d.backups || []); }).catch(function (e) { fail(e); clear(host).appendChild(el('div', { class: 'err-box', text: e.message })); });
  }
  function draw(list) {
    var mkBtn = btn('پشتیبان‌گیری الان', { icon: 'archive', cls: 'primary' });
    mkBtn.addEventListener('click', function () {
      mkBtn.disabled = true; clear(mkBtn).appendChild(el('span', { text: 'در حال تهیه نسخه پشتیبان…' }));
      api('/studio/api/backup', { method: 'POST', body: {} }).then(function (d) { toast('پشتیبان ساخته شد: ' + (d && d.name || '')); load(); }).catch(function (e) { fail(e); load(); });
    });
    var expBtn = btn('خروجی کامل JSON', { icon: 'download', onclick: function () { ensureFresh().then(function () { openDownload('/studio/api/export?t=' + encodeURIComponent(token())); }); } });
    var rows = list.slice().sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); }).map(function (b) {
      return el('tr', null, el('td', { class: 'td-ltr', text: b.name }), el('td', { class: 'td-ltr', text: fmtBytes(b.size) }), el('td', { text: fmtDate(b.created_at) }),
        el('td', null, el('div', { class: 'acts' },
          iconBtn('download', 'دانلود', function () { ensureFresh().then(function () { openDownload(window.SHN_PUBURL('backups/' + b.name)); }); }, 'ghost sm'),
          iconBtn('trash', 'حذف', function () {
            confirmDlg({ title: 'حذف پشتیبان', danger: true, okText: 'حذف', message: 'نسخه پشتیبان «' + b.name + '» حذف شود؟' }).then(function (ok) {
              if (ok) api('/studio/api/backup/delete', { body: { name: b.name } }).then(function () { toast('حذف شد'); load(); }).catch(fail);
            });
          }, 'ghost sm'))));
    });
    clear(host).appendChild(el('div', null,
      pageHead('پشتیبان‌گیری', fa(list.length) + ' نسخه', el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, expBtn, mkBtn)),
      el('div', { class: 'section' }, el('h2', null, icon('archive'), 'نسخه‌های پشتیبان'),
        rows.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'list-table' }, el('thead', null, el('tr', null, ['نام فایل', 'اندازه', 'تاریخ', ''].map(function (h) { return el('th', { text: h }); }))), el('tbody', null, rows)))
          : emptyState('archive', 'هنوز پشتیبانی ساخته نشده است', 'با دکمه «پشتیبان‌گیری الان» اولین نسخه را بسازید.')),
      el('div', { class: 'section' }, el('h2', null, icon('alert'), 'روش بازیابی'),
        el('div', { class: 'pad' }, el('ol', { style: { margin: 0, paddingInlineStart: '22px', lineHeight: '2' } },
          el('li', { text: 'سرور را متوقف کنید.' }),
          el('li', { text: 'فایل پشتیبان را دانلود و استخراج کنید.' }),
          el('li', { text: 'پوشه داده (data) فعلی را کنار بگذارید و محتوای پشتیبان را جایگزین آن کنید.' }),
          el('li', { text: 'سرور را دوباره اجرا کنید و در همین صفحه از سلامت داده‌ها مطمئن شوید.' }))))));
  }
  load();
}

/* ==========================================================================
   13. Boot
   ========================================================================== */
function boot() {
  if (!getAuth()) { showScreen('login'); return; }
  api('/studio/api/me').then(function (d) {
    me = d || {}; isRoot = me.role === 'root';
    buildShell();
    return loadTables().then(function () {
      if (!location.hash) location.replace('#/overview');
      route();
    });
  }).catch(function (e) {
    if (e.auth) return;
    if (e.status === 403) showScreen('forbidden');
    else showScreen('error', e.message);
  });
}
boot();
})();
