/* مسیر درخواست‌های /auth /rest /storage /studio/api /setup/api را به موتور داخل مرورگر می‌دهد */
(function () {
  var cfg = window.SHN_CFG || {};
  var LOCAL = /^\/(auth\/v1|rest\/v1|storage\/v1|studio\/api|setup\/api)(\/|$)/;
  var nativeFetch = window.fetch.bind(window);
  var engine = null;
  function ready() {
    if (!engine) engine = import('/app/engine.js?v=48').then(function (m) { return m.start(); });
    return engine;
  }
  window.fetch = function (input, init) {
    var u;
    try { u = new URL(typeof input === 'string' ? input : (input.url || String(input)), location.href); } catch (e) { return nativeFetch(input, init); }
    if (u.origin === location.origin && LOCAL.test(u.pathname)) {
      return ready().then(function (m) { return m.handle(new Request(input, init)); });
    }
    return nativeFetch(input, init);
  };
  window.SHN_NET = { ready: ready };
  window.SHN_PUBURL = function (key) {
    var base = (cfg.publicBase || (String(cfg.endpoint || '').replace(/\/$/, '') + '/' + cfg.bucket)).replace(/\/$/, '');
    return base + '/' + String(key).split('/').map(encodeURIComponent).join('/');
  };
  ready().catch(function () {});
})();
