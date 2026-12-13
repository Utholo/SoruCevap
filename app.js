import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  getAuth,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  TESTER_GROUP_CODE,
  isTesterModeActive,
  setTesterModeActive,
  isTesterClosedPreview,
  setTesterClosedPreview,
  isTesterItem,
  getTesterQuestions,
  getTesterPublicQuestions,
  hasTesterData,
  addTesterQuestion,
  answerTesterQuestion,
  toggleTesterPin,
  deleteTesterQuestion,
  getTesterVisitorFavIds,
  toggleTesterVisitorFav,
  pruneTesterVisitorFavs,
  getTesterSeenMyIds,
  markTesterMyAnswersSeen,
  pruneTesterSeenMy,
  getTesterSeenPublicIds,
  markTesterPublicSeen,
  pruneTesterSeenPublic,
  getTesterAdminFavIds,
  toggleTesterAdminFav,
  resetAllTesterData
} from "./tester.js?v=1";

/* ==========================================================================
   1. YAPILANDIRMA & SABİTLER
   ========================================================================== */
const CFG = window.SITE_AYARLARI || {};
const FB_CFG = window.FIREBASE_AYARLARI || {};
const MAX_LEN = Math.min(Math.max(Number(CFG.karakterSiniri) || 500, 20), 500);
const COOLDOWN_SEC = Math.max(Number(CFG.beklemeSuresiSn) || 20, 5);

const STORAGE_TOKEN_KEY = "anonim_qa_asker_token_v1";
const STORAGE_CODE_KEY = "anonim_qa_access_code_v1";
const STORAGE_THEME_KEY = "anonim_qa_theme_v1";
const STORAGE_CARD_THEME_KEY = "anonim_qa_card_theme_v1";
const STORAGE_DRAFTS_KEY = "anonim_qa_admin_drafts_v1";
const STORAGE_VISITOR_FAVS_KEY = "anonim_qa_visitor_favs_v1";
const STORAGE_SEEN_MY_ANS_KEY = "anonim_qa_seen_my_ans_v1";
const STORAGE_SEEN_PUB_KEY = "anonim_qa_seen_pub_v1";

const SESSION_VISITOR_TAB_KEY = "anonim_qa_ss_v_tab_v1";
const SESSION_VISITOR_SETTINGS_KEY = "anonim_qa_ss_v_settings_v1";
const SESSION_ADMIN_SEC_KEY = "anonim_qa_ss_a_sec_v1";
const SESSION_ADMIN_SET_TAB_KEY = "anonim_qa_ss_a_set_tab_v1";

const ADMIN_FAVS_DOC_ID = "__admin_favorites__";

const VALID_VISITOR_TABS = new Set(["ask", "pending", "answered", "public"]);
const VALID_ADMIN_SECTIONS = new Set(["pending", "answered", "groups", "settings"]);

const PIN_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`;
const STAR_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
const ARROW_UP_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>`;
const ARROW_DOWN_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg>`;

/* ==========================================================================
   2. DOM REFERANSLARI & FIREBASE BAŞLATMA
   ========================================================================== */
const $ = (id) => document.getElementById(id);

const setupWarning = $("setupWarning");
const bootLoader = $("bootLoader");
const gateView = $("gateView");
const gateFormBox = $("gateFormBox");
const gateErrorBox = $("gateErrorBox");
const gateCodeInput = $("gateCodeInput");
const gateSubmitBtn = $("gateSubmitBtn");
const gateCheckingMsg = $("gateCheckingMsg");

const publicView = $("publicView");
const testerBanner = $("testerBanner");
const testerClosedToggleBtn = $("testerClosedToggleBtn");
const testerResetBtn = $("testerResetBtn");
const testerExitBtn = $("testerExitBtn");
const visitorHeader = $("visitorHeader");
const siteTitleEl = $("siteTitle");
const siteSubtitleEl = $("siteSubtitle");
const refreshBtn = $("refreshBtn");
const visitorSettingsBtn = $("visitorSettingsBtn");
const visitorMainArea = $("visitorMainArea");
const visitorSettingsView = $("visitorSettingsView");
const visitorSettingsBackBtn = $("visitorSettingsBackBtn");

const questionFormCard = $("questionFormCard");
const questionInput = $("questionInput");
const charCountRow = $("charCountRow");
const charCount = $("charCount");
const visPrivateBtn = $("visPrivateBtn");
const visPublicBtn = $("visPublicBtn");
const visHint = $("visHint");
const submitBtn = $("submitBtn");
const closedNoticeCard = $("closedNoticeCard");
const closedNoticeText = $("closedNoticeText");

const vPanelAsk = $("vPanelAsk");
const vPanelPending = $("vPanelPending");
const vPanelAnswered = $("vPanelAnswered");
const vPanelPublic = $("vPanelPublic");
const vTabAsk = $("vTabAsk");
const vTabPending = $("vTabPending");
const vTabAnswered = $("vTabAnswered");
const vTabPublic = $("vTabPublic");
const vPendingBadge = $("vPendingBadge");
const vAnsweredBadge = $("vAnsweredBadge");
const vPublicBadge = $("vPublicBadge");

const myAnsweredControls = $("myAnsweredControls");
const ansFilterAll = $("ansFilterAll");
const ansFilterPrivate = $("ansFilterPrivate");
const ansFilterPublic = $("ansFilterPublic");
const ansFilterFav = $("ansFilterFav");
const mySortBtn = $("mySortBtn");
const pendingList = $("pendingList");
const answeredList = $("answeredList");

const publicControls = $("publicControls");
const publicPinToggleBtn = $("publicPinToggleBtn");
const publicPinToggleText = $("publicPinToggleText");
const publicFavToggleBtn = $("publicFavToggleBtn");
const publicFavCountEl = $("publicFavCount");
const publicSortBtn = $("publicSortBtn");
const publicList = $("publicList");

const archiveInfoToggleBtn = $("archiveInfoToggleBtn");
const archiveInfoAccordion = $("archiveInfoAccordion");

const adminView = $("adminView");
const adminLoadingBox = $("adminLoadingBox");
const adminLoginBox = $("adminLoginBox");
const adminLoginError = $("adminLoginError");
const adminPanelBox = $("adminPanelBox");
const adminTitleEl = $("adminTitle");
const adminRefreshBtn = $("adminRefreshBtn");
const adminLogoutBtn = $("adminLogoutBtn");

const adminPanelQuestions = $("adminPanelQuestions");
const adminPanelGroups = $("adminPanelGroups");
const adminPanelSettings = $("adminPanelSettings");
const aTabPending = $("aTabPending");
const aTabAnswered = $("aTabAnswered");
const aTabGroups = $("aTabGroups");
const aTabSettings = $("aTabSettings");
const adminPendingBadge = $("adminPendingBadge");

const adminSearchInput = $("adminSearchInput");
const adminFilterToggleBtn = $("adminFilterToggleBtn");
const adminFilterDot = $("adminFilterDot");
const adminFilterTray = $("adminFilterTray");
const adminFavFilterBtn = $("adminFavFilterBtn");
const adminFavCountEl = $("adminFavCount");
const adminGroupChips = $("adminGroupChips");
const adminSortBtn = $("adminSortBtn");
const adminVisControls = $("adminVisControls");
const adminVisAll = $("adminVisAll");
const adminVisPrivate = $("adminVisPrivate");
const adminVisPublic = $("adminVisPublic");
const adminVisAllCount = $("adminVisAllCount");
const adminVisPrivateCount = $("adminVisPrivateCount");
const adminVisPublicCount = $("adminVisPublicCount");
const adminFilterMeta = $("adminFilterMeta");
const adminFilterCountText = $("adminFilterCountText");
const adminClearFiltersBtn = $("adminClearFiltersBtn");
const adminList = $("adminList");

const aSetTabGeneral = $("aSetTabGeneral");
const aSetTabData = $("aSetTabData");
const aSetPanelGeneral = $("aSetPanelGeneral");
const aSetPanelData = $("aSetPanelData");
const statsVisitorGrid = $("statsVisitorGrid");
const statsSummaryGrid = $("statsSummaryGrid");
const toggleGroupStatsBtn = $("toggleGroupStatsBtn");
const statsGroupWrap = $("statsGroupWrap");
const statsGroupList = $("statsGroupList");
const enterTesterModeBtn = $("enterTesterModeBtn");
const clearTesterDataAdminBtn = $("clearTesterDataAdminBtn");
const acceptingStatusText = $("acceptingStatusText");
const toggleAcceptingBtn = $("toggleAcceptingBtn");
const closedMsgInput = $("closedMsgInput");
const saveClosedMsgBtn = $("saveClosedMsgBtn");
const groupListEl = $("groupList");

const bulkConfirmBox = $("bulkConfirmBox");
const bulkConfirmLabel = $("bulkConfirmLabel");
const bulkConfirmInput = $("bulkConfirmInput");
const bulkExecuteBtn = $("bulkExecuteBtn");

const pngModal = $("pngModal");
const pngModalCloseBtn = $("pngModalCloseBtn");
const pngPreviewImg = $("pngPreviewImg");
const pngThemeLightBtn = $("pngThemeLightBtn");
const pngThemeDarkBtn = $("pngThemeDarkBtn");
const pngDownloadBtn = $("pngDownloadBtn");

const confirmModal = $("confirmModal");
const confirmModalTitle = $("confirmModalTitle");
const confirmModalMessage = $("confirmModalMessage");
const confirmModalCancelBtn = $("confirmModalCancelBtn");
const confirmModalOkBtn = $("confirmModalOkBtn");

const toastEl = $("toast");

$("visitorPrivacyNote").textContent = CFG.altBilgiNotu || "";
closedNoticeText.textContent = CFG.kapaliMesaj || "";
questionInput.maxLength = MAX_LEN;
charCount.textContent = `0 / ${MAX_LEN}`;

const isConfigured = Boolean(
  FB_CFG &&
  FB_CFG.apiKey &&
  !FB_CFG.apiKey.startsWith("BURAYA_") &&
  FB_CFG.projectId &&
  !FB_CFG.projectId.startsWith("BURAYA_")
);

if (!isConfigured) {
  setupWarning.classList.remove("hidden");
}

let app = null;
let db = null;
let auth = null;

if (isConfigured) {
  app = initializeApp(FB_CFG);
  db = getFirestore(app);
  auth = getAuth(app);
}

/* ==========================================================================
   3. OTURUM HAFIZASI (sessionStorage), YEREL DEPO & YARDIMCILAR
   ========================================================================== */
function readSession(key) {
  try {
    return window.sessionStorage.getItem(key);
  } catch (_) {
    return null;
  }
}

function writeSession(key, value) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch (_) {}
}

function removeSession(key) {
  try {
    window.sessionStorage.removeItem(key);
  } catch (_) {}
}

function readLocalIdSet(key) {
  try {
    const raw = window.localStorage.getItem(key);
    const arr = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((x) => typeof x === "string" && x.length > 0));
  } catch (_) {
    return new Set();
  }
}

function writeLocalIdSet(key, set) {
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch (_) {}
}

function pruneLocalIdSet(key, set, validIds) {
  let changed = false;
  for (const id of Array.from(set)) {
    if (!validIds.has(id)) {
      set.delete(id);
      changed = true;
    }
  }
  if (changed) writeLocalIdSet(key, set);
  return changed;
}

/* Yönetici cevap taslak koruması */
function readDrafts() {
  try {
    const raw = window.localStorage.getItem(STORAGE_DRAFTS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

function writeDrafts(map) {
  try {
    window.localStorage.setItem(STORAGE_DRAFTS_KEY, JSON.stringify(map));
  } catch (_) {}
}

function getDraft(id) {
  const map = readDrafts();
  return typeof map[id] === "string" ? map[id] : null;
}

function setDraft(id, text) {
  const map = readDrafts();
  if (!text || !text.trim()) delete map[id];
  else map[id] = text;
  writeDrafts(map);
}

function clearDraft(id) {
  const map = readDrafts();
  if (id in map) {
    delete map[id];
    writeDrafts(map);
  }
}

function pruneStaleDrafts(validIdSet) {
  const map = readDrafts();
  let changed = false;
  Object.keys(map).forEach((k) => {
    if (!validIdSet.has(k)) {
      delete map[k];
      changed = true;
    }
  });
  if (changed) writeDrafts(map);
}

function clearTesterDrafts() {
  const map = readDrafts();
  let changed = false;
  Object.keys(map).forEach((k) => {
    if (isTesterItem(k)) {
      delete map[k];
      changed = true;
    }
  });
  if (changed) writeDrafts(map);
}

function clearAllDrafts() {
  try {
    window.localStorage.removeItem(STORAGE_DRAFTS_KEY);
  } catch (_) {}
}

/* Genel yardımcılar */
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2500);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeCode(raw) {
  return String(raw || "").trim().replace(/İ/g, "i").toLowerCase();
}

function isValidCodeFormat(code) {
  return /^[a-z0-9_-]{3,32}$/.test(code) && !code.startsWith("__");
}

function tsMillis(ts) {
  return ts && typeof ts.toMillis === "function" ? ts.toMillis() : 0;
}

function formatDate(ts) {
  if (!ts || typeof ts.toDate !== "function") return "Az önce";
  return ts.toDate().toLocaleString("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatElapsedMs(ms) {
  if (!ms) return "Az önce";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Az önce";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} dk önce`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} saat önce`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} gün önce`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} ay önce`;
  return new Date(ms).toLocaleString("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function refreshElapsedLabels(rootEl) {
  if (!rootEl) return;
  rootEl.querySelectorAll("[data-elapsed-ms]").forEach((el) => {
    const ms = Number(el.getAttribute("data-elapsed-ms"));
    if (ms > 0) el.textContent = formatElapsedMs(ms);
  });
}

function getGroupMembers(meta) {
  if (!meta || !Array.isArray(meta.members)) return [];
  return meta.members
    .filter((m) => typeof m === "string" && m.trim().length > 0)
    .map((m) => m.trim());
}

function sortActiveGroups(groups) {
  return groups.slice().sort((a, b) => {
    const ao = typeof a.order === "number" ? a.order : Number.MAX_SAFE_INTEGER;
    const bo = typeof b.order === "number" ? b.order : Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    return tsMillis(b.createdAt) - tsMillis(a.createdAt);
  });
}

function setDockBadge(el, count) {
  const n = Number(count) || 0;
  el.textContent = n > 99 ? "99+" : String(n);
  el.classList.toggle("hidden", n <= 0);
}

function setOptionalCount(el, count) {
  const n = Number(count) || 0;
  el.textContent = String(n);
  el.classList.toggle("hidden", n <= 0);
}

function replayAnim(el) {
  el.classList.remove("panel-anim");
  void el.offsetWidth;
  el.classList.add("panel-anim");
}

function updateCharCounter() {
  const len = questionInput.value.length;
  charCount.textContent = `${len} / ${MAX_LEN}`;
  charCountRow.classList.toggle("is-at-limit", len >= MAX_LEN);
  charCountRow.classList.toggle("is-near-limit", len >= Math.floor(MAX_LEN * 0.9) && len < MAX_LEN);
}

function generateSecureToken() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  const bytes = new Uint8Array(18);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function initAskerToken() {
  const params = new URLSearchParams(window.location.search);
  const urlToken = (params.get("k") || "").trim();

  if (/^[a-zA-Z0-9_-]{32,64}$/.test(urlToken)) {
    try {
      window.localStorage.setItem(STORAGE_TOKEN_KEY, urlToken);
      if (
        window.localStorage.getItem(STORAGE_TOKEN_KEY) === urlToken &&
        window.history &&
        typeof window.history.replaceState === "function"
      ) {
        params.delete("k");
        const rest = params.toString();
        const cleanUrl = window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash;
        window.history.replaceState({}, "", cleanUrl);
      }
    } catch (_) {}
    return urlToken;
  }

  let saved = "";
  try {
    saved = window.localStorage.getItem(STORAGE_TOKEN_KEY) || "";
  } catch (_) {}
  if (/^[a-zA-Z0-9_-]{32,64}$/.test(saved)) return saved;

  const fresh = generateSecureToken();
  try {
    window.localStorage.setItem(STORAGE_TOKEN_KEY, fresh);
  } catch (_) {}
  return fresh;
}

const askerToken = initAskerToken();

function getPersonalLink() {
  const base = window.location.origin + window.location.pathname;
  return `${base}?k=${encodeURIComponent(askerToken)}`;
}

/* ==========================================================================
   4. SANAL KLAVYE & MODALLAR (ONAY + PNG)
   ========================================================================== */
let keyboardBlurTimer = null;
const isTouchDevice = () =>
  Boolean(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);

function isEditableEl(el) {
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === "TEXTAREA" ||
    (tag === "INPUT" &&
      el.type !== "checkbox" &&
      el.type !== "radio" &&
      el.type !== "button" &&
      el.type !== "submit")
  );
}

function syncSoftKeyboardState() {
  if (!isTouchDevice()) {
    document.body.classList.remove("keyboard-open");
    return;
  }
  if (window.visualViewport) {
    const diff = window.innerHeight - window.visualViewport.height;
    const shrunk = diff > 120;
    document.body.classList.toggle("keyboard-open", shrunk && isEditableEl(document.activeElement));
  } else {
    document.body.classList.toggle("keyboard-open", isEditableEl(document.activeElement));
  }
}

document.addEventListener("focusin", (e) => {
  if (isTouchDevice() && isEditableEl(e.target)) {
    clearTimeout(keyboardBlurTimer);
    document.body.classList.add("keyboard-open");
  }
});

document.addEventListener("focusout", () => {
  clearTimeout(keyboardBlurTimer);
  keyboardBlurTimer = setTimeout(() => {
    if (!isEditableEl(document.activeElement)) {
      document.body.classList.remove("keyboard-open");
    }
  }, 120);
});

if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", syncSoftKeyboardState);
}

function syncModalBodyClass() {
  const anyOpen =
    !pngModal.classList.contains("hidden") ||
    !confirmModal.classList.contains("hidden");
  document.body.classList.toggle("modal-open", anyOpen);
}

/* Özel Onay Modalı */
let confirmResolver = null;
let confirmPreviousFocus = null;

function closeConfirmModal(result) {
  const resolver = confirmResolver;
  confirmResolver = null;
  confirmModal.classList.add("hidden");
  syncModalBodyClass();
  if (confirmPreviousFocus && typeof confirmPreviousFocus.focus === "function") {
    try {
      confirmPreviousFocus.focus();
    } catch (_) {}
  }
  confirmPreviousFocus = null;
  if (resolver) resolver(Boolean(result));
}

function openConfirmModal({
  title = "Onay",
  message = "",
  okText = "Onayla",
  cancelText = "Vazgeç",
  danger = false
}) {
  if (confirmResolver) closeConfirmModal(false);
  confirmPreviousFocus = document.activeElement;
  confirmModalTitle.textContent = title;
  confirmModalMessage.textContent = message;
  confirmModalOkBtn.textContent = okText;
  confirmModalCancelBtn.textContent = cancelText;
  confirmModalOkBtn.className = `${danger ? "btn-danger-solid" : "btn-brand"} flex-1`;
  confirmModal.classList.remove("hidden");
  syncModalBodyClass();
  setTimeout(() => confirmModalCancelBtn.focus(), 0);

  return new Promise((resolve) => {
    confirmResolver = resolve;
  });
}

confirmModalCancelBtn.addEventListener("click", () => closeConfirmModal(false));
confirmModalOkBtn.addEventListener("click", () => closeConfirmModal(true));
confirmModal.addEventListener("click", (e) => {
  if (e.target === confirmModal) closeConfirmModal(false);
});

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!confirmModal.classList.contains("hidden")) {
    closeConfirmModal(false);
  } else if (!pngModal.classList.contains("hidden")) {
    closePngModal();
  }
});

/* ==========================================================================
   5. TEMA YÖNETİMİ
   ========================================================================== */
let currentTheme = "light";
let currentCardTheme = "light";
try {
  const st = window.localStorage.getItem(STORAGE_THEME_KEY);
  if (st === "dark" || st === "light") currentTheme = st;
  const ct = window.localStorage.getItem(STORAGE_CARD_THEME_KEY);
  if (ct === "dark" || ct === "light") currentCardTheme = ct;
} catch (_) {}

function applyTheme(theme) {
  currentTheme = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", currentTheme);
  const themeMeta = $("themeColorMeta");
  if (themeMeta) {
    themeMeta.setAttribute("content", currentTheme === "dark" ? "#121110" : "#f2f1ec");
  }
  try {
    window.localStorage.setItem(STORAGE_THEME_KEY, currentTheme);
  } catch (_) {}
  $("vThemeLightBtn").classList.toggle("active", currentTheme === "light");
  $("vThemeDarkBtn").classList.toggle("active", currentTheme === "dark");
  $("aThemeLightBtn").classList.toggle("active", currentTheme === "light");
  $("aThemeDarkBtn").classList.toggle("active", currentTheme === "dark");
}

function applyCardTheme(theme) {
  currentCardTheme = theme === "dark" ? "dark" : "light";
  try {
    window.localStorage.setItem(STORAGE_CARD_THEME_KEY, currentCardTheme);
  } catch (_) {}
  $("cardThemeLightBtn").classList.toggle("active", currentCardTheme === "light");
  $("cardThemeDarkBtn").classList.toggle("active", currentCardTheme === "dark");
  pngThemeLightBtn.classList.toggle("active", currentCardTheme === "light");
  pngThemeDarkBtn.classList.toggle("active", currentCardTheme === "dark");
}

applyTheme(currentTheme);
applyCardTheme(currentCardTheme);

$("vThemeLightBtn").addEventListener("click", () => applyTheme("light"));
$("vThemeDarkBtn").addEventListener("click", () => applyTheme("dark"));
$("aThemeLightBtn").addEventListener("click", () => applyTheme("light"));
$("aThemeDarkBtn").addEventListener("click", () => applyTheme("dark"));
$("cardThemeLightBtn").addEventListener("click", () => applyCardTheme("light"));
$("cardThemeDarkBtn").addEventListener("click", () => applyCardTheme("dark"));

/* Kişisel link (?) açılır açıklaması */
function setArchiveInfoOpen(open) {
  const isOpen = Boolean(open);
  archiveInfoToggleBtn.setAttribute("aria-expanded", String(isOpen));
  archiveInfoAccordion.classList.toggle("open", isOpen);
}

archiveInfoToggleBtn.addEventListener("click", () => {
  const curr = archiveInfoToggleBtn.getAttribute("aria-expanded") === "true";
  setArchiveInfoOpen(!curr);
});

/* ==========================================================================
   6. UYGULAMA DURUMU (NORMAL ZİYARETÇİ + TESTER MODU + YÖNETİCİ)
   ========================================================================== */
const visitorFavIds = readLocalIdSet(STORAGE_VISITOR_FAVS_KEY);
const seenMyAnswerIds = readLocalIdSet(STORAGE_SEEN_MY_ANS_KEY);
const seenPublicIds = readLocalIdSet(STORAGE_SEEN_PUB_KEY);

let gateUnlocked = false;
let verifiedGroupCode = "";
let sessionUid = "";
let verifyingAccess = false;
let authInitialized = false;
let cooldownInterval = null;

let adminAuthorized = false;
let testerViewActive = false;
let testerAskedInSession = false;

let visitorSettingsOpen = readSession(SESSION_VISITOR_SETTINGS_KEY) === "1";
let visitorTab = (() => {
  const saved = readSession(SESSION_VISITOR_TAB_KEY);
  return saved && VALID_VISITOR_TABS.has(saved) ? saved : "ask";
})();
let selectedVisibility = "private";
let visitorAnsweredFilter = "all";
let mySortDir = "desc";
let publicSortDir = "desc";
let publicPinOnTop = true;
let publicFavOnly = false;
let myQuestionsCache = [];
let publicQuestionsCache = [];
let realSiteAccepting = true;
let realSiteClosedMsg = CFG.kapaliMesaj || "";
let isRefreshingVisitor = false;

let adminRealItems = [];
let adminItems = [];
let adminSessions = [];
let adminCodeMetaMap = {};
let activeGroups = [];
let adminRealFavIds = new Set();
let adminTesterFavIds = getTesterAdminFavIds();
let adminFavSyncInFlight = false;
let adminFavSyncDirty = false;
let siteSettings = { acceptingQuestions: true, closedMessage: CFG.kapaliMesaj || "" };

let adminSection = (() => {
  const saved = readSession(SESSION_ADMIN_SEC_KEY);
  return saved && VALID_ADMIN_SECTIONS.has(saved) ? saved : "pending";
})();
let adminSettingsSubTab = readSession(SESSION_ADMIN_SET_TAB_KEY) === "data" ? "data" : "general";
let adminGroupFilterVal = "__ALL__";
let adminVisFilter = "all";
let adminSortDir = "desc";
let adminFavOnly = false;
let adminFilterTrayOpen = false;
let openAdminEditIds = new Set();
let focusAdminEditId = "";
let groupStatsVisible = false;
let openMembersGroupCode = "";
let focusMembersInputNext = false;
let bulkDeleteMode = null;
let adminLoadPromise = null;

/* Ziyaretçi favori / görüldü yönlendiricileri (Normal vs Tester izolasyonu) */
function getActiveVisitorFavSet() {
  return testerViewActive ? getTesterVisitorFavIds() : visitorFavIds;
}

function toggleActiveVisitorFav(id) {
  if (!id) return;
  let added = false;
  if (testerViewActive) {
    const res = toggleTesterVisitorFav(id);
    if (res === null) return;
    added = res;
  } else {
    added = !visitorFavIds.has(id);
    if (added) visitorFavIds.add(id);
    else visitorFavIds.delete(id);
    writeLocalIdSet(STORAGE_VISITOR_FAVS_KEY, visitorFavIds);
  }
  renderMyQuestions();
  renderPublicQuestions();
  showToast(added ? "Favorilere eklendi." : "Favorilerden çıkarıldı.");
}

function getActiveSeenMySet() {
  return testerViewActive ? getTesterSeenMyIds() : seenMyAnswerIds;
}

function getActiveSeenPublicSet() {
  return testerViewActive ? getTesterSeenPublicIds() : seenPublicIds;
}

function syncDockLayout() {
  const visitorDock = !publicView.classList.contains("hidden") && !visitorSettingsOpen;
  const adminDock = !adminView.classList.contains("hidden") && !adminPanelBox.classList.contains("hidden");
  document.body.classList.toggle("dock-visible", visitorDock || adminDock);
}

function resetCooldown() {
  clearInterval(cooldownInterval);
  cooldownInterval = null;
  submitBtn.disabled = false;
  submitBtn.textContent = "Gönder";
}

function resetVisitorFilters() {
  visitorAnsweredFilter = "all";
  ansFilterAll.classList.add("active");
  ansFilterAll.setAttribute("aria-pressed", "true");
  ansFilterPrivate.classList.remove("active");
  ansFilterPrivate.setAttribute("aria-pressed", "false");
  ansFilterPublic.classList.remove("active");
  ansFilterPublic.setAttribute("aria-pressed", "false");
  ansFilterFav.classList.remove("fav-active");
  ansFilterFav.setAttribute("aria-pressed", "false");

  mySortDir = "desc";
  mySortBtn.textContent = "En yeni ↓";

  publicSortDir = "desc";
  publicSortBtn.textContent = "En yeni ↓";

  publicPinOnTop = true;
  publicPinToggleBtn.classList.add("soft-active");
  publicPinToggleBtn.setAttribute("aria-pressed", "true");
  publicPinToggleText.textContent = "Sabitler: Açık";

  publicFavOnly = false;
  publicFavToggleBtn.classList.remove("fav-active");
  publicFavToggleBtn.setAttribute("aria-pressed", "false");
}

function updateVisitorHeader() {
  visitorHeader.classList.toggle("hidden", visitorSettingsOpen);
  const headerMap = {
    ask: { title: CFG.baslik || "Bana Sor", sub: CFG.altBaslik || "" },
    pending: { title: "Bekleyenler", sub: "" },
    answered: { title: "Cevaplarım", sub: "" },
    public: { title: "Genel", sub: "" }
  };
  const cfg = headerMap[visitorTab] || headerMap.ask;
  siteTitleEl.textContent = cfg.title;
  siteSubtitleEl.textContent = cfg.sub;
  siteSubtitleEl.classList.toggle("hidden", !cfg.sub);
}

function applyVisitorAskFormVisibility() {
  const forceClosed = testerViewActive && isTesterClosedPreview();
  const accepting = forceClosed ? false : realSiteAccepting;
  closedNoticeText.textContent = realSiteClosedMsg || CFG.kapaliMesaj || "";
  questionFormCard.classList.toggle("hidden", !accepting);
  closedNoticeCard.classList.toggle("hidden", accepting);
  if (testerViewActive) {
    testerClosedToggleBtn.classList.toggle("active", forceClosed);
    testerClosedToggleBtn.setAttribute("aria-pressed", String(forceClosed));
  }
}

function syncVisitorPanelsDOM(animate = false) {
  visitorMainArea.classList.toggle("hidden", visitorSettingsOpen);
  visitorSettingsView.classList.toggle("hidden", !visitorSettingsOpen);
  setArchiveInfoOpen(false);
  updateVisitorHeader();

  vTabAsk.classList.toggle("active", visitorTab === "ask");
  vTabPending.classList.toggle("active", visitorTab === "pending");
  vTabAnswered.classList.toggle("active", visitorTab === "answered");
  vTabPublic.classList.toggle("active", visitorTab === "public");

  const panels = {
    ask: vPanelAsk,
    pending: vPanelPending,
    answered: vPanelAnswered,
    public: vPanelPublic
  };

  Object.entries(panels).forEach(([key, el]) => {
    const show = key === visitorTab;
    el.classList.toggle("hidden", !show);
    if (show && animate && !visitorSettingsOpen) replayAnim(el);
  });

  if (visitorSettingsOpen && animate) {
    replayAnim(visitorSettingsView);
  }
  syncDockLayout();
}

/* ==========================================================================
   7. GİRİŞ KAPISI
   ========================================================================== */
function showGateForm() {
  resetCooldown();
  testerViewActive = false;
  testerBanner.classList.add("hidden");
  gateUnlocked = false;
  verifiedGroupCode = "";
  sessionUid = "";
  bootLoader.classList.add("hidden");
  document.title = CFG.girisSekmeBasligi || "Giriş";
  publicView.classList.add("hidden");
  adminView.classList.add("hidden");
  gateView.classList.remove("hidden");
  gateErrorBox.classList.add("hidden");
  gateFormBox.classList.remove("hidden");
  gateCheckingMsg.classList.add("hidden");
  gateSubmitBtn.disabled = false;
  syncDockLayout();
}

function showGateWrongCode() {
  resetCooldown();
  testerViewActive = false;
  testerBanner.classList.add("hidden");
  gateUnlocked = false;
  verifiedGroupCode = "";
  sessionUid = "";
  visitorSettingsOpen = false;
  visitorTab = "ask";
  removeSession(SESSION_VISITOR_TAB_KEY);
  removeSession(SESSION_VISITOR_SETTINGS_KEY);
  try {
    window.localStorage.removeItem(STORAGE_CODE_KEY);
  } catch (_) {}
  bootLoader.classList.add("hidden");
  document.title = CFG.girisSekmeBasligi || "Giriş";
  publicView.classList.add("hidden");
  adminView.classList.add("hidden");
  gateView.classList.remove("hidden");
  gateFormBox.classList.add("hidden");
  gateErrorBox.classList.remove("hidden");
  syncDockLayout();
}

async function verifyAndUnlock(rawCode, silent = false) {
  if (verifyingAccess) return false;
  const code = normalizeCode(rawCode);
  if (!db || !auth) {
    if (!silent) showToast("Önce Firebase ayarları yapılmalı.");
    else showGateForm();
    return false;
  }

  if (!isValidCodeFormat(code)) {
    if (!silent) showGateWrongCode();
    else {
      try {
        window.localStorage.removeItem(STORAGE_CODE_KEY);
      } catch (_) {}
      showGateForm();
    }
    return false;
  }

  verifyingAccess = true;
  if (!silent) {
    gateSubmitBtn.disabled = true;
    gateCheckingMsg.classList.remove("hidden");
  }

  try {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }

    const codeSnap = await getDoc(doc(db, "access_codes", code));
    if (window.location.hash === "#admin") return false;

    if (!codeSnap.exists() || codeSnap.data().active !== true) {
      if (!silent) showGateWrongCode();
      else {
        try {
          window.localStorage.removeItem(STORAGE_CODE_KEY);
        } catch (_) {}
        showGateForm();
      }
      return false;
    }

    await setDoc(
      doc(db, "sessions", auth.currentUser.uid),
      { code, updatedAt: serverTimestamp() },
      { merge: true }
    );
    if (window.location.hash === "#admin") return false;

    verifiedGroupCode = code;
    sessionUid = auth.currentUser.uid;
    gateUnlocked = true;
    testerViewActive = false;
    testerBanner.classList.add("hidden");

    try {
      window.localStorage.setItem(STORAGE_CODE_KEY, code);
    } catch (_) {}

    bootLoader.classList.add("hidden");
    gateView.classList.add("hidden");
    adminView.classList.add("hidden");
    publicView.classList.remove("hidden");
    document.title = CFG.baslik || "Bana Sor";
    syncVisitorPanelsDOM(false);

    await loadVisitorAll();
    return true;
  } catch (err) {
    console.error(err);
    if (window.location.hash === "#admin") return false;
    if (!silent) {
      if (err && err.code === "permission-denied") {
        showGateWrongCode();
      } else {
        gateSubmitBtn.disabled = false;
        gateCheckingMsg.classList.add("hidden");
        showToast("Bağlantı hatası. İnternetini kontrol edip tekrar dene.");
      }
    } else {
      showGateForm();
    }
    return false;
  } finally {
    verifyingAccess = false;
  }
}

$("gateForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  await verifyAndUnlock(gateCodeInput.value, false);
});

$("gateRetryBtn").addEventListener("click", () => {
  gateCodeInput.value = "";
  showGateForm();
  gateCodeInput.focus();
});

/* ==========================================================================
   8. ZİYARETÇİ SEKMELERİ, TESTER ŞERİDİ & SORU GÖNDERİMİ
   ========================================================================== */
function isVisitorTabActive(tab) {
  return !publicView.classList.contains("hidden") && !visitorSettingsOpen && visitorTab === tab;
}

function markMyAnswersSeen() {
  const answeredIds = myQuestionsCache
    .filter((i) => i.status === "answered" && i.answer)
    .map((i) => i.id);

  if (testerViewActive) {
    markTesterMyAnswersSeen(answeredIds);
  } else {
    let changed = false;
    answeredIds.forEach((id) => {
      if (!seenMyAnswerIds.has(id)) {
        seenMyAnswerIds.add(id);
        changed = true;
      }
    });
    if (changed) writeLocalIdSet(STORAGE_SEEN_MY_ANS_KEY, seenMyAnswerIds);
  }
  setDockBadge(vAnsweredBadge, 0);
}

function markPublicAnswersSeen() {
  const pubIds = publicQuestionsCache.map((i) => i.id);
  if (testerViewActive) {
    markTesterPublicSeen(pubIds);
  } else {
    let changed = false;
    pubIds.forEach((id) => {
      if (!seenPublicIds.has(id)) {
        seenPublicIds.add(id);
        changed = true;
      }
    });
    if (changed) writeLocalIdSet(STORAGE_SEEN_PUB_KEY, seenPublicIds);
  }
  setDockBadge(vPublicBadge, 0);
}

function setVisitorSettingsOpen(open, animate = true) {
  visitorSettingsOpen = Boolean(open);
  if (visitorSettingsOpen) writeSession(SESSION_VISITOR_SETTINGS_KEY, "1");
  else removeSession(SESSION_VISITOR_SETTINGS_KEY);

  syncVisitorPanelsDOM(animate);
  if (visitorSettingsOpen && window.scrollY > 20) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

visitorSettingsBtn.addEventListener("click", () => setVisitorSettingsOpen(!visitorSettingsOpen));
visitorSettingsBackBtn.addEventListener("click", () => setVisitorSettingsOpen(false));
document.querySelectorAll(".open-visitor-settings-link").forEach((btn) => {
  btn.addEventListener("click", () => setVisitorSettingsOpen(true));
});

function switchVisitorTab(tab) {
  if (!VALID_VISITOR_TABS.has(tab)) return;
  if (tab === visitorTab && !visitorSettingsOpen) {
    if (tab === "pending") refreshElapsedLabels(pendingList);
    else if (tab === "answered") markMyAnswersSeen();
    else if (tab === "public") markPublicAnswersSeen();
    if (window.scrollY > 20) window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  visitorTab = tab;
  writeSession(SESSION_VISITOR_TAB_KEY, tab);
  visitorSettingsOpen = false;
  removeSession(SESSION_VISITOR_SETTINGS_KEY);

  syncVisitorPanelsDOM(true);

  if (tab === "pending") refreshElapsedLabels(pendingList);
  else if (tab === "answered") markMyAnswersSeen();
  else if (tab === "public") markPublicAnswersSeen();

  if (window.scrollY > 40) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

vTabAsk.addEventListener("click", () => switchVisitorTab("ask"));
vTabPending.addEventListener("click", () => switchVisitorTab("pending"));
vTabAnswered.addEventListener("click", () => switchVisitorTab("answered"));
vTabPublic.addEventListener("click", () => switchVisitorTab("public"));

function setVisitorAnsweredFilter(filter) {
  if (filter === visitorAnsweredFilter) return;
  visitorAnsweredFilter = filter;
  ansFilterAll.classList.toggle("active", filter === "all");
  ansFilterAll.setAttribute("aria-pressed", String(filter === "all"));
  ansFilterPrivate.classList.toggle("active", filter === "private");
  ansFilterPrivate.setAttribute("aria-pressed", String(filter === "private"));
  ansFilterPublic.classList.toggle("active", filter === "public");
  ansFilterPublic.setAttribute("aria-pressed", String(filter === "public"));
  ansFilterFav.classList.toggle("fav-active", filter === "favorites");
  ansFilterFav.setAttribute("aria-pressed", String(filter === "favorites"));
  renderMyQuestions();
}

ansFilterAll.addEventListener("click", () => setVisitorAnsweredFilter("all"));
ansFilterPrivate.addEventListener("click", () => setVisitorAnsweredFilter("private"));
ansFilterPublic.addEventListener("click", () => setVisitorAnsweredFilter("public"));
ansFilterFav.addEventListener("click", () => setVisitorAnsweredFilter("favorites"));

mySortBtn.addEventListener("click", () => {
  mySortDir = mySortDir === "desc" ? "asc" : "desc";
  mySortBtn.textContent = mySortDir === "desc" ? "En yeni ↓" : "En eski ↑";
  renderMyQuestions();
});

publicSortBtn.addEventListener("click", () => {
  publicSortDir = publicSortDir === "desc" ? "asc" : "desc";
  publicSortBtn.textContent = publicSortDir === "desc" ? "En yeni ↓" : "En eski ↑";
  renderPublicQuestions();
});

publicPinToggleBtn.addEventListener("click", () => {
  publicPinOnTop = !publicPinOnTop;
  publicPinToggleBtn.classList.toggle("soft-active", publicPinOnTop);
  publicPinToggleBtn.setAttribute("aria-pressed", String(publicPinOnTop));
  publicPinToggleText.textContent = publicPinOnTop ? "Sabitler: Açık" : "Sabitler: Kapalı";
  renderPublicQuestions();
});

publicFavToggleBtn.addEventListener("click", () => {
  publicFavOnly = !publicFavOnly;
  publicFavToggleBtn.classList.toggle("fav-active", publicFavOnly);
  publicFavToggleBtn.setAttribute("aria-pressed", String(publicFavOnly));
  renderPublicQuestions();
});

function handleVisitorFavClick(e) {
  const btn = e.target.closest(".v-fav-btn");
  if (!btn) return;
  const id = btn.getAttribute("data-id");
  if (id) toggleActiveVisitorFav(id);
}

answeredList.addEventListener("click", handleVisitorFavClick);
publicList.addEventListener("click", handleVisitorFavClick);

questionInput.addEventListener("input", updateCharCounter);

function setVisibility(mode) {
  selectedVisibility = mode === "public" ? "public" : "private";
  visPrivateBtn.classList.toggle("active", selectedVisibility === "private");
  visPrivateBtn.setAttribute("aria-pressed", String(selectedVisibility === "private"));
  visPublicBtn.classList.toggle("active", selectedVisibility === "public");
  visPublicBtn.setAttribute("aria-pressed", String(selectedVisibility === "public"));
  visHint.textContent =
    selectedVisibility === "private"
      ? "Cevabı sadece sen görebilirsin."
      : "Cevaplayınca herkes görebilir.";
}

visPrivateBtn.addEventListener("click", () => setVisibility("private"));
visPublicBtn.addEventListener("click", () => setVisibility("public"));

$("copyLinkBtn").addEventListener("click", async () => {
  if (testerViewActive) {
    showToast("Tester Modu'nda kişisel link devre dışı.");
    return;
  }
  const link = getPersonalLink();
  try {
    await navigator.clipboard.writeText(link);
    showToast("Link kopyalandı.");
  } catch (_) {
    window.prompt("Kişisel linkin:", link);
  }
});

function startCooldown(seconds) {
  let left = Math.min(COOLDOWN_SEC, Math.max(1, Math.ceil(Number(seconds) || COOLDOWN_SEC)));
  submitBtn.disabled = true;
  submitBtn.textContent = `${left} sn bekle`;
  clearInterval(cooldownInterval);
  cooldownInterval = setInterval(() => {
    left -= 1;
    if (left <= 0) resetCooldown();
    else submitBtn.textContent = `${left} sn bekle`;
  }, 1000);
}

function handleVisitorPermissionError(err) {
  if (!testerViewActive && err && err.code === "permission-denied") {
    showGateWrongCode();
    return true;
  }
  return false;
}

submitBtn.addEventListener("click", async () => {
  const text = questionInput.value.trim();
  if (text.length < 2) {
    showToast("En az 2 karakter yaz.");
    return;
  }

  /* Tester Modu: tamamen yerel kayıt, sıfır Firestore yazması, bekleme yok */
  if (testerViewActive) {
    const added = addTesterQuestion(text, selectedVisibility, MAX_LEN);
    if (!added) {
      showToast("En az 2 karakter yaz.");
      return;
    }
    testerAskedInSession = true;
    questionInput.value = "";
    updateCharCounter();
    showToast("Test sorusu eklendi (yerel).");
    await loadMyQuestions();
    switchVisitorTab("pending");
    return;
  }

  if (!db || !auth || !auth.currentUser || !verifiedGroupCode) return;

  submitBtn.disabled = true;
  submitBtn.textContent = "Gönderiliyor...";

  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    const qRef = doc(collection(db, "inboxes", askerToken, "questions"));

    batch.set(qRef, {
      question: text,
      visibilityPref: selectedVisibility,
      status: "pending",
      answer: "",
      isPublic: false,
      createdAt: now,
      answeredAt: null,
      askerToken,
      groupCode: verifiedGroupCode
    });

    batch.update(doc(db, "sessions", auth.currentUser.uid), {
      lastAskAt: now
    });

    await batch.commit();

    startCooldown(COOLDOWN_SEC);
    questionInput.value = "";
    updateCharCounter();
    showToast("Gönderildi.");
    await loadMyQuestions();
    switchVisitorTab("pending");
  } catch (err) {
    console.error(err);
    submitBtn.disabled = false;
    submitBtn.textContent = "Gönder";

    if (err && err.code === "permission-denied") {
      try {
        const [codeSnap, sSnap, sessSnap] = await Promise.all([
          getDoc(doc(db, "access_codes", verifiedGroupCode)),
          getDoc(doc(db, "site_config", "settings")),
          getDoc(doc(db, "sessions", auth.currentUser.uid))
        ]);
        if (!codeSnap.exists() || codeSnap.data().active !== true) {
          showGateWrongCode();
          return;
        }
        if (sSnap.exists() && sSnap.data().acceptingQuestions === false) {
          await loadVisitorSiteSettings();
          showToast("Şu an yeni soru alımı kapalı.");
          return;
        }
        if (
          sessSnap.exists() &&
          sessSnap.data().lastAskAt &&
          typeof sessSnap.data().lastAskAt.toMillis === "function"
        ) {
          const elapsedSec = Math.floor((Date.now() - sessSnap.data().lastAskAt.toMillis()) / 1000);
          if (elapsedSec < COOLDOWN_SEC) {
            const remain = Math.min(COOLDOWN_SEC, Math.max(1, COOLDOWN_SEC - elapsedSec));
            showToast(`Yeni soru için ${remain} sn bekle.`);
            startCooldown(remain);
            return;
          }
        }
        showToast(`Yeni soru göndermek için ${COOLDOWN_SEC} sn beklemen gerekiyor.`);
        return;
      } catch (innerErr) {
        if (handleVisitorPermissionError(innerErr)) return;
      }
      showGateWrongCode();
    } else if (err && err.code === "not-found") {
      showGateForm();
      showToast("Oturum yenilenmeli, kodu tekrar gir.");
    } else {
      showToast("Gönderilemedi. Bağlantını kontrol et.");
    }
  }
});

/* Tester şeridi butonları */
testerClosedToggleBtn.addEventListener("click", () => {
  if (!testerViewActive) return;
  const next = !isTesterClosedPreview();
  setTesterClosedPreview(next);
  applyVisitorAskFormVisibility();
  showToast(next ? "Kapalı görünüm önizlemesi açık." : "Normal görünüme dönüldü.");
});

testerResetBtn.addEventListener("click", async () => {
  if (!testerViewActive) return;
  const confirmed = await openConfirmModal({
    title: "Test Verilerini Sıfırla",
    message: "Tüm test soruları, test favorileri ve okunmamış kayıtları silinecek. Sıfır kullanıcı haline dönülsün mü?",
    okText: "Sıfırla",
    danger: true
  });
  if (!confirmed) return;

  resetAllTesterData({ keepActive: true });
  clearTesterDrafts();
  adminTesterFavIds = new Set();
  testerAskedInSession = false;
  questionInput.value = "";
  updateCharCounter();
  setVisibility("private");
  resetVisitorFilters();
  applyVisitorAskFormVisibility();
  await loadVisitorAll();
  showToast("Test verileri sıfırlandı.");
});

testerExitBtn.addEventListener("click", () => {
  exitTesterView();
});

async function enterTesterView({ restoreTab = false } = {}) {
  if (!adminAuthorized) return;
  closePngModal();
  resetCooldown();
  testerViewActive = true;
  if (!restoreTab) {
    testerAskedInSession = false;
    setTesterModeActive(true);
    questionInput.value = "";
    updateCharCounter();
    setVisibility("private");
    resetVisitorFilters();
    visitorTab = "ask";
    visitorSettingsOpen = false;
    writeSession(SESSION_VISITOR_TAB_KEY, "ask");
    removeSession(SESSION_VISITOR_SETTINGS_KEY);
  }

  bootLoader.classList.add("hidden");
  gateView.classList.add("hidden");
  adminView.classList.add("hidden");
  publicView.classList.remove("hidden");
  testerBanner.classList.remove("hidden");
  document.title = `Tester · ${CFG.baslik || "Bana Sor"}`;

  syncVisitorPanelsDOM(!restoreTab);
  applyVisitorAskFormVisibility();
  await loadVisitorAll();
}

function exitTesterView() {
  testerViewActive = false;
  setTesterModeActive(false);
  testerBanner.classList.add("hidden");
  publicView.classList.add("hidden");
  adminView.classList.remove("hidden");
  document.title = "Yönetici";

  rebuildAdminCombinedItems();
  const targetSection = testerAskedInSession ? "pending" : adminSection;
  testerAskedInSession = false;
  switchAdminSection(targetSection, true);
  syncDockLayout();
}

/* ==========================================================================
   9. ZİYARETÇİ VERİ YÜKLEME & 3 KATMANLI KART ÇİZİMİ
   ========================================================================== */
async function loadVisitorSiteSettings() {
  if (!db) return false;
  try {
    const snap = await getDoc(doc(db, "site_config", "settings"));
    realSiteAccepting = !snap.exists() || snap.data().acceptingQuestions !== false;
    realSiteClosedMsg = (snap.exists() && snap.data().closedMessage) || CFG.kapaliMesaj || "";
    applyVisitorAskFormVisibility();
    return true;
  } catch (err) {
    console.error(err);
    handleVisitorPermissionError(err);
    return false;
  }
}

function renderAnsweredQaCard(item, showVisibilityLabel, highlightPin) {
  const favSet = getActiveVisitorFavSet();
  const isPinned = Boolean(item.isPublic && item.pinned);
  const isFav = favSet.has(item.id);

  const pinHtml =
    isPinned && highlightPin
      ? `<span class="pin-label">${PIN_SVG}<span>Sabit</span></span>`
      : "";
  const visHtml = showVisibilityLabel
    ? item.isPublic
      ? `<span>Herkese açık</span>`
      : `<span>Sana özel</span>`
    : "";
  const leftHtml =
    pinHtml || visHtml
      ? `<span class="qa-meta-left">${pinHtml}${visHtml}</span>`
      : `<span class="qa-meta-left"></span>`;

  const favBtnHtml =
    `<button type="button" class="fav-icon-btn v-fav-btn ${isFav ? "is-fav" : ""}" ` +
    `data-id="${escapeHtml(item.id)}" aria-pressed="${isFav}" ` +
    `aria-label="${isFav ? "Favorilerden çıkar" : "Favorilere ekle"}" ` +
    `title="${isFav ? "Favorilerden çıkar" : "Favorilere ekle"}">${STAR_SVG}</button>`;

  return (
    `<article class="qa-card ${isPinned && highlightPin ? "is-pinned" : ""}">` +
      `<div class="qa-head">` +
        leftHtml +
        `<span class="qa-meta-right"><span>${escapeHtml(formatDate(item.answeredAt || item.createdAt))}</span>${favBtnHtml}</span>` +
      `</div>` +
      `<div class="qa-q-box">` +
        `<p class="qa-q-text">${escapeHtml(item.question)}</p>` +
      `</div>` +
      `<div class="qa-bottom">` +
        `<div class="qa-a-text">${escapeHtml(item.answer)}</div>` +
      `</div>` +
    `</article>`
  );
}

function renderMyQuestions() {
  const favSet = getActiveVisitorFavSet();
  const seenSet = getActiveSeenMySet();

  const pendingItems = myQuestionsCache
    .filter((i) => !(i.status === "answered" && i.answer))
    .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));

  const answeredItems = myQuestionsCache.filter((i) => i.status === "answered" && i.answer);
  const privateAnswered = answeredItems.filter((i) => !i.isPublic);
  const publicAnswered = answeredItems.filter((i) => Boolean(i.isPublic));
  const favAnswered = answeredItems.filter((i) => favSet.has(i.id));

  setDockBadge(vPendingBadge, pendingItems.length);

  if (isVisitorTabActive("answered")) {
    markMyAnswersSeen();
  } else {
    const unseenMyCount = answeredItems.filter((i) => !seenSet.has(i.id)).length;
    setDockBadge(vAnsweredBadge, unseenMyCount);
  }

  myAnsweredControls.classList.toggle("hidden", answeredItems.length === 0);
  setOptionalCount($("ansAllCount"), answeredItems.length);
  setOptionalCount($("ansPrivateCount"), privateAnswered.length);
  setOptionalCount($("ansPublicCount"), publicAnswered.length);
  setOptionalCount($("ansFavCount"), favAnswered.length);

  if (!pendingItems.length) {
    pendingList.innerHTML = `<div class="empty-state">Bekleyen soru yok.</div>`;
  } else {
    pendingList.innerHTML = pendingItems
      .map((item) => {
        const prefLabel = item.visibilityPref === "public" ? "Herkese açık" : "Özel";
        const createdMs = tsMillis(item.createdAt);
        return (
          `<article class="qa-card">` +
            `<div class="qa-head">` +
              `<span class="qa-meta-left"><span>${prefLabel}</span></span>` +
              `<span class="qa-meta-right"><span data-elapsed-ms="${createdMs}" title="${escapeHtml(formatDate(item.createdAt))}">${escapeHtml(formatElapsedMs(createdMs))}</span></span>` +
            `</div>` +
            `<div class="qa-q-box">` +
              `<p class="qa-q-text">${escapeHtml(item.question)}</p>` +
            `</div>` +
          `</article>`
        );
      })
      .join("");
  }

  let filteredAnswered = answeredItems.slice();
  if (visitorAnsweredFilter === "private") filteredAnswered = privateAnswered.slice();
  else if (visitorAnsweredFilter === "public") filteredAnswered = publicAnswered.slice();
  else if (visitorAnsweredFilter === "favorites") filteredAnswered = favAnswered.slice();

  filteredAnswered.sort((a, b) => {
    const diff = tsMillis(b.answeredAt || b.createdAt) - tsMillis(a.answeredAt || a.createdAt);
    return mySortDir === "desc" ? diff : -diff;
  });

  if (!filteredAnswered.length) {
    const emptyMsg =
      answeredItems.length === 0
        ? "Henüz cevap yok."
        : visitorAnsweredFilter === "private"
          ? "Özel cevap yok."
          : visitorAnsweredFilter === "public"
            ? "Herkese açık cevap yok."
            : visitorAnsweredFilter === "favorites"
              ? "Favorilediğin bir cevap yok."
              : "Henüz cevap yok.";
    answeredList.innerHTML = `<div class="empty-state">${emptyMsg}</div>`;
  } else {
    answeredList.innerHTML = filteredAnswered
      .map((item) => renderAnsweredQaCard(item, true, true))
      .join("");
  }
}

function renderPublicQuestions() {
  const favSet = getActiveVisitorFavSet();
  const seenSet = getActiveSeenPublicSet();

  const totalCount = publicQuestionsCache.length;
  const favCount = publicQuestionsCache.filter((i) => favSet.has(i.id)).length;

  if (isVisitorTabActive("public")) {
    markPublicAnswersSeen();
  } else {
    const unseenPubCount = publicQuestionsCache.filter((i) => !seenSet.has(i.id)).length;
    setDockBadge(vPublicBadge, unseenPubCount);
  }

  setOptionalCount(publicFavCountEl, favCount);
  publicControls.classList.toggle("hidden", totalCount === 0);

  let items = publicQuestionsCache.slice();
  if (publicFavOnly) {
    items = items.filter((i) => favSet.has(i.id));
  }

  items.sort((a, b) => {
    if (publicPinOnTop) {
      const ap = a.pinned ? 1 : 0;
      const bp = b.pinned ? 1 : 0;
      if (ap !== bp) return bp - ap;
      if (ap === 1) {
        const pDiff = tsMillis(b.pinnedAt) - tsMillis(a.pinnedAt);
        if (pDiff !== 0) return pDiff;
      }
    }
    const diff = tsMillis(b.answeredAt || b.createdAt) - tsMillis(a.answeredAt || a.createdAt);
    return publicSortDir === "desc" ? diff : -diff;
  });

  if (!items.length) {
    publicList.innerHTML = `<div class="empty-state">${
      publicFavOnly && totalCount > 0
        ? "Favorilediğin bir cevap yok."
        : "Henüz yayınlanan cevap yok."
    }</div>`;
    return;
  }

  publicList.innerHTML = items
    .map((item) => renderAnsweredQaCard(item, false, publicPinOnTop))
    .join("");
}

async function loadMyQuestions() {
  if (testerViewActive) {
    myQuestionsCache = getTesterQuestions();
    const validAnsIds = new Set(
      myQuestionsCache.filter((i) => i.status === "answered" && i.answer).map((i) => i.id)
    );
    pruneTesterSeenMy(validAnsIds);
    renderMyQuestions();
    return true;
  }

  if (!db) return false;
  pendingList.innerHTML = `<div class="empty-state">Yükleniyor...</div>`;
  answeredList.innerHTML = `<div class="empty-state">Yükleniyor...</div>`;
  try {
    const snap = await getDocs(collection(db, "inboxes", askerToken, "questions"));
    myQuestionsCache = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const validAnsIds = new Set(
      myQuestionsCache.filter((i) => i.status === "answered" && i.answer).map((i) => i.id)
    );
    pruneLocalIdSet(STORAGE_SEEN_MY_ANS_KEY, seenMyAnswerIds, validAnsIds);
    renderMyQuestions();
    return true;
  } catch (err) {
    console.error(err);
    if (!handleVisitorPermissionError(err)) {
      pendingList.innerHTML = `<div class="empty-state">Yüklenemedi.</div>`;
      answeredList.innerHTML = `<div class="empty-state">Yüklenemedi.</div>`;
    }
    return false;
  }
}

async function loadPublicQuestions() {
  if (!db) return false;
  publicList.innerHTML = `<div class="empty-state">Yükleniyor...</div>`;
  try {
    const snap = await getDocs(collection(db, "public_qa"));
    const realPub = snap.docs.map((d) => ({ id: d.id, isPublic: true, ...d.data() }));
    publicQuestionsCache = testerViewActive
      ? [...getTesterPublicQuestions(), ...realPub]
      : realPub;

    const validPubIds = new Set(publicQuestionsCache.map((i) => i.id));
    if (testerViewActive) {
      pruneTesterSeenPublic(validPubIds);
    } else {
      pruneLocalIdSet(STORAGE_SEEN_PUB_KEY, seenPublicIds, validPubIds);
    }
    renderPublicQuestions();
    return true;
  } catch (err) {
    console.error(err);
    if (!handleVisitorPermissionError(err)) {
      publicList.innerHTML = `<div class="empty-state">Yüklenemedi.</div>`;
    }
    return false;
  }
}

async function loadVisitorAll() {
  if (isRefreshingVisitor) return false;
  isRefreshingVisitor = true;
  refreshBtn.disabled = true;
  refreshBtn.classList.add("spinning");
  try {
    const [sOk, mOk, pOk] = await Promise.all([
      loadVisitorSiteSettings(),
      loadMyQuestions(),
      loadPublicQuestions()
    ]);

    if (mOk && pOk) {
      const allKnownIds = new Set([
        ...myQuestionsCache.filter((i) => i.status === "answered" && i.answer).map((i) => i.id),
        ...publicQuestionsCache.map((i) => i.id)
      ]);
      const pruned = testerViewActive
        ? pruneTesterVisitorFavs(allKnownIds)
        : pruneLocalIdSet(STORAGE_VISITOR_FAVS_KEY, visitorFavIds, allKnownIds);
      if (pruned) {
        renderMyQuestions();
        renderPublicQuestions();
      }
    }
    return sOk && mOk && pOk;
  } finally {
    isRefreshingVisitor = false;
    refreshBtn.disabled = false;
    refreshBtn.classList.remove("spinning");
  }
}

refreshBtn.addEventListener("click", async () => {
  if (isRefreshingVisitor) return;
  const ok = await loadVisitorAll();
  if (ok) showToast("Yenilendi.");
});

/* ==========================================================================
   10. PNG ÖNİZLEME & ÜRETİM (YALNIZCA ADMİN)
   ========================================================================== */
let pngModalItem = null;
let pngModalCanvas = null;
let pngRenderSeq = 0;

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function wrapCanvasText(ctx, text, maxWidth) {
  const normalized = String(text || "").replace(/\t/g, "  ").trim();
  const paragraphs = normalized.split(/\r?\n/);
  const lines = [];
  paragraphs.forEach((para) => {
    if (!para.trim()) {
      lines.push("");
      return;
    }
    const words = para.split(" ");
    let current = "";
    words.forEach((word) => {
      const testLine = current ? `${current} ${word}` : word;
      if (ctx.measureText(testLine).width <= maxWidth) {
        current = testLine;
      } else {
        if (current) lines.push(current);
        if (ctx.measureText(word).width <= maxWidth) {
          current = word;
        } else {
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        }
      }
    });
    if (current) lines.push(current);
  });
  return lines.length ? lines : [""];
}

async function renderAnswerCardCanvas(item, theme) {
  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]);
    }
  } catch (_) {}

  const isDark = theme === "dark";
  const palette = isDark
    ? {
        bg: "#121110",
        cardTop: "#24211e",
        cardBottom: "#1b1917",
        divider: "#302c27",
        border: "#36312c",
        accent: "#d97757",
        qText: "#e8e2d7",
        aText: "#f6f3ed",
        footer: "#8b8378"
      }
    : {
        bg: "#efeeea",
        cardTop: "#f7f6f2",
        cardBottom: "#ffffff",
        divider: "#e1dfd9",
        border: "#d5d2ca",
        accent: "#a84a2e",
        qText: "#312d29",
        aText: "#181513",
        footer: "#77726a"
      };

  const serifStack = '"Newsreader", Georgia, "Times New Roman", serif';
  const sansStack = '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  const qRaw = String(item.question || "").trim();
  const aRaw = String(item.answer || "").trim();
  const maxChars = Math.max(qRaw.length, aRaw.length);
  const totalChars = qRaw.length + aRaw.length;
  const qBreaks = (qRaw.match(/\n/g) || []).length;
  const aBreaks = (aRaw.match(/\n/g) || []).length;
  const hasMultiLines = qBreaks >= 2 || aBreaks >= 2 || /\n\s*\n/.test(qRaw) || /\n\s*\n/.test(aRaw);

  let qSize, qLineH, aSize, aLineH, centered;
  if (totalChars <= 55 && !hasMultiLines && qBreaks === 0 && aBreaks === 0) {
    qSize = 60; qLineH = 78;
    aSize = 64; aLineH = 82;
    centered = true;
  } else if (totalChars <= 165 && maxChars <= 120 && !hasMultiLines) {
    qSize = 48; qLineH = 64;
    aSize = 46; aLineH = 64;
    centered = true;
  } else if (totalChars <= 340) {
    qSize = 40; qLineH = 56;
    aSize = 38; aLineH = 54;
    centered = false;
  } else {
    qSize = 35; qLineH = 49;
    aSize = 33; aLineH = 48;
    centered = false;
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  const W = 1080;
  const sidePad = 82;
  const cardW = W - sidePad * 2;
  const cardRadius = 30;
  const innerPadX = 72;
  const innerW = cardW - innerPadX * 2;

  const qFont = `500 ${qSize}px ${serifStack}`;
  const aFont = `600 ${aSize}px ${sansStack}`;

  ctx.font = qFont;
  const qLines = wrapCanvasText(ctx, qRaw, innerW);

  ctx.font = aFont;
  const aLines = wrapCanvasText(ctx, aRaw, innerW);

  const qTextBlockH = qLines.length * qLineH;
  const aTextBlockH = aLines.length * aLineH;

  const minTopH = centered ? 248 : 208;
  const minBotH = centered ? 258 : 218;

  const topH = Math.max(minTopH, 114 + qTextBlockH + 56);
  const botH = Math.max(minBotH, 66 + aTextBlockH + 66);
  const cardH = topH + botH;

  const footerCenterOffset = 54;
  const groupH = cardH + footerCenterOffset + 12;
  const H = Math.max(1080, groupH + 176);
  const cardX = sidePad;
  const cardY = Math.round((H - groupH) / 2);

  canvas.width = W;
  canvas.height = H;

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.clip();

  ctx.fillStyle = palette.cardTop;
  ctx.fillRect(cardX, cardY, cardW, topH);

  ctx.fillStyle = palette.cardBottom;
  ctx.fillRect(cardX, cardY + topH, cardW, botH);

  ctx.fillStyle = palette.divider;
  ctx.fillRect(cardX, cardY + topH, cardW, 2);

  ctx.fillStyle = palette.accent;
  ctx.fillRect(cardX, cardY, cardW, 8);
  ctx.restore();

  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  ctx.textBaseline = "middle";
  const textX = centered ? W / 2 : cardX + innerPadX;
  ctx.textAlign = centered ? "center" : "left";

  ctx.fillStyle = palette.accent;
  ctx.font = `700 19px ${sansStack}`;
  ctx.fillText((CFG.baslik || "BANA SOR").toLocaleUpperCase("tr-TR"), textX, cardY + 54);

  const qZoneTop = cardY + 86;
  const qZoneH = topH - 86 - 26;
  const qFirstY = qZoneTop + qZoneH / 2 - ((qLines.length - 1) * qLineH) / 2;

  ctx.fillStyle = palette.qText;
  ctx.font = qFont;
  qLines.forEach((line, idx) => {
    ctx.fillText(line, textX, qFirstY + idx * qLineH);
  });

  const aZoneTop = cardY + topH;
  const aFirstY = aZoneTop + botH / 2 - ((aLines.length - 1) * aLineH) / 2;

  ctx.fillStyle = palette.aText;
  ctx.font = aFont;
  aLines.forEach((line, idx) => {
    ctx.fillText(line, textX, aFirstY + idx * aLineH);
  });

  const dateStr = formatDate(item.answeredAt || item.createdAt);
  ctx.textAlign = "center";
  ctx.fillStyle = palette.footer;
  ctx.font = `500 22px ${sansStack}`;
  ctx.fillText(dateStr, W / 2, cardY + cardH + footerCenterOffset);

  return canvas;
}

async function refreshPngModalPreview() {
  if (!pngModalItem) return;
  const seq = ++pngRenderSeq;
  const targetItem = pngModalItem;
  const targetTheme = currentCardTheme;

  pngDownloadBtn.disabled = true;
  pngDownloadBtn.textContent = "Hazırlanıyor...";

  try {
    const rendered = await renderAnswerCardCanvas(targetItem, targetTheme);
    if (seq !== pngRenderSeq || !pngModalItem) return;
    pngModalCanvas = rendered;
    pngPreviewImg.src = rendered.toDataURL("image/png");
  } catch (err) {
    console.error(err);
    if (seq === pngRenderSeq) showToast("Önizleme oluşturulamadı.");
  } finally {
    if (seq === pngRenderSeq) {
      pngDownloadBtn.disabled = !pngModalCanvas;
      pngDownloadBtn.textContent = "PNG olarak indir";
    }
  }
}

async function openPngModal(item) {
  pngModalItem = item;
  pngModalCanvas = null;
  pngPreviewImg.removeAttribute("src");
  pngModal.classList.remove("hidden");
  syncModalBodyClass();
  await refreshPngModalPreview();
}

function closePngModal() {
  pngRenderSeq += 1;
  pngModal.classList.add("hidden");
  syncModalBodyClass();
  pngModalItem = null;
  pngModalCanvas = null;
  pngPreviewImg.removeAttribute("src");
}

pngModalCloseBtn.addEventListener("click", closePngModal);
pngModal.addEventListener("click", (e) => {
  if (e.target === pngModal) closePngModal();
});

pngThemeLightBtn.addEventListener("click", async () => {
  if (currentCardTheme === "light") return;
  applyCardTheme("light");
  await refreshPngModalPreview();
});

pngThemeDarkBtn.addEventListener("click", async () => {
  if (currentCardTheme === "dark") return;
  applyCardTheme("dark");
  await refreshPngModalPreview();
});

pngDownloadBtn.addEventListener("click", async () => {
  if (!pngModalItem || !pngModalCanvas) return;
  const itemRef = pngModalItem;
  const canvasRef = pngModalCanvas;
  pngDownloadBtn.disabled = true;
  const safeId = String(itemRef.id || "kart").slice(0, 6);
  const filename = `cevap-${new Date().toISOString().slice(0, 10)}-${safeId}.png`;

  await new Promise((resolve) => {
    if (typeof canvasRef.toBlob === "function") {
      canvasRef.toBlob((blob) => {
        if (!blob) {
          showToast("Görsel oluşturulamadı.");
          resolve();
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        showToast("PNG indirildi.");
        resolve();
      }, "image/png");
    } else {
      const a = document.createElement("a");
      a.href = canvasRef.toDataURL("image/png");
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast("PNG indirildi.");
      resolve();
    }
  });

  if (pngModalItem === itemRef && pngModalCanvas) {
    pngDownloadBtn.disabled = false;
  }
});

/* ==========================================================================
   11. YÖNETİCİ PANELİ (VERİ YÜKLEME, FİLTRELER, FAVORİLER, KARTLAR)
   ========================================================================== */
function updateAdminHeader() {
  const titles = {
    pending: "Bekleyenler",
    answered: "Cevaplananlar",
    groups: "Gruplar",
    settings: "Ayarlar"
  };
  adminTitleEl.textContent = titles[adminSection] || "Bekleyenler";
}

function isAdminFavorite(id) {
  return isTesterItem(id) ? adminTesterFavIds.has(id) : adminRealFavIds.has(id);
}

function buildAdminFavsDocPayload(sourceSet = adminRealFavIds) {
  const validRealIds = new Set(adminRealItems.map((i) => i.id));
  const cleanIds = Array.from(sourceSet).filter((id) => validRealIds.has(id));
  return {
    archived: true,
    system: true,
    favIds: cleanIds,
    updatedAt: serverTimestamp()
  };
}

async function flushAdminFavorites() {
  if (!db || !auth || !auth.currentUser || auth.currentUser.isAnonymous) return;
  if (adminFavSyncInFlight) {
    adminFavSyncDirty = true;
    return;
  }

  adminFavSyncInFlight = true;
  let syncFailed = false;
  try {
    do {
      adminFavSyncDirty = false;
      await setDoc(doc(db, "admin_code_meta", ADMIN_FAVS_DOC_ID), buildAdminFavsDocPayload());
    } while (adminFavSyncDirty);
  } catch (err) {
    console.error(err);
    syncFailed = true;
    showToast("Favori kaydedilemedi.");
  } finally {
    adminFavSyncInFlight = false;
  }

  if (syncFailed) {
    await loadAdminAll(false);
  }
}

function updateAdminFavCountBadge() {
  const showingPending = adminSection !== "answered";
  const favCountInTab = adminItems.filter(
    (item) =>
      (showingPending ? item.status !== "answered" : item.status === "answered") &&
      isAdminFavorite(item.id)
  ).length;
  setOptionalCount(adminFavCountEl, favCountInTab);
}

function toggleAdminFavorite(id, cardEl) {
  if (!id) return;
  let added = false;

  if (isTesterItem(id)) {
    const res = toggleTesterAdminFav(id);
    if (res === null) return;
    added = res;
    adminTesterFavIds = getTesterAdminFavIds();
    clearTesterDataAdminBtn.classList.toggle("hidden", !hasTesterData());
  } else {
    added = !adminRealFavIds.has(id);
    if (added) adminRealFavIds.add(id);
    else adminRealFavIds.delete(id);
  }

  if (adminFavOnly) {
    renderAdminQuestions();
  } else {
    updateAdminFavCountBadge();
    if (cardEl) {
      const btn = cardEl.querySelector(".a-fav-btn");
      if (btn) {
        btn.classList.toggle("is-fav", added);
        btn.setAttribute("aria-pressed", String(added));
        const lbl = added ? "Favorilerinden çıkar" : "Favorilerine ekle";
        btn.setAttribute("aria-label", lbl);
        btn.setAttribute("title", lbl);
      }
      const tagGroup = cardEl.querySelector(".tag-group");
      if (tagGroup) {
        const existingTag = tagGroup.querySelector(".tag-fav");
        if (added && !existingTag) {
          const span = document.createElement("span");
          span.className = "tag tag-fav";
          span.innerHTML = `${STAR_SVG}<span>Favori</span>`;
          const testTag = tagGroup.querySelector(".tag-test");
          if (testTag && testTag.nextSibling) {
            tagGroup.insertBefore(span, testTag.nextSibling);
          } else if (testTag) {
            tagGroup.appendChild(span);
          } else {
            tagGroup.prepend(span);
          }
        } else if (!added && existingTag) {
          existingTag.remove();
        }
      }
    }
  }

  showToast(added ? "Favorilerine eklendi." : "Favorilerinden çıkarıldı.");
  if (!isTesterItem(id)) {
    flushAdminFavorites();
  }
}

function rebuildAdminCombinedItems() {
  const testerList = getTesterQuestions();
  adminTesterFavIds = getTesterAdminFavIds();
  adminItems = [...testerList, ...adminRealItems].sort(
    (a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt)
  );

  const validAllIds = new Set(adminItems.map((i) => i.id));
  pruneStaleDrafts(validAllIds);

  const pendingCount = adminItems.filter((i) => i.status !== "answered").length;
  setDockBadge(adminPendingBadge, pendingCount);
  clearTesterDataAdminBtn.classList.toggle("hidden", !hasTesterData());

  renderAdminGroupChips();
  renderAdminQuestions();
}

async function loadAdminAll(isAuthCheck = false) {
  if (!db) return false;
  if (adminLoadPromise) return adminLoadPromise;

  adminRefreshBtn.disabled = true;
  adminRefreshBtn.classList.add("spinning");

  adminLoadPromise = (async () => {
    try {
      const [qSnap, metaSnap, settingsSnap, sessSnap] = await Promise.all([
        getDocs(collectionGroup(db, "questions")),
        getDocs(collection(db, "admin_code_meta")),
        getDoc(doc(db, "site_config", "settings")),
        getDocs(collection(db, "sessions"))
      ]);

      adminRealItems = qSnap.docs
        .map((d) => ({ id: d.id, ref: d.ref, ...d.data() }))
        .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));

      const validRealIdSet = new Set(adminRealItems.map((i) => i.id));

      const adminUid = auth && auth.currentUser ? auth.currentUser.uid : "";
      adminSessions = sessSnap.docs
        .filter((d) => d.id !== adminUid)
        .map((d) => ({ uid: d.id, ...d.data() }));

      adminCodeMetaMap = {};
      const rawActive = [];
      const loadedFavs = new Set();

      metaSnap.docs.forEach((d) => {
        if (d.id === ADMIN_FAVS_DOC_ID) {
          const rawFavIds = d.data().favIds;
          if (Array.isArray(rawFavIds)) {
            rawFavIds.forEach((id) => {
              if (typeof id === "string" && validRealIdSet.has(id)) loadedFavs.add(id);
            });
          }
          return;
        }
        const data = { code: d.id, ...d.data() };
        adminCodeMetaMap[d.id] = data;
        if (!data.archived && !data.system) rawActive.push(data);
      });

      if (!adminFavSyncInFlight) {
        adminRealFavIds = loadedFavs;
      }
      activeGroups = sortActiveGroups(rawActive);

      siteSettings = {
        acceptingQuestions: !settingsSnap.exists() || settingsSnap.data().acceptingQuestions !== false,
        closedMessage: (settingsSnap.exists() && settingsSnap.data().closedMessage) || CFG.kapaliMesaj || ""
      };
      realSiteAccepting = siteSettings.acceptingQuestions;
      realSiteClosedMsg = siteSettings.closedMessage;

      rebuildAdminCombinedItems();
      renderAdminSettings();
      return true;
    } catch (err) {
      console.error(err);
      if (!isAuthCheck) showToast("Veriler yüklenemedi.");
      return false;
    } finally {
      adminLoadPromise = null;
      adminRefreshBtn.disabled = false;
      adminRefreshBtn.classList.remove("spinning");
    }
  })();

  return adminLoadPromise;
}

function closeBulkConfirm() {
  bulkDeleteMode = null;
  bulkConfirmInput.value = "";
  bulkConfirmBox.classList.add("hidden");
}

function setGroupStatsVisible(visible) {
  groupStatsVisible = Boolean(visible);
  statsGroupWrap.classList.toggle("hidden", !groupStatsVisible);
  toggleGroupStatsBtn.textContent = groupStatsVisible
    ? "Grup dağılımını gizle"
    : "Grup dağılımını göster";
}

toggleGroupStatsBtn.addEventListener("click", () => setGroupStatsVisible(!groupStatsVisible));

function setAdminFilterTrayOpen(open) {
  adminFilterTrayOpen = Boolean(open);
  adminFilterTray.classList.toggle("hidden", !adminFilterTrayOpen);
  adminFilterToggleBtn.setAttribute("aria-expanded", String(adminFilterTrayOpen));
}

adminFilterToggleBtn.addEventListener("click", () => setAdminFilterTrayOpen(!adminFilterTrayOpen));

adminFavFilterBtn.addEventListener("click", () => {
  adminFavOnly = !adminFavOnly;
  adminFavFilterBtn.classList.toggle("fav-active", adminFavOnly);
  adminFavFilterBtn.setAttribute("aria-pressed", String(adminFavOnly));
  syncAdminFilterButtonState();
  renderAdminQuestions();
});

adminSortBtn.addEventListener("click", () => {
  adminSortDir = adminSortDir === "desc" ? "asc" : "desc";
  adminSortBtn.textContent = adminSortDir === "desc" ? "En yeni ↓" : "En eski ↑";
  syncAdminFilterButtonState();
  renderAdminQuestions();
});

function setAdminVisFilter(filter) {
  if (filter === adminVisFilter) return;
  adminVisFilter = filter;
  adminVisAll.classList.toggle("active", filter === "all");
  adminVisAll.setAttribute("aria-pressed", String(filter === "all"));
  adminVisPrivate.classList.toggle("active", filter === "private");
  adminVisPrivate.setAttribute("aria-pressed", String(filter === "private"));
  adminVisPublic.classList.toggle("active", filter === "public");
  adminVisPublic.setAttribute("aria-pressed", String(filter === "public"));
  renderAdminQuestions();
}

adminVisAll.addEventListener("click", () => setAdminVisFilter("all"));
adminVisPrivate.addEventListener("click", () => setAdminVisFilter("private"));
adminVisPublic.addEventListener("click", () => setAdminVisFilter("public"));

function syncAdminFilterButtonState() {
  const active = adminGroupFilterVal !== "__ALL__" || adminSortDir !== "desc" || adminFavOnly;
  adminFilterToggleBtn.classList.toggle("has-filter", active);
  adminFilterDot.classList.toggle("hidden", !active);
}

function setAdminSettingsSubTab(subTab) {
  adminSettingsSubTab = subTab === "data" ? "data" : "general";
  writeSession(SESSION_ADMIN_SET_TAB_KEY, adminSettingsSubTab);
  if (adminSettingsSubTab !== "data") closeBulkConfirm();
  aSetTabGeneral.classList.toggle("active", adminSettingsSubTab === "general");
  aSetTabData.classList.toggle("active", adminSettingsSubTab === "data");
  aSetPanelGeneral.classList.toggle("hidden", adminSettingsSubTab !== "general");
  aSetPanelData.classList.toggle("hidden", adminSettingsSubTab !== "data");
}

aSetTabGeneral.addEventListener("click", () => setAdminSettingsSubTab("general"));
aSetTabData.addEventListener("click", () => setAdminSettingsSubTab("data"));

function switchAdminSection(sec, force = false) {
  if (!VALID_ADMIN_SECTIONS.has(sec)) sec = "pending";
  if (!force && sec === adminSection) {
    if (sec === "pending") refreshElapsedLabels(adminList);
    if (window.scrollY > 20) window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  adminSection = sec;
  writeSession(SESSION_ADMIN_SEC_KEY, sec);
  updateAdminHeader();

  aTabPending.classList.toggle("active", sec === "pending");
  aTabAnswered.classList.toggle("active", sec === "answered");
  aTabGroups.classList.toggle("active", sec === "groups");
  aTabSettings.classList.toggle("active", sec === "settings");

  const showQ = sec === "pending" || sec === "answered";
  adminPanelQuestions.classList.toggle("hidden", !showQ);
  adminPanelGroups.classList.toggle("hidden", sec !== "groups");
  adminPanelSettings.classList.toggle("hidden", sec !== "settings");

  if (sec !== "settings") {
    setGroupStatsVisible(false);
    closeBulkConfirm();
  } else {
    setAdminSettingsSubTab(adminSettingsSubTab);
  }

  if (showQ) {
    renderAdminQuestions();
    replayAnim(adminPanelQuestions);
  } else if (sec === "groups") {
    replayAnim(adminPanelGroups);
  } else if (sec === "settings") {
    replayAnim(adminPanelSettings);
  }

  if (window.scrollY > 40) window.scrollTo({ top: 0, behavior: "smooth" });
}

aTabPending.addEventListener("click", () => switchAdminSection("pending"));
aTabAnswered.addEventListener("click", () => switchAdminSection("answered"));
aTabGroups.addEventListener("click", () => switchAdminSection("groups"));
aTabSettings.addEventListener("click", () => switchAdminSection("settings"));

adminSearchInput.addEventListener("input", () => renderAdminQuestions());
adminClearFiltersBtn.addEventListener("click", () => {
  adminSearchInput.value = "";
  adminGroupFilterVal = "__ALL__";
  adminVisFilter = "all";
  adminSortDir = "desc";
  adminFavOnly = false;
  adminSortBtn.textContent = "En yeni ↓";
  adminFavFilterBtn.classList.remove("fav-active");
  adminFavFilterBtn.setAttribute("aria-pressed", "false");
  adminVisAll.classList.add("active");
  adminVisAll.setAttribute("aria-pressed", "true");
  adminVisPrivate.classList.remove("active");
  adminVisPrivate.setAttribute("aria-pressed", "false");
  adminVisPublic.classList.remove("active");
  adminVisPublic.setAttribute("aria-pressed", "false");
  syncAdminFilterButtonState();
  renderAdminGroupChips();
  renderAdminQuestions();
});

function resetAdminSessionUI({ clearStoredSection = false } = {}) {
  closePngModal();
  closeConfirmModal(false);
  closeBulkConfirm();
  setGroupStatsVisible(false);
  setAdminFilterTrayOpen(false);
  testerViewActive = false;
  testerAskedInSession = false;
  testerBanner.classList.add("hidden");

  if (clearStoredSection) {
    setTesterModeActive(false);
    removeSession(SESSION_ADMIN_SEC_KEY);
    removeSession(SESSION_ADMIN_SET_TAB_KEY);
    adminSection = "pending";
    adminSettingsSubTab = "general";
  }

  adminSearchInput.value = "";
  adminGroupFilterVal = "__ALL__";
  adminVisFilter = "all";
  adminSortDir = "desc";
  adminFavOnly = false;
  adminSortBtn.textContent = "En yeni ↓";
  adminFavFilterBtn.classList.remove("fav-active");
  adminFavFilterBtn.setAttribute("aria-pressed", "false");
  adminVisAll.classList.add("active");
  adminVisAll.setAttribute("aria-pressed", "true");
  adminVisPrivate.classList.remove("active");
  adminVisPrivate.setAttribute("aria-pressed", "false");
  adminVisPublic.classList.remove("active");
  adminVisPublic.setAttribute("aria-pressed", "false");
  syncAdminFilterButtonState();

  adminRealItems = [];
  adminItems = [];
  adminRealFavIds = new Set();
  adminFavSyncDirty = false;
  openMembersGroupCode = "";
  openAdminEditIds.clear();
  focusAdminEditId = "";
}

$("adminLoginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!auth) {
    adminLoginError.textContent = "Firebase ayarları yapılmamış.";
    adminLoginError.classList.remove("hidden");
    return;
  }
  adminLoginError.classList.add("hidden");
  const email = $("adminEmail").value.trim();
  const pass = $("adminPassword").value;
  const btn = $("adminLoginBtn");
  btn.disabled = true;
  btn.textContent = "Giriş yapılıyor...";

  try {
    await signInWithEmailAndPassword(auth, email, pass);
    $("adminPassword").value = "";
  } catch (err) {
    console.error(err);
    adminLoginError.textContent = "E-posta veya şifre yanlış.";
    adminLoginError.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = "Giriş Yap";
  }
});

adminLogoutBtn.addEventListener("click", async () => {
  const confirmed = await openConfirmModal({
    title: "Çıkış Yap",
    message: "Yönetici hesabından çıkış yapılsın mı?",
    okText: "Çıkış yap",
    danger: true
  });
  if (!confirmed) return;

  adminLogoutBtn.disabled = true;
  try {
    adminAuthorized = false;
    resetAdminSessionUI({ clearStoredSection: true });
    clearAllDrafts();
    resetCooldown();
    if (auth) await signOut(auth);
    gateUnlocked = false;
    verifiedGroupCode = "";
    sessionUid = "";
    showToast("Çıkış yapıldı.");
  } catch (err) {
    console.error(err);
    showToast("Çıkış yapılamadı.");
  } finally {
    adminLogoutBtn.disabled = false;
  }
});

adminRefreshBtn.addEventListener("click", async () => {
  if (adminLoadPromise) return;
  const ok = await loadAdminAll(false);
  if (ok) showToast("Yenilendi.");
});

enterTesterModeBtn.addEventListener("click", async () => {
  const confirmed = await openConfirmModal({
    title: "Tester Moduna Geç",
    message:
      "Yönetici oturumun açık kalarak ziyaretçi arayüzüne geçilsin mi? Soracağın test soruları yalnızca bu tarayıcıda tutulur, gerçek kullanıcılara gitmez.",
    okText: "Geçiş yap",
    danger: false
  });
  if (!confirmed) return;
  await enterTesterView({ restoreTab: false });
});

clearTesterDataAdminBtn.addEventListener("click", async () => {
  const confirmed = await openConfirmModal({
    title: "Test Verilerini Sil",
    message: "Bu tarayıcıda kayıtlı tüm test soruları, test favorileri ve görüldü kayıtları silinecek. Onaylıyor musun?",
    okText: "Sil",
    danger: true
  });
  if (!confirmed) return;

  resetAllTesterData({ keepActive: false });
  clearTesterDrafts();
  rebuildAdminCombinedItems();
  showToast("Test verileri temizlendi.");
});

function getActiveAdminGroupLabel() {
  if (adminGroupFilterVal === "__ALL__") return "";
  if (adminGroupFilterVal === TESTER_GROUP_CODE) return "Tester";
  if (adminGroupFilterVal === "__NONE__") return "Kayıtsız";
  const meta = adminCodeMetaMap[adminGroupFilterVal];
  return (meta && meta.label) || adminGroupFilterVal;
}

function renderAdminGroupChips() {
  const seen = new Set();
  const entries = [{ value: "__ALL__", label: "Tümü" }];

  if (adminItems.some(isTesterItem)) {
    entries.push({ value: TESTER_GROUP_CODE, label: "Tester" });
  }

  activeGroups.forEach((grp) => {
    seen.add(grp.code);
    entries.push({ value: grp.code, label: grp.label || grp.code });
  });

  const archivedInUse = new Set();
  let hasNoCode = false;
  adminRealItems.forEach((item) => {
    if (!item.groupCode) hasNoCode = true;
    else if (!seen.has(item.groupCode)) archivedInUse.add(item.groupCode);
  });

  archivedInUse.forEach((code) => {
    const meta = adminCodeMetaMap[code];
    entries.push({ value: code, label: meta ? `${meta.label || code} (eski)` : `${code} (eski)` });
  });

  if (hasNoCode) {
    entries.push({ value: "__NONE__", label: "Kayıtsız" });
  }

  if (!entries.some((e) => e.value === adminGroupFilterVal)) {
    adminGroupFilterVal = "__ALL__";
  }

  syncAdminFilterButtonState();
  adminGroupChips.innerHTML = "";

  entries.forEach((entry) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip-btn ${adminGroupFilterVal === entry.value ? "active" : ""}`;
    btn.textContent = entry.label;
    btn.addEventListener("click", () => {
      adminGroupFilterVal = entry.value;
      syncAdminFilterButtonState();
      renderAdminGroupChips();
      renderAdminQuestions();
    });
    adminGroupChips.appendChild(btn);
  });
}

function getGroupSourceDetails(item) {
  if (isTesterItem(item)) {
    return {
      header: "Tester Modu (Yerel Kayıt)",
      membersText: "Yalnızca bu tarayıcıda tutulur; gerçek kullanıcılara, istatistiklere ve yedeklere yansımaz."
    };
  }
  const code = item.groupCode;
  if (!code) {
    return { header: "Grup kaydı yok.", membersText: "" };
  }
  const meta = adminCodeMetaMap[code];
  if (!meta) {
    return { header: `Kod: ${code}`, membersText: "" };
  }
  const suffix = meta.archived ? " (eski kod)" : meta.active ? "" : " (durduruldu)";
  const members = getGroupMembers(meta);
  const membersText = members.length
    ? `Kişiler (${members.length}): ${members.join(", ")}`
    : "Kayıtlı kişi yok.";
  return {
    header: `Grup: ${meta.label || "Adsız"} · Kod: ${code}${suffix}`,
    membersText
  };
}

function renderAdminQuestions() {
  const showingPending = adminSection !== "answered";
  const baseList = adminItems.filter((item) =>
    showingPending ? item.status !== "answered" : item.status === "answered"
  );

  const isPublicItem = (item) =>
    showingPending ? item.visibilityPref === "public" : Boolean(item.isPublic);

  const publicInTab = baseList.filter(isPublicItem);
  const privateInTab = baseList.filter((item) => !isPublicItem(item));

  adminVisControls.classList.toggle("hidden", baseList.length === 0);
  setOptionalCount(adminVisAllCount, baseList.length);
  setOptionalCount(adminVisPrivateCount, privateInTab.length);
  setOptionalCount(adminVisPublicCount, publicInTab.length);

  updateAdminFavCountBadge();

  const query = adminSearchInput.value.trim().toLocaleLowerCase("tr-TR");

  const filtered = baseList
    .filter((item) => {
      if (adminVisFilter === "private" && isPublicItem(item)) return false;
      if (adminVisFilter === "public" && !isPublicItem(item)) return false;

      if (adminFavOnly && !isAdminFavorite(item.id)) return false;

      if (adminGroupFilterVal === TESTER_GROUP_CODE) {
        if (!isTesterItem(item)) return false;
      } else if (adminGroupFilterVal === "__NONE__") {
        if (isTesterItem(item) || item.groupCode) return false;
      } else if (adminGroupFilterVal !== "__ALL__") {
        if (isTesterItem(item) || item.groupCode !== adminGroupFilterVal) return false;
      }

      if (query) {
        const hay = `${item.question || ""} ${item.answer || ""}`.toLocaleLowerCase("tr-TR");
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const aTime = showingPending ? tsMillis(a.createdAt) : tsMillis(a.answeredAt || a.createdAt);
      const bTime = showingPending ? tsMillis(b.createdAt) : tsMillis(b.answeredAt || b.createdAt);
      const diff = bTime - aTime;
      return adminSortDir === "desc" ? diff : -diff;
    });

  const isFiltered =
    Boolean(query) ||
    adminGroupFilterVal !== "__ALL__" ||
    adminVisFilter !== "all" ||
    adminSortDir !== "desc" ||
    adminFavOnly;

  const showFilterMeta = isFiltered && baseList.length > 0;
  adminFilterMeta.classList.toggle("hidden", !showFilterMeta);
  if (showFilterMeta) {
    const parts = [];
    if (adminVisFilter === "private") parts.push("Özel");
    else if (adminVisFilter === "public") parts.push("Herkese Açık");
    if (adminFavOnly) parts.push("Favoriler");
    const grpLabel = getActiveAdminGroupLabel();
    if (grpLabel) parts.push(grpLabel);
    if (adminSortDir === "asc") parts.push("En eski");
    parts.push(`${filtered.length} / ${baseList.length}`);
    adminFilterCountText.textContent = parts.join(" · ");
  }

  if (!filtered.length) {
    const emptyMsg =
      baseList.length === 0
        ? showingPending
          ? "Bekleyen soru yok."
          : "Cevaplanan soru yok."
        : adminFavOnly && !query && adminGroupFilterVal === "__ALL__" && adminVisFilter === "all"
          ? "Bu sekmede favori mesaj yok."
          : adminVisFilter === "private" && !query && adminGroupFilterVal === "__ALL__" && !adminFavOnly
            ? showingPending
              ? "Özel bekleyen soru yok."
              : "Özel cevaplanan soru yok."
            : adminVisFilter === "public" && !query && adminGroupFilterVal === "__ALL__" && !adminFavOnly
              ? showingPending
                ? "Herkese açık bekleyen soru yok."
                : "Herkese açık cevaplanan soru yok."
              : "Eşleşen kayıt yok.";
    adminList.innerHTML = `<div class="empty-state">${emptyMsg}</div>`;
    return;
  }

  adminList.innerHTML = "";

  filtered.forEach((item) => {
    const isAnswered = item.status === "answered";
    const isTest = isTesterItem(item);
    const isFav = isAdminFavorite(item.id);
    const savedDraft = getDraft(item.id);
    const hasActiveDraft = savedDraft !== null && savedDraft !== (item.answer || "");
    const initialReplyText = hasActiveDraft ? savedDraft : item.answer || "";
    const currentPub = isAnswered ? Boolean(item.isPublic) : item.visibilityPref === "public";
    const isEditing = !isAnswered || openAdminEditIds.has(item.id) || hasActiveDraft;

    const card = document.createElement("article");
    card.className = `admin-card ${item.isPublic && item.pinned ? "is-pinned" : ""}`;

    const testTag = isTest ? `<span class="tag tag-test">TEST</span>` : "";

    const prefTag =
      item.visibilityPref === "private"
        ? `<span class="tag">Özel istedi</span>`
        : `<span class="tag tag-ok">Açık istedi</span>`;

    const statusTag = isAnswered
      ? item.isPublic
        ? `<span class="tag tag-ok">Herkese açık</span>`
        : `<span class="tag">Sadece özel</span>`
      : "";

    const pinTag =
      isAnswered && item.isPublic && item.pinned
        ? `<span class="tag tag-brand">${PIN_SVG}<span>Sabit</span></span>`
        : "";

    const favTag = isFav ? `<span class="tag tag-fav">${STAR_SVG}<span>Favori</span></span>` : "";

    const createdMs = tsMillis(item.createdAt);
    const timeHtml = isAnswered
      ? `<span class="qa-date" title="${escapeHtml(formatDate(item.createdAt))}">${escapeHtml(formatDate(item.answeredAt || item.createdAt))}</span>`
      : `<span class="qa-date" data-elapsed-ms="${createdMs}" title="${escapeHtml(formatDate(item.createdAt))}">${escapeHtml(formatElapsedMs(createdMs))}</span>`;

    const adminFavBtnHtml =
      `<button type="button" class="fav-icon-btn a-fav-btn ${isFav ? "is-fav" : ""}" ` +
      `aria-pressed="${isFav}" aria-label="${isFav ? "Favorilerinden çıkar" : "Favorilerine ekle"}" ` +
      `title="${isFav ? "Favorilerinden çıkar" : "Favorilerine ekle"}">${STAR_SVG}</button>`;

    const compactAnswerHtml =
      isAnswered && !isEditing
        ? `<div class="qa-bottom">` +
            `<div class="qa-a-text">${escapeHtml(item.answer)}</div>` +
          `</div>` +
          `<div class="admin-card-tools">` +
            `<button type="button" class="btn-secondary btn-sm edit-open-btn">Düzenle</button>` +
            `${
              item.isPublic
                ? `<button type="button" class="btn-secondary btn-sm pin-btn">${item.pinned ? "Sabiti kaldır" : "Sabitle"}</button>`
                : ""
            }` +
            `<button type="button" class="btn-secondary btn-sm png-btn">PNG</button>` +
            `<button type="button" class="btn-secondary btn-sm reveal-src-btn">Kaynak</button>` +
            `<button type="button" class="btn-danger btn-sm del-btn push-right">Sil</button>` +
          `</div>` +
          `<div class="secret-box secret-box-flush hidden"></div>`
        : "";

    const editorHtml = isEditing
      ? `<div class="admin-edit-pane">` +
          `<div class="secret-wrap">` +
            `<button type="button" class="btn-secondary btn-sm reveal-src-btn">${isTest ? "Test kaynağı" : "Grup kaynağını göster"}</button>` +
            `<div class="secret-box hidden"></div>` +
          `</div>` +
          `<textarea class="admin-reply-input" placeholder="Cevabını yaz...">${escapeHtml(initialReplyText)}</textarea>` +
          `<p class="draft-indicator ${hasActiveDraft ? "" : "hidden"}">Taslak bu cihazda duruyor.</p>` +
          `<div class="pill-group mt-10">` +
            `<button type="button" class="seg-btn priv-opt ${!currentPub ? "active" : ""}">Sadece özel</button>` +
            `<button type="button" class="seg-btn pub-opt ${currentPub ? "active" : ""}">Herkese açık</button>` +
          `</div>` +
          `<div class="admin-warn ${item.visibilityPref === "private" && currentPub ? "" : "hidden"}">` +
            `Not: Soran kişi cevabın kendine özel kalmasını istemişti.` +
          `</div>` +
          `<div class="row-actions mt-10">` +
            `<button type="button" class="btn-brand flex-1 save-btn">${isAnswered ? "Güncelle" : "Cevapla"}</button>` +
            `${isAnswered ? `<button type="button" class="btn-secondary edit-cancel-btn">Vazgeç</button>` : ""}` +
            `<button type="button" class="btn-danger del-btn">Sil</button>` +
          `</div>` +
        `</div>`
      : "";

    card.innerHTML =
      `<div class="qa-head">` +
        `<span class="tag-group">${testTag}${favTag}${pinTag}${isAnswered ? statusTag : prefTag}</span>` +
        `<span class="qa-meta-right">${timeHtml}${adminFavBtnHtml}</span>` +
      `</div>` +
      `<div class="qa-q-box">` +
        `<p class="qa-q-text qa-q-admin">${escapeHtml(item.question)}</p>` +
      `</div>` +
      compactAnswerHtml +
      editorHtml;

    const favBtn = card.querySelector(".a-fav-btn");
    const revealBtn = card.querySelector(".reveal-src-btn");
    const secretBox = card.querySelector(".secret-box");
    const delBtn = card.querySelector(".del-btn");
    const pinBtn = card.querySelector(".pin-btn");
    const pngBtn = card.querySelector(".png-btn");
    const editOpenBtn = card.querySelector(".edit-open-btn");
    const editCancelBtn = card.querySelector(".edit-cancel-btn");
    const saveBtn = card.querySelector(".save-btn");

    function setCardBusy(busy) {
      if (saveBtn) saveBtn.disabled = busy;
      if (delBtn) delBtn.disabled = busy;
      if (pinBtn) pinBtn.disabled = busy;
      if (pngBtn) pngBtn.disabled = busy;
      if (editOpenBtn) editOpenBtn.disabled = busy;
      if (favBtn) favBtn.disabled = busy;
    }

    if (favBtn) {
      favBtn.addEventListener("click", () => toggleAdminFavorite(item.id, card));
    }

    if (revealBtn && secretBox) {
      let revealed = false;
      const closedLabel = revealBtn.textContent;
      revealBtn.addEventListener("click", () => {
        revealed = !revealed;
        if (revealed) {
          const info = getGroupSourceDetails(item);
          secretBox.innerHTML =
            `<div>${escapeHtml(info.header)}</div>` +
            (info.membersText ? `<div class="secret-sub">${escapeHtml(info.membersText)}</div>` : "");
          secretBox.classList.remove("hidden");
          revealBtn.textContent = "Gizle";
        } else {
          secretBox.innerHTML = "";
          secretBox.classList.add("hidden");
          revealBtn.textContent = closedLabel;
        }
      });
    }

    if (editOpenBtn) {
      editOpenBtn.addEventListener("click", () => {
        openAdminEditIds.add(item.id);
        focusAdminEditId = item.id;
        renderAdminQuestions();
      });
    }

    if (editCancelBtn) {
      editCancelBtn.addEventListener("click", () => {
        clearDraft(item.id);
        openAdminEditIds.delete(item.id);
        renderAdminQuestions();
      });
    }

    if (isEditing && saveBtn) {
      let publishPublic = currentPub;
      const privBtn = card.querySelector(".priv-opt");
      const pubBtn = card.querySelector(".pub-opt");
      const warnEl = card.querySelector(".admin-warn");
      const replyInput = card.querySelector(".admin-reply-input");
      const draftIndicator = card.querySelector(".draft-indicator");

      if (focusAdminEditId === item.id) {
        focusAdminEditId = "";
        setTimeout(() => {
          replyInput.focus();
          replyInput.setSelectionRange(replyInput.value.length, replyInput.value.length);
        }, 0);
      }

      replyInput.addEventListener("input", () => {
        const val = replyInput.value;
        if (val === (item.answer || "") || !val.trim()) {
          clearDraft(item.id);
          draftIndicator.classList.add("hidden");
        } else {
          setDraft(item.id, val);
          draftIndicator.classList.remove("hidden");
        }
      });

      function updateVisUI(val) {
        publishPublic = val;
        pubBtn.classList.toggle("active", val);
        privBtn.classList.toggle("active", !val);
        warnEl.classList.toggle("hidden", !(item.visibilityPref === "private" && val));
      }

      privBtn.addEventListener("click", () => updateVisUI(false));
      pubBtn.addEventListener("click", () => updateVisUI(true));

      saveBtn.addEventListener("click", async () => {
        const answerText = replyInput.value.trim();
        if (!answerText) {
          showToast("Bir cevap yazmalısın.");
          return;
        }

        if (isTest) {
          answerTesterQuestion(item.id, { answer: answerText, isPublic: publishPublic });
          clearDraft(item.id);
          openAdminEditIds.delete(item.id);
          rebuildAdminCombinedItems();
          showToast(publishPublic ? "Test cevabı açık olarak kaydedildi (yerel)." : "Test cevabı özel kaydedildi (yerel).");
          return;
        }

        setCardBusy(true);
        saveBtn.textContent = "Kaydediliyor...";

        try {
          const now = serverTimestamp();
          const batch = writeBatch(db);
          const keepPinned = publishPublic ? Boolean(item.pinned) : false;
          const keepPinnedAt = keepPinned ? item.pinnedAt || now : null;

          batch.update(item.ref, {
            answer: answerText,
            status: "answered",
            isPublic: publishPublic,
            pinned: keepPinned,
            pinnedAt: keepPinnedAt,
            answeredAt: item.answeredAt || now
          });

          const publicRef = doc(db, "public_qa", item.id);
          if (publishPublic) {
            batch.set(publicRef, {
              question: item.question,
              answer: answerText,
              pinned: keepPinned,
              pinnedAt: keepPinnedAt,
              createdAt: item.createdAt || now,
              answeredAt: item.answeredAt || now
            });
          } else {
            batch.delete(publicRef);
          }

          await batch.commit();
          clearDraft(item.id);
          openAdminEditIds.delete(item.id);
          showToast(publishPublic ? "Herkese açık yayınlandı." : "Özel olarak kaydedildi.");
          await loadAdminAll(false);
        } catch (err) {
          console.error(err);
          setCardBusy(false);
          saveBtn.textContent = isAnswered ? "Güncelle" : "Cevapla";
          showToast("Kaydedilemedi.");
        }
      });
    }

    if (delBtn) {
      delBtn.addEventListener("click", async () => {
        const confirmed = await openConfirmModal({
          title: isTest ? "Test Sorusunu Sil" : "Soruyu Sil",
          message: isTest
            ? "Bu yerel test sorusu silinecek. Onaylıyor musun?"
            : "Bu soru ve varsa cevabı kalıcı olarak silinecek. Onaylıyor musun?",
          okText: "Sil",
          danger: true
        });
        if (!confirmed) return;

        if (isTest) {
          deleteTesterQuestion(item.id);
          clearDraft(item.id);
          openAdminEditIds.delete(item.id);
          rebuildAdminCombinedItems();
          showToast("Test sorusu silindi.");
          return;
        }

        setCardBusy(true);
        try {
          const batch = writeBatch(db);
          batch.delete(item.ref);
          batch.delete(doc(db, "public_qa", item.id));
          const hadFav = adminRealFavIds.has(item.id);
          if (hadFav) {
            const nextFavs = new Set(adminRealFavIds);
            nextFavs.delete(item.id);
            batch.set(doc(db, "admin_code_meta", ADMIN_FAVS_DOC_ID), buildAdminFavsDocPayload(nextFavs));
          }
          await batch.commit();
          if (hadFav) adminRealFavIds.delete(item.id);
          clearDraft(item.id);
          openAdminEditIds.delete(item.id);
          showToast("Silindi.");
          await loadAdminAll(false);
        } catch (err) {
          console.error(err);
          setCardBusy(false);
          showToast("Silinemedi.");
        }
      });
    }

    if (pinBtn) {
      pinBtn.addEventListener("click", async () => {
        if (isTest) {
          const updated = toggleTesterPin(item.id);
          rebuildAdminCombinedItems();
          showToast(updated && updated.pinned ? "Test cevabı sabitlendi (yerel)." : "Sabitleme kaldırıldı.");
          return;
        }

        setCardBusy(true);
        try {
          const nextPinned = !Boolean(item.pinned);
          const now = serverTimestamp();
          const batch = writeBatch(db);
          batch.update(item.ref, {
            pinned: nextPinned,
            pinnedAt: nextPinned ? now : null
          });
          batch.set(
            doc(db, "public_qa", item.id),
            {
              question: item.question,
              answer: item.answer,
              pinned: nextPinned,
              pinnedAt: nextPinned ? now : null,
              createdAt: item.createdAt || now,
              answeredAt: item.answeredAt || now
            },
            { merge: true }
          );
          await batch.commit();
          showToast(nextPinned ? "Sabitlendi." : "Sabitleme kaldırıldı.");
          await loadAdminAll(false);
        } catch (err) {
          console.error(err);
          setCardBusy(false);
          showToast("Güncellenemedi.");
        }
      });
    }

    if (pngBtn) {
      pngBtn.addEventListener("click", () => openPngModal(item));
    }

    adminList.appendChild(card);
  });
}

/* ==========================================================================
   12. YÖNETİCİ İSTATİSTİKLERİ & GRUP YÖNETİMİ (YALNIZCA GERÇEK VERİ)
   ========================================================================== */
function renderAdminStats() {
  const nowMs = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  let last24h = 0;
  let last7d = 0;
  let last30d = 0;

  adminSessions.forEach((s) => {
    const lastActive = Math.max(tsMillis(s.updatedAt), tsMillis(s.lastAskAt));
    if (!lastActive) return;
    const diff = nowMs - lastActive;
    if (diff <= dayMs) last24h += 1;
    if (diff <= 7 * dayMs) last7d += 1;
    if (diff <= 30 * dayMs) last30d += 1;
  });

  statsVisitorGrid.innerHTML =
    `<div class="stat-box"><div class="stat-num">${last24h}</div><div class="stat-label">Son 24 Saat</div></div>` +
    `<div class="stat-box"><div class="stat-num">${last7d}</div><div class="stat-label">Son 7 Gün</div></div>` +
    `<div class="stat-box"><div class="stat-num">${last30d}</div><div class="stat-label">Son 1 Ay</div></div>` +
    `<div class="stat-box"><div class="stat-num">${adminSessions.length}</div><div class="stat-label">Tüm Zamanlar</div></div>`;

  const total = adminRealItems.length;
  const pending = adminRealItems.filter((i) => i.status !== "answered").length;
  const publicAns = adminRealItems.filter((i) => i.status === "answered" && i.isPublic).length;
  const privateAns = adminRealItems.filter((i) => i.status === "answered" && !i.isPublic).length;

  statsSummaryGrid.innerHTML =
    `<div class="stat-box"><div class="stat-num">${total}</div><div class="stat-label">Toplam Soru</div></div>` +
    `<div class="stat-box"><div class="stat-num">${pending}</div><div class="stat-label">Bekleyen</div></div>` +
    `<div class="stat-box"><div class="stat-num">${publicAns}</div><div class="stat-label">Herkese Açık</div></div>` +
    `<div class="stat-box"><div class="stat-num">${privateAns}</div><div class="stat-label">Özel Cevap</div></div>`;

  const countsByCode = {};
  let noCodeCount = 0;
  adminRealItems.forEach((item) => {
    if (!item.groupCode) {
      noCodeCount += 1;
      return;
    }
    if (!countsByCode[item.groupCode]) {
      countsByCode[item.groupCode] = { total: 0, pending: 0 };
    }
    countsByCode[item.groupCode].total += 1;
    if (item.status !== "answered") countsByCode[item.groupCode].pending += 1;
  });

  const rows = [];
  const seen = new Set();

  activeGroups.forEach((grp) => {
    seen.add(grp.code);
    const c = countsByCode[grp.code] || { total: 0, pending: 0 };
    const mCount = getGroupMembers(grp).length;
    rows.push(
      `<div class="stat-group-row">` +
        `<div><strong>${escapeHtml(grp.label || "Adsız")}</strong><span class="code-mono code-mono-inline">${escapeHtml(grp.code)}</span></div>` +
        `<span class="qa-date">${mCount} kişi · ${c.total} soru (${c.pending} bekleyen)</span>` +
      `</div>`
    );
  });

  Object.keys(countsByCode).forEach((code) => {
    if (seen.has(code)) return;
    const meta = adminCodeMetaMap[code];
    const c = countsByCode[code];
    const label = meta ? `${meta.label || "Adsız"} (eski)` : "Eski kod";
    rows.push(
      `<div class="stat-group-row">` +
        `<div><strong>${escapeHtml(label)}</strong><span class="code-mono code-mono-inline">${escapeHtml(code)}</span></div>` +
        `<span class="qa-date">${c.total} soru (${c.pending} bekleyen)</span>` +
      `</div>`
    );
  });

  if (noCodeCount > 0) {
    rows.push(
      `<div class="stat-group-row"><div><strong>Kayıtsız</strong></div><span class="qa-date">${noCodeCount} soru</span></div>`
    );
  }

  statsGroupList.innerHTML = rows.length
    ? rows.join("")
    : `<p class="hint-text no-mb">Kayıtlı grup veya soru yok.</p>`;
}

async function moveGroupOrder(index, delta) {
  const target = index + delta;
  if (target < 0 || target >= activeGroups.length) return;

  const reordered = activeGroups.slice();
  const [moved] = reordered.splice(index, 1);
  reordered.splice(target, 0, moved);

  groupListEl.querySelectorAll(".move-btn").forEach((b) => {
    b.disabled = true;
  });

  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    reordered.forEach((grp, idx) => {
      batch.set(
        doc(db, "admin_code_meta", grp.code),
        { order: idx, updatedAt: now },
        { merge: true }
      );
    });
    await batch.commit();
    showToast("Sıralama güncellendi.");
    await loadAdminAll(false);
  } catch (err) {
    console.error(err);
    showToast("Sıralama güncellenemedi.");
    await loadAdminAll(false);
  }
}

function renderAdminSettings() {
  renderAdminStats();

  acceptingStatusText.textContent = siteSettings.acceptingQuestions
    ? "Yeni soru alımı açık."
    : "Yeni soru alımı kapalı (eski cevaplar okunabilir).";
  toggleAcceptingBtn.textContent = siteSettings.acceptingQuestions
    ? "Soru Alımını Kapat"
    : "Soru Alımını Aç";
  closedMsgInput.value = siteSettings.closedMessage;

  if (!activeGroups.length) {
    groupListEl.innerHTML = `<div class="empty-state">Henüz grup kodu yok.</div>`;
    return;
  }

  function closeAllGroupInlineBoxes() {
    groupListEl.querySelectorAll(".inline-edit-box").forEach((el) => el.classList.add("hidden"));
    groupListEl.querySelectorAll(".members-open-btn").forEach((el) => el.classList.remove("active"));
  }

  groupListEl.innerHTML = "";
  activeGroups.forEach((grp, idx) => {
    const members = getGroupMembers(grp);
    const isMembersOpen = openMembersGroupCode === grp.code;
    const previewText = members.length
      ? `Kişiler (${members.length}): ${members.join(", ")}`
      : "Kişi eklenmedi.";

    const chipsHtml = members.length
      ? members
          .map(
            (name, mIdx) =>
              `<span class="member-chip"><span>${escapeHtml(name)}</span>` +
              `<button type="button" class="member-remove-btn" data-idx="${mIdx}" aria-label="${escapeHtml(name)} kişisini sil">×</button></span>`
          )
          .join("")
      : `<span class="hint-text no-mb">İsim eklemek için yukarıya yaz.</span>`;

    const row = document.createElement("div");
    row.className = "group-row";
    row.innerHTML =
      `<div class="group-row-top">` +
        `<div><strong>${escapeHtml(grp.label || "Adsız Grup")}</strong><span class="code-mono code-mono-inline">${escapeHtml(grp.code)}</span></div>` +
        `<div class="group-row-right">` +
          `<button type="button" class="move-icon-btn move-btn move-up-btn" aria-label="Yukarı taşı" title="Yukarı taşı" ${idx === 0 ? "disabled" : ""}>${ARROW_UP_SVG}</button>` +
          `<button type="button" class="move-icon-btn move-btn move-down-btn" aria-label="Aşağı taşı" title="Aşağı taşı" ${idx === activeGroups.length - 1 ? "disabled" : ""}>${ARROW_DOWN_SVG}</button>` +
          `<span class="tag ${grp.active ? "tag-ok" : "tag-warn"}">${grp.active ? "Aktif" : "Durduruldu"}</span>` +
        `</div>` +
      `</div>` +
      `<p class="group-members-preview">${escapeHtml(previewText)}</p>` +
      `<div class="group-actions-stack">` +
        `<div class="row-actions">` +
          `<button type="button" class="btn-secondary btn-sm members-open-btn ${isMembersOpen ? "active" : ""}">Kişiler (${members.length})</button>` +
          `<button type="button" class="btn-secondary btn-sm rename-open-btn">Adı Düzenle</button>` +
        `</div>` +
        `<div class="row-actions">` +
          `<button type="button" class="btn-secondary btn-sm renew-open-btn">Kodu Yenile</button>` +
          `<button type="button" class="btn-secondary btn-sm toggle-code-btn">${grp.active ? "Durdur" : "Aktif Et"}</button>` +
          `<button type="button" class="btn-danger btn-sm delete-code-btn">Sil</button>` +
        `</div>` +
      `</div>` +
      `<div class="inline-edit-box members-box ${isMembersOpen ? "" : "hidden"}">` +
        `<form class="member-add-form">` +
          `<input type="text" class="member-input" placeholder="İsim yaz (örn: Ahmet)" maxlength="40" autocomplete="off" />` +
          `<button type="submit" class="btn-brand member-add-btn">Ekle</button>` +
        `</form>` +
        `<div class="member-chips">${chipsHtml}</div>` +
      `</div>` +
      `<form class="inline-edit-box rename-box hidden">` +
        `<input type="text" class="rename-input" value="${escapeHtml(grp.label || "")}" placeholder="Yeni grup adı" maxlength="40" />` +
        `<div class="row-actions">` +
          `<button type="submit" class="btn-brand flex-1 rename-save-btn">Kaydet</button>` +
          `<button type="button" class="btn-secondary rename-cancel-btn">Vazgeç</button>` +
        `</div>` +
      `</form>` +
      `<form class="inline-edit-box renew-box hidden">` +
        `<input type="text" class="renew-input" placeholder="Yeni kod (örn: yeni26)" maxlength="32" autocapitalize="none" spellcheck="false" />` +
        `<div class="row-actions">` +
          `<button type="submit" class="btn-brand flex-1 renew-save-btn">Yeni kodu kaydet</button>` +
          `<button type="button" class="btn-secondary renew-cancel-btn">Vazgeç</button>` +
        `</div>` +
      `</form>`;

    const moveUpBtn = row.querySelector(".move-up-btn");
    const moveDownBtn = row.querySelector(".move-down-btn");
    const membersOpenBtn = row.querySelector(".members-open-btn");
    const membersBox = row.querySelector(".members-box");
    const memberAddForm = row.querySelector(".member-add-form");
    const memberInput = row.querySelector(".member-input");
    const memberAddBtn = row.querySelector(".member-add-btn");
    const renameOpenBtn = row.querySelector(".rename-open-btn");
    const renameBox = row.querySelector(".rename-box");
    const renameInput = row.querySelector(".rename-input");
    const renameSaveBtn = row.querySelector(".rename-save-btn");
    const renameCancelBtn = row.querySelector(".rename-cancel-btn");
    const renewOpenBtn = row.querySelector(".renew-open-btn");
    const renewBox = row.querySelector(".renew-box");
    const renewInput = row.querySelector(".renew-input");
    const renewSaveBtn = row.querySelector(".renew-save-btn");
    const renewCancelBtn = row.querySelector(".renew-cancel-btn");
    const toggleBtn = row.querySelector(".toggle-code-btn");
    const deleteBtn = row.querySelector(".delete-code-btn");

    moveUpBtn.addEventListener("click", () => moveGroupOrder(idx, -1));
    moveDownBtn.addEventListener("click", () => moveGroupOrder(idx, 1));

    membersOpenBtn.addEventListener("click", () => {
      const willOpen = openMembersGroupCode !== grp.code;
      closeAllGroupInlineBoxes();
      openMembersGroupCode = willOpen ? grp.code : "";
      if (willOpen) {
        membersBox.classList.remove("hidden");
        membersOpenBtn.classList.add("active");
        memberInput.focus();
      }
    });

    memberAddForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const newName = memberInput.value.trim();
      if (!newName) {
        showToast("Bir isim yaz.");
        return;
      }
      const exists = members.some(
        (m) => m.toLocaleLowerCase("tr-TR") === newName.toLocaleLowerCase("tr-TR")
      );
      if (exists) {
        showToast("Bu isim zaten ekli.");
        memberInput.select();
        return;
      }

      memberAddBtn.disabled = true;
      try {
        await setDoc(
          doc(db, "admin_code_meta", grp.code),
          { members: [...members, newName], updatedAt: serverTimestamp() },
          { merge: true }
        );
        openMembersGroupCode = grp.code;
        focusMembersInputNext = true;
        showToast(`${newName} eklendi.`);
        await loadAdminAll(false);
      } catch (err) {
        console.error(err);
        memberAddBtn.disabled = false;
        showToast("Eklenemedi.");
      }
    });

    row.querySelectorAll(".member-remove-btn").forEach((rmBtn) => {
      rmBtn.addEventListener("click", async () => {
        const mIdx = Number(rmBtn.getAttribute("data-idx"));
        if (!Number.isInteger(mIdx) || mIdx < 0 || mIdx >= members.length) return;
        const removedName = members[mIdx];
        rmBtn.disabled = true;
        try {
          const updated = members.filter((_, i) => i !== mIdx);
          await setDoc(
            doc(db, "admin_code_meta", grp.code),
            { members: updated, updatedAt: serverTimestamp() },
            { merge: true }
          );
          openMembersGroupCode = grp.code;
          showToast(`${removedName} kaldırıldı.`);
          await loadAdminAll(false);
        } catch (err) {
          console.error(err);
          rmBtn.disabled = false;
          showToast("Kaldırılamadı.");
        }
      });
    });

    renameOpenBtn.addEventListener("click", () => {
      const willOpen = renameBox.classList.contains("hidden");
      closeAllGroupInlineBoxes();
      openMembersGroupCode = "";
      if (willOpen) {
        renameBox.classList.remove("hidden");
        renameInput.value = grp.label || "";
        renameInput.focus();
      }
    });

    renameCancelBtn.addEventListener("click", () => renameBox.classList.add("hidden"));

    renameBox.addEventListener("submit", async (e) => {
      e.preventDefault();
      const newLabel = renameInput.value.trim();
      if (newLabel.length < 2) {
        showToast("Grup adı en az 2 karakter olmalı.");
        return;
      }
      if (newLabel === (grp.label || "")) {
        renameBox.classList.add("hidden");
        return;
      }

      renameSaveBtn.disabled = true;
      try {
        await setDoc(
          doc(db, "admin_code_meta", grp.code),
          { label: newLabel, updatedAt: serverTimestamp() },
          { merge: true }
        );
        showToast(`Güncellendi: ${newLabel}`);
        await loadAdminAll(false);
      } catch (err) {
        console.error(err);
        renameSaveBtn.disabled = false;
        showToast("Güncellenemedi.");
      }
    });

    renewOpenBtn.addEventListener("click", () => {
      const willOpen = renewBox.classList.contains("hidden");
      closeAllGroupInlineBoxes();
      openMembersGroupCode = "";
      if (willOpen) {
        renewBox.classList.remove("hidden");
        renewInput.focus();
      }
    });

    renewCancelBtn.addEventListener("click", () => {
      renewInput.value = "";
      renewBox.classList.add("hidden");
    });

    renewBox.addEventListener("submit", async (e) => {
      e.preventDefault();
      const newCode = normalizeCode(renewInput.value);
      if (!isValidCodeFormat(newCode)) {
        showToast("Geçersiz kod: en az 3 karakter (a-z, 0-9, - veya _).");
        return;
      }
      if (newCode === grp.code) {
        showToast("Yeni kod eskisiyle aynı olamaz.");
        return;
      }
      if (adminCodeMetaMap[newCode]) {
        showToast("Bu kod daha önce kullanılmış. Başka bir kod yaz.");
        return;
      }

      renewSaveBtn.disabled = true;
      try {
        const now = serverTimestamp();
        const preservedOrder = typeof grp.order === "number" ? grp.order : idx;
        const preservedMembers = getGroupMembers(grp);
        const batch = writeBatch(db);
        batch.delete(doc(db, "access_codes", grp.code));
        batch.set(doc(db, "access_codes", newCode), { active: true });
        batch.set(
          doc(db, "admin_code_meta", grp.code),
          {
            label: grp.label,
            code: grp.code,
            active: false,
            archived: true,
            replacedBy: newCode,
            updatedAt: now
          },
          { merge: true }
        );
        batch.set(doc(db, "admin_code_meta", newCode), {
          label: grp.label,
          code: newCode,
          active: true,
          archived: false,
          order: preservedOrder,
          members: preservedMembers,
          createdAt: now,
          updatedAt: now
        });
        await batch.commit();
        if (openMembersGroupCode === grp.code) openMembersGroupCode = newCode;
        showToast(`Kod yenilendi: ${newCode}`);
        await loadAdminAll(false);
      } catch (err) {
        console.error(err);
        renewSaveBtn.disabled = false;
        showToast("Kod yenilenemedi.");
      }
    });

    toggleBtn.addEventListener("click", async () => {
      toggleBtn.disabled = true;
      try {
        const nextState = !grp.active;
        const batch = writeBatch(db);
        batch.set(doc(db, "access_codes", grp.code), { active: nextState });
        batch.set(
          doc(db, "admin_code_meta", grp.code),
          { active: nextState, updatedAt: serverTimestamp() },
          { merge: true }
        );
        await batch.commit();
        showToast(nextState ? "Aktif edildi." : "Durduruldu.");
        await loadAdminAll(false);
      } catch (err) {
        console.error(err);
        toggleBtn.disabled = false;
        showToast("İşlem başarısız.");
      }
    });

    deleteBtn.addEventListener("click", async () => {
      const confirmed = await openConfirmModal({
        title: "Grup Kodunu İptal Et",
        message: `"${grp.label || grp.code}" (${grp.code}) erişim kodu iptal edilecek. Bu kodla artık giriş yapılamaz. Onaylıyor musun?`,
        okText: "İptal et",
        danger: true
      });
      if (!confirmed) return;

      deleteBtn.disabled = true;
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, "access_codes", grp.code));
        batch.set(
          doc(db, "admin_code_meta", grp.code),
          { active: false, archived: true, deleted: true, updatedAt: serverTimestamp() },
          { merge: true }
        );
        await batch.commit();
        if (openMembersGroupCode === grp.code) openMembersGroupCode = "";
        showToast("Kod iptal edildi.");
        await loadAdminAll(false);
      } catch (err) {
        console.error(err);
        deleteBtn.disabled = false;
        showToast("İptal edilemedi.");
      }
    });

    groupListEl.appendChild(row);

    if (isMembersOpen && focusMembersInputNext) {
      focusMembersInputNext = false;
      setTimeout(() => memberInput.focus(), 0);
    }
  });
}

toggleAcceptingBtn.addEventListener("click", async () => {
  toggleAcceptingBtn.disabled = true;
  try {
    const nextVal = !siteSettings.acceptingQuestions;
    await setDoc(
      doc(db, "site_config", "settings"),
      {
        acceptingQuestions: nextVal,
        closedMessage: closedMsgInput.value.trim() || CFG.kapaliMesaj || "",
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    showToast(nextVal ? "Soru alımı açıldı." : "Soru alımı kapatıldı.");
    await loadAdminAll(false);
  } catch (err) {
    console.error(err);
    showToast("Güncellenemedi.");
  } finally {
    toggleAcceptingBtn.disabled = false;
  }
});

saveClosedMsgBtn.addEventListener("click", async () => {
  const msg = closedMsgInput.value.trim() || CFG.kapaliMesaj || "";
  saveClosedMsgBtn.disabled = true;
  const prevText = saveClosedMsgBtn.textContent;
  saveClosedMsgBtn.textContent = "Kaydediliyor...";
  try {
    await setDoc(
      doc(db, "site_config", "settings"),
      {
        acceptingQuestions: siteSettings.acceptingQuestions,
        closedMessage: msg,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    showToast("Kaydedildi.");
    await loadAdminAll(false);
  } catch (err) {
    console.error(err);
    showToast("Kaydedilemedi.");
  } finally {
    saveClosedMsgBtn.disabled = false;
    saveClosedMsgBtn.textContent = prevText;
  }
});

$("addGroupForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const label = $("newGroupLabel").value.trim();
  const code = normalizeCode($("newGroupCode").value);

  if (label.length < 2) {
    showToast("Grup adı en az 2 karakter olmalı.");
    return;
  }
  if (!isValidCodeFormat(code)) {
    showToast("Kod en az 3 karakter ve sadece a-z, 0-9, - veya _ olmalı.");
    return;
  }
  if (adminCodeMetaMap[code]) {
    showToast("Bu kod daha önce kullanılmış. Başka bir kod yaz.");
    return;
  }

  const btn = $("addGroupBtn");
  btn.disabled = true;
  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    const needsNormalize = activeGroups.some((g) => typeof g.order !== "number");
    let nextOrder = 0;

    if (needsNormalize) {
      activeGroups.forEach((g, i) => {
        batch.set(doc(db, "admin_code_meta", g.code), { order: i }, { merge: true });
      });
      nextOrder = activeGroups.length;
    } else {
      nextOrder = activeGroups.length ? Math.max(...activeGroups.map((g) => g.order)) + 1 : 0;
    }

    batch.set(doc(db, "access_codes", code), { active: true });
    batch.set(doc(db, "admin_code_meta", code), {
      label,
      code,
      active: true,
      archived: false,
      order: nextOrder,
      members: [],
      createdAt: now,
      updatedAt: now
    });
    await batch.commit();
    $("newGroupLabel").value = "";
    $("newGroupCode").value = "";
    openMembersGroupCode = code;
    showToast(`Eklendi: ${code}`);
    await loadAdminAll(false);
  } catch (err) {
    console.error(err);
    showToast("Eklenemedi.");
  } finally {
    btn.disabled = false;
  }
});

/* ==========================================================================
   13. DIŞA AKTARMA & TOPLU SİLME (YALNIZCA GERÇEK FIRESTORE KAYITLARI)
   ========================================================================== */
function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

$("exportTxtBtn").addEventListener("click", () => {
  if (!adminRealItems.length) {
    showToast("Dışa aktarılacak soru yok.");
    return;
  }
  const lines = adminRealItems.map((item, idx) => {
    const vis =
      item.status === "answered"
        ? item.isPublic
          ? item.pinned
            ? "Herkese Açık (Sabit)"
            : "Herkese Açık"
          : "Özel"
        : "Bekliyor";
    const favSuffix = adminRealFavIds.has(item.id) ? " | Favori" : "";
    return [
      `#${idx + 1} | ${formatDate(item.createdAt)} | ${vis}${favSuffix}`,
      `Soru: ${item.question}`,
      `Cevap: ${item.answer || "(Henüz cevaplanmadı)"}`,
      "----------------------------------------"
    ].join("\n");
  });
  downloadFile(
    `soru-cevap-${new Date().toISOString().slice(0, 10)}.txt`,
    lines.join("\n\n"),
    "text/plain;charset=utf-8"
  );
  showToast(".txt indirildi.");
});

$("exportJsonBtn").addEventListener("click", () => {
  if (!adminRealItems.length) {
    showToast("Dışa aktarılacak veri yok.");
    return;
  }
  const payload = adminRealItems.map((item) => {
    const meta = adminCodeMetaMap[item.groupCode];
    return {
      id: item.id,
      question: item.question,
      answer: item.answer || "",
      status: item.status,
      visibilityPref: item.visibilityPref,
      isPublic: Boolean(item.isPublic),
      pinned: Boolean(item.pinned),
      adminFavorite: adminRealFavIds.has(item.id),
      groupCode: item.groupCode || null,
      groupLabel: (meta && meta.label) || null,
      groupMembers: getGroupMembers(meta),
      createdAt: item.createdAt && typeof item.createdAt.toDate === "function" ? item.createdAt.toDate().toISOString() : null,
      answeredAt: item.answeredAt && typeof item.answeredAt.toDate === "function" ? item.answeredAt.toDate().toISOString() : null
    };
  });
  downloadFile(
    `soru-cevap-yedek-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    "application/json;charset=utf-8"
  );
  showToast(".json indirildi.");
});

function openBulkConfirm(mode) {
  bulkDeleteMode = mode;
  bulkConfirmInput.value = "";
  bulkConfirmLabel.textContent =
    mode === "pending"
      ? "Bekleyen tüm gerçek sorular kalıcı olarak silinecek. Onay için SIL yaz."
      : "Tüm gerçek sorular ve cevaplar kalıcı olarak silinecek. Onay için SIL yaz.";
  bulkConfirmBox.classList.remove("hidden");
  bulkConfirmInput.focus();
}

$("bulkModePendingBtn").addEventListener("click", () => openBulkConfirm("pending"));
$("bulkModeAllBtn").addEventListener("click", () => openBulkConfirm("all"));
$("bulkCancelBtn").addEventListener("click", closeBulkConfirm);

bulkConfirmBox.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!bulkDeleteMode) return;
  const check = bulkConfirmInput.value.trim().toUpperCase().replace(/İ/g, "I");
  if (check !== "SIL") {
    showToast("Onay için SIL yazmalısın.");
    return;
  }

  const targets =
    bulkDeleteMode === "pending"
      ? adminRealItems.filter((i) => i.status !== "answered")
      : adminRealItems.slice();

  if (!targets.length && bulkDeleteMode === "pending") {
    showToast("Silinecek bekleyen soru yok.");
    closeBulkConfirm();
    return;
  }

  bulkExecuteBtn.disabled = true;
  bulkExecuteBtn.textContent = "Siliniyor...";

  try {
    let deletedCount = 0;
    const nextFavs = new Set(adminRealFavIds);
    let favChanged = false;

    for (let i = 0; i < targets.length; i += 200) {
      const chunk = targets.slice(i, i + 200);
      const batch = writeBatch(db);
      chunk.forEach((item) => {
        batch.delete(item.ref);
        batch.delete(doc(db, "public_qa", item.id));
      });
      await batch.commit();
      chunk.forEach((item) => {
        clearDraft(item.id);
        openAdminEditIds.delete(item.id);
        if (nextFavs.delete(item.id)) favChanged = true;
      });
      deletedCount += chunk.length;
    }

    if (bulkDeleteMode === "all") {
      const pubSnap = await getDocs(collection(db, "public_qa"));
      for (let i = 0; i < pubSnap.docs.length; i += 400) {
        const chunk = pubSnap.docs.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        deletedCount += chunk.length;
      }
      if (nextFavs.size > 0) {
        nextFavs.clear();
        favChanged = true;
      }
    }

    if (favChanged) {
      await setDoc(doc(db, "admin_code_meta", ADMIN_FAVS_DOC_ID), {
        archived: true,
        system: true,
        favIds: Array.from(nextFavs),
        updatedAt: serverTimestamp()
      });
      adminRealFavIds = nextFavs;
    }

    closeBulkConfirm();
    showToast(deletedCount > 0 ? "Silindi." : "Silinecek kayıt yok.");
    await loadAdminAll(false);
  } catch (err) {
    console.error(err);
    showToast("Silme sırasında hata oluştu.");
  } finally {
    bulkExecuteBtn.disabled = false;
    bulkExecuteBtn.textContent = "Kalıcı sil";
  }
});

/* ==========================================================================
   14. ROTA & OTURUM YÖNETİMİ
   ========================================================================== */
async function enterAdminPanelIfAuthorized() {
  const user = auth ? auth.currentUser : null;
  if (!user || user.isAnonymous) {
    adminAuthorized = false;
    testerViewActive = false;
    testerBanner.classList.add("hidden");
    adminLoadingBox.classList.add("hidden");
    adminLoginBox.classList.remove("hidden");
    adminPanelBox.classList.add("hidden");
    syncDockLayout();
    return;
  }

  adminLoginBox.classList.add("hidden");
  if (adminPanelBox.classList.contains("hidden") && !testerViewActive) {
    adminLoadingBox.classList.remove("hidden");
  }

  const ok = await loadAdminAll(true);
  if (window.location.hash !== "#admin") return;

  adminLoadingBox.classList.add("hidden");

  if (ok) {
    adminAuthorized = true;
    adminLoginError.classList.add("hidden");
    adminLoginBox.classList.add("hidden");

    if (isTesterModeActive()) {
      adminPanelBox.classList.remove("hidden");
      await enterTesterView({ restoreTab: true });
      return;
    }

    adminPanelBox.classList.remove("hidden");
    switchAdminSection(adminSection, true);
  } else {
    adminAuthorized = false;
    testerViewActive = false;
    setTesterModeActive(false);
    await signOut(auth);
    adminLoginError.textContent = "Yönetici hesabı veya veritabanı kuralları doğrulanamadı.";
    adminLoginError.classList.remove("hidden");
    adminLoginBox.classList.remove("hidden");
    adminPanelBox.classList.add("hidden");
  }
  syncDockLayout();
}

async function syncRoute() {
  closePngModal();
  closeConfirmModal(false);
  const isAdminRoute = window.location.hash === "#admin";

  if (isAdminRoute) {
    bootLoader.classList.add("hidden");
    gateView.classList.add("hidden");
    publicView.classList.add("hidden");
    adminView.classList.remove("hidden");
    document.title = "Yönetici";
    if (authInitialized) {
      await enterAdminPanelIfAuthorized();
    } else {
      adminLoadingBox.classList.remove("hidden");
      syncDockLayout();
    }
    return;
  }

  if (testerViewActive) {
    testerViewActive = false;
    setTesterModeActive(false);
    testerBanner.classList.add("hidden");
  }

  adminView.classList.add("hidden");
  const currentUid = auth && auth.currentUser ? auth.currentUser.uid : "";
  if (gateUnlocked && currentUid && currentUid === sessionUid) {
    bootLoader.classList.add("hidden");
    gateView.classList.add("hidden");
    publicView.classList.remove("hidden");
    document.title = CFG.baslik || "Bana Sor";
    syncVisitorPanelsDOM(false);
    return;
  }

  if (authInitialized && isConfigured) {
    let savedCode = "";
    try {
      savedCode = window.localStorage.getItem(STORAGE_CODE_KEY) || "";
    } catch (_) {}
    if (savedCode) {
      bootLoader.classList.remove("hidden");
      gateView.classList.add("hidden");
      publicView.classList.add("hidden");
      syncDockLayout();
      await verifyAndUnlock(savedCode, true);
      return;
    }
  }

  showGateForm();
}

window.addEventListener("hashchange", syncRoute);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  if (!publicView.classList.contains("hidden") && !visitorSettingsOpen && visitorTab === "pending") {
    refreshElapsedLabels(pendingList);
  } else if (
    !adminView.classList.contains("hidden") &&
    !adminPanelBox.classList.contains("hidden") &&
    adminSection === "pending"
  ) {
    refreshElapsedLabels(adminList);
  }
});

if (window.location.hash === "#admin") {
  bootLoader.classList.add("hidden");
  adminView.classList.remove("hidden");
  adminLoadingBox.classList.remove("hidden");
  document.title = "Yönetici";
}

if (auth) {
  onAuthStateChanged(auth, async (user) => {
    const firstRun = !authInitialized;
    authInitialized = true;

    if (!verifyingAccess && (!user || user.uid !== sessionUid)) {
      resetCooldown();
      gateUnlocked = false;
      verifiedGroupCode = "";
      sessionUid = "";
    }

    if (!user || user.isAnonymous) {
      adminAuthorized = false;
      resetAdminSessionUI({ clearStoredSection: false });
      adminLoadingBox.classList.add("hidden");
      adminLoginBox.classList.remove("hidden");
      adminPanelBox.classList.add("hidden");
      syncDockLayout();
    } else if (!firstRun && window.location.hash === "#admin") {
      await enterAdminPanelIfAuthorized();
    }

    if (firstRun && !verifyingAccess) {
      await syncRoute();
    }
  });
} else {
  authInitialized = true;
  adminLoadingBox.classList.add("hidden");
  adminLoginBox.classList.remove("hidden");
  syncRoute();
}
