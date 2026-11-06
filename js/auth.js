/* صفحه‌ی ورود: کاربر (ایمیل + رمز) و کارمند (ایمیل + رمز، و در اولین ورود کد کارمند) */
(function () {
  'use strict';
  var S = SHN, $ = S.$, sb = S.sb;
  if (!sb) { S.toast(S.connectError, 'error'); }

  /* منو */
  S.mountMenu($('menuBtn'), function () {
    var pal = document.createElement('div'); pal.appendChild(S.paletteNode());
    return [
      { sep: true, label: 'رنگ‌بندی سایت' }, { node: pal }, { sep: true },
      { icon: 'phone', label: 'تماس با پشتیبانی', onClick: function () { S.supportModal('call'); } },
      { icon: 'mail', label: 'پیام به پشتیبانی', onClick: function () { S.supportModal('message'); } }
    ];
  });

  function pwField(id, label, ph, ac) {
    return '<div class="field"><label for="' + id + '">' + label + '</label><div class="pw">' +
      '<input id="' + id + '" type="password" placeholder="' + ph + '" autocomplete="' + ac + '" required>' +
      '<button type="button" class="eye" data-eye="' + id + '" aria-label="نمایش رمز">' + ic('eye') + '</button></div></div>';
  }
  function wireEyes(root) {
    root.querySelectorAll('[data-eye]').forEach(function (b) {
      b.onclick = function () {
        var i = root.querySelector('#' + b.dataset.eye), show = i.type === 'password';
        i.type = show ? 'text' : 'password'; b.innerHTML = ic(show ? 'eye-off' : 'eye');
      };
    });
  }
  function msg(root, text, type) { var m = root.querySelector('.msg'); m.className = 'msg ' + (type || ''); m.textContent = text || ''; }

  /* نقش را از پروفایل می‌خواند */
  async function profileOf(user) {
    var p = await S.getProfile(user.id);
    if (!p) throw new Error('پروفایل حساب پیدا نشد. با پشتیبانی تماس بگیرید.');
    return p;
  }
  function blockedText() { return 'حساب شما مسدود شده است. برای رفع مسدودی با پشتیبانی تماس بگیرید.'; }

  /* ---------- کاربر ---------- */
  function openUser() {
    var wrap = document.createElement('div');
    wrap.innerHTML =
      '<div class="seg"><button type="button" class="on" data-t="login">حساب دارم</button><button type="button" data-t="signup">حساب ندارم</button></div>' +
      '<form id="fLogin" novalidate>' +
        '<div class="field"><label for="lEmail">ایمیل</label><input id="lEmail" type="email" placeholder="example@gmail.com" autocomplete="email" required></div>' +
        pwField('lPass', 'رمز عبور', 'رمز عبور', 'current-password') +
        '<button class="btn primary wide" type="submit">ورود</button>' +
        '<div style="text-align:center;margin-top:10px"><button type="button" class="btn ghost sm" id="forgot">رمز عبور را فراموش کرده‌ام</button></div>' +
        '<div class="msg" aria-live="polite"></div></form>' +
      '<form id="fSign" novalidate hidden>' +
        '<div class="row2"><div class="field"><label for="sFirst">نام</label><input id="sFirst" autocomplete="given-name" required></div>' +
        '<div class="field"><label for="sLast">نام خانوادگی</label><input id="sLast" autocomplete="family-name" required></div></div>' +
        '<div class="field"><label for="sPhone">شماره تلفن</label><input id="sPhone" type="tel" placeholder="0912..." autocomplete="tel" required></div>' +
        '<div class="field"><label for="sEmail">ایمیل</label><input id="sEmail" type="email" placeholder="example@gmail.com" autocomplete="email" required></div>' +
        pwField('sPass', 'رمز عبور', 'حداقل ۶ کاراکتر', 'new-password') + pwField('sPass2', 'تکرار رمز عبور', 'تکرار رمز عبور', 'new-password') +
        '<button class="btn primary wide" type="submit">ساخت حساب</button><div class="msg" aria-live="polite"></div></form>';
    var m = S.modal({ title: 'کاربر', body: wrap, footer: false });
    wireEyes(wrap);
    var fL = wrap.querySelector('#fLogin'), fS = wrap.querySelector('#fSign');
    wrap.querySelectorAll('.seg button').forEach(function (b) {
      b.onclick = function () {
        wrap.querySelectorAll('.seg button').forEach(function (x) { x.classList.toggle('on', x === b); });
        fL.hidden = b.dataset.t !== 'login'; fS.hidden = b.dataset.t !== 'signup';
      };
    });

    fL.onsubmit = async function (e) {
      e.preventDefault();
      var email = wrap.querySelector('#lEmail').value.trim(), pass = wrap.querySelector('#lPass').value, btn = fL.querySelector('[type=submit]');
      if (!email || !pass) return msg(fL, 'ایمیل و رمز عبور را وارد کنید.', 'error');
      btn.disabled = true; msg(fL, 'در حال ورود…');
      try {
        var r = await sb.auth.signInWithPassword({ email: email, password: pass });
        if (r.error) throw r.error;
        var p = await profileOf(r.data.user);
        if (p.role === 'employee') { await S.signOut(false); return msg(fL, 'این حساب کارمند است؛ از کارت «کارمند» وارد شوید.', 'error'); }
        if (p.status === 'blocked') { await S.signOut(false); return msg(fL, blockedText(), 'error'); }
        location.href = 'user-dashboard.html';
      } catch (err) { msg(fL, S.errMsg(err), 'error'); }
      finally { btn.disabled = false; }
    };
    wrap.querySelector('#forgot').onclick = async function () {
      var email = wrap.querySelector('#lEmail').value.trim();
      if (!email) return msg(fL, 'ابتدا ایمیل خود را بنویسید، سپس این گزینه را بزنید.', 'error');
      try {
        var r = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
        if (r.error) throw r.error;
        msg(fL, 'اگر این ایمیل ثبت شده باشد، لینک بازنشانی رمز برایش ارسال شد.', 'success');
      } catch (err) { msg(fL, S.errMsg(err), 'error'); }
    };

    fS.onsubmit = async function (e) {
      e.preventDefault();
      var v = function (id) { return wrap.querySelector('#' + id).value.trim(); };
      var first = v('sFirst'), last = v('sLast'), phone = S.faDigits(v('sPhone')).replace(/[\s-]/g, ''), email = v('sEmail');
      var pass = wrap.querySelector('#sPass').value, pass2 = wrap.querySelector('#sPass2').value, btn = fS.querySelector('[type=submit]');
      if (!first || !last || !phone || !email || !pass) return msg(fS, 'لطفاً همه‌ی فیلدها را کامل کنید.', 'error');
      if (!/^(\+98|0)?9\d{9}$/.test(phone)) return msg(fS, 'شماره‌ی تلفن همراه معتبر نیست (مثال: 09121234567).', 'error');
      if (pass.length < 6) return msg(fS, 'رمز عبور باید حداقل ۶ کاراکتر باشد.', 'error');
      if (pass !== pass2) return msg(fS, 'رمز عبور و تکرار آن یکسان نیست.', 'error');
      btn.disabled = true; msg(fS, 'در حال ساخت حساب…');
      try {
        var r = await sb.auth.signUp({ email: email, password: pass, options: { data: { first_name: first, last_name: last, phone: phone } } });
        if (r.error) throw r.error;
        if (!r.data.user || (r.data.user.identities && !r.data.user.identities.length)) throw new Error('این ایمیل قبلاً ثبت شده است.');
        if (!r.data.session) return msg(fS, 'حساب ساخته شد. ایمیل خود را بررسی و حساب را تأیید کنید؛ سپس از «حساب دارم» وارد شوید.', 'success');
        msg(fS, 'حساب ساخته شد. در حال انتقال…', 'success');
        setTimeout(function () { location.href = 'user-dashboard.html'; }, 600);
      } catch (err) { msg(fS, S.errMsg(err), 'error'); }
      finally { btn.disabled = false; }
    };
  }

  /* ---------- کارمند ---------- */
  function openEmployee() {
    var wrap = document.createElement('div');
    wrap.innerHTML =
      '<form id="fEmp" novalidate>' +
      '<div class="field"><label for="eEmail">ایمیل</label><input id="eEmail" type="email" placeholder="example@gmail.com" autocomplete="email" required></div>' +
      pwField('ePass', 'رمز عبور', 'رمز عبور', 'current-password') +
      '<div class="field"><label for="eCode">کد کارمند <span class="muted">(فقط برای اولین ورود)</span></label><div class="pw">' +
      '<input id="eCode" class="ltr" type="password" placeholder="اگر قبلاً وارد شده‌اید لازم نیست" autocomplete="off">' +
      '<button type="button" class="eye" data-eye="eCode" aria-label="نمایش کد">' + ic('eye') + '</button></div>' +
      '<div class="hint">اگر حساب کاربری ندارید، ابتدا از کارت «کاربر» ثبت‌نام کنید؛ بعد با کدی که کارمند دیگری ساخته اینجا وارد شوید.</div></div>' +
      '<button class="btn primary wide" type="submit">ورود</button><div class="msg" aria-live="polite"></div></form>';
    S.modal({ title: 'کارمند', body: wrap, footer: false });
    wireEyes(wrap);
    var f = wrap.querySelector('#fEmp');
    f.onsubmit = async function (e) {
      e.preventDefault();
      var email = wrap.querySelector('#eEmail').value.trim(), pass = wrap.querySelector('#ePass').value, code = wrap.querySelector('#eCode').value.trim();
      var btn = f.querySelector('[type=submit]');
      if (!email || !pass) return msg(f, 'ایمیل و رمز عبور را وارد کنید.', 'error');
      btn.disabled = true; msg(f, 'در حال بررسی…');
      try {
        var r = await sb.auth.signInWithPassword({ email: email, password: pass });
        if (r.error) throw r.error;
        var p = await profileOf(r.data.user);
        if (p.status === 'blocked') { await S.signOut(false); return msg(f, blockedText(), 'error'); }
        if (p.role !== 'employee') {
          if (!code) { await S.signOut(false); return msg(f, 'این حساب کارمند نیست. اگر کد کارمند دارید در فیلد «کد کارمند» وارد کنید.', 'error'); }
          var rc = await sb.rpc('redeem_employee_code', { p_code: code });
          if (rc.error) throw rc.error;
          if (!rc.data) { await S.signOut(false); return msg(f, 'کد کارمند اشتباه است یا قبلاً مصرف شده.', 'error'); }
        }
        location.href = 'employee_dashboard.html';
      } catch (err) { msg(f, S.errMsg(err), 'error'); }
      finally { btn.disabled = false; }
    };
  }

  $('cardUser').onclick = openUser;
  $('cardEmployee').onclick = openEmployee;

  /* اگر قبلاً وارد شده بود، میان‌بر نشان بده */
  (async function () {
    var s = await S.getSession(); if (!s) return;
    try {
      var p = await S.getProfile(s.user.id); if (!p) return;
      var target = p.role === 'employee' ? 'employee_dashboard.html' : 'user-dashboard.html';
      $('resumeText').textContent = 'با حساب «' + (p.email || s.user.email) + '» وارد شده‌اید.';
      $('resume').hidden = false;
      $('resumeGo').onclick = function () { if (p.status === 'blocked') return S.toast('حساب شما مسدود است.', 'error'); location.href = target; };
      $('resumeOut').onclick = async function () { await S.signOut(false); $('resume').hidden = true; S.toast('از حساب خارج شدید.', 'success'); };
    } catch (e) {}
  })();
})();
