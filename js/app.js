/* ==========================================================================
   Ruteo — trip planner
   Semua data disimpan di localStorage browser, tanpa server.
   ========================================================================== */
(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     Konstanta
     ------------------------------------------------------------------------ */
  const KEY = 'ruteo.v1';
  const UI_KEY = 'ruteo.ui';

  const CATEGORIES = [
    { id: 'transport', name: 'Transportasi', color: '#1D5FA8' },
    { id: 'stay', name: 'Penginapan', color: '#7A4FA0' },
    { id: 'food', name: 'Makan & minum', color: '#E8A317' },
    { id: 'activity', name: 'Wisata & tiket', color: '#146B4E' },
    { id: 'shopping', name: 'Oleh-oleh & belanja', color: '#B83227' },
    { id: 'other', name: 'Lainnya', color: '#7C8781' },
  ];

  const PLACE_TYPES = [
    { id: 'wisata', name: 'Wisata', cat: 'activity' },
    { id: 'kuliner', name: 'Kuliner', cat: 'food' },
    { id: 'penginapan', name: 'Penginapan', cat: 'stay' },
    { id: 'belanja', name: 'Belanja', cat: 'shopping' },
    { id: 'lainnya', name: 'Lainnya', cat: 'other' },
  ];

  // Warna jalur tiap hari, terinspirasi peta jalur kereta
  const DAY_COLORS = ['#146B4E', '#1D5FA8', '#E0A019', '#B83227', '#7A4FA0', '#0E8C8C', '#A0522D'];
  const MEMBER_COLORS = ['#146B4E', '#1D5FA8', '#B83227', '#7A4FA0', '#9A6A12', '#0E7C7C', '#A0522D', '#4A5568'];

  const NAV = [
    { id: 'itinerary', label: 'Itinerary', icon: 'route' },
    { id: 'places', label: 'Tempat', icon: 'pin' },
    { id: 'budget', label: 'Budget', icon: 'wallet' },
    { id: 'split', label: 'Split bill', icon: 'receipt' },
    { id: 'share', label: 'Bagikan', icon: 'share' },
  ];

  /* ------------------------------------------------------------------------
     Utilitas
     ------------------------------------------------------------------------ */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const sum = (list) => list.reduce((a, b) => a + (Number(b) || 0), 0);

  const IDR = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
  const NUM = new Intl.NumberFormat('id-ID');
  const money = (n) => IDR.format(Math.round(n || 0));
  const parseMoney = (v) => parseInt(String(v ?? '').replace(/\D/g, ''), 10) || 0;
  const groupDigits = (n) => (n ? NUM.format(n) : '');

  const catById = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1];
  const placeTypeById = (id) => PLACE_TYPES.find((p) => p.id === id) || PLACE_TYPES[PLACE_TYPES.length - 1];

  function parseDate(s) {
    if (!s || typeof s !== 'string') return null;
    const [y, m, d] = s.split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  }
  const pad = (n) => String(n).padStart(2, '0');
  const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const fmt = (d, opts) => d.toLocaleDateString('id-ID', opts);
  const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const timeText = (t) => (t ? t.replace(':', '.') : '');

  function tripDays(t) {
    const s = parseDate(t.startDate);
    if (!s) return [];
    const e = parseDate(t.endDate);
    const end = e && e >= s ? e : s;
    const out = [];
    for (let d = new Date(s); d <= end && out.length < 60; d = addDays(d, 1)) out.push(new Date(d));
    return out;
  }

  function dateRangeText(t) {
    const days = tripDays(t);
    if (!days.length) return 'Tanggal belum diatur';
    const a = days[0];
    const b = days[days.length - 1];
    if (days.length === 1) return fmt(a, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const sameYear = a.getFullYear() === b.getFullYear();
    const left = fmt(a, { weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
    const right = fmt(b, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    return `${left} – ${right}, ${days.length} hari`;
  }

  function countdownText(t) {
    const days = tripDays(t);
    if (!days.length) return '';
    const now = today();
    const diff = Math.round((days[0] - now) / 86400000);
    if (diff > 1) return `${diff} hari lagi`;
    if (diff === 1) return 'Berangkat besok';
    if (now <= days[days.length - 1]) return `Hari ke-${Math.round((now - days[0]) / 86400000) + 1} dari ${days.length}`;
    return 'Trip selesai';
  }

  function initials(name) {
    const p = String(name).trim().split(/\s+/);
    return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase();
  }

  function mapsUrl(query, t) {
    // Nama kota hanya ditambahkan kalau trip punya satu kota, supaya pencarian tidak salah kota
    const cities = t ? t.destinations : [];
    const mentioned = cities.some((c) => query.toLowerCase().includes(c.toLowerCase()));
    const q = cities.length === 1 && !mentioned ? `${query}, ${cities[0]}` : query;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  }

  function safeUrl(u) {
    try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch (e) { return ''; }
  }

  /* ------------------------------------------------------------------------
     Ikon & logo
     ------------------------------------------------------------------------ */
  const ICONS = {
    route: '<circle cx="6" cy="18" r="2.3"/><circle cx="18" cy="6" r="2.3"/><path d="M8.3 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.7"/>',
    pin: '<path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0c0 5.2-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    wallet: '<path d="M4 7.5h14.5A1.5 1.5 0 0 1 20 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z"/><path d="M4 7.5 15 4.3v3.2"/><circle cx="16" cy="14" r="1.1"/>',
    receipt: '<path d="M6 3.5h12v17l-2.5-1.6-2.5 1.6-2.5-1.6-2.5 1.6L6 19.2z"/><path d="M9 8.5h6M9 12h6M9 15.5h3"/>',
    share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 13.2 7.6 4.1M15.8 6.7 8.2 10.8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4.2L19 9.2 14.8 5 4 15.8z"/><path d="m13 6.8 4.2 4.2"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    download: '<path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14"/>',
    upload: '<path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 19.5h14"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    chat: '<path d="M4.5 19.5 6 15.6A7.5 7.5 0 1 1 9 18.6z"/>',
    print: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7.5" rx="1.5"/><path d="M7 14h10v6H7z"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    map: '<path d="m9 5-5 2v12l5-2 6 2 5-2V5l-5 2z"/><path d="M9 5v12M15 7v12"/>',
    users: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><path d="M15.5 5.8a3 3 0 0 1 0 5.4M17.5 19a5.5 5.5 0 0 0-2.3-4.5"/>',
    arrow: '<path d="M5 12h14m0 0-5-5m5 5-5 5"/>',
    home: '<path d="M4 10.5 12 4l8 6.5V20h-5.5v-6h-5v6H4z"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10.2 11v5M13.8 11v5"/>',
  };
  const icon = (name, cls = '') =>
    `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  // Logo: jalan berkelok dari titik berangkat (titik penuh) ke titik tujuan (cincin)
  function logoMark(size = 36) {
    return `<svg class="logo-mark" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true">
      <g transform="translate(-0.5 -2.5)">
        <path d="M8 38h9a7 7 0 0 0 7-7v-6a7 7 0 0 1 7-7h4" fill="none" stroke="#146B4E" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="8" cy="38" r="3.4" fill="#17211D"/>
        <circle cx="38" cy="18" r="5" fill="#FFFFFF" stroke="#17211D" stroke-width="3.2"/>
      </g>
    </svg>`;
  }
  const wordmark = () => '<span class="wordmark">ruteo</span>';

  /* ------------------------------------------------------------------------
     State & penyimpanan
     ------------------------------------------------------------------------ */
  function normalizeTrip(t) {
    t = t || {};
    const budget = t.budget || {};
    // Kota tujuan bisa lebih dari satu. Data lama hanya punya `destination` (teks).
    const listed = arr(t.destinations).map((c) => String(c).trim()).filter(Boolean);
    const destinations = (listed.length ? listed : (t.destination ? [String(t.destination).trim()] : [])).slice(0, 20);
    return {
      id: String(t.id || uid()),
      name: String(t.name || 'Trip tanpa nama').slice(0, 120),
      destinations,
      destination: destinations.join(', '),
      startDate: parseDate(t.startDate) ? t.startDate : '',
      endDate: parseDate(t.endDate) ? t.endDate : (parseDate(t.startDate) ? t.startDate : ''),
      members: arr(t.members).filter((m) => m && m.id && m.name).map((m) => ({ id: String(m.id), name: String(m.name) })),
      activities: arr(t.activities).filter((a) => a && a.id).map((a) => ({
        id: String(a.id), title: String(a.title || 'Kegiatan'), day: Number.isInteger(a.day) ? a.day : -1,
        time: a.time || '', endTime: a.endTime || '', location: a.location || '', category: a.category || 'activity',
        cost: Number(a.cost) || 0, assignees: arr(a.assignees).map(String), note: a.note || '', placeId: a.placeId || '',
      })),
      places: arr(t.places).filter((p) => p && p.id).map((p) => ({
        id: String(p.id), name: String(p.name || 'Tempat'), type: p.type || 'wisata', address: p.address || '',
        url: p.url || '', priority: p.priority === 'must' ? 'must' : 'nice', note: p.note || '', visited: !!p.visited,
      })),
      expenses: arr(t.expenses).filter((e) => e && e.id).map((e) => ({
        id: String(e.id), title: String(e.title || 'Pengeluaran'), amount: Number(e.amount) || 0, date: e.date || '',
        category: e.category || 'other', paidBy: String(e.paidBy || ''), splitMode: e.splitMode === 'custom' ? 'custom' : 'equal',
        splitAmong: arr(e.splitAmong).map(String), shares: e.shares && typeof e.shares === 'object' ? e.shares : {}, note: e.note || '',
      })),
      payments: arr(t.payments).filter((p) => p && p.id).map((p) => ({
        id: String(p.id), from: String(p.from), to: String(p.to), amount: Number(p.amount) || 0, date: p.date || '',
      })),
      budget: { total: Number(budget.total) || 0, limits: budget.limits && typeof budget.limits === 'object' ? budget.limits : {} },
      isSample: !!t.isSample,
      createdAt: t.createdAt || Date.now(),
      updatedAt: t.updatedAt || Date.now(),
    };
  }

  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && Array.isArray(s.trips)) return { trips: s.trips.map(normalizeTrip), activeTripId: s.activeTripId || null };
    } catch (e) { /* data rusak: mulai dari kosong */ }
    return { trips: [], activeTripId: null };
  }
  function loadUI() {
    try { return JSON.parse(localStorage.getItem(UI_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  let state = loadState();
  const savedUI = loadUI();
  const ui = { view: savedUI.view || 'itinerary', home: !!savedUI.home, memberFilter: '', placeFilter: 'all', shareMember: '' };

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      localStorage.setItem(UI_KEY, JSON.stringify({ view: ui.view, home: ui.home }));
    } catch (e) {
      toast('Perubahan tidak tersimpan. Penyimpanan browser penuh atau diblokir.');
    }
  }

  function currentTrip() {
    return state.trips.find((t) => t.id === state.activeTripId) || state.trips[0] || null;
  }

  function commit(t) {
    if (t) t.updatedAt = Date.now();
    persist();
    render();
  }

  /* Riwayat browser: tombol Back/Forward berpindah antara Beranda, trip, dan menu */
  const snapshot = () => ({ ruteo: 1, home: ui.home, view: ui.view, trip: state.activeTripId });
  function go(changes = {}) {
    Object.assign(ui, changes.ui || {});
    if (changes.trip) state.activeTripId = changes.trip;
    persist();
    render();
    window.scrollTo({ top: 0 });
    history.pushState(snapshot(), '');
  }
  window.addEventListener('popstate', (e) => {
    const s = e.state;
    if (!s || !s.ruteo) return;
    ui.home = !!s.home;
    ui.view = s.view || 'itinerary';
    if (s.trip && state.trips.some((t) => t.id === s.trip)) state.activeTripId = s.trip;
    persist();
    render();
  });

  /* ------------------------------------------------------------------------
     Perhitungan
     ------------------------------------------------------------------------ */
  function sortActs(list) {
    return list.slice().sort((a, b) => {
      if (!a.time && !b.time) return 0;
      if (!a.time) return 1;
      if (!b.time) return -1;
      return a.time.localeCompare(b.time);
    });
  }

  function equalShares(amount, ids) {
    const s = {};
    const n = ids.length;
    if (!n) return s;
    const base = Math.floor(amount / n);
    let rem = Math.round(amount - base * n);
    ids.forEach((id) => { s[id] = base + (rem > 0 ? 1 : 0); if (rem > 0) rem -= 1; });
    return s;
  }

  function expenseShares(e) {
    if (e.splitMode === 'custom') {
      const s = {};
      e.splitAmong.forEach((id) => { s[id] = Number(e.shares[id]) || 0; });
      return s;
    }
    return equalShares(e.amount, e.splitAmong);
  }

  // Saldo positif = orang ini harus menerima uang, negatif = harus membayar
  function computeBalances(t) {
    const bal = {};
    const paid = {};
    const share = {};
    t.members.forEach((m) => { bal[m.id] = 0; paid[m.id] = 0; share[m.id] = 0; });
    t.expenses.forEach((e) => {
      if (e.paidBy in bal) { bal[e.paidBy] += e.amount; paid[e.paidBy] += e.amount; }
      const s = expenseShares(e);
      Object.keys(s).forEach((id) => { if (id in bal) { bal[id] -= s[id]; share[id] += s[id]; } });
    });
    t.payments.forEach((p) => {
      if (p.from in bal) bal[p.from] += p.amount;
      if (p.to in bal) bal[p.to] -= p.amount;
    });
    return { bal, paid, share };
  }

  // Transfer seminimal mungkin agar semua lunas
  function settlements(bal) {
    const cred = Object.entries(bal).filter(([, v]) => v > 0.5).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v);
    const debt = Object.entries(bal).filter(([, v]) => v < -0.5).map(([id, v]) => ({ id, v: -v })).sort((a, b) => b.v - a.v);
    const out = [];
    let i = 0;
    let j = 0;
    while (i < debt.length && j < cred.length) {
      const amt = Math.min(debt[i].v, cred[j].v);
      if (amt >= 1) out.push({ from: debt[i].id, to: cred[j].id, amount: Math.round(amt) });
      debt[i].v -= amt;
      cred[j].v -= amt;
      if (debt[i].v < 0.5) i += 1;
      if (cred[j].v < 0.5) j += 1;
    }
    return out;
  }

  const memberName = (t, id) => (t.members.find((m) => m.id === id) || { name: 'Anggota terhapus' }).name;

  /* ------------------------------------------------------------------------
     Render: kerangka
     ------------------------------------------------------------------------ */
  let mapDrawn = false; // animasi garis di Beranda cukup sekali per kunjungan

  function render() {
    const app = $('#app');
    const t = currentTrip();
    if (!t || ui.home) {
      app.innerHTML = welcomeHTML();
      mapDrawn = true;
      document.title = 'Ruteo — Rencanakan rute perjalananmu';
      return;
    }
    state.activeTripId = t.id;
    if (!NAV.some((n) => n.id === ui.view)) ui.view = 'itinerary';
    app.innerHTML = `
      <div class="shell">
        ${sidebarHTML(t)}
        ${topbarHTML(t)}
        <main class="main" id="main">
          ${headerHTML(t)}
          ${viewHTML(t)}
        </main>
        ${bottomNavHTML()}
      </div>`;
    document.title = `${t.name} — Ruteo`;
  }

  function viewHTML(t) {
    switch (ui.view) {
      case 'places': return placesHTML(t);
      case 'budget': return budgetHTML(t);
      case 'split': return splitHTML(t);
      case 'share': return shareHTML(t);
      default: return itineraryHTML(t);
    }
  }

  function sidebarHTML(t) {
    return `
      <aside class="sidebar">
        <a class="brand" href="#" data-action="goHome" aria-label="Ke Beranda Ruteo">${logoMark(36)}${wordmark()}</a>
        <nav class="side-nav" aria-label="Menu trip">
          <ul>
            <li class="side-home"><button class="side-link" data-action="goHome">${icon('home')}<span>Beranda</span></button></li>${NAV.map((n) => `
            <li><button class="side-link ${ui.view === n.id ? 'is-active' : ''}" data-action="nav" data-view="${n.id}" ${ui.view === n.id ? 'aria-current="page"' : ''}>${icon(n.icon)}<span>${n.label}</span></button></li>`).join('')}
          </ul>
        </nav>
        <section class="side-trips" aria-label="Daftar trip">
          <h2>Trip kamu</h2>
          <ul>${state.trips.map((x) => `
            <li><button class="trip-link ${x.id === t.id ? 'is-active' : ''}" data-action="switchTrip" data-id="${esc(x.id)}">
              <span class="tl-name">${esc(x.name)}</span>
              <span class="tl-meta">${esc(x.destination || 'Tujuan belum diisi')}</span>
            </button></li>`).join('')}
          </ul>
          <button class="side-act" data-action="newTrip">${icon('plus')}Buat trip baru</button>
          <button class="side-act" data-action="importFile">${icon('upload')}Impor file trip</button>
        </section>
        <p class="side-foot">Semua data tersimpan di browser ini.</p>
      </aside>`;
  }

  function topbarHTML(t) {
    return `
      <div class="topbar">
        <button class="topbar-home" data-action="goHome" aria-label="Ke Beranda">${logoMark(32)}</button>
        <label class="sr-only" for="tripSelect">Pilih trip</label>
        <select id="tripSelect" data-change="switchTrip">
          ${state.trips.map((x) => `<option value="${esc(x.id)}" ${x.id === t.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
          <option value="__new">+ Buat trip baru</option>
          <option value="__import">Impor file trip</option>
        </select>
      </div>`;
  }

  function bottomNavHTML() {
    return `<nav class="bottom-nav" aria-label="Menu trip">${NAV.map((n) => `
      <button class="${ui.view === n.id ? 'is-active' : ''}" data-action="nav" data-view="${n.id}" ${ui.view === n.id ? 'aria-current="page"' : ''}>${icon(n.icon)}<span>${n.label}</span></button>`).join('')}
    </nav>`;
  }

  function avatar(t, m) {
    const i = Math.max(0, t.members.findIndex((x) => x.id === m.id));
    return `<span class="avatar" style="--c:${MEMBER_COLORS[i % MEMBER_COLORS.length]}" title="${esc(m.name)}">${esc(initials(m.name))}</span>`;
  }

  function headerHTML(t) {
    const cd = countdownText(t);
    const members = t.members.length
      ? `<ul class="member-stack" aria-label="Anggota trip">${t.members.map((m) => `<li>${avatar(t, m)}</li>`).join('')}</ul><span class="member-count">${t.members.length} orang</span>`
      : '';
    return `
      <header class="trip-head">
        <div class="th-main">
          <p class="th-dest">${icon('pin')}${t.destinations.length
            ? t.destinations.map((c) => `<span>${esc(c)}</span>`).join('<span class="dest-sep"><span class="sr-only">, lalu</span></span>')
            : '<span>Tujuan belum diisi</span>'}</p>
          <h1>${esc(t.name)}</h1>
          <p class="th-dates">${icon('calendar')}<span>${esc(dateRangeText(t))}</span>${cd ? `<span class="th-count">${esc(cd)}</span>` : ''}</p>
        </div>
        <div class="th-side">
          ${members}
          <button class="btn btn-quiet" data-action="editTrip">${icon(t.members.length ? 'sliders' : 'users')}${t.members.length ? 'Atur trip' : 'Atur trip & anggota'}</button>
        </div>
      </header>`;
  }

  function emptyHTML(title, text, action, label, extra = '') {
    return `<div class="empty"><h3>${esc(title)}</h3><p>${esc(text)}</p>${action ? `<button class="btn btn-primary" ${action}>${label}</button>` : ''}${extra}</div>`;
  }

  /* ------------------------------------------------------------------------
     Render: itinerary
     ------------------------------------------------------------------------ */
  function itineraryHTML(t) {
    const days = tripDays(t);
    if (!days.length) {
      return `<section class="view"><div class="view-head"><div><h2>Itinerary</h2></div></div>
        ${emptyHTML('Tentukan tanggal trip dulu', 'Itinerary disusun per hari, jadi Ruteo perlu tahu kapan trip dimulai dan selesai.', 'data-action="editTrip"', 'Atur tanggal trip')}</section>`;
    }
    const filter = t.members.some((m) => m.id === ui.memberFilter) ? ui.memberFilter : '';
    const visible = (a) => !filter || !a.assignees.length || a.assignees.includes(filter);
    const byDay = days.map((_, i) => sortActs(t.activities.filter((a) => a.day === i)));
    const loose = sortActs(t.activities.filter((a) => !(a.day >= 0 && a.day < days.length)));
    const planned = sum(t.activities.map((a) => a.cost));

    return `
      <section class="view">
        <div class="view-head">
          <div>
            <h2>Itinerary</h2>
            <p class="view-sub">${t.activities.length} kegiatan dalam ${days.length} hari${planned ? `, perkiraan biaya ${money(planned)}` : ''}.</p>
          </div>
          ${t.members.length ? `
          <label class="inline-select">${icon('users')}<span>Jadwal untuk</span>
            <select data-change="memberFilter">
              <option value="">Semua orang</option>
              ${t.members.map((m) => `<option value="${esc(m.id)}" ${filter === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
            </select>
          </label>` : ''}
        </div>
        <nav class="line-strip" aria-label="Lompat ke hari">
          <ol>${days.map((d, i) => `
            <li style="--line:${DAY_COLORS[i % DAY_COLORS.length]}">
              <button class="ls-btn" data-action="scrollDay" data-day="${i}">
                <span class="ls-dot"></span>
                <span class="ls-day">Hari ${i + 1}</span>
                <span class="ls-date">${fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <span class="ls-count">${byDay[i].length ? `${byDay[i].length} kegiatan` : 'Masih kosong'}</span>
              </button>
            </li>`).join('')}
          </ol>
        </nav>
        <div class="days">
          ${days.map((d, i) => dayHTML(t, i, `Hari ${i + 1}`, fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }), DAY_COLORS[i % DAY_COLORS.length], byDay[i], visible)).join('')}
          ${loose.length ? dayHTML(t, -1, 'Belum dijadwalkan', 'Kegiatan tanpa hari, atau di luar tanggal trip', '#9AA59F', loose, visible) : ''}
        </div>
      </section>`;
  }

  function dayHTML(t, i, title, sub, color, acts, visible) {
    const shown = acts.filter(visible);
    const hidden = acts.length - shown.length;
    const cost = sum(acts.map((a) => a.cost));
    const loose = i < 0;
    let body;
    if (shown.length) body = `<ol class="stops">${shown.map((a) => stopHTML(t, a)).join('')}</ol>`;
    else if (acts.length) body = '<p class="day-empty">Orang ini tidak ikut kegiatan apa pun di hari ini. Waktu bebas.</p>';
    else body = '<p class="day-empty">Belum ada kegiatan. Tambahkan sendiri, atau ambil dari daftar Tempat.</p>';

    return `
      <article class="day ${loose ? 'is-loose' : ''}" id="day-${i}" style="--line:${color}">
        <header class="day-head">
          <span class="day-badge" aria-hidden="true">${loose ? '?' : `H${i + 1}`}</span>
          <div class="day-title"><h3>${esc(title)}</h3><p>${esc(sub)}</p></div>
          ${cost ? `<span class="day-cost money">${money(cost)}</span>` : ''}
          ${loose ? '' : `<button class="btn btn-line" data-action="addActivity" data-day="${i}">${icon('plus')}Kegiatan</button>`}
        </header>
        ${body}
        ${hidden && shown.length ? `<p class="day-hidden">${hidden} kegiatan lain di hari ini tidak diikuti orang ini.</p>` : ''}
      </article>`;
  }

  function stopHTML(t, a) {
    const cat = catById(a.category);
    const who = a.assignees.length ? a.assignees.map((id) => t.members.find((m) => m.id === id)).filter(Boolean) : null;
    return `
      <li class="stop">
        <div class="stop-time">${a.time ? `<time>${esc(timeText(a.time))}</time>` : '<span class="no-time">Bebas</span>'}${a.endTime ? `<span class="stop-end">– ${esc(timeText(a.endTime))}</span>` : ''}</div>
        <span class="stop-node" aria-hidden="true"></span>
        <div class="stop-body">
          <div class="stop-top">
            <button class="stop-title" data-action="editActivity" data-id="${esc(a.id)}">${esc(a.title)}</button>
            <button class="icon-btn stop-edit" data-action="editActivity" data-id="${esc(a.id)}" aria-label="Ubah ${esc(a.title)}">${icon('edit')}</button>
          </div>
          ${a.location ? `<a class="stop-loc" href="${esc(mapsUrl(a.location, t))}" target="_blank" rel="noopener">${icon('pin')}${esc(a.location)}</a>` : ''}
          ${a.note ? `<p class="stop-note">${esc(a.note)}</p>` : ''}
          <div class="stop-meta">
            <span class="tag" style="--c:${cat.color}">${esc(cat.name)}</span>
            ${a.cost ? `<span class="money">${money(a.cost)}</span>` : ''}
            ${who ? `<span class="stop-who" aria-label="Diikuti ${esc(who.map((m) => m.name).join(', '))}">${who.map((m) => avatar(t, m)).join('')}</span>` : (t.members.length ? '<span class="stop-who-all">Semua ikut</span>' : '')}
          </div>
        </div>
      </li>`;
  }

  /* ------------------------------------------------------------------------
     Render: tempat tujuan
     ------------------------------------------------------------------------ */
  function placesHTML(t) {
    const f = ui.placeFilter;
    const counts = Object.fromEntries(PLACE_TYPES.map((p) => [p.id, t.places.filter((x) => x.type === p.id).length]));
    const todo = t.places.filter((p) => !p.visited).length;
    const list = t.places
      .filter((p) => f === 'all' || (f === 'todo' ? !p.visited : p.type === f))
      .slice()
      .sort((a, b) => (a.visited - b.visited) || ((b.priority === 'must') - (a.priority === 'must')) || a.name.localeCompare(b.name));
    const days = tripDays(t);

    const chip = (id, label, n) => `<button class="chip ${f === id ? 'is-active' : ''}" data-action="placeFilter" data-filter="${id}" aria-pressed="${f === id}">${esc(label)} <span class="count">${n}</span></button>`;

    let body;
    if (!t.places.length) {
      body = emptyHTML('Simpan tempat yang ingin dikunjungi', 'Kumpulkan dulu tempat wisata, kuliner, dan penginapan incaran. Nanti tinggal dimasukkan ke itinerary.', 'data-action="addPlace"', `${icon('plus')}Tambah tempat`);
    } else if (!list.length) {
      body = '<p class="muted">Tidak ada tempat di filter ini.</p>';
    } else {
      body = `<ul class="place-list">${list.map((p) => {
        const type = placeTypeById(p.type);
        const linked = t.activities.find((a) => a.placeId === p.id);
        const dayLabel = linked ? (linked.day >= 0 && linked.day < days.length ? `Ada di Hari ${linked.day + 1}` : 'Ada di itinerary') : '';
        const link = safeUrl(p.url) || mapsUrl(p.address ? `${p.name}, ${p.address}` : p.name, t);
        return `
          <li class="place ${p.visited ? 'is-done' : ''}">
            <button class="place-check" data-action="togglePlace" data-id="${esc(p.id)}" role="checkbox" aria-checked="${p.visited}" aria-label="Sudah dikunjungi: ${esc(p.name)}">${icon('check')}</button>
            <div>
              <div class="place-top"><h3>${esc(p.name)}</h3>${p.priority === 'must' ? '<span class="badge-must">Wajib</span>' : ''}</div>
              <p class="place-meta"><span class="tag" style="--c:${catById(type.cat).color}">${esc(type.name)}</span>${p.address ? `<span>${esc(p.address)}</span>` : ''}</p>
              ${p.note ? `<p class="place-note">${esc(p.note)}</p>` : ''}
              <div class="place-actions">
                <a href="${esc(link)}" target="_blank" rel="noopener">${icon('map')}Buka di Maps</a>
                ${linked ? `<button class="is-scheduled" data-action="nav" data-view="itinerary">${icon('check')}${esc(dayLabel)}</button>` : `<button data-action="placeToItinerary" data-id="${esc(p.id)}">${icon('plus')}Masukkan ke itinerary</button>`}
                <button data-action="editPlace" data-id="${esc(p.id)}">${icon('edit')}Ubah</button>
              </div>
            </div>
          </li>`;
      }).join('')}</ul>`;
    }

    return `
      <section class="view">
        <div class="view-head">
          <div>
            <h2>Tempat tujuan</h2>
            <p class="view-sub">${t.places.length ? `${t.places.length} tempat tersimpan, ${todo} belum dikunjungi.` : 'Daftar incaran sebelum disusun jadi jadwal.'}</p>
          </div>
          ${t.places.length ? `<button class="btn btn-primary" data-action="addPlace">${icon('plus')}Tambah tempat</button>` : ''}
        </div>
        ${t.places.length ? `<div class="chips" role="group" aria-label="Saring tempat">
          ${chip('all', 'Semua', t.places.length)}${chip('todo', 'Belum dikunjungi', todo)}
          ${PLACE_TYPES.filter((p) => counts[p.id]).map((p) => chip(p.id, p.name, counts[p.id])).join('')}
        </div>` : ''}
        ${body}
      </section>`;
  }

  /* ------------------------------------------------------------------------
     Render: budget
     ------------------------------------------------------------------------ */
  function budgetHTML(t) {
    const spentBy = {};
    const planBy = {};
    CATEGORIES.forEach((c) => { spentBy[c.id] = 0; planBy[c.id] = 0; });
    t.expenses.forEach((e) => { spentBy[catById(e.category).id] += e.amount; });
    t.activities.forEach((a) => { planBy[catById(a.category).id] += a.cost; });
    const spent = sum(Object.values(spentBy));
    const planned = sum(Object.values(planBy));
    const total = t.budget.total;
    const left = total - spent;
    const scale = Math.max(total, spent, planned, 1);
    const n = t.members.length || 1;

    const rows = CATEGORIES.map((c) => {
      const lim = Number(t.budget.limits[c.id]) || 0;
      const s = spentBy[c.id];
      const p = planBy[c.id];
      if (!lim && !s && !p) return '';
      const pct = lim ? Math.min(100, (s / lim) * 100) : (s ? 100 : 0);
      const over = lim && s > lim;
      let status = '<span class="muted">Belum ada batas</span>';
      if (lim) status = over ? `<span class="over">Lewat ${money(s - lim)}</span>` : `<span class="ok">Sisa ${money(lim - s)}</span>`;
      return `
        <tr>
          <td class="cat-cell"><span class="tag" style="--c:${c.color}">${esc(c.name)}</span></td>
          <td class="r" data-label="Batas">${lim ? money(lim) : '—'}</td>
          <td class="r" data-label="Rencana">${p ? money(p) : '—'}</td>
          <td class="r" data-label="Terpakai"><b>${money(s)}</b></td>
          <td>${status}<div class="meter ${over ? 'is-over' : ''}" style="--c:${c.color}"><i style="width:${pct}%"></i></div></td>
        </tr>`;
    }).join('');

    const hasAny = total || spent || planned;

    return `
      <section class="view">
        <div class="view-head">
          <div>
            <h2>Budget</h2>
            <p class="view-sub">Terpakai dihitung dari catatan Split bill. Rencana dihitung dari perkiraan biaya di itinerary.</p>
          </div>
          <button class="btn btn-primary" data-action="editBudget">${icon('wallet')}${total ? 'Ubah budget' : 'Atur budget'}</button>
        </div>
        ${!hasAny ? emptyHTML('Tentukan batas pengeluaran', 'Isi total budget trip, lalu bagi per kategori seperti transportasi, penginapan, dan makan.', 'data-action="editBudget"', 'Atur budget') : `
        <div class="budget-top">
          <div>
            <p class="stat-label">Sudah terpakai</p>
            <p class="stat-big">${money(spent)}</p>
            <p class="stat-note ${total && left < 0 ? 'is-over' : ''}">${total ? (left >= 0 ? `dari budget ${money(total)}, sisa ${money(left)}` : `lewat ${money(-left)} dari budget ${money(total)}`) : 'Total budget belum diatur'}</p>
            <div class="stackbar" role="img" aria-label="Terpakai ${money(spent)} dari skala ${money(scale)}">
              ${CATEGORIES.filter((c) => spentBy[c.id]).map((c) => `<span style="width:${(spentBy[c.id] / scale) * 100}%;background:${c.color}" title="${esc(c.name)}: ${money(spentBy[c.id])}"></span>`).join('')}
              ${planned ? `<span class="plan-marker" style="left:calc(${Math.min(100, (planned / scale) * 100)}% - 1.5px)" title="Rencana itinerary: ${money(planned)}"></span>` : ''}
            </div>
            <div class="legend">${CATEGORIES.filter((c) => spentBy[c.id]).map((c) => `<span class="tag" style="--c:${c.color}">${esc(c.name)}</span>`).join('')}${planned ? '<span>Garis hitam: total rencana</span>' : ''}</div>
          </div>
          <div>
            <p class="stat-label">Rencana di itinerary</p>
            <p class="stat-mid">${money(planned)}</p>
            <p class="stat-note ${total && planned > total ? 'is-over' : ''}">${total ? (planned > total ? `Melebihi budget ${money(planned - total)}` : `${Math.round((planned / total) * 100)}% dari budget`) : 'Dari perkiraan biaya kegiatan'}</p>
          </div>
          <div>
            <p class="stat-label">Per orang</p>
            <p class="stat-mid">${money(spent / n)}</p>
            <p class="stat-note">${t.members.length ? `${t.members.length} orang${total ? `, budget ${money(total / n)} per orang` : ''}` : 'Tambahkan anggota untuk membagi'}</p>
          </div>
        </div>
        <div class="panel">
          <div class="panel-head"><h3>Per kategori</h3></div>
          ${rows ? `<table class="budget-table">
            <thead><tr><th>Kategori</th><th class="r">Batas</th><th class="r">Rencana</th><th class="r">Terpakai</th><th>Status</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>` : '<p class="muted">Belum ada pengeluaran atau batas kategori.</p>'}
        </div>`}
      </section>`;
  }

  /* ------------------------------------------------------------------------
     Render: split bill
     ------------------------------------------------------------------------ */
  function splitHTML(t) {
    if (t.members.length < 2) {
      return `<section class="view"><div class="view-head"><div><h2>Split bill</h2></div></div>
        ${emptyHTML('Tambahkan teman satu trip', 'Split bill butuh minimal dua anggota supaya Ruteo bisa menghitung siapa bayar ke siapa.', 'data-action="editTrip"', `${icon('users')}Tambah anggota`)}</section>`;
    }
    const { bal, paid, share } = computeBalances(t);
    const plan = settlements(bal);
    const totalSpent = sum(t.expenses.map((e) => e.amount));
    const maxAbs = Math.max(1, ...Object.values(bal).map(Math.abs));
    const expenses = t.expenses.slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const expList = expenses.length ? `<ul class="expense-list">${expenses.map((e) => {
      const d = parseDate(e.date);
      const who = e.splitAmong.length === t.members.length ? 'semua' : `${e.splitAmong.length} orang`;
      return `
        <li class="expense">
          <div class="exp-date" aria-hidden="true">${d ? `<b>${d.getDate()}</b><span>${fmt(d, { month: 'short' })}</span>` : '<b>–</b><span>&nbsp;</span>'}</div>
          <div>
            <button class="exp-title" data-action="editExpense" data-id="${esc(e.id)}">${esc(e.title)}</button>
            <p class="exp-meta">Dibayar ${esc(memberName(t, e.paidBy))}, dibagi ${who}${e.splitMode === 'custom' ? ' sesuai nominal' : ' rata'}</p>
          </div>
          <div class="exp-amt">${money(e.amount)}<small>${esc(catById(e.category).name)}</small></div>
        </li>`;
    }).join('')}</ul>` : '<p class="muted">Belum ada pengeluaran. Catat setiap kali ada yang menalangi, misalnya tiket, makan, atau penginapan.</p>';

    return `
      <section class="view">
        <div class="view-head">
          <div>
            <h2>Split bill</h2>
            <p class="view-sub">Catat siapa yang menalangi, Ruteo menghitung transfer paling sedikit supaya semua impas.</p>
          </div>
          <button class="btn btn-primary" data-action="addExpense">${icon('plus')}Catat pengeluaran</button>
        </div>
        <div class="split-grid">
          <section class="panel">
            <div class="panel-head">
              <div><h3>Pengeluaran</h3><p class="panel-sub">${t.expenses.length} catatan, total ${money(totalSpent)}</p></div>
            </div>
            ${expList}
          </section>
          <div class="split-side">
            <section class="panel">
              <div class="panel-head"><div><h3>Cara melunasi</h3><p class="panel-sub">${plan.length ? `${plan.length} transfer lagi sampai impas` : 'Ringkasan transfer'}</p></div></div>
              ${plan.length ? `<ul class="settle-list">${plan.map((s) => `
                <li class="settle">
                  <p><b>${esc(memberName(t, s.from))}</b> transfer ke <b>${esc(memberName(t, s.to))}</b><span class="money">${money(s.amount)}</span></p>
                  <button class="btn btn-ghost btn-sm" data-action="markPaid" data-from="${esc(s.from)}" data-to="${esc(s.to)}" data-amount="${s.amount}">${icon('check')}Tandai lunas</button>
                </li>`).join('')}</ul>` : `<p class="settle-done">${t.expenses.length ? 'Semua sudah impas. Tidak ada yang perlu transfer.' : 'Belum ada yang perlu dilunasi.'}</p>`}
              ${t.payments.length ? `<ul class="history" aria-label="Riwayat pelunasan">${t.payments.slice().reverse().map((p) => `
                <li><span>${esc(memberName(t, p.from))} sudah bayar ${money(p.amount)} ke ${esc(memberName(t, p.to))}</span><button class="link-btn" data-action="undoPayment" data-id="${esc(p.id)}">Batalkan</button></li>`).join('')}</ul>` : ''}
              ${plan.length ? `<div class="panel-actions"><button class="btn btn-quiet btn-sm" data-action="shareSplit">${icon('chat')}Kirim ringkasan ke WhatsApp</button><button class="btn btn-quiet btn-sm" data-action="copySplit">${icon('link')}Salin teks</button></div>` : ''}
            </section>
            <section class="panel">
              <div class="panel-head"><div><h3>Saldo tiap orang</h3><p class="panel-sub">Hijau menerima, merah membayar</p></div></div>
              <ul class="balance-list">${t.members.map((m) => {
                const v = Math.round(bal[m.id]);
                const w = (Math.abs(v) / maxAbs) * 50;
                const style = v >= 0 ? `left:50%;width:${w}%;background:var(--pandan)` : `right:50%;width:${w}%;background:var(--cabai)`;
                return `
                  <li class="balance">
                    ${avatar(t, m)}
                    <div>
                      <div class="balance-row"><span class="balance-name">${esc(m.name)}</span><span class="balance-amt ${v > 0 ? 'is-plus' : v < 0 ? 'is-minus' : ''}">${v > 0 ? '+' : v < 0 ? '−' : ''}${money(Math.abs(v))}</span></div>
                      <div class="balance-bar"><i style="${style}"></i></div>
                      <p class="balance-detail">Sudah bayar ${money(paid[m.id])}, bagiannya ${money(share[m.id])}</p>
                    </div>
                  </li>`;
              }).join('')}</ul>
            </section>
          </div>
        </div>
      </section>`;
  }

  /* ------------------------------------------------------------------------
     Render: bagikan
     ------------------------------------------------------------------------ */
  function shareHTML(t) {
    const days = tripDays(t);
    const sel = t.members.some((m) => m.id === ui.shareMember) ? ui.shareMember : '';
    const acts = t.activities.filter((a) => !sel || !a.assignees.length || a.assignees.includes(sel));
    const isFile = location.protocol === 'file:';

    const sched = days.length ? days.map((d, i) => {
      const list = sortActs(acts.filter((a) => a.day === i));
      return `
        <div class="sched-day" style="--line:${DAY_COLORS[i % DAY_COLORS.length]}">
          <h4>Hari ${i + 1}, ${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}</h4>
          ${list.length ? `<ul>${list.map((a) => `<li>${a.time ? `<time>${esc(timeText(a.time))}</time>` : '<span class="t">Bebas</span>'}<span>${esc(a.title)}${a.location ? ` <span class="muted">(${esc(a.location)})</span>` : ''}</span></li>`).join('')}</ul>` : '<ul><li><span class="t">—</span><span class="muted">Waktu bebas</span></li></ul>'}
        </div>`;
    }).join('') : '<p class="sched-empty">Atur tanggal trip agar jadwal bisa ditampilkan.</p>';

    return `
      <section class="view">
        <div class="view-head">
          <div>
            <h2>Bagikan jadwal</h2>
            <p class="view-sub">Kirim rencana ke teman satu trip, atau buat jadwal khusus untuk tiap orang.</p>
          </div>
        </div>
        <div class="share-grid">
          <section class="panel">
            <h3>Kirim ke teman</h3>
            <ul class="share-actions">
              <li><button class="share-btn" data-action="shareItinWA"><span class="ic">${icon('chat')}</span><span><strong>Kirim lewat WhatsApp</strong><small>Itinerary per hari dalam bentuk teks, siap ditempel di grup.</small></span></button></li>
              <li><button class="share-btn" data-action="copyLink"><span class="ic">${icon('link')}</span><span><strong>Salin link trip</strong><small>Teman yang membuka link bisa menyimpan salinan trip ini di Ruteo mereka.</small></span></button></li>
              <li><button class="share-btn" data-action="downloadICS"><span class="ic">${icon('calendar')}</span><span><strong>Tambahkan ke kalender</strong><small>File .ics untuk Google Calendar, Outlook, atau Apple Calendar.</small></span></button></li>
              <li><button class="share-btn" data-action="downloadTrip"><span class="ic">${icon('download')}</span><span><strong>Unduh file trip</strong><small>Cadangan lengkap (.json) yang bisa diimpor lagi atau dikirim ke teman.</small></span></button></li>
            </ul>
            ${isFile ? '<p class="share-note">Ruteo sedang dibuka dari file di komputer, jadi link trip hanya bisa dibuka teman setelah Ruteo di-hosting online (misalnya GitHub Pages atau Netlify). Untuk sekarang, kirim file trip.</p>' : ''}
          </section>
          <section class="panel schedule-panel">
            <div class="panel-head">
              <div><h3>${sel ? `Jadwal ${esc(memberName(t, sel))}` : 'Jadwal semua orang'}</h3><p class="panel-sub">${esc(t.name)}, ${esc(dateRangeText(t))}</p></div>
              ${t.members.length ? `<label class="inline-select"><span class="sr-only">Pilih orang</span>
                <select data-change="shareMember">
                  <option value="">Semua orang</option>
                  ${t.members.map((m) => `<option value="${esc(m.id)}" ${sel === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
                </select></label>` : ''}
            </div>
            ${sched}
            <div class="panel-actions">
              <button class="btn btn-ghost btn-sm" data-action="printSchedule">${icon('print')}Cetak atau simpan PDF</button>
              <button class="btn btn-ghost btn-sm" data-action="downloadICS" data-member="${esc(sel)}">${icon('calendar')}Kalender ${sel ? esc(memberName(t, sel)) : 'semua'}</button>
              <button class="btn btn-ghost btn-sm" data-action="shareItinWA" data-member="${esc(sel)}">${icon('chat')}Kirim jadwal ini</button>
            </div>
          </section>
        </div>
      </section>`;
  }

  /* ------------------------------------------------------------------------
     Halaman sambutan
     ------------------------------------------------------------------------ */
  function welcomeHTML() {
    // Peta fitur bergaya peta jalur kereta
    const stations = [
      { x: 56, y: 310, label: 'Tempat', sub: 'Kumpulkan incaran', lx: 56, ly: 346, anchor: 'middle', end: true },
      { x: 178, y: 310, label: 'Itinerary', sub: 'Susun per hari', lx: 178, ly: 346, anchor: 'middle' },
      { x: 240, y: 196, label: 'Budget', sub: 'Jaga pengeluaran', lx: 262, ly: 192, anchor: 'start' },
      { x: 318, y: 92, label: 'Split bill', sub: 'Siapa bayar siapa', lx: 318, ly: 56, anchor: 'middle' },
      { x: 430, y: 92, label: 'Bagikan', sub: 'Kirim ke grup', lx: 430, ly: 56, anchor: 'middle', end: true },
    ];
    const map = `
      <svg viewBox="0 0 490 380" role="img" aria-label="Alur Ruteo: Tempat, Itinerary, Budget, Split bill, Bagikan">
        <path d="M30 250 H120 L170 200 V120" fill="none" stroke="#D6DDD2" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M300 340 L380 260 H470" fill="none" stroke="#D6DDD2" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <path class="${mapDrawn ? '' : 'route-draw'}" pathLength="1" d="M56 310 H180 L240 250 V150 L298 92 H430" fill="none" stroke="#146B4E" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
        ${stations.map((s) => `
          <circle cx="${s.x}" cy="${s.y}" r="${s.end ? 13 : 11}" fill="${s.end ? '#E8A317' : '#FFFFFF'}" stroke="#17211D" stroke-width="4"/>
          <text x="${s.lx}" y="${s.ly}" text-anchor="${s.anchor}">${s.label}</text>
          <text class="sub" x="${s.lx}" y="${s.ly + 17}" text-anchor="${s.anchor}">${s.sub}</text>`).join('')}
      </svg>`;

    const has = state.trips.length > 0;
    const trips = state.trips.slice().sort((a, b) => (a.startDate || '9999').localeCompare(b.startDate || '9999'));
    const tripList = has ? `
      <section class="home-trips" aria-labelledby="homeTripsTitle">
        <div class="home-trips-head">
          <h2 id="homeTripsTitle">Trip kamu</h2>
          <span class="muted">${state.trips.length} trip tersimpan di browser ini</span>
        </div>
        <ul>${trips.map((t) => {
          const days = tripDays(t);
          const cd = countdownText(t);
          return `
            <li class="home-trip-row">
              <button class="home-trip" data-action="openTrip" data-id="${esc(t.id)}">
                <span class="ht-line" aria-hidden="true">${days.slice(0, 7).map((_, i) => `<i style="--line:${DAY_COLORS[i % DAY_COLORS.length]}"></i>`).join('') || '<i style="--line:#9AA59F"></i>'}</span>
                <span class="ht-main">
                  <strong>${esc(t.name)}</strong>
                  <span class="ht-meta">${esc(t.destination || 'Tujuan belum diisi')}, ${esc(dateRangeText(t))}</span>
                </span>
                <span class="ht-side">
                  ${cd ? `<span class="th-count">${esc(cd)}</span>` : ''}
                  <span class="ht-stats">${t.activities.length} kegiatan, ${t.members.length} orang</span>
                </span>
              </button>
              <button class="icon-btn ht-delete" data-action="deleteTrip" data-id="${esc(t.id)}" aria-label="Hapus trip ${esc(t.name)}" title="Hapus trip">${icon('trash')}</button>
            </li>`;
        }).join('')}</ul>
      </section>` : '';

    return `
      <div class="welcome ${has ? 'has-trips' : ''}">
        <header class="welcome-top">${logoMark(40)}${wordmark()}</header>
        <main class="welcome-main">
          <div class="welcome-copy">
            <h1>Satu rute untuk semua rencana perjalanan.</h1>
            <p>Susun itinerary per hari, jaga budget, simpan tempat incaran, hitung split bill, lalu bagikan jadwalnya ke teman satu trip.</p>
            <div class="welcome-cta">
              <button class="btn btn-primary btn-lg" data-action="newTrip">${has ? 'Buat trip baru' : 'Buat trip pertama'}</button>
              <button class="btn btn-ghost btn-lg" data-action="loadSample">${state.trips.some(isSampleTrip) ? 'Buka contoh trip Jogja' : 'Lihat contoh trip Jogja'}</button>
            </div>
            <button class="link-btn" data-action="importFile">Punya file trip dari teman? Impor di sini</button>
          </div>
          <figure class="welcome-map">${map}</figure>
        </main>
        ${tripList}
        <p class="welcome-foot">Tanpa daftar akun. Semua data tersimpan di browser kamu.</p>
      </div>`;
  }

  /* ------------------------------------------------------------------------
     Formulir generik dalam dialog
     ------------------------------------------------------------------------ */
  function fieldHTML(f) {
    if (f.type === 'row') return `<div class="field-row">${f.fields.map(fieldHTML).join('')}</div>`;
    const id = `f_${f.name}`;
    const hint = f.hint ? `<small class="hint">${esc(f.hint)}</small>` : '';
    const label = `<span class="field-label">${esc(f.label)}</span>`;
    switch (f.type) {
      case 'textarea':
        return `<label class="field" for="${id}">${label}<textarea id="${id}" name="${f.name}" rows="${f.rows || 3}" placeholder="${esc(f.placeholder || '')}">${esc(f.value || '')}</textarea>${hint}</label>`;
      case 'select':
        return `<label class="field" for="${id}">${label}<select id="${id}" name="${f.name}">${f.options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(f.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>${hint}</label>`;
      case 'money':
        return `<label class="field" for="${id}">${label}<span class="money-input"><span>Rp</span><input id="${id}" name="${f.name}" type="text" inputmode="numeric" autocomplete="off" data-money value="${groupDigits(f.value)}" placeholder="0"></span>${hint}</label>`;
      case 'checks':
        return `<fieldset class="field"><legend class="field-label">${esc(f.label)}</legend><div class="check-grid">${f.options.map((o) => `<label class="check-chip"><input type="checkbox" name="${f.name}" value="${esc(o.value)}" ${f.value.includes(o.value) ? 'checked' : ''}><span>${esc(o.label)}</span></label>`).join('')}</div>${hint}</fieldset>`;
      case 'split':
        return splitFieldHTML(f);
      case 'list':
        return listFieldHTML(f);
      default:
        return `<label class="field" for="${id}">${label}<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value || '')}" placeholder="${esc(f.placeholder || '')}" autocomplete="off">${hint}</label>`;
    }
  }

  /* Daftar isian satu per baris, dengan tombol tambah dan hapus.
     marker 'city' = titik rute bersambung (kota), 'avatar' = inisial nama (anggota). */
  function listRowHTML(f, item, i) {
    const marker = f.marker === 'avatar'
      ? `<span class="list-marker avatar" style="--c:${MEMBER_COLORS[i % MEMBER_COLORS.length]}" aria-hidden="true">${item.value ? esc(initials(item.value)) : ''}</span>`
      : '<span class="list-marker city" aria-hidden="true"></span>';
    return `
      <li class="list-row">
        ${marker}
        <input type="text" data-list-input data-id="${esc(item.id || '')}" value="${esc(item.value || '')}" placeholder="${esc(f.placeholder || '')}" aria-label="${esc(f.itemLabel)} ${i + 1}" autocomplete="off">
        <button type="button" class="icon-btn" data-list-remove aria-label="Hapus ${esc(f.itemLabel.toLowerCase())} ${i + 1}">${icon('x')}</button>
      </li>`;
  }

  function listFieldHTML(f) {
    const items = f.value && f.value.length ? f.value : [{ id: '', value: '' }];
    return `
      <fieldset class="field list-field ${f.marker === 'avatar' ? 'is-people' : 'is-route'}" data-list="${f.name}">
        <legend class="field-label">${esc(f.label)}</legend>
        <ol class="list-rows">${items.map((it, i) => listRowHTML(f, it, i)).join('')}</ol>
        <button type="button" class="btn btn-quiet btn-sm list-add" data-list-add>${icon('plus')}${esc(f.addLabel)}</button>
        ${f.hint ? `<small class="hint">${esc(f.hint)}</small>` : ''}
      </fieldset>`;
  }

  /* ------------------------------------------------------------------------
     Saran kota saat mengetik: Google Places (kalau ada API key) atau Open-Meteo
     ------------------------------------------------------------------------ */
  const CONFIG = Object.assign({ googleMapsApiKey: '' }, window.RUTEO_CONFIG || {});
  const useGoogle = () => !!String(CONFIG.googleMapsApiKey || '').trim();
  const cityCache = new Map();
  let cityAbort = null;
  let googleLoading = null;

  async function openMeteoCities(q) {
    if (cityAbort) cityAbort.abort();
    cityAbort = new AbortController();
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=20&language=id&format=json`;
    const res = await fetch(url, { signal: cityAbort.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const seen = new Set();
    return (data.results || [])
      .filter((x) => !x.feature_code || /^(PPL|ADM)/.test(x.feature_code))
      .map((x, i) => ({
        name: x.name,
        detail: [x.admin1, x.country].filter((v) => v && v !== x.name).join(', '),
        cc: x.country_code,
        i,
      }))
      // Kota di Indonesia didahulukan
      .sort((a, b) => ((b.cc === 'ID') - (a.cc === 'ID')) || (a.i - b.i))
      .filter((x) => { const k = `${x.name}|${x.detail}`.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, 6);
  }

  function loadGoogleMaps() {
    if (window.google && window.google.maps && window.google.maps.importLibrary) return Promise.resolve();
    if (googleLoading) return googleLoading;
    googleLoading = new Promise((resolve, reject) => {
      window.__ruteoMapsReady = () => resolve();
      const s = document.createElement('script');
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(CONFIG.googleMapsApiKey.trim())}&loading=async&libraries=places&language=id&region=ID&callback=__ruteoMapsReady`;
      s.async = true;
      s.onerror = () => { googleLoading = null; reject(new Error('Google Maps gagal dimuat')); };
      document.head.appendChild(s);
    });
    return googleLoading;
  }

  async function googleCities(q) {
    await loadGoogleMaps();
    const { AutocompleteSuggestion } = await google.maps.importLibrary('places');
    const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
      input: q, includedPrimaryTypes: ['(cities)'], language: 'id', region: 'id',
    });
    return suggestions.filter((s) => s.placePrediction).slice(0, 6).map((s) => {
      const p = s.placePrediction;
      return {
        name: p.mainText ? p.mainText.text : p.text.text,
        detail: p.secondaryText ? p.secondaryText.text : '',
      };
    });
  }

  async function searchCities(q) {
    const key = `${useGoogle() ? 'g' : 'o'}:${q.toLowerCase()}`;
    if (cityCache.has(key)) return cityCache.get(key);
    const result = useGoogle() ? await googleCities(q) : await openMeteoCities(q);
    cityCache.set(key, result);
    return result;
  }

  let comboSeq = 0;
  // Pola combobox ARIA: panah atas/bawah memilih, Enter memakai saran, Esc menutup daftar
  function attachCityCombo(input) {
    if (input.dataset.combo) return;
    input.dataset.combo = '1';
    const row = input.closest('.list-row');
    const id = `cityList${++comboSeq}`;
    const pop = document.createElement('div');
    pop.className = 'combo-pop';
    pop.hidden = true;
    pop.innerHTML = `
      <ul class="combo-list" role="listbox" id="${id}" aria-label="Saran kota"></ul>
      <p class="combo-msg" role="status"></p>
      <p class="combo-src">${useGoogle() ? 'Saran dari Google' : 'Saran kota dari Open-Meteo (data GeoNames)'}</p>`;
    row.appendChild(pop);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', id);
    const list = pop.querySelector('.combo-list');
    const msg = pop.querySelector('.combo-msg');
    let items = [];
    let active = -1;
    let timer = null;
    let reqId = 0;
    let suppress = false;

    const close = () => {
      pop.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      active = -1;
    };
    const setActive = (i) => {
      active = i;
      $$('li', list).forEach((li, j) => li.setAttribute('aria-selected', String(j === i)));
      if (i >= 0 && list.children[i]) {
        input.setAttribute('aria-activedescendant', `${id}-${i}`);
        list.children[i].scrollIntoView({ block: 'nearest' });
      } else {
        input.removeAttribute('aria-activedescendant');
      }
    };
    const show = (text) => {
      list.innerHTML = items.map((c, i) => `
        <li role="option" id="${id}-${i}" aria-selected="false" data-i="${i}">${icon('pin')}<span><b>${esc(c.name)}</b>${c.detail ? `<small>${esc(c.detail)}</small>` : ''}</span></li>`).join('');
      msg.textContent = text || '';
      msg.hidden = !text;
      active = -1;
      pop.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      pop.scrollIntoView({ block: 'nearest' });
    };
    const choose = (i) => {
      const c = items[i];
      if (!c) return;
      suppress = true;
      input.value = c.name;
      close();
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };

    input.addEventListener('input', () => {
      if (suppress) { suppress = false; return; }
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 2) { reqId += 1; close(); return; }
      items = [];
      show('Mencari kota...');
      timer = setTimeout(async () => {
        const my = ++reqId;
        try {
          const res = await searchCities(q);
          if (my !== reqId || input.value.trim() !== q) return;
          items = res;
          show(res.length ? '' : 'Kota tidak ditemukan. Nama yang kamu ketik tetap bisa dipakai.');
        } catch (err) {
          if (err.name === 'AbortError' || my !== reqId) return;
          items = [];
          show(useGoogle()
            ? 'Saran dari Google tidak bisa dimuat. Periksa API key dan koneksi internet. Nama yang diketik tetap bisa dipakai.'
            : 'Saran kota tidak bisa dimuat. Periksa koneksi internet. Nama yang diketik tetap bisa dipakai.');
        }
      }, 250);
    });

    input.addEventListener('keydown', (e) => {
      if (pop.hidden) return;
      if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); setActive((active + 1) % items.length); }
      else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); setActive(active <= 0 ? items.length - 1 : active - 1); }
      else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); e.stopPropagation(); choose(active); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    });
    // mousedown supaya pilihan terambil sebelum input kehilangan fokus
    list.addEventListener('mousedown', (e) => {
      const li = e.target.closest('li[data-i]');
      if (!li) return;
      e.preventDefault();
      choose(Number(li.dataset.i));
    });
    input.addEventListener('blur', () => setTimeout(close, 150));
  }

  function wireLists(form, fields) {
    const defs = {};
    fields.flatMap((f) => (f.type === 'row' ? f.fields : [f])).forEach((f) => { if (f.type === 'list') defs[f.name] = f; });
    $$('.list-field', form).forEach((fs) => {
      const f = defs[fs.dataset.list];
      const ol = fs.querySelector('.list-rows');
      const rows = () => $$('.list-row', ol);
      const refresh = () => {
        rows().forEach((li, i) => {
          const inp = li.querySelector('input');
          inp.setAttribute('aria-label', `${f.itemLabel} ${i + 1}`);
          li.querySelector('[data-list-remove]').setAttribute('aria-label', `Hapus ${f.itemLabel.toLowerCase()} ${i + 1}`);
          const av = li.querySelector('.avatar');
          if (av) {
            av.style.setProperty('--c', MEMBER_COLORS[i % MEMBER_COLORS.length]);
            av.textContent = inp.value.trim() ? initials(inp.value) : '';
          }
        });
      };
      const addRow = (after) => {
        const tmp = document.createElement('ol');
        tmp.innerHTML = listRowHTML(f, { id: '', value: '' }, 0);
        const li = tmp.firstElementChild;
        if (after) after.after(li); else ol.appendChild(li);
        if (f.suggest === 'city') attachCityCombo(li.querySelector('input'));
        refresh();
        li.querySelector('input').focus();
      };
      if (f.suggest === 'city') rows().forEach((li) => attachCityCombo(li.querySelector('input')));
      fs.querySelector('[data-list-add]').addEventListener('click', () => {
        const empty = rows().find((r) => !r.querySelector('input').value.trim());
        if (empty) empty.querySelector('input').focus();
        else addRow();
      });
      ol.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-list-remove]');
        if (!btn) return;
        const li = btn.closest('.list-row');
        const all = rows();
        if (all.length === 1) {
          const inp = li.querySelector('input');
          inp.value = '';
          inp.dataset.id = '';
          inp.focus();
        } else {
          const idx = all.indexOf(li);
          li.remove();
          rows()[Math.max(0, idx - 1)].querySelector('input').focus();
        }
        refresh();
      });
      ol.addEventListener('input', refresh);
      ol.addEventListener('keydown', (e) => {
        const inp = e.target.closest('[data-list-input]');
        if (!inp) return;
        const li = inp.closest('.list-row');
        if (e.key === 'Enter') {
          // Enter menambah baris baru, bukan mengirim formulir
          e.preventDefault();
          if (!inp.value.trim()) return;
          const next = li.nextElementSibling;
          if (next && !next.querySelector('input').value.trim()) next.querySelector('input').focus();
          else addRow(li);
        } else if (e.key === 'Backspace' && !inp.value && rows().length > 1) {
          e.preventDefault();
          const prev = li.previousElementSibling || li.nextElementSibling;
          li.remove();
          prev.querySelector('input').focus();
          refresh();
        }
      });
    });
  }

  function splitFieldHTML(f) {
    const v = f.value || { mode: 'equal', members: f.members.map((m) => m.id), shares: {} };
    return `
      <fieldset class="field split-field" data-split="${f.name}">
        <legend class="field-label">${esc(f.label)}</legend>
        <div class="seg">
          <label><input type="radio" name="${f.name}_mode" value="equal" ${v.mode !== 'custom' ? 'checked' : ''}><span>Bagi rata</span></label>
          <label><input type="radio" name="${f.name}_mode" value="custom" ${v.mode === 'custom' ? 'checked' : ''}><span>Nominal per orang</span></label>
        </div>
        <ul class="split-list">${f.members.map((m) => `
          <li>
            <label class="check"><input type="checkbox" name="${f.name}_m" value="${esc(m.id)}" ${v.members.includes(m.id) ? 'checked' : ''}><span>${esc(m.name)}</span></label>
            <span class="split-auto money"></span>
            <span class="money-input small"><span>Rp</span><input type="text" inputmode="numeric" autocomplete="off" data-money name="${f.name}_amt_${esc(m.id)}" value="${groupDigits(v.shares && v.shares[m.id])}" placeholder="0" aria-label="Bagian ${esc(m.name)}"></span>
          </li>`).join('')}
        </ul>
        <p class="split-summary"></p>
      </fieldset>`;
  }

  function readSplit(form, name) {
    const mode = (form.querySelector(`input[name="${name}_mode"]:checked`) || {}).value || 'equal';
    const members = $$(`input[name="${name}_m"]:checked`, form).map((i) => i.value);
    const shares = {};
    if (mode === 'custom') members.forEach((id) => { const el = form.elements[`${name}_amt_${id}`]; shares[id] = parseMoney(el && el.value); });
    return { mode, members, shares };
  }

  function readForm(form, fields) {
    const out = {};
    fields.flatMap((f) => (f.type === 'row' ? f.fields : [f])).forEach((f) => {
      if (f.type === 'checks') out[f.name] = $$(`input[name="${f.name}"]:checked`, form).map((i) => i.value);
      else if (f.type === 'money') out[f.name] = parseMoney(form.elements[f.name].value);
      else if (f.type === 'split') out[f.name] = readSplit(form, f.name);
      else if (f.type === 'list') {
        out[f.name] = $$(`[data-list="${f.name}"] [data-list-input]`, form)
          .map((i) => ({ id: i.dataset.id || '', value: i.value.trim() }))
          .filter((x) => x.value);
      }
      else out[f.name] = (form.elements[f.name].value || '').trim();
    });
    return out;
  }

  function wireMoney(root) {
    $$('input[data-money]', root).forEach((inp) => {
      inp.addEventListener('input', () => {
        const fromEnd = inp.value.length - (inp.selectionStart ?? inp.value.length);
        inp.value = groupDigits(parseMoney(inp.value));
        const p = Math.max(0, inp.value.length - fromEnd);
        try { inp.setSelectionRange(p, p); } catch (e) { /* abaikan */ }
      });
    });
  }

  function wireSplit(form) {
    const fs = form.querySelector('.split-field');
    if (!fs) return;
    const name = fs.dataset.split;
    const update = () => {
      const amount = parseMoney(form.elements.amount && form.elements.amount.value);
      const { mode, members, shares } = readSplit(form, name);
      const eq = equalShares(amount, members);
      fs.classList.toggle('is-custom', mode === 'custom');
      $$('.split-list li', fs).forEach((li) => {
        const id = li.querySelector('input[type="checkbox"]').value;
        const on = members.includes(id);
        li.classList.toggle('is-off', !on);
        li.querySelector('.split-auto').textContent = on ? money(eq[id] || 0) : '—';
        li.querySelector('.money-input input').disabled = !on;
      });
      const p = fs.querySelector('.split-summary');
      let warn = false;
      if (!members.length) { p.textContent = 'Pilih minimal satu orang.'; warn = true; }
      else if (mode === 'custom') {
        const total = sum(Object.values(shares));
        const diff = amount - total;
        if (!amount) p.textContent = `Total rincian ${money(total)} akan dipakai sebagai jumlah pengeluaran.`;
        else if (diff === 0) p.textContent = `Pas, total rincian ${money(total)}.`;
        else { p.textContent = diff > 0 ? `Masih kurang ${money(diff)} dari total.` : `Lebih ${money(-diff)} dari total.`; warn = true; }
      } else {
        p.textContent = `${members.length} orang, masing-masing ${money(eq[members[0]] || 0)}.`;
      }
      p.classList.toggle('is-warn', warn);
    };
    form.addEventListener('input', update);
    form.addEventListener('change', update);
    update();
  }

  function openForm({ title, desc, fields = [], submit = 'Simpan', submitDanger = false, onSubmit, danger }) {
    const dlg = $('#modal');
    dlg.innerHTML = `
      <form class="sheet" novalidate>
        <header class="sheet-head">
          <h2 id="modalTitle">${esc(title)}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Tutup">${icon('x')}</button>
        </header>
        ${desc ? `<p class="sheet-desc">${esc(desc)}</p>` : ''}
        <div class="sheet-body">${fields.map(fieldHTML).join('')}</div>
        <p class="form-error" role="alert" hidden></p>
        <footer class="sheet-foot">
          ${danger ? `<button type="button" class="btn btn-danger" data-danger>${esc(danger.label)}</button>` : ''}
          <span class="spacer"></span>
          <button type="button" class="btn btn-ghost" data-close>Batal</button>
          <button type="submit" class="btn ${submitDanger ? 'btn-danger-solid' : 'btn-primary'}">${esc(submit)}</button>
        </footer>
      </form>`;
    const form = dlg.querySelector('form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const result = onSubmit(readForm(form, fields));
      if (typeof result === 'string') {
        const p = form.querySelector('.form-error');
        p.textContent = result;
        p.hidden = false;
        return;
      }
      dlg.close();
    });
    $$('[data-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
    if (danger) {
      form.querySelector('[data-danger]').addEventListener('click', () => {
        // Tanpa teks confirm, onClick sendiri yang menampilkan konfirmasi (dialog baru)
        if (!danger.confirm || window.confirm(danger.confirm)) { dlg.close(); danger.onClick(); }
      });
    }
    wireMoney(form);
    wireSplit(form);
    wireLists(form, fields);
    dlg.showModal();
    const first = form.querySelector('.sheet-body input:not([type=hidden]):not([type=checkbox]):not([type=radio]), .sheet-body select, .sheet-body textarea');
    if (first) first.focus();
    else form.querySelector('[type=submit]').focus();
  }

  // Klik di luar dialog menutupnya
  $('#modal').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

  /* ------------------------------------------------------------------------
     Formulir spesifik
     ------------------------------------------------------------------------ */
  function tripForm(existing) {
    const t = existing;
    openForm({
      title: t ? 'Atur trip' : 'Buat trip baru',
      desc: t ? '' : 'Isi garis besarnya dulu. Semua bisa diubah nanti.',
      submit: t ? 'Simpan perubahan' : 'Buat trip',
      fields: [
        { name: 'name', label: 'Nama trip', value: t ? t.name : '', placeholder: 'Misalnya: Liburan akhir tahun ke Bali' },
        { type: 'row', fields: [
          { name: 'startDate', label: 'Tanggal berangkat', type: 'date', value: t ? t.startDate : '' },
          { name: 'endDate', label: 'Tanggal pulang', type: 'date', value: t ? t.endDate : '' },
        ] },
        {
          name: 'destinations', label: 'Kota tujuan', type: 'list', marker: 'city', itemLabel: 'Kota',
          addLabel: 'Tambah kota', placeholder: 'Ketik nama kota, misalnya Yog', suggest: 'city',
          hint: 'Ketik 2 huruf atau lebih lalu pilih dari daftar. Urutkan sesuai rute perjalanan.',
          value: t ? t.destinations.map((c) => ({ value: c })) : [],
        },
        {
          name: 'members', label: 'Anggota trip', type: 'list', marker: 'avatar', itemLabel: 'Anggota',
          addLabel: 'Tambah anggota', placeholder: 'Nama anggota',
          hint: 'Masukkan nama kamu juga. Tekan Enter untuk lanjut ke orang berikutnya.',
          value: t ? t.members.map((m) => ({ id: m.id, value: m.name })) : [],
        },
      ],
      onSubmit: (v) => {
        if (!v.name) return 'Isi nama trip.';
        if (v.startDate && v.endDate && v.endDate < v.startDate) return 'Tanggal pulang tidak boleh sebelum tanggal berangkat.';
        const target = t || normalizeTrip({ id: uid() });
        const membersResult = planMembers(target, v.members);
        if (typeof membersResult === 'string') return membersResult;
        const seenCity = new Set();
        const cities = v.destinations.map((x) => x.value).filter((c) => {
          const k = c.toLowerCase();
          if (seenCity.has(k)) return false;
          seenCity.add(k);
          return true;
        });
        target.name = v.name;
        target.destinations = cities;
        target.destination = cities.join(', ');
        target.startDate = v.startDate;
        target.endDate = v.endDate || v.startDate;
        target.members = membersResult;
        target.activities.forEach((a) => { a.assignees = a.assignees.filter((id) => membersResult.some((m) => m.id === id)); });
        if (!t) {
          state.trips.push(target);
          target.updatedAt = Date.now();
          go({ trip: target.id, ui: { home: false, view: 'itinerary', memberFilter: '' } });
          toast('Trip dibuat. Mulai tambahkan kegiatan atau tempat.');
        } else {
          commit(target);
          toast('Trip disimpan.');
        }
        return null;
      },
      danger: t ? { label: 'Hapus trip', onClick: () => confirmDeleteTrip(t) } : null,
    });
  }

  /* Hapus trip: konfirmasi dulu, lalu bisa diurungkan dari notifikasi selama beberapa detik */
  function confirmDeleteTrip(t) {
    const parts = [
      t.activities.length && `${t.activities.length} kegiatan`,
      t.places.length && `${t.places.length} tempat`,
      t.expenses.length && `${t.expenses.length} catatan split bill`,
    ].filter(Boolean);
    openForm({
      title: `Hapus trip "${t.name}"?`,
      desc: parts.length
        ? `Isi trip ini ikut terhapus: ${parts.join(', ')}. Setelah menghapus, kamu masih bisa mengurungkannya dari notifikasi di bawah layar selama beberapa detik.`
        : 'Trip ini masih kosong. Setelah menghapus, kamu masih bisa mengurungkannya dari notifikasi di bawah layar selama beberapa detik.',
      submit: 'Hapus trip',
      submitDanger: true,
      onSubmit: () => { removeTrip(t); return null; },
    });
  }

  function removeTrip(t) {
    const idx = state.trips.findIndex((x) => x.id === t.id);
    if (idx < 0) return;
    const wasActive = state.activeTripId === t.id;
    state.trips.splice(idx, 1);
    if (wasActive) state.activeTripId = state.trips[0] ? state.trips[0].id : null;
    if (ui.home) { persist(); render(); } else go({ ui: { home: true } });
    toast(`Trip "${t.name}" dihapus.`, {
      label: 'Urungkan',
      onClick: () => {
        if (state.trips.some((x) => x.id === t.id)) return;
        state.trips.splice(Math.min(idx, state.trips.length), 0, t);
        if (wasActive || !state.activeTripId) state.activeTripId = t.id;
        persist();
        render();
        toast(`Trip "${t.name}" dikembalikan.`);
      },
    });
  }

  // rows: [{ id, value }]. Anggota lama membawa id-nya, jadi mengganti nama tidak memutus catatan split bill.
  function planMembers(t, rows) {
    const seen = new Set();
    const next = [];
    for (const r of rows) {
      const k = r.value.toLowerCase();
      if (seen.has(k)) return `Nama "${r.value}" tertulis lebih dari sekali. Beri nama yang berbeda, misalnya tambahkan inisial.`;
      seen.add(k);
      const byId = r.id && t.members.find((m) => m.id === r.id);
      const byName = !byId && t.members.find((m) => m.name.toLowerCase() === k && !rows.some((x) => x.id === m.id));
      const keep = byId || byName;
      next.push(keep ? { id: keep.id, name: r.value } : { id: uid(), name: r.value });
    }
    const removed = t.members.filter((m) => !next.some((x) => x.id === m.id));
    const blocked = removed.filter((m) =>
      t.expenses.some((e) => e.paidBy === m.id || e.splitAmong.includes(m.id)) ||
      t.payments.some((p) => p.from === m.id || p.to === m.id));
    if (blocked.length) return `${blocked.map((m) => m.name).join(', ')} masih tercatat di Split bill. Ubah atau hapus pengeluarannya dulu.`;
    return next;
  }

  function activityForm(t, a, preset = {}) {
    const days = tripDays(t);
    const v = a || { title: '', day: 0, time: '', endTime: '', location: '', category: 'activity', cost: 0, assignees: [], note: '', placeId: '', ...preset };
    const allIds = t.members.map((m) => m.id);
    const fields = [
      { name: 'title', label: 'Nama kegiatan', value: v.title, placeholder: 'Misalnya: Sunset di Candi Prambanan' },
      { type: 'row', fields: [
        { name: 'day', label: 'Hari', type: 'select', value: v.day, options: [
          ...days.map((d, i) => ({ value: i, label: `Hari ${i + 1}, ${fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}` })),
          { value: -1, label: 'Belum dijadwalkan' },
        ] },
        { name: 'time', label: 'Mulai', type: 'time', value: v.time },
        { name: 'endTime', label: 'Selesai', type: 'time', value: v.endTime },
      ] },
      { name: 'location', label: 'Lokasi', value: v.location, placeholder: 'Nama tempat atau alamat' },
      { type: 'row', fields: [
        { name: 'category', label: 'Kategori', type: 'select', value: v.category, options: CATEGORIES.map((c) => ({ value: c.id, label: c.name })) },
        { name: 'cost', label: 'Perkiraan biaya (total)', type: 'money', value: v.cost },
      ] },
    ];
    if (t.members.length) {
      fields.push({ name: 'assignees', label: 'Siapa yang ikut', type: 'checks', value: v.assignees.length ? v.assignees : allIds, options: t.members.map((m) => ({ value: m.id, label: m.name })), hint: 'Hilangkan centang untuk yang tidak ikut. Jadwal tiap orang menyesuaikan.' });
    }
    fields.push({ name: 'note', label: 'Catatan', type: 'textarea', rows: 2, value: v.note, placeholder: 'Kode booking, titik kumpul, barang yang perlu dibawa' });

    openForm({
      title: a ? 'Ubah kegiatan' : 'Tambah kegiatan',
      submit: a ? 'Simpan perubahan' : 'Tambah ke itinerary',
      fields,
      onSubmit: (f) => {
        if (!f.title) return 'Isi nama kegiatan.';
        if (t.members.length && !f.assignees.length) return 'Pilih minimal satu orang yang ikut.';
        if (f.time && f.endTime && f.endTime < f.time) return 'Jam selesai tidak boleh sebelum jam mulai.';
        const assignees = f.assignees && f.assignees.length < allIds.length ? f.assignees : [];
        const data = { title: f.title, day: parseInt(f.day, 10), time: f.time, endTime: f.endTime, location: f.location, category: f.category, cost: f.cost, assignees, note: f.note };
        if (a) Object.assign(a, data);
        else t.activities.push({ id: uid(), placeId: v.placeId || '', ...data });
        commit(t);
        toast(a ? 'Kegiatan disimpan.' : 'Kegiatan ditambahkan ke itinerary.');
        return null;
      },
      danger: a ? { label: 'Hapus', confirm: `Hapus kegiatan "${a.title}"?`, onClick: () => { t.activities = t.activities.filter((x) => x.id !== a.id); commit(t); toast('Kegiatan dihapus.'); } } : null,
    });
  }

  function placeForm(t, p) {
    const v = p || { name: '', type: 'wisata', address: '', url: '', priority: 'nice', note: '' };
    openForm({
      title: p ? 'Ubah tempat' : 'Tambah tempat',
      submit: p ? 'Simpan perubahan' : 'Simpan tempat',
      fields: [
        { name: 'name', label: 'Nama tempat', value: v.name, placeholder: 'Misalnya: Kopi Klotok' },
        { type: 'row', fields: [
          { name: 'type', label: 'Jenis', type: 'select', value: v.type, options: PLACE_TYPES.map((x) => ({ value: x.id, label: x.name })) },
          { name: 'priority', label: 'Prioritas', type: 'select', value: v.priority, options: [{ value: 'must', label: 'Wajib dikunjungi' }, { value: 'nice', label: 'Kalau sempat' }] },
        ] },
        { name: 'address', label: 'Alamat atau area', value: v.address, placeholder: 'Misalnya: Pakem, Sleman' },
        { name: 'url', label: 'Link Google Maps (opsional)', type: 'url', value: v.url, placeholder: 'https://maps.app.goo.gl/...', hint: 'Kalau kosong, Ruteo mencarikan lewat nama tempat.' },
        { name: 'note', label: 'Catatan', type: 'textarea', rows: 2, value: v.note, placeholder: 'Jam buka, menu andalan, harga tiket' },
      ],
      onSubmit: (f) => {
        if (!f.name) return 'Isi nama tempat.';
        if (f.url && !safeUrl(f.url)) return 'Link harus diawali https://';
        const data = { name: f.name, type: f.type, priority: f.priority, address: f.address, url: f.url, note: f.note };
        if (p) Object.assign(p, data);
        else t.places.push({ id: uid(), visited: false, ...data });
        commit(t);
        toast(p ? 'Tempat disimpan.' : 'Tempat ditambahkan.');
        return null;
      },
      danger: p ? { label: 'Hapus', confirm: `Hapus "${p.name}" dari daftar tempat?`, onClick: () => {
        t.places = t.places.filter((x) => x.id !== p.id);
        t.activities.forEach((a) => { if (a.placeId === p.id) a.placeId = ''; });
        commit(t);
        toast('Tempat dihapus.');
      } } : null,
    });
  }

  function budgetForm(t) {
    openForm({
      title: 'Atur budget',
      desc: 'Batas per kategori boleh dikosongkan. Total budget tidak harus sama dengan jumlah semua kategori.',
      submit: 'Simpan budget',
      fields: [
        { name: 'total', label: 'Total budget trip', type: 'money', value: t.budget.total },
        { type: 'row', fields: CATEGORIES.slice(0, 2).map((c) => ({ name: `lim_${c.id}`, label: c.name, type: 'money', value: t.budget.limits[c.id] })) },
        { type: 'row', fields: CATEGORIES.slice(2, 4).map((c) => ({ name: `lim_${c.id}`, label: c.name, type: 'money', value: t.budget.limits[c.id] })) },
        { type: 'row', fields: CATEGORIES.slice(4, 6).map((c) => ({ name: `lim_${c.id}`, label: c.name, type: 'money', value: t.budget.limits[c.id] })) },
      ],
      onSubmit: (f) => {
        const limits = {};
        CATEGORIES.forEach((c) => { if (f[`lim_${c.id}`]) limits[c.id] = f[`lim_${c.id}`]; });
        const catSum = sum(Object.values(limits));
        t.budget = { total: f.total || catSum, limits };
        commit(t);
        toast('Budget disimpan.');
        return null;
      },
    });
  }

  function expenseForm(t, e) {
    const days = tripDays(t);
    const defaultDate = days.length ? toISO(today() >= days[0] && today() <= days[days.length - 1] ? today() : days[0]) : toISO(today());
    const v = e || { title: '', amount: 0, date: defaultDate, category: 'food', paidBy: t.members[0] ? t.members[0].id : '', splitMode: 'equal', splitAmong: t.members.map((m) => m.id), shares: {}, note: '' };
    openForm({
      title: e ? 'Ubah pengeluaran' : 'Catat pengeluaran',
      submit: e ? 'Simpan perubahan' : 'Simpan pengeluaran',
      fields: [
        { name: 'title', label: 'Untuk apa', value: v.title, placeholder: 'Misalnya: Makan malam gudeg' },
        { type: 'row', fields: [
          { name: 'amount', label: 'Jumlah', type: 'money', value: v.amount },
          { name: 'date', label: 'Tanggal', type: 'date', value: v.date },
        ] },
        { type: 'row', fields: [
          { name: 'paidBy', label: 'Dibayar oleh', type: 'select', value: v.paidBy, options: t.members.map((m) => ({ value: m.id, label: m.name })) },
          { name: 'category', label: 'Kategori', type: 'select', value: v.category, options: CATEGORIES.map((c) => ({ value: c.id, label: c.name })) },
        ] },
        { name: 'split', label: 'Ditanggung oleh', type: 'split', members: t.members, value: { mode: v.splitMode, members: v.splitAmong, shares: v.shares } },
        { name: 'note', label: 'Catatan', type: 'textarea', rows: 2, value: v.note, placeholder: 'Opsional' },
      ],
      onSubmit: (f) => {
        if (!f.title) return 'Isi untuk apa pengeluaran ini.';
        if (!f.paidBy) return 'Pilih siapa yang membayar.';
        const sp = f.split;
        if (!sp.members.length) return 'Pilih minimal satu orang yang ikut menanggung.';
        let amount = f.amount;
        if (sp.mode === 'custom') {
          const total = sum(Object.values(sp.shares));
          if (!amount) amount = total;
          if (total !== amount) return `Rincian per orang (${money(total)}) belum sama dengan jumlah (${money(amount)}).`;
        }
        if (!amount) return 'Isi jumlah pengeluaran.';
        const data = { title: f.title, amount, date: f.date, category: f.category, paidBy: f.paidBy, splitMode: sp.mode, splitAmong: sp.members, shares: sp.mode === 'custom' ? sp.shares : {}, note: f.note };
        if (e) Object.assign(e, data);
        else t.expenses.push({ id: uid(), ...data });
        commit(t);
        toast(e ? 'Pengeluaran disimpan.' : 'Pengeluaran dicatat.');
        return null;
      },
      danger: e ? { label: 'Hapus', confirm: `Hapus pengeluaran "${e.title}"?`, onClick: () => { t.expenses = t.expenses.filter((x) => x.id !== e.id); commit(t); toast('Pengeluaran dihapus.'); } } : null,
    });
  }

  /* ------------------------------------------------------------------------
     Berbagi: teks, link, kalender, file
     ------------------------------------------------------------------------ */
  function itineraryText(t, memberId) {
    const days = tripDays(t);
    const who = memberId ? ` untuk ${memberName(t, memberId)}` : '';
    const lines = [`*${t.name}*${who}`, [t.destination, dateRangeText(t)].filter(Boolean).join(', '), ''];
    days.forEach((d, i) => {
      const acts = sortActs(t.activities.filter((a) => a.day === i && (!memberId || !a.assignees.length || a.assignees.includes(memberId))));
      lines.push(`*Hari ${i + 1}, ${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}*`);
      if (!acts.length) lines.push('Waktu bebas');
      acts.forEach((a) => {
        const time = a.time ? `${timeText(a.time)}${a.endTime ? `–${timeText(a.endTime)}` : ''}` : 'Bebas';
        lines.push(`${time}  ${a.title}${a.location ? ` (${a.location})` : ''}`);
      });
      lines.push('');
    });
    lines.push('Disusun dengan Ruteo');
    return lines.join('\n');
  }

  function splitText(t) {
    const plan = settlements(computeBalances(t).bal);
    const lines = [`*Split bill ${t.name}*`, `Total pengeluaran ${money(sum(t.expenses.map((e) => e.amount)))}`, ''];
    if (!plan.length) lines.push('Semua sudah impas.');
    plan.forEach((s) => lines.push(`${memberName(t, s.from)} transfer ke ${memberName(t, s.to)}: ${money(s.amount)}`));
    lines.push('', 'Dihitung dengan Ruteo');
    return lines.join('\n');
  }

  function openWhatsApp(text) {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;opacity:0;top:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      ta.remove();
      return ok;
    }
  }

  function download(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 40) || 'trip';

  function icsEsc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`); }
  function icsFold(line) {
    const out = [];
    let s = line;
    while (s.length > 74) { out.push(s.slice(0, 74)); s = ` ${s.slice(74)}`; }
    out.push(s);
    return out.join('\r\n');
  }

  function buildICS(t, memberId) {
    const days = tripDays(t);
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ruteo//Trip Planner//ID', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsEsc(t.name)}`];
    t.activities.forEach((a) => {
      if (!(a.day >= 0 && a.day < days.length)) return;
      if (memberId && a.assignees.length && !a.assignees.includes(memberId)) return;
      const d = days[a.day];
      lines.push('BEGIN:VEVENT', `UID:${a.id}@ruteo`, `DTSTAMP:${stamp}`);
      if (a.time) {
        const [h, m] = a.time.split(':').map(Number);
        let end = a.endTime;
        if (!end) end = h + 1 >= 24 ? '23:59' : `${pad(h + 1)}:${pad(m)}`;
        lines.push(`DTSTART:${ymd(d)}T${a.time.replace(':', '')}00`, `DTEND:${ymd(d)}T${end.replace(':', '')}00`);
      } else {
        lines.push(`DTSTART;VALUE=DATE:${ymd(d)}`, `DTEND;VALUE=DATE:${ymd(addDays(d, 1))}`);
      }
      lines.push(`SUMMARY:${icsEsc(a.title)}`);
      if (a.location) lines.push(`LOCATION:${icsEsc(a.location)}`);
      const desc = [a.note, a.cost ? `Perkiraan biaya ${money(a.cost)}` : '', `Trip: ${t.name}`].filter(Boolean).join('\n');
      lines.push(`DESCRIPTION:${icsEsc(desc)}`, 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(icsFold).join('\r\n');
  }

  function b64url(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromB64url(str) {
    let s = str.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function encodeTrip(t) {
    const bytes = new TextEncoder().encode(JSON.stringify(t));
    if ('CompressionStream' in window) {
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      return `z${b64url(new Uint8Array(await new Response(stream).arrayBuffer()))}`;
    }
    return `j${b64url(bytes)}`;
  }

  async function decodeTrip(code) {
    let bytes = fromB64url(code.slice(1));
    if (code[0] === 'z') {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function importTrip(raw) {
    const data = raw && raw.ruteo && raw.trip ? raw.trip : raw;
    if (!data || typeof data !== 'object' || !data.name) throw new Error('bukan trip');
    const t = normalizeTrip(data);
    const idx = state.trips.findIndex((x) => x.id === t.id);
    if (idx >= 0) {
      if (window.confirm(`Trip "${t.name}" sudah ada di Ruteo kamu.\n\nOK: ganti dengan versi baru ini.\nBatal: simpan sebagai salinan terpisah.`)) {
        state.trips[idx] = t;
      } else {
        t.id = uid();
        t.name = `${t.name} (salinan)`;
        state.trips.push(t);
      }
    } else {
      state.trips.push(t);
    }
    t.updatedAt = Date.now();
    go({ trip: t.id, ui: { home: false, view: 'itinerary', memberFilter: '' } });
    toast(`Trip "${t.name}" disimpan.`);
  }

  async function checkSharedLink() {
    if (!location.hash.startsWith('#trip=')) return;
    const code = location.hash.slice(6);
    history.replaceState(snapshot(), '', location.pathname + location.search);
    try {
      const raw = await decodeTrip(code);
      const t = normalizeTrip(raw);
      openForm({
        title: `Simpan trip "${t.name}"?`,
        desc: `${[t.destination, dateRangeText(t)].filter(Boolean).join(', ')}. Berisi ${t.activities.length} kegiatan, ${t.places.length} tempat, dan ${t.members.length} anggota. Trip akan disimpan di browser ini.`,
        submit: 'Simpan trip',
        onSubmit: () => { importTrip(raw); return null; },
      });
    } catch (e) {
      toast('Link trip tidak bisa dibuka. Mungkin terpotong saat disalin.');
    }
  }

  /* ------------------------------------------------------------------------
     Contoh trip
     ------------------------------------------------------------------------ */
  // Contoh yang dibuat versi lama belum bertanda isSample, jadi dikenali dari nama trip dan anggotanya
  function isSampleTrip(t) {
    if (t.isSample) return true;
    const names = t.members.map((m) => m.name).sort().join(',');
    return t.name === 'Liburan Jogja' && names === 'Andi,Dewi,Raka,Sinta';
  }

  function sampleTrip() {
    const start = addDays(today(), 21);
    const [A, S, R, D] = ['Andi', 'Sinta', 'Raka', 'Dewi'].map((name) => ({ id: uid(), name }));
    const P = (name, type, address, priority, note = '') => ({ id: uid(), name, type, address, priority, note, url: '', visited: false });
    const places = [
      P('Gudeg Yu Djum Wijilan', 'kuliner', 'Wijilan, Kraton', 'must', 'Gudeg kering, cocok juga dibawa pulang.'),
      P('Kopi Klotok', 'kuliner', 'Pakem, Sleman', 'must', 'Ramai sejak pagi. Pesan sayur lodeh dan pisang goreng.'),
      P('Candi Prambanan', 'wisata', 'Jl. Raya Solo - Yogyakarta, Sleman', 'must', 'Datang sore supaya dapat sunset.'),
      P('Museum Ullen Sentalu', 'wisata', 'Kaliurang, Sleman', 'nice', 'Tidak boleh memotret di dalam.'),
      P('HeHa Sky View', 'wisata', 'Patuk, Gunungkidul', 'nice'),
      P('Pantai Timang', 'wisata', 'Tepus, Gunungkidul', 'nice', 'Cek cuaca dulu sebelum naik gondola.'),
      P('Bakpia Kurnia Sari', 'belanja', 'Jl. Glagahsari', 'nice'),
      P('Homestay Prawirotaman', 'penginapan', 'Prawirotaman, Mergangsan', 'must', 'Check-in mulai pukul 14.00.'),
    ];
    const pid = (name) => places.find((p) => p.name === name).id;
    const act = (day, time, endTime, title, location, category, cost, assignees = [], note = '', placeId = '') =>
      ({ id: uid(), day, time, endTime, title, location, category, cost, assignees, note, placeId });
    const activities = [
      act(0, '06:15', '13:05', 'Kereta Jakarta ke Yogyakarta', 'Stasiun Gambir', 'transport', 1800000, [], 'Kumpul di Gambir pukul 05.45.'),
      act(0, '14:00', '', 'Check-in homestay', 'Prawirotaman', 'stay', 1500000, [], '2 malam, 2 kamar.', pid('Homestay Prawirotaman')),
      act(0, '16:30', '18:30', 'Jalan sore di Malioboro', 'Jl. Malioboro', 'activity', 0),
      act(0, '19:00', '', 'Makan malam gudeg', 'Gudeg Yu Djum Wijilan', 'food', 220000, [], '', pid('Gudeg Yu Djum Wijilan')),
      act(1, '07:00', '08:30', 'Sarapan di Kopi Klotok', 'Pakem, Sleman', 'food', 180000, [], '', pid('Kopi Klotok')),
      act(1, '09:00', '12:00', 'Jeep lava tour Merapi', 'Kaliurang', 'activity', 700000, [A.id, R.id], 'Pakai sepatu yang boleh kotor.'),
      act(1, '09:30', '11:30', 'Museum Ullen Sentalu', 'Kaliurang, Sleman', 'activity', 200000, [S.id, D.id], '', pid('Museum Ullen Sentalu')),
      act(1, '15:30', '18:00', 'Candi Prambanan sampai sunset', 'Candi Prambanan', 'activity', 200000, [], '', pid('Candi Prambanan')),
      act(1, '19:30', '21:30', 'Sendratari Ramayana', 'Panggung Terbuka Prambanan', 'activity', 600000),
      act(2, '08:30', '10:00', 'Beli bakpia dan oleh-oleh', 'Jl. Glagahsari', 'shopping', 350000, [], '', pid('Bakpia Kurnia Sari')),
      act(2, '11:00', '', 'Check-out homestay', 'Prawirotaman', 'stay', 0),
      act(2, '13:30', '21:00', 'Kereta pulang ke Jakarta', 'Stasiun Yogyakarta', 'transport', 1800000),
    ];
    const iso = (n) => toISO(addDays(start, n));
    const all = [A.id, S.id, R.id, D.id];
    const ex = (title, amount, date, category, paidBy, splitAmong = all, splitMode = 'equal', shares = {}) =>
      ({ id: uid(), title, amount, date, category, paidBy, splitAmong, splitMode, shares, note: '' });
    const expenses = [
      ex('Tiket kereta pulang pergi', 3600000, toISO(addDays(today(), -3)), 'transport', A.id),
      ex('Homestay 2 malam', 1500000, toISO(addDays(today(), -2)), 'stay', S.id),
      ex('Makan malam gudeg', 212000, iso(0), 'food', R.id, all, 'custom', { [A.id]: 55000, [S.id]: 48000, [R.id]: 61000, [D.id]: 48000 }),
      ex('Sarapan Kopi Klotok', 176000, iso(1), 'food', D.id),
      ex('Jeep lava tour', 700000, iso(1), 'activity', A.id, [A.id, R.id]),
    ];
    return normalizeTrip({
      id: uid(),
      isSample: true,
      name: 'Liburan Jogja',
      destination: 'Yogyakarta',
      startDate: toISO(start),
      endDate: toISO(addDays(start, 2)),
      members: [A, S, R, D],
      activities,
      places,
      expenses,
      payments: [],
      budget: { total: 9000000, limits: { transport: 3800000, stay: 1600000, food: 1200000, activity: 2000000, shopping: 500000, other: 300000 } },
    });
  }

  /* ------------------------------------------------------------------------
     Aksi
     ------------------------------------------------------------------------ */
  const actions = {
    nav: (d) => go({ ui: { view: d.view, home: false } }),
    goHome: () => go({ ui: { home: true } }),
    openTrip: (d) => go({ trip: d.id, ui: { home: false, view: 'itinerary', memberFilter: '', shareMember: '' } }),
    switchTrip: (d) => go({ trip: d.id, ui: { home: false, memberFilter: '', shareMember: '' } }),
    newTrip: () => tripForm(null),
    editTrip: () => tripForm(currentTrip()),
    deleteTrip: (d) => { const t = state.trips.find((x) => x.id === d.id); if (t) confirmDeleteTrip(t); },
    loadSample: () => {
      const samples = state.trips.filter(isSampleTrip);
      const openIt = (t) => go({ trip: t.id, ui: { home: false, view: 'itinerary', memberFilter: '' } });
      if (!samples.length) {
        const t = sampleTrip();
        state.trips.push(t);
        t.updatedAt = Date.now();
        openIt(t);
        toast('Contoh trip Jogja dibuat. Silakan ubah sesukamu.');
        return;
      }
      // Sudah ada: buka yang terakhir diubah, jangan buat salinan baru
      const keep = samples.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
      keep.isSample = true;
      if (samples.length === 1) { openIt(keep); return; }
      const extra = samples.length - 1;
      openForm({
        title: 'Contoh trip sudah ada',
        desc: `Ada ${samples.length} salinan contoh trip Jogja. Ruteo akan membuka salinan yang terakhir kamu ubah. Hapus ${extra} salinan lainnya?`,
        submit: `Hapus ${extra} salinan`,
        onSubmit: () => {
          state.trips = state.trips.filter((t) => t === keep || !samples.includes(t));
          openIt(keep);
          toast(`${extra} salinan contoh trip dihapus.`);
          return null;
        },
      });
      // Batal: tetap buka contoh yang dipilih tanpa menghapus apa pun
      $('#modal').addEventListener('close', () => { if (state.trips.includes(keep) && ui.home) openIt(keep); }, { once: true });
    },
    importFile: () => $('#importFile').click(),
    scrollDay: (d) => {
      const el = document.getElementById(`day-${d.day}`);
      if (el) el.scrollIntoView({ block: 'start' });
    },
    addActivity: (d) => activityForm(currentTrip(), null, { day: parseInt(d.day, 10) || 0 }),
    editActivity: (d) => { const t = currentTrip(); const a = t.activities.find((x) => x.id === d.id); if (a) activityForm(t, a); },
    addPlace: () => placeForm(currentTrip(), null),
    editPlace: (d) => { const t = currentTrip(); const p = t.places.find((x) => x.id === d.id); if (p) placeForm(t, p); },
    togglePlace: (d) => { const t = currentTrip(); const p = t.places.find((x) => x.id === d.id); if (p) { p.visited = !p.visited; commit(t); } },
    placeFilter: (d) => { ui.placeFilter = d.filter; render(); },
    placeToItinerary: (d) => {
      const t = currentTrip();
      const p = t.places.find((x) => x.id === d.id);
      if (!p) return;
      if (!tripDays(t).length) { toast('Atur tanggal trip dulu supaya bisa memilih hari.'); tripForm(t); return; }
      activityForm(t, null, { title: p.name, location: p.address ? `${p.name}, ${p.address}` : p.name, category: placeTypeById(p.type).cat, note: p.note, placeId: p.id, day: 0 });
    },
    editBudget: () => budgetForm(currentTrip()),
    addExpense: () => expenseForm(currentTrip(), null),
    editExpense: (d) => { const t = currentTrip(); const e = t.expenses.find((x) => x.id === d.id); if (e) expenseForm(t, e); },
    markPaid: (d) => {
      const t = currentTrip();
      const amount = parseInt(d.amount, 10) || 0;
      if (!window.confirm(`Tandai ${memberName(t, d.from)} sudah transfer ${money(amount)} ke ${memberName(t, d.to)}?`)) return;
      t.payments.push({ id: uid(), from: d.from, to: d.to, amount, date: toISO(today()) });
      commit(t);
      toast('Pelunasan dicatat.');
    },
    undoPayment: (d) => { const t = currentTrip(); t.payments = t.payments.filter((p) => p.id !== d.id); commit(t); toast('Pelunasan dibatalkan.'); },
    shareSplit: () => openWhatsApp(splitText(currentTrip())),
    copySplit: async () => { toast((await copyText(splitText(currentTrip()))) ? 'Ringkasan split bill disalin.' : 'Gagal menyalin. Coba lagi.'); },
    shareItinWA: (d) => openWhatsApp(itineraryText(currentTrip(), d.member || '')),
    copyLink: async () => {
      const t = currentTrip();
      try {
        const code = await encodeTrip(t);
        const url = `${location.origin === 'null' ? 'file://' : location.origin}${location.pathname}#trip=${code}`;
        const ok = await copyText(url);
        if (!ok) { toast('Gagal menyalin link.'); return; }
        toast(location.protocol === 'file:' ? 'Link disalin. Agar bisa dibuka teman, Ruteo perlu di-hosting online dulu.' : 'Link trip disalin. Tempel di chat untuk dikirim.');
      } catch (e) {
        toast('Link tidak bisa dibuat di browser ini. Gunakan Unduh file trip.');
      }
    },
    downloadICS: (d) => {
      const t = currentTrip();
      if (!tripDays(t).length || !t.activities.length) { toast('Belum ada kegiatan terjadwal untuk dimasukkan ke kalender.'); return; }
      const who = d.member ? `-${slug(memberName(t, d.member))}` : '';
      download(`${slug(t.name)}${who}.ics`, buildICS(t, d.member || ''), 'text/calendar;charset=utf-8');
      toast('File kalender diunduh. Buka file itu untuk menambahkan ke kalender.');
    },
    downloadTrip: () => {
      const t = currentTrip();
      download(`${slug(t.name)}.ruteo.json`, JSON.stringify({ ruteo: 1, exportedAt: new Date().toISOString(), trip: t }, null, 2), 'application/json');
      toast('File trip diunduh.');
    },
    printSchedule: () => { document.body.classList.add('print-schedule'); window.print(); },
  };

  const changes = {
    switchTrip: (v, el) => {
      if (v === '__new' || v === '__import') {
        el.value = state.activeTripId;
        if (v === '__new') tripForm(null); else $('#importFile').click();
        return;
      }
      actions.switchTrip({ id: v });
    },
    memberFilter: (v) => { ui.memberFilter = v; render(); },
    shareMember: (v) => { ui.shareMember = v; render(); },
  };

  /* ------------------------------------------------------------------------
     Event global
     ------------------------------------------------------------------------ */
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || el.closest('#modal')) return;
    const fn = actions[el.dataset.action];
    if (!fn) return;
    e.preventDefault();
    fn(el.dataset, el);
  });

  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (!el) return;
    const fn = changes[el.dataset.change];
    if (fn) fn(el.value, el);
  });

  $('#importFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      importTrip(JSON.parse(await file.text()));
    } catch (err) {
      toast('File tidak bisa dibaca. Pastikan itu file trip dari Ruteo (.json).');
    }
  });

  window.addEventListener('afterprint', () => document.body.classList.remove('print-schedule'));

  // Sinkron antar-tab
  window.addEventListener('storage', (e) => { if (e.key === KEY) { state = loadState(); render(); } });

  let toastTimer;
  // action (opsional): { label, onClick } untuk tombol di dalam notifikasi, misalnya Urungkan
  function toast(msg, action) {
    const el = $('#toast');
    el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button" class="toast-btn">${esc(action.label)}</button>` : ''}`;
    el.classList.toggle('has-action', !!action);
    if (action) {
      el.querySelector('.toast-btn').addEventListener('click', () => {
        clearTimeout(toastTimer);
        el.classList.remove('is-on');
        action.onClick();
      }, { once: true });
    }
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-on'), action ? 8000 : 3000);
  }

  render();
  history.replaceState(snapshot(), '', location.pathname + location.search + location.hash);
  checkSharedLink();
})();
