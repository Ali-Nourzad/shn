/* کلاینت سبک Supabase (بدون نیاز به CDN) — فقط همان بخش‌هایی که س.ح.ن لازم دارد:
   auth: signInWithPassword / signUp / getSession / signOut / resetPasswordForEmail
   from(): select / insert / update / delete / eq / order / single / maybeSingle
   rpc()  ·  storage.from(bucket): upload / createSignedUrl / remove
   فیلترها: eq neq gt gte lt lte ilike in limit order
   مستقیم با API رسمی Supabase (GoTrue + PostgREST) حرف می‌زند. */
(function () {
  'use strict';
  function createClient(url, key, opts) {
    url = String(url).replace(/\/+$/, '');
    var auth = (opts && opts.auth) || {};
    var persist = auth.persistSession !== false;
    var skey = auth.storageKey || 'shn-auth';
    var mem = null, refreshing = null;

    function readSession() {
      if (!persist) return mem;
      try { return JSON.parse(localStorage.getItem(skey)); } catch (e) { return null; }
    }
    function writeSession(s) {
      mem = s;
      if (!persist) return;
      try { if (s) localStorage.setItem(skey, JSON.stringify(s)); else localStorage.removeItem(skey); } catch (e) {}
    }
    function toSession(j) {
      if (!j || !j.access_token) return null;
      return { access_token: j.access_token, refresh_token: j.refresh_token, token_type: j.token_type || 'bearer', user: j.user,
        expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600) };
    }
    function fail(j, status) {
      var m = (j && (j.msg || j.message || j.error_description || j.error)) || ('HTTP ' + status);
      return { message: String(m), status: status, code: j && (j.code || j.error_code) };
    }
    async function raw(path, o) {
      var res, text, j = null;
      try { res = await fetch(url + path, o); } catch (e) { return { error: { message: 'Failed to fetch' } }; }
      try { text = await res.text(); j = text ? JSON.parse(text) : null; } catch (e) { j = null; }
      if (!res.ok) return { error: fail(j, res.status), status: res.status };
      return { data: j, status: res.status, res: res };
    }
    function authHeaders(token, extra) {
      var h = { apikey: key, Authorization: 'Bearer ' + (token || key), 'Content-Type': 'application/json' };
      for (var k in (extra || {})) h[k] = extra[k];
      return h;
    }
    async function refresh(s) {
      if (refreshing) return refreshing;
      refreshing = (async function () {
        var r = await raw('/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ refresh_token: s.refresh_token }) });
        refreshing = null;
        if (r.error) { if (r.status === 400 || r.status === 401) writeSession(null); return readSession(); }
        var n = toSession(r.data); if (n) writeSession(n); return n;
      })();
      return refreshing;
    }
    async function currentSession() {
      var s = readSession(); if (!s) return null;
      if (s.expires_at && s.expires_at - 60 < Date.now() / 1000) s = await refresh(s);
      return s;
    }

    var authApi = {
      async signInWithPassword(c) {
        var r = await raw('/auth/v1/token?grant_type=password', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ email: c.email, password: c.password }) });
        if (r.error) return { data: { user: null, session: null }, error: r.error };
        var s = toSession(r.data); writeSession(s);
        return { data: { user: s.user, session: s }, error: null };
      },
      async signUp(c) {
        var body = { email: c.email, password: c.password, data: (c.options && c.options.data) || {} };
        var r = await raw('/auth/v1/signup', { method: 'POST', headers: authHeaders(), body: JSON.stringify(body) });
        if (r.error) return { data: { user: null, session: null }, error: r.error };
        var s = toSession(r.data);
        if (s) { writeSession(s); return { data: { user: s.user, session: s }, error: null }; }
        return { data: { user: r.data && (r.data.user || r.data), session: null }, error: null };
      },
      async getSession() { return { data: { session: await currentSession() }, error: null }; },
      async signOut() {
        var s = readSession(); writeSession(null);
        if (s) { try { await raw('/auth/v1/logout', { method: 'POST', headers: authHeaders(s.access_token) }); } catch (e) {} }
        return { error: null };
      },
      async resetPasswordForEmail(email, o) {
        var q = o && o.redirectTo ? '?redirect_to=' + encodeURIComponent(o.redirectTo) : '';
        var r = await raw('/auth/v1/recover' + q, { method: 'POST', headers: authHeaders(), body: JSON.stringify({ email: email }) });
        return r.error ? { data: null, error: r.error } : { data: {}, error: null };
      }
    };

    function from(table) {
      var st = { op: 'select', cols: '*', filters: [], order: null, limit: null, row: null, one: false, maybe: false, ret: false };
      function flt(c, op, v) { st.filters.push(encodeURIComponent(c) + '=' + op + '.' + encodeURIComponent(v)); return api; }
      var api = {
        select: function (c) { if (st.op === 'select') st.cols = c || '*'; else st.ret = true; return api; },
        eq: function (c, v) { st.filters.push(encodeURIComponent(c) + '=' + (v === null ? 'is.null' : 'eq.' + encodeURIComponent(v))); return api; },
        neq: function (c, v) { return flt(c, 'neq', v); },
        gt: function (c, v) { return flt(c, 'gt', v); },
        gte: function (c, v) { return flt(c, 'gte', v); },
        lt: function (c, v) { return flt(c, 'lt', v); },
        lte: function (c, v) { return flt(c, 'lte', v); },
        ilike: function (c, v) { return flt(c, 'ilike', v); },
        in: function (c, arr) { st.filters.push(encodeURIComponent(c) + '=in.(' + arr.map(function (x) { return encodeURIComponent('"' + String(x).replace(/"/g, '\\"') + '"'); }).join(',') + ')'); return api; },
        limit: function (n) { st.limit = n; return api; },
        range: function (a, b) { st.offset = a; st.limit = b - a + 1; return api; },
        order: function (c, o) { st.order = (st.order ? st.order + ',' : '') + c + '.' + (o && o.ascending === false ? 'desc' : 'asc'); return api; },
        single: function () { st.one = true; return api; },
        maybeSingle: function () { st.maybe = true; return api; },
        insert: function (r) { st.op = 'insert'; st.row = r; return api; },
        update: function (r) { st.op = 'update'; st.row = r; return api; },
        delete: function () { st.op = 'delete'; return api; },
        then: function (a, b) { return run().then(a, b); }
      };
      async function run() {
        var s = await currentSession(), token = s && s.access_token;
        var q = st.filters.slice();
        var method = 'GET', extra = {}, body;
        if (st.op === 'select') { q.unshift('select=' + encodeURIComponent(st.cols)); if (st.order) q.push('order=' + st.order); if (st.limit) q.push('limit=' + st.limit); if (st.offset) q.push('offset=' + st.offset); if (st.one) extra.Accept = 'application/vnd.pgrst.object+json'; }
        else {
          method = st.op === 'insert' ? 'POST' : st.op === 'update' ? 'PATCH' : 'DELETE';
          extra.Prefer = st.ret ? 'return=representation' : 'return=minimal';
          if (st.ret && st.one) extra.Accept = 'application/vnd.pgrst.object+json';
          if (st.op !== 'delete') body = JSON.stringify(st.row);
        }
        var r = await raw('/rest/v1/' + encodeURIComponent(table) + (q.length ? '?' + q.join('&') : ''), { method: method, headers: authHeaders(token, extra), body: body });
        if (r.error) return { data: null, error: r.error };
        var d = r.data;
        if (st.maybe && st.op === 'select') {
          if (Array.isArray(d)) { if (d.length > 1) return { data: null, error: { message: 'Multiple rows returned' } }; d = d[0] || null; }
        }
        return { data: st.op === 'select' || st.ret ? d : null, error: null };
      }
      return api;
    }

    async function rpc(name, args) {
      var s = await currentSession();
      var r = await raw('/rest/v1/rpc/' + encodeURIComponent(name), { method: 'POST', headers: authHeaders(s && s.access_token), body: JSON.stringify(args || {}) });
      if (r.error) return { data: null, error: r.error };
      return { data: r.data === undefined ? null : r.data, error: null };
    }

    /* Storage: بارگذاری فایل (با نوار پیشرفت)، لینک امضاشده، حذف */
    function storageFrom(bucket) {
      var base = url + '/storage/v1';
      var enc = function (p) { return String(p).split('/').map(encodeURIComponent).join('/'); };
      return {
        upload: async function (path, file, o) {
          o = o || {};
          var s = await currentSession(), token = (s && s.access_token) || key;
          if (window.SHN_NET && window.SHN_NET.ready) {
            try { var eng = await window.SHN_NET.ready(); var d = await eng.upload(token, bucket, path, file, o.onProgress); return { data: d, error: null }; }
            catch (e) { return { data: null, error: { message: String(e && e.message || e), status: e && e.status } }; }
          }
          return new Promise(function (resolve) {
            var x = new XMLHttpRequest(), fd = new FormData();
            fd.append('cacheControl', '3600'); fd.append('', file, file.name || 'file');
            x.open('POST', base + '/object/' + encodeURIComponent(bucket) + '/' + enc(path));
            x.setRequestHeader('apikey', key); x.setRequestHeader('Authorization', 'Bearer ' + token); x.setRequestHeader('x-upsert', 'false');
            if (x.upload && o.onProgress) x.upload.onprogress = function (e) { if (e.lengthComputable) o.onProgress(e.loaded / e.total); };
            x.onerror = function () { resolve({ data: null, error: { message: 'Failed to fetch' } }); };
            x.onabort = function () { resolve({ data: null, error: { message: 'aborted', aborted: true } }); };
            x.onload = function () {
              var j = null; try { j = JSON.parse(x.responseText); } catch (e) {}
              if (x.status >= 200 && x.status < 300) resolve({ data: j || { path: path }, error: null });
              else resolve({ data: null, error: fail(j, x.status) });
            };
            if (o.signal) o.signal.addEventListener('abort', function () { x.abort(); });
            x.send(fd);
          });
        },
        createSignedUrl: async function (path, secs) {
          var s = await currentSession();
          var r = await raw('/storage/v1/object/sign/' + encodeURIComponent(bucket) + '/' + enc(path), { method: 'POST', headers: authHeaders(s && s.access_token), body: JSON.stringify({ expiresIn: secs || 3600 }) });
          if (r.error) return { data: null, error: r.error };
          var u = (r.data && (r.data.signedURL || r.data.signedUrl)) || '';
          if (u.indexOf('http') !== 0) u = url + (u.indexOf('/storage/v1') === 0 ? '' : '/storage/v1') + u;
          return { data: { signedUrl: u }, error: null };
        },
        remove: async function (paths) {
          var s = await currentSession();
          var r = await raw('/storage/v1/object/' + encodeURIComponent(bucket), { method: 'DELETE', headers: authHeaders(s && s.access_token), body: JSON.stringify({ prefixes: paths }) });
          return r.error ? { data: null, error: r.error } : { data: r.data, error: null };
        }
      };
    }

    /* Realtime: اتصال WebSocket (پروتکل Phoenix) فقط برای «خبر دادن» تغییرِ جدول‌های پیام‌رسان.
       اگر Realtime فعال نباشد یا قطع شود، برنامه خودکار با polling کار می‌کند. */
    var rt = { ws: null, subs: [], tries: 0, hb: 0, tk: 0, ref: 0, ok: false, retry: 0, token: '' };
    var RT_TOPIC = 'realtime:shn-chat';
    function rtSend(o) { try { if (rt.ws && rt.ws.readyState === 1) rt.ws.send(JSON.stringify(o)); } catch (e) {} }
    async function rtConnect() {
      if ((opts && opts.realtime === false) || rt.ws || !rt.subs.length || typeof WebSocket === 'undefined') return;
      var s = await currentSession(), token = (s && s.access_token) || key; rt.token = token;
      var ws;
      try { ws = new WebSocket(url.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(key) + '&vsn=1.0.0'); } catch (e) { return; }
      rt.ws = ws;
      ws.onopen = function () {
        rtSend({ topic: RT_TOPIC, event: 'phx_join', ref: String(++rt.ref), join_ref: '1', payload: {
          config: { broadcast: { ack: false, self: false }, presence: { key: '' }, private: false,
            postgres_changes: [{ event: '*', schema: 'public', table: 'messages' }, { event: '*', schema: 'public', table: 'chats' }] },
          access_token: token } });
        rt.hb = setInterval(function () { rtSend({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++rt.ref) }); }, 25000);
        rt.tk = setInterval(async function () {
          var cs = await currentSession(), t = cs && cs.access_token;
          if (t && t !== rt.token) { rt.token = t; rtSend({ topic: RT_TOPIC, event: 'access_token', payload: { access_token: t }, ref: String(++rt.ref) }); }
        }, 60000);
      };
      ws.onmessage = function (e) {
        var m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.event === 'phx_reply' && m.topic === RT_TOPIC) { rt.ok = !!(m.payload && m.payload.status === 'ok'); }
        else if (m.event === 'postgres_changes') { rt.subs.slice().forEach(function (f) { try { f((m.payload && m.payload.data) || {}); } catch (x) {} }); }
      };
      var done = function () {
        if (rt.ws !== ws) return;
        clearInterval(rt.hb); clearInterval(rt.tk); rt.ws = null; rt.ok = false;
        if (rt.subs.length) { rt.tries++; clearTimeout(rt.retry); rt.retry = setTimeout(rtConnect, Math.min(30000, 1000 * Math.pow(2, Math.min(rt.tries, 5)))); }
      };
      ws.onclose = done; ws.onerror = function () { try { ws.close(); } catch (x) {} };
    }
    var realtime = {
      on: function (cb) {
        rt.subs.push(cb); rtConnect();
        return function () {
          rt.subs = rt.subs.filter(function (f) { return f !== cb; });
          if (!rt.subs.length) { clearTimeout(rt.retry); clearInterval(rt.hb); clearInterval(rt.tk); var w = rt.ws; rt.ws = null; rt.ok = false; try { w && w.close(); } catch (e) {} }
        };
      },
      connected: function () { return rt.ok; }
    };

    return { auth: authApi, from: from, rpc: rpc, storage: { from: storageFrom }, realtime: realtime };
  }
  window.supabase = { createClient: createClient };
})();
