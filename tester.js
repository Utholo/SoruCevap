/**
 * İzole Tester Modu (Yarı Yönetici) Depolama ve Durum Modülü
 * Gerçek Firestore verilerine, istatistiklere ve yedeklere dokunmaz.
 */

export const TESTER_GROUP_CODE = "__tester__";

const TESTER_ID_PREFIX = "test_";

const KEYS = {
  questions: "anonim_qa_tester_questions_v1",
  visitorFavs: "anonim_qa_tester_v_favs_v1",
  adminFavs: "anonim_qa_tester_a_favs_v1",
  seenMyAns: "anonim_qa_tester_seen_my_v1",
  seenPublic: "anonim_qa_tester_seen_pub_v1",
  sessionActive: "anonim_qa_tester_active_v1",
  sessionClosedPreview: "anonim_qa_tester_closed_preview_v1"
};

const memLocal = new Map();
const memSession = new Map();

function readStorage(kind, key) {
  const mem = kind === "session" ? memSession : memLocal;
  if (mem.has(key)) return mem.get(key);
  try {
    const store = kind === "session" ? window.sessionStorage : window.localStorage;
    return store.getItem(key);
  } catch (_) {
    return null;
  }
}

function writeStorage(kind, key, value) {
  const mem = kind === "session" ? memSession : memLocal;
  try {
    const store = kind === "session" ? window.sessionStorage : window.localStorage;
    store.setItem(key, value);
    mem.delete(key);
  } catch (_) {
    mem.set(key, value);
  }
}

function removeStorage(kind, key) {
  const mem = kind === "session" ? memSession : memLocal;
  mem.delete(key);
  try {
    const store = kind === "session" ? window.sessionStorage : window.localStorage;
    store.removeItem(key);
  } catch (_) {}
}

function readIdSet(key) {
  try {
    const raw = readStorage("local", key);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x) => typeof x === "string" && x.length > 0));
  } catch (_) {
    return new Set();
  }
}

function writeIdSet(key, set) {
  const arr = Array.from(set);
  if (!arr.length) {
    removeStorage("local", key);
    return;
  }
  writeStorage("local", key, JSON.stringify(arr));
}

function addIdsToSet(key, ids) {
  if (!ids) return false;
  const set = readIdSet(key);
  let changed = false;
  for (const id of ids) {
    if (typeof id === "string" && id.length > 0 && !set.has(id)) {
      set.add(id);
      changed = true;
    }
  }
  if (changed) writeIdSet(key, set);
  return changed;
}

function pruneIdSet(key, validIdSet) {
  if (!(validIdSet instanceof Set)) return false;
  const set = readIdSet(key);
  if (!set.size) return false;
  let changed = false;
  for (const id of Array.from(set)) {
    if (!validIdSet.has(id)) {
      set.delete(id);
      changed = true;
    }
  }
  if (changed) writeIdSet(key, set);
  return changed;
}

function randomHex12() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  }
  if (window.crypto && typeof window.crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(6);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`.slice(0, 12);
}

function generateTestId(existingIds) {
  let candidate = `${TESTER_ID_PREFIX}${randomHex12()}`;
  while (existingIds && existingIds.has(candidate)) {
    candidate = `${TESTER_ID_PREFIX}${randomHex12()}`;
  }
  return candidate;
}

function validMs(val) {
  return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : null;
}

function makeCompatTimestamp(ms) {
  const safe = validMs(ms);
  if (safe === null) return null;
  return {
    toMillis: () => safe,
    toDate: () => new Date(safe)
  };
}

function readRawQuestions() {
  try {
    const raw = readStorage("local", KEYS.questions);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r) =>
        r &&
        typeof r === "object" &&
        typeof r.id === "string" &&
        r.id.startsWith(TESTER_ID_PREFIX) &&
        typeof r.question === "string" &&
        r.question.trim().length > 0
    );
  } catch (_) {
    return [];
  }
}

function writeRawQuestions(list) {
  if (!list.length) {
    removeStorage("local", KEYS.questions);
    return;
  }
  writeStorage("local", KEYS.questions, JSON.stringify(list));
}

function hydrateRecord(raw) {
  const isAnswered = raw.status === "answered" && typeof raw.answer === "string" && raw.answer.trim().length > 0;
  const isPublic = isAnswered && Boolean(raw.isPublic);
  const pinned = isPublic && Boolean(raw.pinned);

  const createdMs = validMs(raw.createdAtMs);
  const answeredMs = isAnswered ? (validMs(raw.answeredAtMs) || createdMs) : null;
  const pinnedMs = pinned ? (validMs(raw.pinnedAtMs) || answeredMs || createdMs) : null;

  return {
    id: raw.id,
    isTester: true,
    question: raw.question,
    visibilityPref: raw.visibilityPref === "public" ? "public" : "private",
    status: isAnswered ? "answered" : "pending",
    answer: isAnswered ? raw.answer : "",
    isPublic,
    pinned,
    createdAt: makeCompatTimestamp(createdMs),
    answeredAt: makeCompatTimestamp(answeredMs),
    pinnedAt: makeCompatTimestamp(pinnedMs),
    askerToken: TESTER_GROUP_CODE,
    groupCode: TESTER_GROUP_CODE
  };
}

/* ==========================================================================
   OTURUM DURUMU (sessionStorage: YENİLEMEDE KORUNUR, SEKME KAPANINCA SIFIRLANIR)
   ========================================================================== */
export function isTesterModeActive() {
  return readStorage("session", KEYS.sessionActive) === "1";
}

export function setTesterModeActive(active) {
  removeStorage("session", KEYS.sessionClosedPreview);
  if (active) {
    writeStorage("session", KEYS.sessionActive, "1");
  } else {
    removeStorage("session", KEYS.sessionActive);
  }
}

export function isTesterClosedPreview() {
  return isTesterModeActive() && readStorage("session", KEYS.sessionClosedPreview) === "1";
}

export function setTesterClosedPreview(enabled) {
  if (enabled && isTesterModeActive()) {
    writeStorage("session", KEYS.sessionClosedPreview, "1");
  } else {
    removeStorage("session", KEYS.sessionClosedPreview);
  }
}

/* ==========================================================================
   TEST SORULARI CRUD (localStorage)
   ========================================================================== */
export function isTesterItem(itemOrId) {
  if (!itemOrId) return false;
  if (typeof itemOrId === "string") return itemOrId.startsWith(TESTER_ID_PREFIX);
  return Boolean(itemOrId.isTester) || (typeof itemOrId.id === "string" && itemOrId.id.startsWith(TESTER_ID_PREFIX));
}

export function getTesterQuestions() {
  return readRawQuestions()
    .map(hydrateRecord)
    .sort((a, b) => (b.createdAt ? b.createdAt.toMillis() : 0) - (a.createdAt ? a.createdAt.toMillis() : 0));
}

export function getTesterPublicQuestions() {
  return getTesterQuestions().filter((item) => item.status === "answered" && item.isPublic);
}

export function hasTesterData() {
  if (readRawQuestions().length > 0) return true;
  if (readIdSet(KEYS.visitorFavs).size > 0) return true;
  if (getTesterAdminFavIds().size > 0) return true;
  if (readIdSet(KEYS.seenMyAns).size > 0) return true;
  if (readIdSet(KEYS.seenPublic).size > 0) return true;
  return false;
}

export function addTesterQuestion(questionText, visibilityPref, maxLen = 500) {
  const limit = Math.min(Math.max(Number(maxLen) || 500, 20), 500);
  const cleanText = String(questionText || "").trim().slice(0, limit);
  if (cleanText.length < 2) return null;

  const list = readRawQuestions();
  const existingIds = new Set(list.map((r) => r.id));
  const nowMs = Date.now();
  const record = {
    id: generateTestId(existingIds),
    question: cleanText,
    visibilityPref: visibilityPref === "public" ? "public" : "private",
    status: "pending",
    answer: "",
    isPublic: false,
    pinned: false,
    createdAtMs: nowMs,
    answeredAtMs: null,
    pinnedAtMs: null
  };
  list.unshift(record);
  writeRawQuestions(list);
  return hydrateRecord(record);
}

export function answerTesterQuestion(id, { answer, isPublic }) {
  const cleanAnswer = String(answer || "").trim();
  if (!cleanAnswer) return null;

  const list = readRawQuestions();
  const idx = list.findIndex((r) => r.id === id);
  if (idx === -1) return null;

  const current = list[idx];
  const nowMs = Date.now();
  const publishPublic = Boolean(isPublic);
  const keepPinned = publishPublic ? Boolean(current.pinned) : false;

  const updated = {
    ...current,
    answer: cleanAnswer,
    status: "answered",
    isPublic: publishPublic,
    pinned: keepPinned,
    pinnedAtMs: keepPinned ? (validMs(current.pinnedAtMs) || nowMs) : null,
    answeredAtMs: validMs(current.answeredAtMs) || nowMs
  };

  list[idx] = updated;
  writeRawQuestions(list);

  if (!publishPublic) {
    const seenPub = readIdSet(KEYS.seenPublic);
    if (seenPub.delete(id)) writeIdSet(KEYS.seenPublic, seenPub);
  }

  return hydrateRecord(updated);
}

export function toggleTesterPin(id) {
  const list = readRawQuestions();
  const idx = list.findIndex((r) => r.id === id);
  if (idx === -1) return null;

  const current = list[idx];
  if (current.status !== "answered" || !current.isPublic) return null;

  const nextPinned = !Boolean(current.pinned);
  const updated = {
    ...current,
    pinned: nextPinned,
    pinnedAtMs: nextPinned ? Date.now() : null
  };

  list[idx] = updated;
  writeRawQuestions(list);
  return hydrateRecord(updated);
}

export function deleteTesterQuestion(id) {
  const list = readRawQuestions();
  const next = list.filter((r) => r.id !== id);
  if (next.length === list.length) return false;

  writeRawQuestions(next);

  [KEYS.visitorFavs, KEYS.adminFavs, KEYS.seenMyAns, KEYS.seenPublic].forEach((key) => {
    const set = readIdSet(key);
    if (set.delete(id)) writeIdSet(key, set);
  });

  return true;
}

/* ==========================================================================
   TESTER ZİYARETÇİ FAVORİLERİ & OKUNMAMIŞ ROZET TAKİBİ (İZOLASYONLU)
   ========================================================================== */
export function getTesterVisitorFavIds() {
  return readIdSet(KEYS.visitorFavs);
}

export function toggleTesterVisitorFav(id) {
  if (typeof id !== "string" || !id) return null;
  const set = readIdSet(KEYS.visitorFavs);
  const added = !set.has(id);
  if (added) set.add(id);
  else set.delete(id);
  writeIdSet(KEYS.visitorFavs, set);
  return added;
}

export function pruneTesterVisitorFavs(validIdSet) {
  return pruneIdSet(KEYS.visitorFavs, validIdSet);
}

export function getTesterSeenMyIds() {
  return readIdSet(KEYS.seenMyAns);
}

export function markTesterMyAnswersSeen(ids) {
  addIdsToSet(KEYS.seenMyAns, ids);
}

export function pruneTesterSeenMy(validIdSet) {
  pruneIdSet(KEYS.seenMyAns, validIdSet);
}

export function getTesterSeenPublicIds() {
  return readIdSet(KEYS.seenPublic);
}

export function markTesterPublicSeen(ids) {
  addIdsToSet(KEYS.seenPublic, ids);
}

export function pruneTesterSeenPublic(validIdSet) {
  pruneIdSet(KEYS.seenPublic, validIdSet);
}

/* ==========================================================================
   TESTER YÖNETİCİ FAVORİLERİ (YEREL, FIRESTORE'A YAZILMAZ)
   ========================================================================== */
export function getTesterAdminFavIds() {
  const set = readIdSet(KEYS.adminFavs);
  if (!set.size) return set;

  const validIds = new Set(readRawQuestions().map((r) => r.id));
  let changed = false;
  for (const id of Array.from(set)) {
    if (!validIds.has(id)) {
      set.delete(id);
      changed = true;
    }
  }
  if (changed) writeIdSet(KEYS.adminFavs, set);
  return set;
}

export function toggleTesterAdminFav(id) {
  if (!isTesterItem(id)) return null;
  const exists = readRawQuestions().some((r) => r.id === id);
  if (!exists) return null;

  const set = getTesterAdminFavIds();
  const added = !set.has(id);
  if (added) set.add(id);
  else set.delete(id);
  writeIdSet(KEYS.adminFavs, set);
  return added;
}

/* ==========================================================================
   TEK TUŞLA TÜM TEST VERİLERİNİ SIFIRLAMA
   ========================================================================== */
export function resetAllTesterData({ keepActive = true } = {}) {
  removeStorage("local", KEYS.questions);
  removeStorage("local", KEYS.visitorFavs);
  removeStorage("local", KEYS.adminFavs);
  removeStorage("local", KEYS.seenMyAns);
  removeStorage("local", KEYS.seenPublic);
  removeStorage("session", KEYS.sessionClosedPreview);
  if (!keepActive) {
    removeStorage("session", KEYS.sessionActive);
  }
}
