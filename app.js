/* ==========================================================
   কলেজ শিক্ষক ডিরেক্টরি — Main Application Logic (app.js)
   Zero-dependency vanilla JS PWA + Android SMS/WhatsApp Ready
   ========================================================== */

'use strict';

const STORAGE_KEYS = {
  TEACHERS: 'ctd_teachers_v1',
  TEACHERS_MODIFIED: 'ctd_teachers_modified_v1',
  COLLEGE_INFO: 'ctd_college_info_v1',
  NOTICES: 'ctd_notices_v1',
  NOTICES_MODIFIED: 'ctd_notices_modified_v1',
  FAVORITES: 'ctd_favorites_v1',
  HISTORY: 'ctd_msg_history_v1',
  THEME: 'ctd_theme_v1'
};

const AVATAR_COLORS = [
  '#0f766e', '#0369a1', '#4338ca', '#6d28d9',
  '#be123c', '#c2410c', '#15803d', '#0e7490',
  '#1d4ed8', '#a21caf'
];

const MESSAGE_TEMPLATES = [
  {
    label: 'একাডেমিক সভা',
    text: 'আসসালামু আলাইকুম। আগামী [তারিখ] সকাল [সময়] ঘটিকায় কলেজ মিলনায়তনে একাডেমিক সভা অনুষ্ঠিত হবে। সকলকে উপস্থিত থাকার জন্য অনুরোধ করা হলো।'
  },
  {
    label: 'জরুরি নোটিশ',
    text: 'জরুরি বিজ্ঞপ্তি: সম্মানিত শিক্ষকবৃন্দ, আগামীকাল সকাল [সময়] ঘটিকায় বিশেষ প্রয়োজনে অধ্যক্ষের কার্যালয়ে উপস্থিত থাকার জন্য অনুরোধ করা যাচ্ছে।'
  },
  {
    label: 'পরীক্ষার ডিউটি',
    text: 'সম্মানিত স্যার/ম্যাডাম, আগামী [তারিখ] আপনার পরীক্ষার কক্ষ পরিদর্শনের দায়িত্ব নির্ধারিত হয়েছে। নির্ধারিত সময়ের ২০ মিনিট পূর্বে পরীক্ষা নিয়ন্ত্রক কক্ষে যোগাযোগ করার অনুরোধ রইল।'
  },
  {
    label: 'রুটিন পরিবর্তন',
    text: 'সকল শিক্ষকের অবগতির জন্য জানানো যাচ্ছে যে, আগামী [তারিখ] থেকে ক্লাস রুটিনে আংশিক পরিবর্তন আনা হয়েছে। অনুগ্রহ করে নতুন রুটিন অনুসরণ করুন।'
  },
  {
    label: 'শুভেচ্ছা বার্তা',
    text: 'আসসালামু আলাইকুম ও আন্তরিক শুভেচ্ছা। আপনাদের সকলের সুস্বাস্থ্য ও দীর্ঘায়ু কামনা করছি। — কলেজ প্রশাসন'
  }
];

const ROLE_ORDER_MAP = [
  { key: 'অধ্যক্ষ', order: 1 },
  { key: 'উপাধ্যক্ষ', order: 2 },
  { key: 'বিভাগীয় প্রধান', order: 3 },
  { key: 'অধ্যাপক', order: 3 },
  { key: 'সহযোগী অধ্যাপক', order: 4 },
  { key: 'সহকারী অধ্যাপক', order: 5 },
  { key: 'প্রভাষক', order: 6 }
];

const state = {
  collegeName: 'সরকারি মডেল কলেজ',
  collegeSubtitle: 'শিক্ষক ডিরেক্টরি ও যোগাযোগ অ্যাপ',
  teachers: [],
  notices: [],
  favorites: new Set(),
  history: [],
  activeView: 'directory',
  selectedDept: '', // '' = all, '__FAV__' = favorites
  searchQuery: '',
  bloodFilter: '',
  sortBy: 'role',
  msgMode: 'dept', // 'dept' | 'custom' | 'all'
  msgDept: '',
  selectedRecipients: new Set(),
  noticeCat: '',
  waSentIds: new Set(),
  deferredInstallPrompt: null,
  dataSourceLabel: 'data/teachers.json'
};

/* ---------------- Helpers ---------------- */

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
function toBnDigits(value) {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizePhone(raw) {
  const digits = String(raw ?? '').replace(/[^\d+]/g, '');
  if (!digits) return '';
  return digits;
}

function phoneForWhatsApp(raw) {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('01') && digits.length === 11) {
    digits = '88' + digits;
  } else if (digits.startsWith('1') && digits.length === 10) {
    digits = '880' + digits;
  } else if (digits.startsWith('00880')) {
    digits = digits.slice(2);
  }
  return digits;
}

function phoneForSms(raw) {
  return String(raw ?? '').replace(/[^\d+]/g, '');
}

function inferRoleOrder(designation) {
  const text = String(designation || '');
  if (text.includes('উপাধ্যক্ষ')) return 2;
  if (text.includes('অধ্যক্ষ')) return 1;
  if (text.includes('সহকারী অধ্যাপক')) return 5;
  if (text.includes('সহযোগী অধ্যাপক')) return 4;
  if (text.includes('বিভাগীয় প্রধান')) return 3;
  if (text.includes('অধ্যাপক')) return 3;
  if (text.includes('প্রভাষক')) return 6;
  const hit = ROLE_ORDER_MAP.find((r) => text.includes(r.key));
  return hit ? hit.order : 9;
}

function getInitials(name) {
  const cleaned = String(name || '')
    .replace(/(প্রফেসর|ড\.|মো\.|মোঃ|মোসা\.|মিসেস|মি\.|জনাব|অধ্যাপক)/g, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'শি';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return parts[0].slice(0, 1) + parts[1].slice(0, 1);
}

function getAvatarColor(seed) {
  let hash = 0;
  const str = String(seed || '');
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.classList.add('hidden');
  }, 2600);
}

function copyText(text, successMsg = 'কপি করা হয়েছে!') {
  if (!text) return;
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(() => showToast(successMsg)).catch(() => fallbackCopy(text, successMsg));
  } else {
    fallbackCopy(text, successMsg);
  }
}

function fallbackCopy(text, successMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg);
  } catch {
    showToast('কপি করা যায়নি, অনুগ্রহ করে ম্যানুয়ালি কপি করুন।');
  }
  document.body.removeChild(ta);
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function saveJson(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    showToast('ফোনের স্টোরেজ পূর্ণ — তথ্য সংরক্ষণ করা যায়নি।');
  }
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function formatDateBn(isoDate) {
  if (!isoDate) return '';
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return toBnDigits(isoDate);
  const [y, m, d] = parts;
  return toBnDigits(`${d}-${m}-${y}`);
}

function isGsm7(text) {
  // Basic check: Bengali or emoji or non-ASCII triggers UCS-2 (70 chars/SMS)
  return /^[\x00-\x7F\n\r]*$/.test(text);
}

/* ---------------- Icons (inline SVG) ---------------- */

const ICONS = {
  call: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
  sms: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  wa: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9c.2-.6.6-.6.9-.6h.3c.2 0 .5.1.6.4l.6 1.4c.1.2.1.4-.1.6l-.4.5c.4.8 1.2 1.6 2 2l.5-.4c.2-.2.4-.2.6-.1l1.4.6c.3.1.4.4.4.6v.3c0 .3 0 .7-.6.9-.6.3-1.4.3-2.5-.2-1.8-.8-3.4-2.4-4.2-4.2-.5-1.1-.5-1.9-.2-2.5z"/></svg>`,
  phone: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`
};

/* ---------------- Initialization ---------------- */

async function initApp() {
  initTheme();
  loadLocalMeta();
  await Promise.all([loadTeachers(), loadNotices()]);
  bindEvents();
  renderAll();
  registerServiceWorker();
  setupInstallPrompt();
  updateOnlineStatus();
}

function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.THEME);
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = saved ? saved === 'dark' : prefersDark;
  applyTheme(isDark);
}

function applyTheme(isDark) {
  document.body.classList.toggle('dark', isDark);
  const sun = document.getElementById('themeIconSun');
  const moon = document.getElementById('themeIconMoon');
  if (sun && moon) {
    sun.classList.toggle('hidden', isDark);
    moon.classList.toggle('hidden', !isDark);
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0f172a' : '#0f766e');
}

function loadLocalMeta() {
  const savedFavs = loadJson(STORAGE_KEYS.FAVORITES, []);
  state.favorites = new Set(Array.isArray(savedFavs) ? savedFavs : []);
  state.history = loadJson(STORAGE_KEYS.HISTORY, []);
  const info = loadJson(STORAGE_KEYS.COLLEGE_INFO, null);
  if (info && info.collegeName) {
    state.collegeName = info.collegeName;
    state.collegeSubtitle = info.collegeSubtitle || '';
  }
}

async function loadTeachers() {
  const modified = localStorage.getItem(STORAGE_KEYS.TEACHERS_MODIFIED) === 'true';
  const cached = loadJson(STORAGE_KEYS.TEACHERS, null);
  const savedInfo = loadJson(STORAGE_KEYS.COLLEGE_INFO, null);

  if (modified && Array.isArray(cached)) {
    state.teachers = cached;
    state.dataSourceLabel = 'ফোনে সংরক্ষিত কাস্টম ডেটা (এক্সপোর্ট করে GitHub-এ দিন)';
    return;
  }

  try {
    const res = await fetch('./data/teachers.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const list = Array.isArray(data) ? data : (Array.isArray(data.teachers) ? data.teachers : []);
    state.teachers = list.map((t, idx) => ({
      id: t.id || `t-${idx + 1}`,
      name: t.name || 'নাম নেই',
      designation: t.designation || 'শিক্ষক',
      department: t.department || 'সাধারণ',
      phone: t.phone || '',
      altPhone: t.altPhone || '',
      email: t.email || '',
      room: t.room || '',
      bloodGroup: t.bloodGroup || '',
      qualification: t.qualification || '',
      joiningDate: t.joiningDate || '',
      subjects: t.subjects || '',
      note: t.note || '',
      roleOrder: typeof t.roleOrder === 'number' ? t.roleOrder : inferRoleOrder(t.designation)
    }));
    if (!savedInfo && !Array.isArray(data)) {
      if (data.collegeName) state.collegeName = data.collegeName;
      if (data.collegeSubtitle) state.collegeSubtitle = data.collegeSubtitle;
    }
    saveJson(STORAGE_KEYS.TEACHERS, state.teachers);
    state.dataSourceLabel = 'অনলাইন/সার্ভার ডেটা (data/teachers.json)';
  } catch {
    if (Array.isArray(cached)) {
      state.teachers = cached;
      state.dataSourceLabel = 'ক্যাশকৃত ডেটা (অফলাইন)';
    } else {
      state.teachers = [];
      state.dataSourceLabel = 'ডেটা লোড করা যায়নি';
    }
  }
}

async function loadNotices() {
  const modified = localStorage.getItem(STORAGE_KEYS.NOTICES_MODIFIED) === 'true';
  const cached = loadJson(STORAGE_KEYS.NOTICES, null);
  if (modified && Array.isArray(cached)) {
    state.notices = cached;
    return;
  }
  try {
    const res = await fetch('./data/notices.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    state.notices = Array.isArray(data) ? data : (Array.isArray(data.notices) ? data.notices : []);
    saveJson(STORAGE_KEYS.NOTICES, state.notices);
  } catch {
    state.notices = Array.isArray(cached) ? cached : [];
  }
}

/* ---------------- Rendering ---------------- */

function getDepartments() {
  const set = new Set();
  state.teachers.forEach((t) => {
    if (t.department) set.add(t.department.trim());
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'bn'));
}

function renderAll() {
  renderHeader();
  renderDeptChips();
  renderTeacherList();
  renderMessagingControls();
  renderTemplates();
  renderHistory();
  renderNotices();
  renderSettingsForm();
}

function renderHeader() {
  document.getElementById('collegeNameTitle').textContent = state.collegeName;
  document.getElementById('collegeSubtitleText').textContent = state.collegeSubtitle;
  document.getElementById('statTotalTeachers').textContent = toBnDigits(state.teachers.length);
  document.getElementById('statTotalDepts').textContent = toBnDigits(getDepartments().length);
  document.getElementById('statTotalNotices').textContent = toBnDigits(state.notices.length);
  document.getElementById('dataSourceText').textContent = `ডেটা উৎস: ${state.dataSourceLabel}`;
}

function renderDeptChips() {
  const container = document.getElementById('deptChips');
  const depts = getDepartments();
  const favCount = state.teachers.filter((t) => state.favorites.has(t.id)).length;

  let html = `<button class="chip ${state.selectedDept === '' ? 'active' : ''}" data-dept="">সব (${toBnDigits(state.teachers.length)})</button>`;
  html += `<button class="chip ${state.selectedDept === '__FAV__' ? 'active' : ''}" data-dept="__FAV__">★ প্রিয় (${toBnDigits(favCount)})</button>`;
  depts.forEach((dept) => {
    html += `<button class="chip ${state.selectedDept === dept ? 'active' : ''}" data-dept="${escapeHtml(dept)}">${escapeHtml(dept)}</button>`;
  });
  container.innerHTML = html;
}

function getFilteredTeachers() {
  const q = state.searchQuery.trim().toLowerCase();
  const filtered = state.teachers.filter((t) => {
    if (state.selectedDept === '__FAV__' && !state.favorites.has(t.id)) return false;
    if (state.selectedDept && state.selectedDept !== '__FAV__' && t.department !== state.selectedDept) return false;
    if (state.bloodFilter && t.bloodGroup !== state.bloodFilter) return false;
    if (q) {
      const hay = [
        t.name, t.designation, t.department, t.phone, t.altPhone,
        t.email, t.room, t.bloodGroup, t.subjects, t.qualification, t.note
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (state.sortBy === 'name') {
      return a.name.localeCompare(b.name, 'bn');
    }
    if (state.sortBy === 'dept') {
      const d = a.department.localeCompare(b.department, 'bn');
      if (d !== 0) return d;
      return (a.roleOrder || 9) - (b.roleOrder || 9);
    }
    const r = (a.roleOrder || 9) - (b.roleOrder || 9);
    if (r !== 0) return r;
    return a.name.localeCompare(b.name, 'bn');
  });

  return filtered;
}

function renderTeacherList() {
  const list = getFilteredTeachers();
  const container = document.getElementById('teacherList');
  const empty = document.getElementById('emptyTeacherState');
  document.getElementById('resultCountText').textContent = `মোট ${toBnDigits(list.length)} জন শিক্ষক পাওয়া গেছে`;

  if (list.length === 0) {
    container.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  container.innerHTML = list.map((t) => {
    const isFav = state.favorites.has(t.id);
    const telHref = normalizePhone(t.phone);
    const smsHref = phoneForSms(t.phone);
    const waDigits = phoneForWhatsApp(t.phone);
    const color = getAvatarColor(t.id + t.department);

    return `
      <article class="teacher-card" data-teacher-id="${escapeHtml(t.id)}">
        <div class="teacher-card-top" data-action="open-detail" data-id="${escapeHtml(t.id)}">
          <div class="avatar" style="background:${color}">${escapeHtml(getInitials(t.name))}</div>
          <div class="teacher-info">
            <div class="teacher-name-row">
              <h3 class="teacher-name">${escapeHtml(t.name)}</h3>
              <button class="fav-btn ${isFav ? 'active' : ''}" data-action="toggle-fav" data-id="${escapeHtml(t.id)}" aria-label="প্রিয় তালিকায় রাখুন">${isFav ? '★' : '☆'}</button>
            </div>
            <p class="teacher-designation">${escapeHtml(t.designation)}</p>
            <div class="tag-row">
              <span class="badge badge-teal">${escapeHtml(t.department)}</span>
              ${t.bloodGroup ? `<span class="badge badge-blood">${escapeHtml(t.bloodGroup)}</span>` : ''}
            </div>
          </div>
        </div>
        <div class="teacher-phone-line">
          <span class="teacher-phone-text">${ICONS.phone} ${escapeHtml(t.phone || 'নম্বর নেই')}</span>
          ${t.room ? `<span class="room-hint">কক্ষ: ${escapeHtml(t.room)}</span>` : ''}
        </div>
        <div class="card-actions">
          <a class="action-btn action-call" href="tel:${escapeHtml(telHref)}" aria-label="কল করুন">${ICONS.call}<span>কল</span></a>
          <a class="action-btn action-sms" href="sms:${escapeHtml(smsHref)}" aria-label="SMS পাঠান">${ICONS.sms}<span>SMS</span></a>
          <a class="action-btn action-wa" href="https://wa.me/${escapeHtml(waDigits)}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">${ICONS.wa}<span>WhatsApp</span></a>
        </div>
      </article>
    `;
  }).join('');
}

function openTeacherDetail(id) {
  const t = state.teachers.find((item) => item.id === id);
  if (!t) return;
  const color = getAvatarColor(t.id + t.department);
  const telHref = normalizePhone(t.phone);
  const smsHref = phoneForSms(t.phone);
  const waDigits = phoneForWhatsApp(t.phone);

  const infoRows = [
    { label: 'মোবাইল নম্বর', value: t.phone, ltr: true },
    t.altPhone ? { label: 'বিকল্প নম্বর', value: t.altPhone, ltr: true } : null,
    t.email ? { label: 'ইমেইল', value: t.email, ltr: true } : null,
    t.bloodGroup ? { label: 'রক্তের গ্রুপ', value: t.bloodGroup, ltr: true } : null,
    t.room ? { label: 'কক্ষ / ভবন', value: t.room } : null,
    t.qualification ? { label: 'শিক্ষাগত যোগ্যতা', value: t.qualification } : null,
    t.subjects ? { label: 'পাঠদানের বিষয়', value: t.subjects } : null,
    t.joiningDate ? { label: 'যোগদানের তারিখ', value: formatDateBn(t.joiningDate) } : null,
    t.note ? { label: 'অতিরিক্ত নোট', value: t.note } : null
  ].filter(Boolean);

  document.getElementById('teacherDetailContent').innerHTML = `
    <div class="detail-hero">
      <div class="avatar detail-avatar" style="background:${color}">${escapeHtml(getInitials(t.name))}</div>
      <div style="flex:1;min-width:0">
        <h3 id="detailTeacherName">${escapeHtml(t.name)}</h3>
        <p>${escapeHtml(t.designation)}</p>
        <div class="tag-row">
          <span class="badge badge-teal">${escapeHtml(t.department)}</span>
          ${t.bloodGroup ? `<span class="badge badge-blood">রক্ত: ${escapeHtml(t.bloodGroup)}</span>` : ''}
        </div>
      </div>
      <button class="close-modal-btn" data-close-modal="teacherDetailModal" aria-label="বন্ধ করুন">✕</button>
    </div>

    <div class="card-actions">
      <a class="action-btn action-call" href="tel:${escapeHtml(telHref)}">${ICONS.call}<span>কল করুন</span></a>
      <a class="action-btn action-sms" href="sms:${escapeHtml(smsHref)}">${ICONS.sms}<span>SMS</span></a>
      <a class="action-btn action-wa" href="https://wa.me/${escapeHtml(waDigits)}" target="_blank" rel="noopener noreferrer">${ICONS.wa}<span>WhatsApp</span></a>
    </div>

    <div class="detail-info-grid">
      ${infoRows.map((row) => `
        <div class="detail-row">
          <span class="detail-label">${escapeHtml(row.label)}</span>
          <span class="detail-value ${row.ltr ? 'ltr-val' : ''}">${escapeHtml(row.value)}</span>
        </div>
      `).join('')}
    </div>

    <div class="btn-grid">
      <button type="button" class="btn btn-secondary btn-sm" data-detail-action="copy-phone" data-val="${escapeHtml(t.phone)}">নম্বর কপি</button>
      <button type="button" class="btn btn-secondary btn-sm" data-detail-action="vcard" data-id="${escapeHtml(t.id)}">ফোনে সেভ (vCard)</button>
      <button type="button" class="btn btn-outline btn-sm" data-detail-action="quick-msg" data-id="${escapeHtml(t.id)}">টেমপ্লেট মেসেজ</button>
      ${t.email ? `<a class="btn btn-secondary btn-sm" href="mailto:${escapeHtml(t.email)}">ইমেইল পাঠান</a>` : `<button type="button" class="btn btn-secondary btn-sm" disabled>ইমেইল নেই</button>`}
    </div>
    <div class="btn-grid mt-12">
      <button type="button" class="btn btn-secondary btn-sm" data-detail-action="edit" data-id="${escapeHtml(t.id)}">সম্পাদনা করুন</button>
      <button type="button" class="btn btn-danger-outline btn-sm" data-detail-action="delete" data-id="${escapeHtml(t.id)}">তালিকা থেকে মুছুন</button>
    </div>
  `;
  openModal('teacherDetailModal');
}

function downloadVCard(teacher) {
  const cleanPhone = normalizePhone(teacher.phone);
  const altClean = normalizePhone(teacher.altPhone);
  const vcf = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${teacher.name}`,
    `N:${teacher.name};;;;`,
    `ORG:${state.collegeName};${teacher.department}`,
    `TITLE:${teacher.designation}`,
    cleanPhone ? `TEL;TYPE=CELL:${cleanPhone}` : '',
    altClean ? `TEL;TYPE=WORK:${altClean}` : '',
    teacher.email ? `EMAIL:${teacher.email}` : '',
    teacher.room ? `ADR;TYPE=WORK:;;${teacher.room};;;;` : '',
    `NOTE:রক্তের গ্রুপ: ${teacher.bloodGroup || 'অজানা'} | ${teacher.note || ''}`,
    'END:VCARD'
  ].filter(Boolean).join('\r\n');
  downloadFile(`${teacher.id}-contact.vcf`, vcf, 'text/vcard;charset=utf-8');
  showToast('কন্টাক্ট ফাইল (.vcf) ডাউনলোড হয়েছে!');
}

/* ---------------- Messaging View ---------------- */

function renderMessagingControls() {
  const depts = getDepartments();
  const select = document.getElementById('msgDeptSelect');
  const prevDept = state.msgDept;
  select.innerHTML = depts.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
  if (prevDept && depts.includes(prevDept)) {
    state.msgDept = prevDept;
  } else {
    state.msgDept = depts[0] || '';
  }
  select.value = state.msgDept;

  document.getElementById('msgDeptSelector').classList.toggle('hidden', state.msgMode !== 'dept');
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.msgMode === state.msgMode);
  });

  if (state.msgMode === 'all') {
    state.selectedRecipients = new Set(state.teachers.map((t) => t.id));
  } else if (state.msgMode === 'dept') {
    state.selectedRecipients = new Set(
      state.teachers.filter((t) => t.department === state.msgDept).map((t) => t.id)
    );
  }
  renderRecipientChecklist();
}

function renderRecipientChecklist() {
  const container = document.getElementById('recipientChecklist');
  let list = state.teachers;
  if (state.msgMode === 'dept') {
    list = state.teachers.filter((t) => t.department === state.msgDept);
  }
  const checkedCount = list.filter((t) => state.selectedRecipients.has(t.id)).length;
  document.getElementById('recipientCount').textContent = toBnDigits(checkedCount);

  if (list.length === 0) {
    container.innerHTML = `<p class="helper-text" style="padding:10px;text-align:center;">কোনো শিক্ষক নেই।</p>`;
    return;
  }

  container.innerHTML = list.map((t) => {
    const checked = state.selectedRecipients.has(t.id);
    return `
      <label class="recipient-item">
        <input type="checkbox" data-recipient-id="${escapeHtml(t.id)}" ${checked ? 'checked' : ''} />
        <div class="recipient-item-meta">
          <div class="recipient-item-name">${escapeHtml(t.name)}</div>
          <div class="recipient-item-sub">${escapeHtml(t.department)} · ${escapeHtml(t.phone || 'নম্বর নেই')}</div>
        </div>
      </label>
    `;
  }).join('');
}

function getSelectedTeachersForMessage() {
  return state.teachers.filter((t) => state.selectedRecipients.has(t.id) && phoneForSms(t.phone));
}

function renderTemplates() {
  const container = document.getElementById('templateChips');
  container.innerHTML = MESSAGE_TEMPLATES.map((tpl, i) =>
    `<button type="button" class="chip chip-template" data-tpl-idx="${i}">${escapeHtml(tpl.label)}</button>`
  ).join('');
}

function updateSmsCounter() {
  const text = document.getElementById('messageBodyInput').value;
  const len = text.length;
  const gsm = isGsm7(text);
  const singleLimit = gsm ? 160 : 70;
  const multiLimit = gsm ? 153 : 67;
  const parts = len === 0 ? 0 : (len <= singleLimit ? 1 : Math.ceil(len / multiLimit));

  document.getElementById('smsCharCount').textContent = `${toBnDigits(len)} অক্ষর`;
  document.getElementById('smsPartCount').textContent = gsm
    ? `${toBnDigits(parts)}টি SMS (ইংরেজি: ১৬০ অক্ষর/অংশ)`
    : `${toBnDigits(parts)}টি SMS (বাংলা ইউনিকোড: ৭০ অক্ষর/অংশ)`;
}

function addMessageHistory(channel, recipientsCount, body) {
  const item = {
    id: 'm-' + Date.now(),
    channel,
    count: recipientsCount,
    body,
    timestamp: new Date().toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' })
  };
  state.history.unshift(item);
  if (state.history.length > 20) state.history = state.history.slice(0, 20);
  saveJson(STORAGE_KEYS.HISTORY, state.history);
  renderHistory();
}

function renderHistory() {
  const container = document.getElementById('messageHistoryList');
  if (!state.history.length) {
    container.innerHTML = `<p class="helper-text" style="text-align:center;margin:8px 0;">এখনো কোনো মেসেজ পাঠানো হয়নি।</p>`;
    return;
  }
  container.innerHTML = state.history.map((h) => `
    <div class="history-item">
      <div class="history-meta">
        <span><strong>${escapeHtml(h.channel)}</strong> · ${toBnDigits(h.count)} জন প্রাপক</span>
        <span>${escapeHtml(h.timestamp)}</span>
      </div>
      <p class="history-text">${escapeHtml(h.body)}</p>
      <div class="mini-actions">
        <button type="button" class="mini-link" data-history-reuse="${escapeHtml(h.id)}">পুনরায় ব্যবহার করুন</button>
        <button type="button" class="mini-link danger-link" data-history-del="${escapeHtml(h.id)}">মুছুন</button>
      </div>
    </div>
  `).join('');
}

function sendGroupSms() {
  const body = document.getElementById('messageBodyInput').value.trim();
  const recipients = getSelectedTeachersForMessage();
  if (recipients.length === 0) {
    showToast('কমপক্ষে একজন প্রাপক নির্বাচন করুন।');
    return;
  }
  if (!body) {
    showToast('মেসেজের মূল বক্তব্য লিখুন।');
    return;
  }

  const phones = recipients.map((t) => phoneForSms(t.phone)).join(',');
  // iOS uses '&body=', Android uses '?body='
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const separator = isIOS ? '&' : '?';
  const smsUrl = `sms:${phones}${separator}body=${encodeURIComponent(body)}`;

  addMessageHistory('গ্রুপ SMS', recipients.length, body);
  showToast(`${toBnDigits(recipients.length)} জন শিক্ষকের জন্য SMS অ্যাপ খোলা হচ্ছে...`);
  window.location.href = smsUrl;
}

function openWhatsAppQueue() {
  const body = document.getElementById('messageBodyInput').value.trim();
  const recipients = getSelectedTeachersForMessage();
  if (recipients.length === 0) {
    showToast('কমপক্ষে একজন প্রাপক নির্বাচন করুন।');
    return;
  }
  if (!body) {
    showToast('WhatsApp-এ পাঠানোর আগে মেসেজ লিখুন।');
    return;
  }
  state.waSentIds = new Set();
  renderWhatsAppQueue(recipients, body);
  addMessageHistory('WhatsApp তালিকা', recipients.length, body);
  openModal('whatsappQueueModal');
}

function renderWhatsAppQueue(recipients, body) {
  const container = document.getElementById('whatsappQueueList');
  const encoded = encodeURIComponent(body);
  container.innerHTML = recipients.map((t) => {
    const waDigits = phoneForWhatsApp(t.phone);
    const isSent = state.waSentIds.has(t.id);
    return `
      <div class="wa-queue-item ${isSent ? 'sent' : ''}" data-wa-row="${escapeHtml(t.id)}">
        <div style="min-width:0">
          <div class="recipient-item-name">${escapeHtml(t.name)}</div>
          <div class="recipient-item-sub">${escapeHtml(t.department)} · ${escapeHtml(t.phone)}</div>
        </div>
        <a class="btn ${isSent ? 'btn-secondary' : 'btn-whatsapp'} btn-sm"
           href="https://wa.me/${escapeHtml(waDigits)}?text=${encoded}"
           target="_blank" rel="noopener noreferrer"
           data-wa-send-id="${escapeHtml(t.id)}">${isSent ? '✓ খোলা হয়েছে' : 'পাঠান'}</a>
      </div>
    `;
  }).join('');
}

/* ---------------- Notices View ---------------- */

function renderNotices() {
  const container = document.getElementById('noticeList');
  const filtered = state.notices
    .filter((n) => !state.noticeCat || n.category === state.noticeCat)
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.date || '').localeCompare(String(a.date || ''));
    });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📢</div>
        <h3>কোনো নোটিশ নেই</h3>
        <p>নতুন নোটিশ প্রকাশ করতে উপরের বাটনে ট্যাপ করুন।</p>
      </div>
    `;
    return;
  }

  const badgeClass = (cat) => {
    if (cat === 'জরুরি') return 'badge-blood';
    if (cat === 'সভা') return 'badge-info';
    if (cat === 'পরীক্ষা') return 'badge-warn';
    return 'badge-teal';
  };

  container.innerHTML = filtered.map((n) => `
    <article class="notice-card ${n.pinned ? 'pinned' : ''}">
      <div class="notice-header">
        <div class="tag-row">
          <span class="badge ${badgeClass(n.category)}">${escapeHtml(n.category || 'সাধারণ')}</span>
          ${n.pinned ? '<span class="badge badge-slate">📌 পিন করা</span>' : ''}
        </div>
        <span style="font-size:0.75rem;color:var(--text-subtle)">${escapeHtml(formatDateBn(n.date))}</span>
      </div>
      <h3 class="notice-title">${escapeHtml(n.title)}</h3>
      <p class="notice-body">${escapeHtml(n.body)}</p>
      <div class="notice-footer">
        <span>${escapeHtml(n.author || state.collegeName)}</span>
        <div class="notice-actions">
          <button type="button" class="mini-link" data-notice-action="sms" data-id="${escapeHtml(n.id)}">মেসেজ</button>
          <button type="button" class="mini-link" data-notice-action="copy" data-id="${escapeHtml(n.id)}">কপি</button>
          <button type="button" class="mini-link" data-notice-action="wa" data-id="${escapeHtml(n.id)}">শেয়ার</button>
          <button type="button" class="mini-link danger-link" data-notice-action="delete" data-id="${escapeHtml(n.id)}">মুছুন</button>
        </div>
      </div>
    </article>
  `).join('');
}

/* ---------------- Settings & Import/Export ---------------- */

function renderSettingsForm() {
  document.getElementById('settingCollegeName').value = state.collegeName;
  document.getElementById('settingCollegeSubtitle').value = state.collegeSubtitle;
}

function exportTeachersJson() {
  const payload = {
    collegeName: state.collegeName,
    collegeSubtitle: state.collegeSubtitle,
    updatedAt: new Date().toISOString().slice(0, 10),
    teachers: state.teachers
  };
  downloadFile('teachers.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  showToast('teachers.json ডাউনলোড হয়েছে! GitHub-এর data/ ফোল্ডারে আপলোড করুন।');
}

function exportNoticesJson() {
  const payload = { notices: state.notices };
  downloadFile('notices.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  showToast('notices.json ডাউনলোড হয়েছে!');
}

function exportTeachersCsv() {
  const headers = ['নাম', 'পদবি', 'বিভাগ', 'মোবাইল', 'বিকল্প মোবাইল', 'ইমেইল', 'রক্তের গ্রুপ', 'কক্ষ', 'যোগ্যতা', 'যোগদান', 'বিষয়', 'নোট'];
  const csvEscape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = state.teachers.map((t) => [
    t.name, t.designation, t.department, t.phone, t.altPhone,
    t.email, t.bloodGroup, t.room, t.qualification, t.joiningDate, t.subjects, t.note
  ].map(csvEscape).join(','));
  // Add UTF-8 BOM so Microsoft Excel renders Bengali characters cleanly
  const csvContent = '\uFEFF' + [headers.map(csvEscape).join(','), ...rows].join('\r\n');
  downloadFile('college-teachers.csv', csvContent, 'text/csv;charset=utf-8');
  showToast('Excel-উপযোগী CSV ফাইল ডাউনলোড হয়েছে!');
}

function importTeachersJson(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(String(e.target.result));
      const list = Array.isArray(data) ? data : (Array.isArray(data.teachers) ? data.teachers : null);
      if (!list) throw new Error('Invalid format');
      state.teachers = list.map((t, idx) => ({
        id: t.id || `t-${Date.now()}-${idx}`,
        name: t.name || 'নাম নেই',
        designation: t.designation || 'শিক্ষক',
        department: t.department || 'সাধারণ',
        phone: t.phone || '',
        altPhone: t.altPhone || '',
        email: t.email || '',
        room: t.room || '',
        bloodGroup: t.bloodGroup || '',
        qualification: t.qualification || '',
        joiningDate: t.joiningDate || '',
        subjects: t.subjects || '',
        note: t.note || '',
        roleOrder: typeof t.roleOrder === 'number' ? t.roleOrder : inferRoleOrder(t.designation)
      }));
      if (data.collegeName) state.collegeName = data.collegeName;
      if (data.collegeSubtitle) state.collegeSubtitle = data.collegeSubtitle;
      saveJson(STORAGE_KEYS.TEACHERS, state.teachers);
      localStorage.setItem(STORAGE_KEYS.TEACHERS_MODIFIED, 'true');
      state.dataSourceLabel = 'ইমপোর্টকৃত ডেটা (ফোনে সংরক্ষিত)';
      renderAll();
      showToast(`${toBnDigits(state.teachers.length)} জন শিক্ষকের তথ্য ইমপোর্ট হয়েছে!`);
    } catch {
      showToast('ভুল JSON ফাইল! সঠিক teachers.json নির্বাচন করুন।');
    }
  };
  reader.readAsText(file, 'utf-8');
}

/* ---------------- Modals & Navigation ---------------- */

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('hidden');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}

function switchView(viewName) {
  state.activeView = viewName;
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add('active');
  document.querySelectorAll('.nav-item').forEach((n) => {
    n.classList.toggle('active', n.dataset.view === viewName);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openAddTeacherForm(teacher = null) {
  document.getElementById('teacherFormTitle').textContent = teacher ? 'শিক্ষকের তথ্য সম্পাদনা' : 'নতুন শিক্ষক যোগ করুন';
  document.getElementById('tfId').value = teacher ? teacher.id : '';
  document.getElementById('tfName').value = teacher ? teacher.name : '';
  document.getElementById('tfDesignation').value = teacher ? teacher.designation : '';
  document.getElementById('tfDepartment').value = teacher ? teacher.department : '';
  document.getElementById('tfPhone').value = teacher ? teacher.phone : '';
  document.getElementById('tfAltPhone').value = teacher ? teacher.altPhone : '';
  document.getElementById('tfBloodGroup').value = teacher ? teacher.bloodGroup : '';
  document.getElementById('tfRoom').value = teacher ? teacher.room : '';
  document.getElementById('tfEmail').value = teacher ? teacher.email : '';
  document.getElementById('tfQualification').value = teacher ? teacher.qualification : '';
  document.getElementById('tfJoiningDate').value = teacher ? teacher.joiningDate : '';
  document.getElementById('tfSubjects').value = teacher ? teacher.subjects : '';
  document.getElementById('tfNote').value = teacher ? teacher.note : '';
  openModal('teacherFormModal');
}

/* ---------------- Events ---------------- */

function bindEvents() {
  // Bottom Nav
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Theme Toggle
  document.getElementById('themeToggleBtn').addEventListener('click', () => {
    const isDark = !document.body.classList.contains('dark');
    applyTheme(isDark);
    localStorage.setItem(STORAGE_KEYS.THEME, isDark ? 'dark' : 'light');
  });

  // Search & Filters
  const searchInput = document.getElementById('searchInput');
  const clearSearchBtn = document.getElementById('clearSearchBtn');
  searchInput.addEventListener('input', () => {
    state.searchQuery = searchInput.value;
    clearSearchBtn.classList.toggle('hidden', !state.searchQuery);
    renderTeacherList();
  });
  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    state.searchQuery = '';
    clearSearchBtn.classList.add('hidden');
    renderTeacherList();
  });
  document.getElementById('bloodFilter').addEventListener('change', (e) => {
    state.bloodFilter = e.target.value;
    renderTeacherList();
  });
  document.getElementById('sortSelect').addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderTeacherList();
  });
  document.getElementById('resetFiltersBtn').addEventListener('click', () => {
    state.searchQuery = '';
    state.bloodFilter = '';
    state.selectedDept = '';
    searchInput.value = '';
    clearSearchBtn.classList.add('hidden');
    document.getElementById('bloodFilter').value = '';
    renderDeptChips();
    renderTeacherList();
  });

  // Quick message filtered list
  document.getElementById('quickMsgFilteredBtn').addEventListener('click', () => {
    const list = getFilteredTeachers();
    state.msgMode = 'custom';
    state.selectedRecipients = new Set(list.map((t) => t.id));
    renderMessagingControls();
    switchView('messages');
    showToast(`${toBnDigits(list.length)} জন শিক্ষক প্রাপক তালিকায় যুক্ত হয়েছেন।`);
  });

  // Department Chips
  document.getElementById('deptChips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.selectedDept = btn.dataset.dept;
    renderDeptChips();
    renderTeacherList();
  });

  // Teacher List clicks (favorite & detail)
  document.getElementById('teacherList').addEventListener('click', (e) => {
    const favBtn = e.target.closest('[data-action="toggle-fav"]');
    if (favBtn) {
      e.stopPropagation();
      const id = favBtn.dataset.id;
      if (state.favorites.has(id)) state.favorites.delete(id);
      else state.favorites.add(id);
      saveJson(STORAGE_KEYS.FAVORITES, Array.from(state.favorites));
      renderDeptChips();
      renderTeacherList();
      return;
    }
    const cardTop = e.target.closest('[data-action="open-detail"]');
    if (cardTop) {
      openTeacherDetail(cardTop.dataset.id);
    }
  });

  // Detail modal actions
  document.getElementById('teacherDetailContent').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-detail-action]');
    if (!btn) return;
    const action = btn.dataset.detailAction;
    if (action === 'copy-phone') {
      copyText(btn.dataset.val, 'মোবাইল নম্বর কপি করা হয়েছে!');
      return;
    }
    const id = btn.dataset.id;
    const t = state.teachers.find((x) => x.id === id);
    if (!t) return;

    if (action === 'vcard') {
      downloadVCard(t);
    } else if (action === 'quick-msg') {
      closeModal('teacherDetailModal');
      state.msgMode = 'custom';
      state.selectedRecipients = new Set([t.id]);
      renderMessagingControls();
      switchView('messages');
      showToast(`${t.name}-কে মেসেজ পাঠানোর জন্য নির্বাচন করা হয়েছে।`);
    } else if (action === 'edit') {
      closeModal('teacherDetailModal');
      openAddTeacherForm(t);
    } else if (action === 'delete') {
      if (confirm(`"${t.name}"-কে তালিকা থেকে মুছে ফেলতে চান?`)) {
        state.teachers = state.teachers.filter((x) => x.id !== id);
        state.favorites.delete(id);
        state.selectedRecipients.delete(id);
        saveJson(STORAGE_KEYS.TEACHERS, state.teachers);
        saveJson(STORAGE_KEYS.FAVORITES, Array.from(state.favorites));
        localStorage.setItem(STORAGE_KEYS.TEACHERS_MODIFIED, 'true');
        closeModal('teacherDetailModal');
        renderAll();
        showToast('শিক্ষকের তথ্য মুছে ফেলা হয়েছে।');
      }
    }
  });

  // Add Teacher buttons
  document.getElementById('fabAddTeacher').addEventListener('click', () => openAddTeacherForm());
  document.getElementById('manageAddTeacherBtn').addEventListener('click', () => openAddTeacherForm());

  // Teacher Form Submit
  document.getElementById('teacherForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = document.getElementById('tfId').value;
    const designation = document.getElementById('tfDesignation').value.trim();
    const record = {
      id: id || ('t-' + Date.now()),
      name: document.getElementById('tfName').value.trim(),
      designation,
      department: document.getElementById('tfDepartment').value.trim(),
      phone: document.getElementById('tfPhone').value.trim(),
      altPhone: document.getElementById('tfAltPhone').value.trim(),
      bloodGroup: document.getElementById('tfBloodGroup').value,
      room: document.getElementById('tfRoom').value.trim(),
      email: document.getElementById('tfEmail').value.trim(),
      qualification: document.getElementById('tfQualification').value.trim(),
      joiningDate: document.getElementById('tfJoiningDate').value,
      subjects: document.getElementById('tfSubjects').value.trim(),
      note: document.getElementById('tfNote').value.trim(),
      roleOrder: inferRoleOrder(designation)
    };

    if (id) {
      const idx = state.teachers.findIndex((t) => t.id === id);
      if (idx >= 0) state.teachers[idx] = record;
    } else {
      state.teachers.push(record);
    }
    saveJson(STORAGE_KEYS.TEACHERS, state.teachers);
    localStorage.setItem(STORAGE_KEYS.TEACHERS_MODIFIED, 'true');
    state.dataSourceLabel = 'ফোনে সংরক্ষিত কাস্টম ডেটা (এক্সপোর্ট করে GitHub-এ দিন)';
    closeModal('teacherFormModal');
    renderAll();
    showToast(id ? 'তথ্য সফলভাবে আপডেট হয়েছে!' : 'নতুন শিক্ষক যুক্ত হয়েছে!');
  });

  // Messaging controls
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.msgMode = btn.dataset.msgMode;
      renderMessagingControls();
    });
  });
  document.getElementById('msgDeptSelect').addEventListener('change', (e) => {
    state.msgDept = e.target.value;
    state.selectedRecipients = new Set(
      state.teachers.filter((t) => t.department === state.msgDept).map((t) => t.id)
    );
    renderRecipientChecklist();
  });
  document.getElementById('recipientChecklist').addEventListener('change', (e) => {
    const cb = e.target.closest('input[data-recipient-id]');
    if (!cb) return;
    const id = cb.dataset.recipientId;
    if (cb.checked) state.selectedRecipients.add(id);
    else state.selectedRecipients.delete(id);
    const list = state.msgMode === 'dept'
      ? state.teachers.filter((t) => t.department === state.msgDept)
      : state.teachers;
    document.getElementById('recipientCount').textContent = toBnDigits(
      list.filter((t) => state.selectedRecipients.has(t.id)).length
    );
  });
  document.getElementById('selectAllRecipientsBtn').addEventListener('click', () => {
    const list = state.msgMode === 'dept'
      ? state.teachers.filter((t) => t.department === state.msgDept)
      : state.teachers;
    list.forEach((t) => state.selectedRecipients.add(t.id));
    renderRecipientChecklist();
  });
  document.getElementById('clearRecipientsBtn').addEventListener('click', () => {
    state.selectedRecipients.clear();
    renderRecipientChecklist();
  });
  document.getElementById('templateChips').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tpl-idx]');
    if (!btn) return;
    const tpl = MESSAGE_TEMPLATES[Number(btn.dataset.tplIdx)];
    if (!tpl) return;
    document.getElementById('messageBodyInput').value = tpl.text;
    updateSmsCounter();
    showToast(`"${tpl.label}" টেমপ্লেট বসানো হয়েছে!`);
  });
  document.getElementById('messageBodyInput').addEventListener('input', updateSmsCounter);
  document.getElementById('sendGroupSmsBtn').addEventListener('click', sendGroupSms);
  document.getElementById('copyMessageBtn').addEventListener('click', () => {
    const body = document.getElementById('messageBodyInput').value.trim();
    if (!body) {
      showToast('কপি করার জন্য আগে মেসেজ লিখুন।');
      return;
    }
    copyText(body, 'মেসেজ কপি করা হয়েছে! এখন যেকোনো গ্রুপে পেস্ট করুন।');
  });
  document.getElementById('openWhatsAppQueueBtn').addEventListener('click', openWhatsAppQueue);
  document.getElementById('saveNoticeFromMsgBtn').addEventListener('click', () => {
    const body = document.getElementById('messageBodyInput').value.trim();
    if (!body) {
      showToast('আগে মেসেজের বক্তব্য লিখুন।');
      return;
    }
    document.getElementById('nfTitle').value = 'নতুন বিজ্ঞপ্তি';
    document.getElementById('nfBody').value = body;
    document.getElementById('nfDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('nfAuthor').value = state.collegeName;
    openModal('noticeFormModal');
  });

  // WhatsApp queue sent marker
  document.getElementById('whatsappQueueList').addEventListener('click', (e) => {
    const link = e.target.closest('[data-wa-send-id]');
    if (!link) return;
    const id = link.dataset.waSendId;
    state.waSentIds.add(id);
    const row = link.closest('.wa-queue-item');
    if (row) row.classList.add('sent');
    link.classList.remove('btn-whatsapp');
    link.classList.add('btn-secondary');
    link.textContent = '✓ খোলা হয়েছে';
  });

  // Message History
  document.getElementById('messageHistoryList').addEventListener('click', (e) => {
    const reuse = e.target.closest('[data-history-reuse]');
    if (reuse) {
      const item = state.history.find((h) => h.id === reuse.dataset.historyReuse);
      if (item) {
        document.getElementById('messageBodyInput').value = item.body;
        updateSmsCounter();
        showToast('মেসেজ বক্সে বসানো হয়েছে!');
      }
      return;
    }
    const del = e.target.closest('[data-history-del]');
    if (del) {
      state.history = state.history.filter((h) => h.id !== del.dataset.historyDel);
      saveJson(STORAGE_KEYS.HISTORY, state.history);
      renderHistory();
    }
  });
  document.getElementById('clearHistoryBtn').addEventListener('click', () => {
    if (!state.history.length) return;
    if (confirm('সকল মেসেজ হিস্ট্রি মুছে ফেলতে চান?')) {
      state.history = [];
      saveJson(STORAGE_KEYS.HISTORY, []);
      renderHistory();
      showToast('মেসেজ হিস্ট্রি পরিষ্কার করা হয়েছে।');
    }
  });

  // Notices
  document.getElementById('noticeCategoryChips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.noticeCat = btn.dataset.noticeCat;
    document.querySelectorAll('#noticeCategoryChips .chip').forEach((c) => {
      c.classList.toggle('active', c === btn);
    });
    renderNotices();
  });
  document.getElementById('addNoticeBtn').addEventListener('click', () => {
    document.getElementById('nfDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('nfAuthor').value = state.collegeName;
    document.getElementById('nfTitle').value = '';
    document.getElementById('nfBody').value = '';
    document.getElementById('nfPinned').checked = false;
    openModal('noticeFormModal');
  });
  document.getElementById('noticeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const notice = {
      id: 'n-' + Date.now(),
      title: document.getElementById('nfTitle').value.trim(),
      category: document.getElementById('nfCategory').value,
      date: document.getElementById('nfDate').value || new Date().toISOString().slice(0, 10),
      author: document.getElementById('nfAuthor').value.trim() || state.collegeName,
      body: document.getElementById('nfBody').value.trim(),
      pinned: document.getElementById('nfPinned').checked
    };
    state.notices.unshift(notice);
    saveJson(STORAGE_KEYS.NOTICES, state.notices);
    localStorage.setItem(STORAGE_KEYS.NOTICES_MODIFIED, 'true');
    closeModal('noticeFormModal');
    renderHeader();
    renderNotices();
    switchView('notices');
    showToast('নতুন নোটিশ প্রকাশিত হয়েছে!');
  });
  document.getElementById('noticeList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-notice-action]');
    if (!btn) return;
    const notice = state.notices.find((n) => n.id === btn.dataset.id);
    if (!notice) return;
    const fullText = `${notice.title}\n\n${notice.body}\n— ${notice.author} (${formatDateBn(notice.date)})`;
    const action = btn.dataset.noticeAction;
    if (action === 'copy') {
      copyText(fullText, 'নোটিশ কপি করা হয়েছে!');
    } else if (action === 'wa') {
      window.open(`https://wa.me/?text=${encodeURIComponent(fullText)}`, '_blank', 'noopener,noreferrer');
    } else if (action === 'sms') {
      document.getElementById('messageBodyInput').value = fullText;
      updateSmsCounter();
      switchView('messages');
      showToast('নোটিশটি মেসেজ বক্সে বসানো হয়েছে — প্রাপক নির্বাচন করে পাঠান!');
    } else if (action === 'delete') {
      if (confirm('এই নোটিশটি মুছে ফেলতে চান?')) {
        state.notices = state.notices.filter((n) => n.id !== notice.id);
        saveJson(STORAGE_KEYS.NOTICES, state.notices);
        localStorage.setItem(STORAGE_KEYS.NOTICES_MODIFIED, 'true');
        renderHeader();
        renderNotices();
        showToast('নোটিশ মুছে ফেলা হয়েছে।');
      }
    }
  });

  // Settings / Manage
  document.getElementById('saveCollegeInfoBtn').addEventListener('click', () => {
    const name = document.getElementById('settingCollegeName').value.trim();
    const sub = document.getElementById('settingCollegeSubtitle').value.trim();
    if (!name) {
      showToast('কলেজের নাম লিখুন।');
      return;
    }
    state.collegeName = name;
    state.collegeSubtitle = sub;
    saveJson(STORAGE_KEYS.COLLEGE_INFO, { collegeName: name, collegeSubtitle: sub });
    renderHeader();
    showToast('কলেজের তথ্য সংরক্ষিত হয়েছে!');
  });
  document.getElementById('exportJsonBtn').addEventListener('click', exportTeachersJson);
  document.getElementById('exportNoticesBtn').addEventListener('click', exportNoticesJson);
  document.getElementById('exportCsvBtn').addEventListener('click', exportTeachersCsv);
  document.getElementById('importJsonBtn').addEventListener('click', () => {
    document.getElementById('importJsonInput').click();
  });
  document.getElementById('importJsonInput').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) importTeachersJson(file);
    e.target.value = '';
  });
  document.getElementById('resetDemoDataBtn').addEventListener('click', async () => {
    if (!confirm('ফোনে করা সকল পরিবর্তন মুছে মূল GitHub/নমুনা তথ্যে ফিরে যেতে চান?')) return;
    localStorage.removeItem(STORAGE_KEYS.TEACHERS_MODIFIED);
    localStorage.removeItem(STORAGE_KEYS.NOTICES_MODIFIED);
    localStorage.removeItem(STORAGE_KEYS.COLLEGE_INFO);
    await Promise.all([loadTeachers(), loadNotices()]);
    renderAll();
    showToast('মূল তথ্য পুনরায় লোড হয়েছে!');
  });

  // Generic modal close
  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      closeModal(closeBtn.dataset.closeModal);
      return;
    }
    if (e.target.classList.contains('modal-backdrop')) {
      e.target.classList.add('hidden');
    }
  });

  // Online/offline listeners
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);

  // Update SMS counter initially
  updateSmsCounter();
}

function updateOnlineStatus() {
  document.getElementById('offlineBanner').classList.toggle('hidden', navigator.onLine);
}

/* ---------------- PWA Service Worker & Install ---------------- */

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

function setupInstallPrompt() {
  const installBtn = document.getElementById('installBtn');
  const installBtnManage = document.getElementById('installBtnManage');

  const triggerInstall = async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    const { outcome } = await state.deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      showToast('অ্যাপটি ফোনে ইনস্টল হচ্ছে!');
    }
    state.deferredInstallPrompt = null;
    installBtn.classList.add('hidden');
    installBtnManage.classList.add('hidden');
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    installBtn.classList.remove('hidden');
    installBtnManage.classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    installBtn.classList.add('hidden');
    installBtnManage.classList.add('hidden');
    showToast('অ্যাপটি সফলভাবে ইনস্টল হয়েছে!');
  });

  installBtn.addEventListener('click', triggerInstall);
  installBtnManage.addEventListener('click', triggerInstall);
}

document.addEventListener('DOMContentLoaded', initApp);
