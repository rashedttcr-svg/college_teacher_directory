/* ==========================================================
   সরকারি টিচার্স ট্রেনিং কলেজ, রংপুর — শিক্ষক ডিরেক্টরি (app.js)
   5 fields: নাম, পদবী, বিষয়, মোবাইল নম্বর, রক্তের গ্রুপ
   Hybrid Mode: Firebase Live Sync & Chat + Local/GitHub Fallback
   ========================================================== */

'use strict';

const STORAGE_KEYS = {
  TEACHERS: 'ttcr_teachers_v3',
  TEACHERS_MODIFIED: 'ttcr_teachers_modified_v3',
  COLLEGE_INFO: 'ttcr_college_info_v3',
  NOTICES: 'ttcr_notices_v3',
  NOTICES_MODIFIED: 'ttcr_notices_modified_v3',
  FAVORITES: 'ttcr_favorites_v3',
  HISTORY: 'ttcr_msg_history_v3',
  THEME: 'ttcr_theme_v3',
  FB_OVERRIDE: 'ttcr_fb_config_override_v3',
  FB_ADMINS_OVERRIDE: 'ttcr_fb_admins_override_v3',
  LAST_CHAT_SEEN: 'ttcr_last_chat_seen_v3',
  LAST_NOTICE_SEEN: 'ttcr_last_notice_seen_v3'
};

const AVATAR_COLORS = [
  '#0f766e', '#0369a1', '#4338ca', '#6d28d9',
  '#be123c', '#c2410c', '#15803d', '#0e7490',
  '#1d4ed8', '#a21caf'
];

const MESSAGE_TEMPLATES = [
  {
    label: 'একাডেমিক সভা',
    text: 'আসসালামু আলাইকুম। আগামী [তারিখ] সকাল [সময়] ঘটিকায় কলেজ মিলনায়তনে একাডেমিক সভা অনুষ্ঠিত হবে। সকলকে উপস্থিত থাকার জন্য অনুরোধ করা হলো। — সরকারি টিচার্স ট্রেনিং কলেজ, রংপুর'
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
    text: 'আসসালামু আলাইকুম ও আন্তরিক শুভেচ্ছা। আপনাদের সকলের সুস্বাস্থ্য ও দীর্ঘায়ু কামনা করছি। — সরকারি টিচার্স ট্রেনিং কলেজ, রংপুর'
  }
];

const fb = {
  enabled: false,
  app: null,
  auth: null,
  db: null,
  user: null,
  userProfile: null,
  isAdmin: false,
  adminEmails: [],
  unsubs: [],
  teachersReady: false,
  noticesReady: false,
  messagesReady: false
};

const state = {
  collegeName: 'সরকারি টিচার্স ট্রেনিং কলেজ, রংপুর',
  collegeSubtitle: 'শিক্ষক ডিরেক্টরি ও যোগাযোগ অ্যাপ',
  teachers: [],
  notices: [],
  chatMessages: [],
  favorites: new Set(),
  history: [],
  activeView: 'directory',
  msgSubtab: 'chat', // 'chat' | 'sms'
  authTab: 'login',  // 'login' | 'register'
  selectedSubject: '',
  searchQuery: '',
  bloodFilter: '',
  sortBy: 'role',
  msgMode: 'subject',
  msgSubject: '',
  selectedRecipients: new Set(),
  noticeCat: '',
  waSentIds: new Set(),
  unreadChat: 0,
  unreadNotices: 0,
  deferredInstallPrompt: null,
  dataSourceLabel: 'teachers.json'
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
  return String(raw ?? '').replace(/[^\d+]/g, '');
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
  if (text.includes('অধ্যাপক')) return 3;
  if (text.includes('প্রভাষক')) return 6;
  return 9;
}

function normalizeTeacherRecord(t, fallbackId) {
  return {
    id: t.id || fallbackId,
    name: String(t.name || 'নাম নেই').trim(),
    designation: String(t.designation || 'শিক্ষক').trim(),
    subject: String(t.subject || t.department || 'সাধারণ').trim(),
    phone: String(t.phone || '').trim(),
    bloodGroup: String(t.bloodGroup || '').trim()
  };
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
  showToast._timer = setTimeout(() => toast.classList.add('hidden'), 2800);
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

function formatTimeBn(ts) {
  if (!ts) return '';
  const date = typeof ts === 'object' && typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('bn-BD', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
}

function toMillis(ts) {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  const d = new Date(ts).getTime();
  return Number.isNaN(d) ? 0 : d;
}

function isGsm7(text) {
  return /^[\x00-\x7F\n\r]*$/.test(text);
}

function canEditDirectory() {
  return !fb.enabled || fb.isAdmin;
}

function triggerBrowserNotification(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body: String(body || '').slice(0, 120), icon: './icon-192.png' });
  } catch {
    // Ignore on WebViews that block direct Notification constructor
  }
}

const ICONS = {
  call: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
  sms: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  wa: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9c.2-.6.6-.6.9-.6h.3c.2 0 .5.1.6.4l.6 1.4c.1.2.1.4-.1.6l-.4.5c.4.8 1.2 1.6 2 2l.5-.4c.2-.2.4-.2.6-.1l1.4.6c.3.1.4.4.4.6v.3c0 .3 0 .7-.6.9-.6.3-1.4.3-2.5-.2-1.8-.8-3.4-2.4-4.2-4.2-.5-1.1-.5-1.9-.2-2.5z"/></svg>`,
  phone: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`
};

/* ---------------- Firebase Initialization ---------------- */

function getEffectiveFirebaseConfig() {
  const override = loadJson(STORAGE_KEYS.FB_OVERRIDE, null);
  const fileCfg = window.TTC_FIREBASE_CONFIG || {};
  const cfg = (override && override.apiKey && override.projectId) ? override : fileCfg;
  const overrideAdmins = loadJson(STORAGE_KEYS.FB_ADMINS_OVERRIDE, null);
  const fileAdmins = Array.isArray(window.TTC_ADMIN_EMAILS) ? window.TTC_ADMIN_EMAILS : [];
  const admins = (Array.isArray(overrideAdmins) && overrideAdmins.length) ? overrideAdmins : fileAdmins;
  return {
    cfg,
    admins: admins.map((e) => String(e).trim().toLowerCase()).filter(Boolean),
    isOverride: Boolean(override && override.apiKey && override.projectId)
  };
}

function initFirebaseIfConfigured() {
  const { cfg, admins } = getEffectiveFirebaseConfig();
  fb.adminEmails = admins;

  if (!cfg || !cfg.apiKey || !cfg.projectId || typeof window.firebase === 'undefined') {
    fb.enabled = false;
    return false;
  }

  try {
    fb.app = window.firebase.apps && window.firebase.apps.length
      ? window.firebase.app()
      : window.firebase.initializeApp(cfg);
    fb.auth = window.firebase.auth();
    fb.db = window.firebase.firestore();
    fb.db.enablePersistence({ synchronizeTabs: true }).catch(() => {});
    fb.enabled = true;
    state.dataSourceLabel = `Firebase লাইভ (${cfg.projectId})`;
    return true;
  } catch (err) {
    console.warn('Firebase init failed:', err);
    fb.enabled = false;
    return false;
  }
}

function clearFirestoreListeners() {
  fb.unsubs.forEach((fn) => {
    try { fn(); } catch {}
  });
  fb.unsubs = [];
  fb.teachersReady = false;
  fb.noticesReady = false;
  fb.messagesReady = false;
}

async function resolveAdminStatus(user) {
  if (!user) return false;
  const email = String(user.email || '').trim().toLowerCase();
  if (email && fb.adminEmails.includes(email)) return true;
  try {
    const [adminDoc, userDoc] = await Promise.all([
      email ? fb.db.collection('admins').doc(email).get() : Promise.resolve(null),
      fb.db.collection('users').doc(user.uid).get()
    ]);
    if (adminDoc && adminDoc.exists) return true;
    if (userDoc && userDoc.exists) {
      fb.userProfile = userDoc.data();
      return fb.userProfile.role === 'admin';
    }
  } catch {
    // Fallback to client list only
  }
  return false;
}

function startFirestoreListeners() {
  clearFirestoreListeners();
  if (!fb.enabled) return;

  const canRead = Boolean(fb.user) || window.TTC_ALLOW_PUBLIC_READ === true;
  if (!canRead) return;

  // 1. College metadata
  fb.unsubs.push(
    fb.db.collection('meta').doc('college').onSnapshot((doc) => {
      if (doc.exists) {
        const d = doc.data();
        if (d.collegeName) state.collegeName = d.collegeName;
        if (d.collegeSubtitle !== undefined) state.collegeSubtitle = d.collegeSubtitle;
        renderHeader();
        renderSettingsForm();
      }
    }, () => {})
  );

  // 2. Teachers live sync
  fb.unsubs.push(
    fb.db.collection('teachers').onSnapshot((snap) => {
      state.teachers = snap.docs.map((d) => normalizeTeacherRecord({ id: d.id, ...d.data() }, d.id));
      saveJson(STORAGE_KEYS.TEACHERS, state.teachers);
      fb.teachersReady = true;
      renderHeader();
      renderSubjectChips();
      renderTeacherList();
      renderMessagingControls();
    }, (err) => {
      if (err.code === 'permission-denied') {
        showToast('ডিরেক্টরি দেখতে লগইন করুন।');
      }
    })
  );

  // 3. Notices live sync + unread alert
  fb.unsubs.push(
    fb.db.collection('notices').orderBy('createdAt', 'desc').onSnapshot((snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const lastSeen = Number(localStorage.getItem(STORAGE_KEYS.LAST_NOTICE_SEEN) || 0);
      if (fb.noticesReady && state.activeView !== 'notices') {
        snap.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const n = change.doc.data();
            state.unreadNotices += 1;
            showToast(`নতুন নোটিশ: ${n.title || ''}`);
            triggerBrowserNotification('নতুন নোটিশ — টিটিসি রংপুর', n.title || n.body);
          }
        });
      } else if (!fb.noticesReady && lastSeen > 0) {
        state.unreadNotices = list.filter((n) => toMillis(n.createdAt) > lastSeen).length;
      }
      state.notices = list;
      saveJson(STORAGE_KEYS.NOTICES, list);
      fb.noticesReady = true;
      renderHeader();
      renderNotices();
      renderBadges();
    }, () => {})
  );

  // 4. Group chat live sync (only signed-in users)
  if (fb.user) {
    fb.unsubs.push(
      fb.db.collection('messages').orderBy('createdAt', 'asc').limitToLast(150).onSnapshot((snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const lastSeen = Number(localStorage.getItem(STORAGE_KEYS.LAST_CHAT_SEEN) || 0);
        const viewingChat = state.activeView === 'messages' && state.msgSubtab === 'chat';

        if (fb.messagesReady && !viewingChat) {
          snap.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const m = change.doc.data();
              if (m.senderUid !== fb.user.uid) {
                state.unreadChat += 1;
                showToast(`${m.senderName || 'শিক্ষক'}: ${String(m.text || '').slice(0, 42)}`);
                triggerBrowserNotification(
                  `${m.senderName || 'শিক্ষক'} (টিটিসি রংপুর)`,
                  m.text || ''
                );
              }
            }
          });
        } else if (!fb.messagesReady && lastSeen > 0 && !viewingChat) {
          state.unreadChat = list.filter(
            (m) => m.senderUid !== fb.user.uid && toMillis(m.createdAt) > lastSeen
          ).length;
        }

        state.chatMessages = list;
        fb.messagesReady = true;
        renderChatMessages(viewingChat);
        renderBadges();
      }, () => {})
    );
  }
}

/* ---------------- Initialization ---------------- */

async function initApp() {
  initTheme();
  loadLocalMeta();
  initFirebaseIfConfigured();

  if (fb.enabled) {
    fb.auth.onAuthStateChanged(async (user) => {
      fb.user = user || null;
      fb.userProfile = null;
      if (user) {
        fb.isAdmin = await resolveAdminStatus(user);
      } else {
        fb.isAdmin = false;
      }
      renderAuthUI();
      startFirestoreListeners();
      renderAll();
    });
  } else {
    await Promise.all([loadLocalTeachers(), loadLocalNotices()]);
  }

  bindEvents();
  renderAll();
  registerServiceWorker();
  setupInstallPrompt();
  updateOnlineStatus();
}

function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.THEME);
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(saved ? saved === 'dark' : prefersDark);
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

async function loadLocalTeachers() {
  const modified = localStorage.getItem(STORAGE_KEYS.TEACHERS_MODIFIED) === 'true';
  const cached = loadJson(STORAGE_KEYS.TEACHERS, null);
  const savedInfo = loadJson(STORAGE_KEYS.COLLEGE_INFO, null);

  if (modified && Array.isArray(cached)) {
    state.teachers = cached.map((t, i) => normalizeTeacherRecord(t, `t-${i + 1}`));
    state.dataSourceLabel = 'ফোনে সংরক্ষিত লোকাল ডেটা';
    return;
  }

  try {
    const res = await fetch('./teachers.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const list = Array.isArray(data) ? data : (Array.isArray(data.teachers) ? data.teachers : []);
    state.teachers = list.map((t, idx) => normalizeTeacherRecord(t, `t-${idx + 1}`));
    if (!savedInfo && !Array.isArray(data)) {
      if (data.collegeName) state.collegeName = data.collegeName;
      if (data.collegeSubtitle) state.collegeSubtitle = data.collegeSubtitle;
    }
    saveJson(STORAGE_KEYS.TEACHERS, state.teachers);
    state.dataSourceLabel = 'GitHub/লোকাল (teachers.json)';
  } catch {
    state.teachers = Array.isArray(cached) ? cached.map((t, i) => normalizeTeacherRecord(t, `t-${i + 1}`)) : [];
    state.dataSourceLabel = 'অফলাইন ক্যাশ';
  }
}

async function loadLocalNotices() {
  const modified = localStorage.getItem(STORAGE_KEYS.NOTICES_MODIFIED) === 'true';
  const cached = loadJson(STORAGE_KEYS.NOTICES, null);
  if (modified && Array.isArray(cached)) {
    state.notices = cached;
    return;
  }
  try {
    const res = await fetch('./notices.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    state.notices = Array.isArray(data) ? data : (Array.isArray(data.notices) ? data.notices : []);
    saveJson(STORAGE_KEYS.NOTICES, state.notices);
  } catch {
    state.notices = Array.isArray(cached) ? cached : [];
  }
}

/* ---------------- Rendering ---------------- */

function getSubjects() {
  const set = new Set();
  state.teachers.forEach((t) => {
    if (t.subject) set.add(t.subject.trim());
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'bn'));
}

function renderAll() {
  renderHeader();
  renderAuthUI();
  renderBadges();
  renderSubjectChips();
  renderTeacherList();
  renderChatVisibilityAndState();
  renderChatMessages(false);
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
  document.getElementById('statTotalSubjects').textContent = toBnDigits(getSubjects().length);
  document.getElementById('statTotalNotices').textContent = toBnDigits(state.notices.length);
  document.getElementById('dataSourceText').textContent = `ডেটা উৎস: ${state.dataSourceLabel}`;

  const liveBadge = document.getElementById('liveModeBadge');
  if (fb.enabled) {
    liveBadge.textContent = '● Firebase লাইভ';
    liveBadge.className = 'sync-pill sync-live';
  } else {
    liveBadge.textContent = '● লোকাল মোড';
    liveBadge.className = 'sync-pill sync-local';
  }
}

function renderAuthUI() {
  const needLoginGate = fb.enabled && !fb.user && window.TTC_ALLOW_PUBLIC_READ !== true;
  document.getElementById('authGateCard').classList.toggle('hidden', !needLoginGate);

  const userLabel = document.getElementById('headerUserLabel');
  const roleBadge = document.getElementById('roleBadge');
  const signedOutBox = document.getElementById('accountSignedOutBox');
  const signedInBox = document.getElementById('accountSignedInBox');
  const fabAdd = document.getElementById('fabAddTeacher');
  const addNoticeBtn = document.getElementById('addNoticeBtn');
  const adminSeedRow = document.getElementById('adminSeedRow');
  const fbBadge = document.getElementById('fbStatusBadge');
  const fbDesc = document.getElementById('fbStatusDesc');

  if (fb.enabled) {
    fbBadge.textContent = 'সংযুক্ত ✓';
    fbBadge.className = 'badge badge-teal';
    fbDesc.textContent = `লাইভ Firestore ও Authentication চালু আছে।`;
  } else {
    fbBadge.textContent = 'সংযুক্ত নয়';
    fbBadge.className = 'badge badge-warn';
    fbDesc.innerHTML = 'বিনামূল্যের Firebase যুক্ত করলে লাইভ ডিরেক্টরি, রিয়েল-টাইম গ্রুপ চ্যাট ও পুশ নোটিশ চালু হবে। বিস্তারিত: <code>FIREBASE_SETUP.md</code>';
  }

  if (fb.enabled && fb.user) {
    const displayName = fb.user.displayName || (fb.userProfile && fb.userProfile.name) || fb.user.email || 'শিক্ষক';
    userLabel.textContent = fb.isAdmin ? `অ্যাডমিন · ${displayName.split(' ')[0]}` : displayName.split(' ')[0];
    roleBadge.textContent = fb.isAdmin ? 'অ্যাডমিন' : 'শিক্ষক';
    roleBadge.className = fb.isAdmin ? 'badge badge-teal' : 'badge badge-info';
    signedOutBox.classList.add('hidden');
    signedInBox.classList.remove('hidden');
    document.getElementById('accountAvatar').textContent = getInitials(displayName);
    document.getElementById('accountAvatar').style.background = getAvatarColor(fb.user.uid);
    document.getElementById('accountNameText').textContent = displayName;
    document.getElementById('accountEmailText').textContent = fb.user.email || '';
  } else {
    userLabel.textContent = fb.enabled ? 'লগইন করুন' : 'লোকাল অ্যাডমিন';
    roleBadge.textContent = fb.enabled ? 'লগইন নেই' : 'লোকাল মোড';
    roleBadge.className = 'badge badge-slate';
    signedOutBox.classList.remove('hidden');
    signedInBox.classList.add('hidden');
  }

  const editable = canEditDirectory();
  fabAdd.classList.toggle('hidden', !editable);
  addNoticeBtn.classList.toggle('hidden', !editable);
  adminSeedRow.classList.toggle('hidden', !(fb.enabled && fb.isAdmin));

  renderChatVisibilityAndState();
  updateNotifyButtonVisibility();
}

function updateNotifyButtonVisibility() {
  const supported = 'Notification' in window;
  const granted = supported && Notification.permission === 'granted';
  const btnChat = document.getElementById('enableNotifyBtnChat');
  const btnManage = document.getElementById('enableNotificationsBtn');
  if (btnChat) btnChat.classList.toggle('hidden', !supported || granted || !fb.enabled);
  if (btnManage) {
    btnManage.textContent = granted ? '🔔 অ্যালার্ট চালু আছে' : '🔔 অ্যালার্ট চালু';
    btnManage.disabled = !supported || granted;
  }
}

function renderBadges() {
  const chatBadge = document.getElementById('navChatBadge');
  const noticeBadge = document.getElementById('navNoticeBadge');
  if (state.unreadChat > 0) {
    chatBadge.textContent = state.unreadChat > 99 ? '99+' : toBnDigits(state.unreadChat);
    chatBadge.classList.remove('hidden');
  } else {
    chatBadge.classList.add('hidden');
  }
  if (state.unreadNotices > 0) {
    noticeBadge.textContent = state.unreadNotices > 99 ? '99+' : toBnDigits(state.unreadNotices);
    noticeBadge.classList.remove('hidden');
  } else {
    noticeBadge.classList.add('hidden');
  }
}

function renderSubjectChips() {
  const container = document.getElementById('subjectChips');
  const subjects = getSubjects();
  const favCount = state.teachers.filter((t) => state.favorites.has(t.id)).length;

  let html = `<button class="chip ${state.selectedSubject === '' ? 'active' : ''}" data-subject="">সব (${toBnDigits(state.teachers.length)})</button>`;
  html += `<button class="chip ${state.selectedSubject === '__FAV__' ? 'active' : ''}" data-subject="__FAV__">★ প্রিয় (${toBnDigits(favCount)})</button>`;
  subjects.forEach((subject) => {
    html += `<button class="chip ${state.selectedSubject === subject ? 'active' : ''}" data-subject="${escapeHtml(subject)}">${escapeHtml(subject)}</button>`;
  });
  container.innerHTML = html;
}

function getFilteredTeachers() {
  const q = state.searchQuery.trim().toLowerCase();
  const filtered = state.teachers.filter((t) => {
    if (state.selectedSubject === '__FAV__' && !state.favorites.has(t.id)) return false;
    if (state.selectedSubject && state.selectedSubject !== '__FAV__' && t.subject !== state.selectedSubject) return false;
    if (state.bloodFilter && t.bloodGroup !== state.bloodFilter) return false;
    if (q) {
      const hay = [t.name, t.designation, t.subject, t.phone, t.bloodGroup].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (state.sortBy === 'name') return a.name.localeCompare(b.name, 'bn');
    if (state.sortBy === 'subject') {
      const s = a.subject.localeCompare(b.subject, 'bn');
      if (s !== 0) return s;
      return inferRoleOrder(a.designation) - inferRoleOrder(b.designation);
    }
    const r = inferRoleOrder(a.designation) - inferRoleOrder(b.designation);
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
    const color = getAvatarColor(t.id + t.subject);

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
              <span class="badge badge-teal">${escapeHtml(t.subject)}</span>
              ${t.bloodGroup ? `<span class="badge badge-blood">${escapeHtml(t.bloodGroup)}</span>` : ''}
            </div>
          </div>
        </div>
        <div class="teacher-phone-line">
          <span class="teacher-phone-text">${ICONS.phone} ${escapeHtml(t.phone || 'নম্বর নেই')}</span>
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
  const color = getAvatarColor(t.id + t.subject);
  const telHref = normalizePhone(t.phone);
  const smsHref = phoneForSms(t.phone);
  const waDigits = phoneForWhatsApp(t.phone);
  const editable = canEditDirectory();

  document.getElementById('teacherDetailContent').innerHTML = `
    <div class="detail-hero">
      <div class="avatar detail-avatar" style="background:${color}">${escapeHtml(getInitials(t.name))}</div>
      <div style="flex:1;min-width:0">
        <h3 id="detailTeacherName">${escapeHtml(t.name)}</h3>
        <p>${escapeHtml(t.designation)}</p>
        <div class="tag-row">
          <span class="badge badge-teal">${escapeHtml(t.subject)}</span>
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
      <div class="detail-row"><span class="detail-label">নাম</span><span class="detail-value">${escapeHtml(t.name)}</span></div>
      <div class="detail-row"><span class="detail-label">পদবী</span><span class="detail-value">${escapeHtml(t.designation)}</span></div>
      <div class="detail-row"><span class="detail-label">বিষয়</span><span class="detail-value">${escapeHtml(t.subject)}</span></div>
      <div class="detail-row"><span class="detail-label">মোবাইল নম্বর</span><span class="detail-value ltr-val">${escapeHtml(t.phone || 'নম্বর নেই')}</span></div>
      <div class="detail-row"><span class="detail-label">রক্তের গ্রুপ</span><span class="detail-value ltr-val">${escapeHtml(t.bloodGroup || 'দেওয়া নেই')}</span></div>
    </div>

    <div class="btn-grid">
      <button type="button" class="btn btn-secondary btn-sm" data-detail-action="copy-phone" data-val="${escapeHtml(t.phone)}">নম্বর কপি</button>
      <button type="button" class="btn btn-secondary btn-sm" data-detail-action="vcard" data-id="${escapeHtml(t.id)}">ফোনে সেভ (vCard)</button>
    </div>
    <div class="btn-row-single">
      <button type="button" class="btn btn-outline btn-sm" data-detail-action="quick-msg" data-id="${escapeHtml(t.id)}">SMS টেমপ্লেট পাঠান</button>
    </div>
    ${editable ? `
      <div class="btn-grid mt-12">
        <button type="button" class="btn btn-secondary btn-sm" data-detail-action="edit" data-id="${escapeHtml(t.id)}">সম্পাদনা করুন</button>
        <button type="button" class="btn btn-danger-outline btn-sm" data-detail-action="delete" data-id="${escapeHtml(t.id)}">তালিকা থেকে মুছুন</button>
      </div>
    ` : ''}
  `;
  openModal('teacherDetailModal');
}

function downloadVCard(teacher) {
  const cleanPhone = normalizePhone(teacher.phone);
  const vcf = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${teacher.name}`,
    `N:${teacher.name};;;;`,
    `ORG:${state.collegeName};${teacher.subject}`,
    `TITLE:${teacher.designation}`,
    cleanPhone ? `TEL;TYPE=CELL:${cleanPhone}` : '',
    teacher.bloodGroup ? `NOTE:রক্তের গ্রুপ: ${teacher.bloodGroup} | বিষয়: ${teacher.subject}` : `NOTE:বিষয়: ${teacher.subject}`,
    'END:VCARD'
  ].filter(Boolean).join('\r\n');
  downloadFile(`${teacher.id}-contact.vcf`, vcf, 'text/vcard;charset=utf-8');
  showToast('কন্টাক্ট ফাইল (.vcf) ডাউনলোড হয়েছে!');
}

/* ---------------- Live Group Chat ---------------- */

function renderChatVisibilityAndState() {
  const setupNotice = document.getElementById('chatSetupNotice');
  const loginPrompt = document.getElementById('chatLoginPrompt');
  const container = document.getElementById('liveChatContainer');

  if (!fb.enabled) {
    setupNotice.classList.remove('hidden');
    loginPrompt.classList.add('hidden');
    container.classList.add('hidden');
    return;
  }
  if (!fb.user) {
    setupNotice.classList.add('hidden');
    loginPrompt.classList.remove('hidden');
    container.classList.add('hidden');
    return;
  }
  setupNotice.classList.add('hidden');
  loginPrompt.classList.add('hidden');
  container.classList.remove('hidden');
  document.getElementById('chatStatusSub').textContent = `সংযুক্ত: ${fb.user.displayName || fb.user.email || 'শিক্ষক'}`;
}

function renderChatMessages(autoScroll) {
  const box = document.getElementById('chatMessagesList');
  if (!box) return;
  if (!state.chatMessages.length) {
    box.innerHTML = `<div class="chat-empty">এখনো কোনো বার্তা নেই। প্রথম বার্তাটি লিখে কথোপকথন শুরু করুন! 💬</div>`;
    return;
  }
  const myUid = fb.user ? fb.user.uid : '';
  box.innerHTML = state.chatMessages.map((m) => {
    const isMine = myUid && m.senderUid === myUid;
    const canDelete = isMine || fb.isAdmin;
    return `
      <div class="chat-bubble-row ${isMine ? 'mine' : ''}">
        ${!isMine ? `<span class="chat-sender">${escapeHtml(m.senderName || 'শিক্ষক')}</span>` : ''}
        <div class="chat-bubble">${escapeHtml(m.text || '')}</div>
        <div class="chat-meta">
          <span>${escapeHtml(formatTimeBn(m.createdAt))}</span>
          ${canDelete ? `<button type="button" class="chat-del-btn" data-chat-del="${escapeHtml(m.id)}">মুছুন</button>` : ''}
        </div>
      </div>
    `;
  }).join('');

  if (autoScroll) {
    box.scrollTop = box.scrollHeight;
  }
}

async function sendChatMessage(text) {
  if (!fb.enabled || !fb.user) {
    showToast('লাইভ চ্যাট পাঠাতে লগইন করুন।');
    return;
  }
  const clean = String(text || '').trim();
  if (!clean) return;
  const sendBtn = document.getElementById('chatSendBtn');
  sendBtn.disabled = true;
  try {
    await fb.db.collection('messages').add({
      text: clean.slice(0, 2000),
      senderUid: fb.user.uid,
      senderName: fb.user.displayName || (fb.userProfile && fb.userProfile.name) || fb.user.email || 'শিক্ষক',
      createdAt: window.firebase.firestore.FieldValue.serverTimestamp()
    });
    document.getElementById('chatInput').value = '';
    localStorage.setItem(STORAGE_KEYS.LAST_CHAT_SEEN, String(Date.now()));
  } catch (err) {
    showToast('মেসেজ পাঠানো যায়নি: ' + (err.message || 'আবার চেষ্টা করুন।'));
  } finally {
    sendBtn.disabled = false;
  }
}

/* ---------------- SMS / WhatsApp Messaging ---------------- */

function renderMessagingControls() {
  const subjects = getSubjects();
  const select = document.getElementById('msgSubjectSelect');
  const prevSubject = state.msgSubject;
  select.innerHTML = subjects.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  state.msgSubject = (prevSubject && subjects.includes(prevSubject)) ? prevSubject : (subjects[0] || '');
  select.value = state.msgSubject;

  document.getElementById('msgSubjectSelector').classList.toggle('hidden', state.msgMode !== 'subject');
  document.querySelectorAll('[data-msg-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.msgMode === state.msgMode);
  });

  if (state.msgMode === 'all') {
    state.selectedRecipients = new Set(state.teachers.map((t) => t.id));
  } else if (state.msgMode === 'subject') {
    state.selectedRecipients = new Set(
      state.teachers.filter((t) => t.subject === state.msgSubject).map((t) => t.id)
    );
  }
  renderRecipientChecklist();
}

function renderRecipientChecklist() {
  const container = document.getElementById('recipientChecklist');
  const list = state.msgMode === 'subject'
    ? state.teachers.filter((t) => t.subject === state.msgSubject)
    : state.teachers;
  const checkedCount = list.filter((t) => state.selectedRecipients.has(t.id)).length;
  document.getElementById('recipientCount').textContent = toBnDigits(checkedCount);

  if (list.length === 0) {
    container.innerHTML = `<p class="helper-text" style="padding:10px;text-align:center;">কোনো শিক্ষক নেই।</p>`;
    return;
  }

  container.innerHTML = list.map((t) => `
    <label class="recipient-item">
      <input type="checkbox" data-recipient-id="${escapeHtml(t.id)}" ${state.selectedRecipients.has(t.id) ? 'checked' : ''} />
      <div class="recipient-item-meta">
        <div class="recipient-item-name">${escapeHtml(t.name)}</div>
        <div class="recipient-item-sub">${escapeHtml(t.subject)} · ${escapeHtml(t.phone || 'নম্বর নেই')}</div>
      </div>
    </label>
  `).join('');
}

function getSelectedTeachersForMessage() {
  return state.teachers.filter((t) => state.selectedRecipients.has(t.id) && phoneForSms(t.phone));
}

function renderTemplates() {
  document.getElementById('templateChips').innerHTML = MESSAGE_TEMPLATES.map((tpl, i) =>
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
  state.history.unshift({
    id: 'm-' + Date.now(),
    channel,
    count: recipientsCount,
    body,
    timestamp: new Date().toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' })
  });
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
  if (!recipients.length) return showToast('কমপক্ষে একজন প্রাপক নির্বাচন করুন।');
  if (!body) return showToast('মেসেজের মূল বক্তব্য লিখুন।');
  const phones = recipients.map((t) => phoneForSms(t.phone)).join(',');
  const sep = /iPad|iPhone|iPod/.test(navigator.userAgent) ? '&' : '?';
  addMessageHistory('গ্রুপ SMS', recipients.length, body);
  showToast(`${toBnDigits(recipients.length)} জন শিক্ষকের জন্য SMS অ্যাপ খোলা হচ্ছে...`);
  window.location.href = `sms:${phones}${sep}body=${encodeURIComponent(body)}`;
}

function openWhatsAppQueue() {
  const body = document.getElementById('messageBodyInput').value.trim();
  const recipients = getSelectedTeachersForMessage();
  if (!recipients.length) return showToast('কমপক্ষে একজন প্রাপক নির্বাচন করুন।');
  if (!body) return showToast('WhatsApp-এ পাঠানোর আগে মেসেজ লিখুন।');
  state.waSentIds = new Set();
  const encoded = encodeURIComponent(body);
  document.getElementById('whatsappQueueList').innerHTML = recipients.map((t) => `
    <div class="wa-queue-item" data-wa-row="${escapeHtml(t.id)}">
      <div style="min-width:0">
        <div class="recipient-item-name">${escapeHtml(t.name)}</div>
        <div class="recipient-item-sub">${escapeHtml(t.subject)} · ${escapeHtml(t.phone)}</div>
      </div>
      <a class="btn btn-whatsapp btn-sm"
         href="https://wa.me/${escapeHtml(phoneForWhatsApp(t.phone))}?text=${encoded}"
         target="_blank" rel="noopener noreferrer"
         data-wa-send-id="${escapeHtml(t.id)}">পাঠান</a>
    </div>
  `).join('');
  addMessageHistory('WhatsApp তালিকা', recipients.length, body);
  openModal('whatsappQueueModal');
}

/* ---------------- Notices View ---------------- */

function renderNotices() {
  const container = document.getElementById('noticeList');
  const editable = canEditDirectory();
  const filtered = state.notices
    .filter((n) => !state.noticeCat || n.category === state.noticeCat)
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.date || '').localeCompare(String(a.date || ''));
    });

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">📢</div><h3>কোনো নোটিশ নেই</h3><p>নতুন নোটিশ প্রকাশ হলে এখানে দেখা যাবে।</p></div>`;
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
          <button type="button" class="mini-link" data-notice-action="sms" data-id="${escapeHtml(n.id)}">SMS</button>
          <button type="button" class="mini-link" data-notice-action="copy" data-id="${escapeHtml(n.id)}">কপি</button>
          <button type="button" class="mini-link" data-notice-action="wa" data-id="${escapeHtml(n.id)}">শেয়ার</button>
          ${editable ? `<button type="button" class="mini-link danger-link" data-notice-action="delete" data-id="${escapeHtml(n.id)}">মুছুন</button>` : ''}
        </div>
      </div>
    </article>
  `).join('');
}

/* ---------------- Settings, Export & Cloud Seed ---------------- */

function renderSettingsForm() {
  document.getElementById('settingCollegeName').value = state.collegeName;
  document.getElementById('settingCollegeSubtitle').value = state.collegeSubtitle;
}

function exportTeachersJson() {
  const payload = {
    collegeName: state.collegeName,
    collegeSubtitle: state.collegeSubtitle,
    updatedAt: new Date().toISOString().slice(0, 10),
    teachers: state.teachers.map((t) => ({
      id: t.id, name: t.name, designation: t.designation,
      subject: t.subject, phone: t.phone, bloodGroup: t.bloodGroup
    }))
  };
  downloadFile('teachers.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  showToast('teachers.json ডাউনলোড হয়েছে!');
}

function exportNoticesJson() {
  downloadFile('notices.json', JSON.stringify({ notices: state.notices }, null, 2), 'application/json;charset=utf-8');
  showToast('notices.json ডাউনলোড হয়েছে!');
}

function exportTeachersCsv() {
  const headers = ['নাম', 'পদবী', 'বিষয়', 'মোবাইল নম্বর', 'রক্তের গ্রুপ'];
  const csvEscape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = state.teachers.map((t) => [t.name, t.designation, t.subject, t.phone, t.bloodGroup].map(csvEscape).join(','));
  downloadFile('ttc-rangpur-teachers.csv', '\uFEFF' + [headers.map(csvEscape).join(','), ...rows].join('\r\n'), 'text/csv;charset=utf-8');
  showToast('Excel-উপযোগী CSV ফাইল ডাউনলোড হয়েছে!');
}

function importTeachersJson(file) {
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const data = JSON.parse(String(e.target.result));
      const list = Array.isArray(data) ? data : (Array.isArray(data.teachers) ? data.teachers : null);
      if (!list) throw new Error('Invalid format');
      const normalized = list.map((t, idx) => normalizeTeacherRecord(t, `t-${Date.now()}-${idx}`));

      if (fb.enabled) {
        if (!fb.isAdmin) return showToast('Firebase-এ ইমপোর্ট করতে অ্যাডমিন লগইন প্রয়োজন।');
        const batch = fb.db.batch();
        normalized.forEach((t) => {
          batch.set(fb.db.collection('teachers').doc(t.id), {
            name: t.name, designation: t.designation, subject: t.subject,
            phone: t.phone, bloodGroup: t.bloodGroup
          });
        });
        await batch.commit();
        showToast(`${toBnDigits(normalized.length)} জন শিক্ষক Firebase-এ আপলোড হয়েছে!`);
      } else {
        state.teachers = normalized;
        if (data.collegeName) state.collegeName = data.collegeName;
        if (data.collegeSubtitle) state.collegeSubtitle = data.collegeSubtitle;
        saveJson(STORAGE_KEYS.TEACHERS, state.teachers);
        localStorage.setItem(STORAGE_KEYS.TEACHERS_MODIFIED, 'true');
        renderAll();
        showToast(`${toBnDigits(state.teachers.length)} জন শিক্ষকের তথ্য ইমপোর্ট হয়েছে!`);
      }
    } catch {
      showToast('ভুল JSON ফাইল! সঠিক teachers.json নির্বাচন করুন।');
    }
  };
  reader.readAsText(file, 'utf-8');
}

async function seedLocalFilesToFirestore() {
  if (!fb.enabled || !fb.isAdmin) return showToast('শুধু অ্যাডমিন ডেটা আপলোড করতে পারবেন।');
  if (!confirm('teachers.json ও notices.json-এর তথ্য Firebase ক্লাউডে আপলোড করতে চান?')) return;
  try {
    const [tRes, nRes] = await Promise.all([
      fetch('./teachers.json', { cache: 'no-cache' }),
      fetch('./notices.json', { cache: 'no-cache' })
    ]);
    const tData = await tRes.json();
    const nData = await nRes.json();
    const teachers = Array.isArray(tData) ? tData : (tData.teachers || []);
    const notices = Array.isArray(nData) ? nData : (nData.notices || []);

    const batch = fb.db.batch();
    batch.set(fb.db.collection('meta').doc('college'), {
      collegeName: tData.collegeName || state.collegeName,
      collegeSubtitle: tData.collegeSubtitle || state.collegeSubtitle
    }, { merge: true });

    teachers.forEach((raw, idx) => {
      const t = normalizeTeacherRecord(raw, `t-${idx + 1}`);
      batch.set(fb.db.collection('teachers').doc(t.id), {
        name: t.name, designation: t.designation, subject: t.subject,
        phone: t.phone, bloodGroup: t.bloodGroup
      }, { merge: true });
    });

    notices.forEach((n, idx) => {
      const id = n.id || `n-${idx + 1}`;
      batch.set(fb.db.collection('notices').doc(id), {
        title: n.title || '', category: n.category || 'সাধারণ',
        date: n.date || new Date().toISOString().slice(0, 10),
        author: n.author || state.collegeName, body: n.body || '',
        pinned: Boolean(n.pinned),
        createdAt: window.firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    });

    await batch.commit();
    showToast('সকল নমুনা শিক্ষক ও নোটিশ সফলভাবে Firebase-এ লাইভ হয়েছে!');
  } catch (err) {
    showToast('আপলোড ব্যর্থ: ' + (err.message || 'Rules/নেটওয়ার্ক চেক করুন।'));
  }
}

/* ---------------- Auth Actions ---------------- */

function openAuthModal(tab = 'login') {
  state.authTab = tab;
  document.querySelectorAll('[data-auth-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.authTab === tab);
  });
  const isReg = tab === 'register';
  document.getElementById('authModalTitle').textContent = isReg ? 'নতুন অ্যাকাউন্ট খুলুন' : 'লগইন করুন';
  document.getElementById('authNameGroup').classList.toggle('hidden', !isReg);
  document.getElementById('authNameInput').required = isReg;
  document.getElementById('authSubmitBtn').textContent = isReg ? 'অ্যাকাউন্ট তৈরি করুন' : 'লগইন করুন';
  document.getElementById('forgotPasswordBtn').classList.toggle('hidden', isReg);
  document.getElementById('authErrorMsg').classList.add('hidden');
  openModal('authModal');
}

function showAuthError(msg) {
  const el = document.getElementById('authErrorMsg');
  el.textContent = msg;
  el.classList.remove('hidden');
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  if (!fb.enabled) {
    closeModal('authModal');
    openFirebaseConfigModal();
    return;
  }
  const email = document.getElementById('authEmailInput').value.trim();
  const password = document.getElementById('authPasswordInput').value;
  const name = document.getElementById('authNameInput').value.trim();
  const btn = document.getElementById('authSubmitBtn');
  btn.disabled = true;
  document.getElementById('authErrorMsg').classList.add('hidden');

  try {
    if (state.authTab === 'register') {
      const cred = await fb.auth.createUserWithEmailAndPassword(email, password);
      await cred.user.updateProfile({ displayName: name });
      await fb.db.collection('users').doc(cred.user.uid).set({
        name,
        email,
        role: 'teacher',
        createdAt: window.firebase.firestore.FieldValue.serverTimestamp()
      });
      showToast('অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!');
    } else {
      await fb.auth.signInWithEmailAndPassword(email, password);
      showToast('সফলভাবে লগইন হয়েছে!');
    }
    closeModal('authModal');
  } catch (err) {
    const map = {
      'auth/invalid-credential': 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।',
      'auth/wrong-password': 'পাসওয়ার্ড ভুল হয়েছে।',
      'auth/user-not-found': 'এই ইমেইলে কোনো অ্যাকাউন্ট পাওয়া যায়নি।',
      'auth/email-already-in-use': 'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা আছে।',
      'auth/weak-password': 'কমপক্ষে ৬ অক্ষরের শক্তিশালী পাসওয়ার্ড দিন।'
    };
    showAuthError(map[err.code] || err.message || 'লগইন করা যায়নি।');
  } finally {
    btn.disabled = false;
  }
}

async function handleDeleteAccount() {
  if (!fb.enabled || !fb.user) return;
  if (!confirm('সতর্কতা: আপনার লগইন অ্যাকাউন্ট ও প্রোফাইল স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত?')) return;
  try {
    const uid = fb.user.uid;
    await fb.db.collection('users').doc(uid).delete().catch(() => {});
    await fb.user.delete();
    showToast('আপনার অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলা হয়েছে।');
  } catch (err) {
    if (err.code === 'auth/requires-recent-login') {
      showToast('নিরাপত্তার জন্য একবার লগআউট করে পুনরায় লগইন করুন, তারপর মুছুন।');
    } else {
      showToast('অ্যাকাউন্ট মুছা যায়নি: ' + (err.message || ''));
    }
  }
}

function openFirebaseConfigModal() {
  const { cfg, admins } = getEffectiveFirebaseConfig();
  document.getElementById('fbConfigTextarea').value = JSON.stringify(cfg, null, 2);
  document.getElementById('fbAdminEmailsInput').value = admins.join(', ');
  openModal('firebaseConfigModal');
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

  if (viewName === 'messages' && state.msgSubtab === 'chat') {
    state.unreadChat = 0;
    localStorage.setItem(STORAGE_KEYS.LAST_CHAT_SEEN, String(Date.now()));
    renderBadges();
    setTimeout(() => renderChatMessages(true), 60);
  }
  if (viewName === 'notices') {
    state.unreadNotices = 0;
    localStorage.setItem(STORAGE_KEYS.LAST_NOTICE_SEEN, String(Date.now()));
    renderBadges();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function switchMsgSubtab(tab) {
  state.msgSubtab = tab;
  document.querySelectorAll('[data-msg-subtab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.msgSubtab === tab);
  });
  document.getElementById('msgSubtabChat').classList.toggle('active', tab === 'chat');
  document.getElementById('msgSubtabSms').classList.toggle('active', tab === 'sms');
  if (tab === 'chat') {
    state.unreadChat = 0;
    localStorage.setItem(STORAGE_KEYS.LAST_CHAT_SEEN, String(Date.now()));
    renderBadges();
    renderChatMessages(true);
  }
}

function openAddTeacherForm(teacher = null) {
  if (!canEditDirectory()) return showToast('শুধু অ্যাডমিন শিক্ষক যোগ বা সম্পাদনা করতে পারবেন।');
  document.getElementById('teacherFormTitle').textContent = teacher ? 'শিক্ষকের তথ্য সম্পাদনা' : 'নতুন শিক্ষক যোগ করুন';
  document.getElementById('tfId').value = teacher ? teacher.id : '';
  document.getElementById('tfName').value = teacher ? teacher.name : '';
  document.getElementById('tfDesignation').value = teacher ? teacher.designation : '';
  document.getElementById('tfSubject').value = teacher ? teacher.subject : '';
  document.getElementById('tfPhone').value = teacher ? teacher.phone : '';
  document.getElementById('tfBloodGroup').value = teacher ? teacher.bloodGroup : '';
  openModal('teacherFormModal');
}

/* ---------------- Events ---------------- */

function bindEvents() {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.querySelectorAll('[data-msg-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => switchMsgSubtab(btn.dataset.msgSubtab));
  });

  document.getElementById('themeToggleBtn').addEventListener('click', () => {
    const isDark = !document.body.classList.contains('dark');
    applyTheme(isDark);
    localStorage.setItem(STORAGE_KEYS.THEME, isDark ? 'dark' : 'light');
  });

  // Header & Auth buttons
  document.getElementById('headerAuthBtn').addEventListener('click', () => {
    if (fb.enabled && fb.user) switchView('manage');
    else openAuthModal('login');
  });
  document.getElementById('authGateLoginBtn').addEventListener('click', () => openAuthModal('login'));
  document.getElementById('chatLoginBtn').addEventListener('click', () => openAuthModal('login'));
  document.getElementById('openAuthModalBtn').addEventListener('click', () => openAuthModal('login'));
  document.querySelectorAll('[data-auth-tab]').forEach((b) => {
    b.addEventListener('click', () => openAuthModal(b.dataset.authTab));
  });
  document.getElementById('authForm').addEventListener('submit', handleAuthSubmit);
  document.getElementById('forgotPasswordBtn').addEventListener('click', async () => {
    if (!fb.enabled) return;
    const email = document.getElementById('authEmailInput').value.trim();
    if (!email) return showAuthError('আগে আপনার ইমেইল ঠিকানা লিখুন।');
    try {
      await fb.auth.sendPasswordResetEmail(email);
      showToast('পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে!');
    } catch (err) {
      showAuthError(err.message || 'রিসেট লিংক পাঠানো যায়নি।');
    }
  });
  document.getElementById('signOutBtn').addEventListener('click', async () => {
    if (fb.enabled) {
      await fb.auth.signOut();
      showToast('সফলভাবে লগআউট হয়েছে।');
    }
  });
  document.getElementById('deleteAccountBtn').addEventListener('click', handleDeleteAccount);

  // Firebase Config & Notifications
  document.getElementById('openFbConfigBtn').addEventListener('click', openFirebaseConfigModal);
  document.getElementById('openFbConfigFromChatBtn').addEventListener('click', openFirebaseConfigModal);
  document.getElementById('switchToSmsSubtabBtn').addEventListener('click', () => switchMsgSubtab('sms'));
  document.getElementById('fbConfigForm').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(document.getElementById('fbConfigTextarea').value.trim());
      if (!parsed.apiKey || !parsed.projectId) throw new Error('missing keys');
      const admins = document.getElementById('fbAdminEmailsInput').value
        .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      saveJson(STORAGE_KEYS.FB_OVERRIDE, parsed);
      saveJson(STORAGE_KEYS.FB_ADMINS_OVERRIDE, admins);
      showToast('Firebase কনফিগ সংরক্ষিত! অ্যাপ রিলোড হচ্ছে...');
      setTimeout(() => location.reload(), 600);
    } catch {
      showToast('সঠিক JSON ফরম্যাটে Firebase config দিন (apiKey ও projectId আবশ্যক)।');
    }
  });
  document.getElementById('clearFbConfigBtn').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEYS.FB_OVERRIDE);
    localStorage.removeItem(STORAGE_KEYS.FB_ADMINS_OVERRIDE);
    showToast('লোকাল কনফিগ মুছে ফেলা হয়েছে! রিলোড হচ্ছে...');
    setTimeout(() => location.reload(), 600);
  });
  document.getElementById('seedToFirestoreBtn').addEventListener('click', seedLocalFilesToFirestore);

  const requestNotify = async () => {
    if (!('Notification' in window)) return showToast('এই ব্রাউজারে নোটিফিকেশন সমর্থন করে না।');
    const perm = await Notification.requestPermission();
    updateNotifyButtonVisibility();
    showToast(perm === 'granted' ? 'নোটিফিকেশন অ্যালার্ট চালু হয়েছে!' : 'নোটিফিকেশন অনুমতি দেওয়া হয়নি।');
  };
  document.getElementById('enableNotificationsBtn').addEventListener('click', requestNotify);
  document.getElementById('enableNotifyBtnChat').addEventListener('click', requestNotify);

  // Live Chat Composer & Delete
  document.getElementById('chatComposerForm').addEventListener('submit', (e) => {
    e.preventDefault();
    sendChatMessage(document.getElementById('chatInput').value);
  });
  document.getElementById('chatInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendChatMessage(e.target.value);
    }
  });
  document.getElementById('chatMessagesList').addEventListener('click', async (e) => {
    const del = e.target.closest('[data-chat-del]');
    if (!del || !fb.enabled) return;
    if (!confirm('এই বার্তাটি মুছে ফেলতে চান?')) return;
    try {
      await fb.db.collection('messages').doc(del.dataset.chatDel).delete();
      showToast('বার্তা মুছে ফেলা হয়েছে।');
    } catch {
      showToast('বার্তা মুছার অনুমতি নেই।');
    }
  });

  // Directory Search & Filters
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
    state.selectedSubject = '';
    searchInput.value = '';
    clearSearchBtn.classList.add('hidden');
    document.getElementById('bloodFilter').value = '';
    renderSubjectChips();
    renderTeacherList();
  });
  document.getElementById('quickMsgFilteredBtn').addEventListener('click', () => {
    const list = getFilteredTeachers();
    state.msgMode = 'custom';
    state.selectedRecipients = new Set(list.map((t) => t.id));
    renderMessagingControls();
    switchMsgSubtab('sms');
    switchView('messages');
    showToast(`${toBnDigits(list.length)} জন শিক্ষক SMS তালিকায় যুক্ত হয়েছেন।`);
  });
  document.getElementById('subjectChips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.selectedSubject = btn.dataset.subject;
    renderSubjectChips();
    renderTeacherList();
  });

  // Teacher Cards & Detail Modal
  document.getElementById('teacherList').addEventListener('click', (e) => {
    const favBtn = e.target.closest('[data-action="toggle-fav"]');
    if (favBtn) {
      e.stopPropagation();
      const id = favBtn.dataset.id;
      if (state.favorites.has(id)) state.favorites.delete(id);
      else state.favorites.add(id);
      saveJson(STORAGE_KEYS.FAVORITES, Array.from(state.favorites));
      renderSubjectChips();
      renderTeacherList();
      return;
    }
    const cardTop = e.target.closest('[data-action="open-detail"]');
    if (cardTop) openTeacherDetail(cardTop.dataset.id);
  });

  document.getElementById('teacherDetailContent').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-detail-action]');
    if (!btn) return;
    const action = btn.dataset.detailAction;
    if (action === 'copy-phone') return copyText(btn.dataset.val, 'মোবাইল নম্বর কপি করা হয়েছে!');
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
      switchMsgSubtab('sms');
      switchView('messages');
    } else if (action === 'edit') {
      closeModal('teacherDetailModal');
      openAddTeacherForm(t);
    } else if (action === 'delete') {
      if (!confirm(`"${t.name}"-কে তালিকা থেকে মুছে ফেলতে চান?`)) return;
      if (fb.enabled) {
        try {
          await fb.db.collection('teachers').doc(id).delete();
          closeModal('teacherDetailModal');
          showToast('শিক্ষকের তথ্য Firebase থেকে মুছে ফেলা হয়েছে।');
        } catch {
          showToast('মুছার অনুমতি নেই — অ্যাডমিন হিসেবে লগইন করুন।');
        }
      } else {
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

  document.getElementById('fabAddTeacher').addEventListener('click', () => openAddTeacherForm());
  document.getElementById('manageAddTeacherBtn').addEventListener('click', () => openAddTeacherForm());

  document.getElementById('teacherForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('tfId').value;
    const payload = {
      name: document.getElementById('tfName').value.trim(),
      designation: document.getElementById('tfDesignation').value.trim(),
      subject: document.getElementById('tfSubject').value.trim(),
      phone: document.getElementById('tfPhone').value.trim(),
      bloodGroup: document.getElementById('tfBloodGroup').value
    };

    if (fb.enabled) {
      if (!fb.isAdmin) return showToast('শুধু অ্যাডমিন পরিবর্তন করতে পারবেন।');
      try {
        if (id) await fb.db.collection('teachers').doc(id).set(payload, { merge: true });
        else await fb.db.collection('teachers').add(payload);
        closeModal('teacherFormModal');
        showToast(id ? 'তথ্য লাইভ আপডেট হয়েছে!' : 'নতুন শিক্ষক লাইভ যুক্ত হয়েছে!');
      } catch (err) {
        showToast('সংরক্ষণ করা যায়নি: ' + (err.message || ''));
      }
    } else {
      const record = { id: id || ('t-' + Date.now()), ...payload };
      if (id) {
        const idx = state.teachers.findIndex((t) => t.id === id);
        if (idx >= 0) state.teachers[idx] = record;
      } else {
        state.teachers.push(record);
      }
      saveJson(STORAGE_KEYS.TEACHERS, state.teachers);
      localStorage.setItem(STORAGE_KEYS.TEACHERS_MODIFIED, 'true');
      state.dataSourceLabel = 'ফোনে সংরক্ষিত লোকাল ডেটা';
      closeModal('teacherFormModal');
      renderAll();
      showToast(id ? 'তথ্য আপডেট হয়েছে!' : 'নতুন শিক্ষক যুক্ত হয়েছে!');
    }
  });

  // SMS/WhatsApp controls
  document.querySelectorAll('[data-msg-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.msgMode = btn.dataset.msgMode;
      renderMessagingControls();
    });
  });
  document.getElementById('msgSubjectSelect').addEventListener('change', (e) => {
    state.msgSubject = e.target.value;
    state.selectedRecipients = new Set(
      state.teachers.filter((t) => t.subject === state.msgSubject).map((t) => t.id)
    );
    renderRecipientChecklist();
  });
  document.getElementById('recipientChecklist').addEventListener('change', (e) => {
    const cb = e.target.closest('input[data-recipient-id]');
    if (!cb) return;
    if (cb.checked) state.selectedRecipients.add(cb.dataset.recipientId);
    else state.selectedRecipients.delete(cb.dataset.recipientId);
    const list = state.msgMode === 'subject'
      ? state.teachers.filter((t) => t.subject === state.msgSubject)
      : state.teachers;
    document.getElementById('recipientCount').textContent = toBnDigits(
      list.filter((t) => state.selectedRecipients.has(t.id)).length
    );
  });
  document.getElementById('selectAllRecipientsBtn').addEventListener('click', () => {
    const list = state.msgMode === 'subject'
      ? state.teachers.filter((t) => t.subject === state.msgSubject)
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
    if (!body) return showToast('কপি করার জন্য আগে মেসেজ লিখুন।');
    copyText(body, 'মেসেজ কপি করা হয়েছে!');
  });
  document.getElementById('openWhatsAppQueueBtn').addEventListener('click', openWhatsAppQueue);
  document.getElementById('saveNoticeFromMsgBtn').addEventListener('click', () => {
    if (!canEditDirectory()) return showToast('শুধু অ্যাডমিন নোটিশ প্রকাশ করতে পারবেন।');
    const body = document.getElementById('messageBodyInput').value.trim();
    if (!body) return showToast('আগে মেসেজের বক্তব্য লিখুন।');
    document.getElementById('nfTitle').value = 'নতুন বিজ্ঞপ্তি';
    document.getElementById('nfBody').value = body;
    document.getElementById('nfDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('nfAuthor').value = state.collegeName;
    openModal('noticeFormModal');
  });
  document.getElementById('whatsappQueueList').addEventListener('click', (e) => {
    const link = e.target.closest('[data-wa-send-id]');
    if (!link) return;
    state.waSentIds.add(link.dataset.waSendId);
    const row = link.closest('.wa-queue-item');
    if (row) row.classList.add('sent');
    link.classList.remove('btn-whatsapp');
    link.classList.add('btn-secondary');
    link.textContent = '✓ খোলা হয়েছে';
  });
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
    if (!state.history.length || !confirm('সকল মেসেজ হিস্ট্রি মুছে ফেলতে চান?')) return;
    state.history = [];
    saveJson(STORAGE_KEYS.HISTORY, []);
    renderHistory();
    showToast('হিস্ট্রি পরিষ্কার করা হয়েছে।');
  });

  // Notices
  document.getElementById('noticeCategoryChips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.noticeCat = btn.dataset.noticeCat;
    document.querySelectorAll('#noticeCategoryChips .chip').forEach((c) => c.classList.toggle('active', c === btn));
    renderNotices();
  });
  document.getElementById('addNoticeBtn').addEventListener('click', () => {
    if (!canEditDirectory()) return showToast('শুধু অ্যাডমিন নোটিশ প্রকাশ করতে পারবেন।');
    document.getElementById('nfDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('nfAuthor').value = state.collegeName;
    document.getElementById('nfTitle').value = '';
    document.getElementById('nfBody').value = '';
    document.getElementById('nfPinned').checked = false;
    openModal('noticeFormModal');
  });
  document.getElementById('noticeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      title: document.getElementById('nfTitle').value.trim(),
      category: document.getElementById('nfCategory').value,
      date: document.getElementById('nfDate').value || new Date().toISOString().slice(0, 10),
      author: document.getElementById('nfAuthor').value.trim() || state.collegeName,
      body: document.getElementById('nfBody').value.trim(),
      pinned: document.getElementById('nfPinned').checked
    };
    if (fb.enabled) {
      if (!fb.isAdmin) return showToast('শুধু অ্যাডমিন নোটিশ প্রকাশ করতে পারবেন।');
      try {
        await fb.db.collection('notices').add({
          ...payload,
          createdAt: window.firebase.firestore.FieldValue.serverTimestamp()
        });
        closeModal('noticeFormModal');
        switchView('notices');
        showToast('নোটিশ লাইভ প্রকাশিত হয়েছে!');
      } catch (err) {
        showToast('প্রকাশ করা যায়নি: ' + (err.message || ''));
      }
    } else {
      state.notices.unshift({ id: 'n-' + Date.now(), ...payload });
      saveJson(STORAGE_KEYS.NOTICES, state.notices);
      localStorage.setItem(STORAGE_KEYS.NOTICES_MODIFIED, 'true');
      closeModal('noticeFormModal');
      renderHeader();
      renderNotices();
      switchView('notices');
      showToast('নতুন নোটিশ প্রকাশিত হয়েছে!');
    }
  });
  document.getElementById('noticeList').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-notice-action]');
    if (!btn) return;
    const notice = state.notices.find((n) => n.id === btn.dataset.id);
    if (!notice) return;
    const fullText = `${notice.title}\n\n${notice.body}\n— ${notice.author} (${formatDateBn(notice.date)})`;
    const action = btn.dataset.noticeAction;
    if (action === 'copy') copyText(fullText, 'নোটিশ কপি করা হয়েছে!');
    else if (action === 'wa') window.open(`https://wa.me/?text=${encodeURIComponent(fullText)}`, '_blank', 'noopener,noreferrer');
    else if (action === 'sms') {
      document.getElementById('messageBodyInput').value = fullText;
      updateSmsCounter();
      switchMsgSubtab('sms');
      switchView('messages');
      showToast('নোটিশটি SMS বক্সে বসানো হয়েছে!');
    } else if (action === 'delete') {
      if (!confirm('এই নোটিশটি মুছে ফেলতে চান?')) return;
      if (fb.enabled) {
        try {
          await fb.db.collection('notices').doc(notice.id).delete();
          showToast('নোটিশ মুছে ফেলা হয়েছে।');
        } catch {
          showToast('মুছার অনুমতি নেই।');
        }
      } else {
        state.notices = state.notices.filter((n) => n.id !== notice.id);
        saveJson(STORAGE_KEYS.NOTICES, state.notices);
        localStorage.setItem(STORAGE_KEYS.NOTICES_MODIFIED, 'true');
        renderHeader();
        renderNotices();
        showToast('নোটিশ মুছে ফেলা হয়েছে।');
      }
    }
  });

  // Settings
  document.getElementById('saveCollegeInfoBtn').addEventListener('click', async () => {
    const name = document.getElementById('settingCollegeName').value.trim();
    const sub = document.getElementById('settingCollegeSubtitle').value.trim();
    if (!name) return showToast('কলেজের নাম লিখুন।');
    if (fb.enabled) {
      if (!fb.isAdmin) return showToast('শুধু অ্যাডমিন কলেজের তথ্য বদলাতে পারবেন।');
      await fb.db.collection('meta').doc('college').set({ collegeName: name, collegeSubtitle: sub }, { merge: true });
      showToast('কলেজের তথ্য লাইভ সংরক্ষিত হয়েছে!');
    } else {
      state.collegeName = name;
      state.collegeSubtitle = sub;
      saveJson(STORAGE_KEYS.COLLEGE_INFO, { collegeName: name, collegeSubtitle: sub });
      renderHeader();
      showToast('কলেজের তথ্য সংরক্ষিত হয়েছে!');
    }
  });
  document.getElementById('exportJsonBtn').addEventListener('click', exportTeachersJson);
  document.getElementById('exportNoticesBtn').addEventListener('click', exportNoticesJson);
  document.getElementById('exportCsvBtn').addEventListener('click', exportTeachersCsv);
  document.getElementById('importJsonBtn').addEventListener('click', () => document.getElementById('importJsonInput').click());
  document.getElementById('importJsonInput').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) importTeachersJson(file);
    e.target.value = '';
  });
  document.getElementById('resetDemoDataBtn').addEventListener('click', async () => {
    if (fb.enabled) return showToast('Firebase লাইভ মোডে রিসেট প্রযোজ্য নয় — সরাসরি সম্পাদনা করুন।');
    if (!confirm('ফোনে করা সকল পরিবর্তন মুছে মূল GitHub তথ্যে ফিরে যেতে চান?')) return;
    localStorage.removeItem(STORAGE_KEYS.TEACHERS_MODIFIED);
    localStorage.removeItem(STORAGE_KEYS.NOTICES_MODIFIED);
    localStorage.removeItem(STORAGE_KEYS.COLLEGE_INFO);
    await Promise.all([loadLocalTeachers(), loadLocalNotices()]);
    renderAll();
    showToast('মূল তথ্য পুনরায় লোড হয়েছে!');
  });

  // Modals close
  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) return closeModal(closeBtn.dataset.closeModal);
    if (e.target.classList.contains('modal-backdrop')) e.target.classList.add('hidden');
  });

  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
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
    if (outcome === 'accepted') showToast('অ্যাপটি ফোনে ইনস্টল হচ্ছে!');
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
