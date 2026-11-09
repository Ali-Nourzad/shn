/* آیکون‌های SVG س.ح.ن — بدون ایموجی؛ رنگ از متن گرفته می‌شود */
(function () {
  var P = {
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0114 0M16 4.5a3.5 3.5 0 010 7M18 14a7 7 0 014 6"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2M3 13h18"/>',
    palette: '<path d="M12 3a9 9 0 100 18c1.5 0 2-1 1.5-2s0-2 1.5-2h2a4 4 0 004-4c0-5-4-10-9-10z"/><path d="M7.5 11h.01M10 7h.01M15 7h.01"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    "eye-off": '<path d="M3 3l18 18M10.6 5.1A9.7 9.7 0 0112 5c6 0 10 7 10 7a17 17 0 01-3.2 3.9M6.3 6.4A17 17 0 002 12s4 7 10 7a9.7 9.7 0 004-.9M9.9 9.9a3 3 0 004.2 4.2"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    back: '<path d="M4 12h16M14 6l6 6-6 6"/>',
    forward: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
    logout: '<path d="M10 4H5a1 1 0 00-1 1v14a1 1 0 001 1h5M15 8l4 4-4 4M19 12H9"/>',
    folder: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
    book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 21a2 2 0 002 0M8 7h7"/>',
    file: '<path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7"/>',
    link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v4M8 22h8"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M21 16l-5-5L5 20"/>',
    home: '<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
    star: '<path d="M12 2l3 7 7 .3-5.5 4.7 2 7-6.5-4-6.5 4 2-7L2 9.3 9 9z"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    chevron: '<path d="M6 9l6 6 6-6"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.600l12.8 12.8"/>',
    up: '<path d="M12 20V4M6 10l6-6 6 6"/>',
    down: '<path d="M12 4v16M6 14l6 6 6-6"/>',
    ext: '<path d="M7 17L17 7M8 7h9v9"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.200l2.1 2.100M17.7 17.700l2.1 2.100M2 12h3M19 12h3M4.2 19.800l2.1-2.100M17.7 6.300l2.1-2.1"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    rec: '<circle cx="12" cy="12" r="6"/>',
    text: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    card: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 10h10M7 14h6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500h.01"/>',
    warn: '<path d="M12 3l10 18H2zM12 10v5M12 18h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    send: '<path d="M21 3L3 11l7 3 3 7z"/>',
    chat: '<path d="M4 5a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2h-7l-5 4v-4H6a2 2 0 01-2-2z"/>',
    clip: '<path d="M20 11l-8.500 8.500a5 5 0 01-7-7L13 4a3.500 3.500 0 015 5l-8.500 8.500a2 2 0 01-3-3L14 7"/>',
    reply: '<path d="M9 7L4 12l5 5M4 12h10a6 6 0 016 6v1"/>',
    share: '<path d="M15 7l5 5-5 5M20 12H10a6 6 0 00-6 6v1"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>',
    headset: '<path d="M4 14v-2a8 8 0 0116 0v2M4 14h3v5H5a1 1 0 01-1-1zM20 14h-3v5h2a1 1 0 001-1z"/>',
    arrowdown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    select: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.500 12l2.500 2.500 4.500-5"/>',
    pin: '<path d="M12 21v-6M8 4h8l-1 6 3 3H6l3-3z"/>',
    group: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.500"/><path d="M3 19a6 6 0 0112 0M15 19a5 5 0 016-4"/>',
    userplus: '<circle cx="9" cy="8" r="3.500"/><path d="M2 20a7 7 0 0114 0M19 8v6M16 11h6"/>',
    logoutgrp: '<path d="M10 4H5a1 1 0 00-1 1v14a1 1 0 001 1h5M15 8l4 4-4 4M19 12H9"/>'
  };
  window.IC_NAMES = Object.keys(P);
  window.ic = function (name, cls) {
    var d = P[name] || P.folder;
    return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  };
  /* جایگزینی <i data-ic="name"></i> در HTML ثابت */
  window.icInit = function (root) {
    (root || document).querySelectorAll('[data-ic]').forEach(function (el) {
      el.innerHTML = window.ic(el.getAttribute('data-ic'));
      el.removeAttribute('data-ic');
    });
  };
})();
