/* کلاینت سبک Supabase (بدون نیاز به CDN) — فقط همان بخش‌هایی که س.ح.ن لازم دارد:
   auth: signInWithPassword / signUp / getSession / signOut / resetPasswordForEmail
   from(): select / insert / update / delete / eq / order / single / maybeSingle
   rpc()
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
      var st = { op: 'select', cols: '*', filters: [], order: null, row: null, one: false, maybe: false, ret: false };
      var api = {
        select: function (c) { if (st.op === 'select') st.cols = c || '*'; else st.ret = true; return api; },
        eq: function (c, v) { st.filters.push(encodeURIComponent(c) + '=' + (v === null ? 'is.null' : 'eq.' + encodeURIComponent(v))); return api; },
        order: function (c, o) { st.order = c + '.' + (o && o.ascending === false ? 'desc' : 'asc'); return api; },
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
        if (st.op === 'select') { q.unshift('select=' + encodeURIComponent(st.cols)); if (st.order) q.push('order=' + st.order); if (st.one) extra.Accept = 'application/vnd.pgrst.object+json'; }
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

    return { auth: authApi, from: from, rpc: rpc };
  }
  window.supabase = { createClient: createClient };
})();
