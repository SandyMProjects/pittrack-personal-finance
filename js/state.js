import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';
import { generateId, getCycleRange, toLocalISO } from './utils.js';

const STORAGE_KEY = 'pittrack_data_v1';
const OWNER_KEY = 'pittrack_owner_uid';
const FIREBASE_SDK_VERSION = '13.5.1';

const COLLECTIONS = {
  transactions: 'transactions',
  categories: 'categories',
  goals: 'goals',
  settings: 'settings'
};

export const GROUP_META = {
  wajib: { label: 'Wajib', ratio: 0.5, color: 'cyan', hex: '#38bdf8' },
  darurat: { label: 'Darurat', ratio: 0.15, color: 'amber', hex: '#f59e0b' },
  fleksibel: { label: 'Fleksibel', ratio: 0.1, color: 'purple', hex: '#a78bfa' },
  target: { label: 'Target', ratio: 0.25, color: 'green', hex: '#22c55e' }
};

export const GOAL_PRESETS = {
  setup: {
    name: 'Paket Setup Meja Kerja',
    items: [
      { id: 'goal_setup_monitor', name: 'Monitor Eksternal 24 Inci', price: 1800000, note: 'Prioritas utama untuk produktivitas', purchased: false },
      { id: 'goal_setup_kb', name: 'Keyboard Mekanikal Wireless', price: 650000, note: 'Nyaman untuk penggunaan harian', purchased: false },
      { id: 'goal_setup_mouse', name: 'Mouse Ergonomis', price: 350000, note: 'Mendukung kerja durasi lama', purchased: false },
      { id: 'goal_setup_chair', name: 'Kursi Kerja Ergonomis', price: 1500000, note: 'Peningkatan jangka panjang', purchased: false }
    ]
  },
  travel: {
    name: 'Paket Liburan Akhir Tahun',
    items: [
      { id: 'goal_travel_ticket', name: 'Tiket Transportasi PP', price: 1500000, note: 'Pesan lebih awal untuk harga terbaik', purchased: false },
      { id: 'goal_travel_stay', name: 'Penginapan 3 Malam', price: 1800000, note: 'Lokasi dekat pusat kota', purchased: false },
      { id: 'goal_travel_daily', name: 'Konsumsi & Wisata', price: 1200000, note: 'Anggaran harian selama perjalanan', purchased: false },
      { id: 'goal_travel_reserve', name: 'Dana Cadangan Perjalanan', price: 750000, note: 'Antisipasi kebutuhan tak terduga', purchased: false }
    ]
  }
};

export const CHECKLIST_ITEMS = [
  { key: 'harga', text: 'Bandingkan harga dari minimal 2–3 toko tepercaya sebelum membeli.' },
  { key: 'kebutuhan', text: 'Pastikan item ini benar-benar dibutuhkan dan bukan pembelian impulsif.' },
  { key: 'garansi', text: 'Periksa ketentuan garansi resmi serta simpan bukti transaksi dan video unboxing.' },
  { key: 'darurat', text: 'Pastikan dana darurat tetap aman dan tidak terpakai untuk pembelian ini.' },
  { key: 'tunai', text: 'Utamakan pembelian tunai setelah dana terkumpul dan hindari cicilan berbunga.' }
];

function dateInCurrentCycle(dayOffset = 0) {
  const cycle = getCycleRange(1, 0);
  const d = new Date(cycle.start);
  const today = new Date();
  const maxDate = today < cycle.end ? today : cycle.end;
  d.setDate(d.getDate() + dayOffset);
  return toLocalISO(d > maxDate ? maxDate : d);
}

export function createDefaultSettings() {
  return {
    referenceIncome: 6000000,
    cycleStartDay: 1,
    openingBalance: 2500000,
    activeCycleOffset: 0,
    selectedPreset: 'setup',
    monthlySavingsSim: 1500000,
    checklist: {
      harga: false,
      kebutuhan: false,
      garansi: false,
      darurat: false,
      tunai: false
    }
  };
}

export function createDefaultCategories(income = 6000000) {
  const ref = Number(income) || 0;
  const wajibTotal = Math.round(ref * 0.5);
  const tempat = Math.round(wajibTotal * 0.5);
  const makan = Math.round(wajibTotal * 0.3333);
  const internet = Math.max(0, wajibTotal - tempat - makan);
  const darurat = Math.round(ref * 0.15);
  const fleksibel = Math.round(ref * 0.1);
  const tabungan = Math.max(0, ref - wajibTotal - darurat - fleksibel);

  return [
    { id: 'tempat', name: 'Tempat Tinggal & Utilitas', group: 'wajib', limit: tempat, custom: false },
    { id: 'makan', name: 'Makan & Belanja Harian', group: 'wajib', limit: makan, custom: false },
    { id: 'internet', name: 'Internet & Transportasi', group: 'wajib', limit: internet, custom: false },
    { id: 'darurat', name: 'Dana Darurat', group: 'darurat', limit: darurat, custom: false },
    { id: 'fleksibel', name: 'Kebutuhan Fleksibel', group: 'fleksibel', limit: fleksibel, custom: false },
    { id: 'tabungan', name: 'Tabungan Target', group: 'target', limit: tabungan, custom: false }
  ];
}

export function createDefaultGoals(preset = 'setup') {
  const source = GOAL_PRESETS[preset] || GOAL_PRESETS.setup;
  return source.items.map((item) => ({ ...item }));
}

export function createDemoTransactions() {
  return [
    { id: 'tx_demo_1', date: dateInCurrentCycle(0), type: 'income', categoryId: '', amount: 6000000, source: 'Bank Utama', note: 'Gaji bulanan' },
    { id: 'tx_demo_2', date: dateInCurrentCycle(0), type: 'expense', categoryId: 'tempat', amount: 1500000, source: 'Bank Utama', note: 'Sewa tempat tinggal & listrik' },
    { id: 'tx_demo_3', date: dateInCurrentCycle(1), type: 'goal', categoryId: 'tabungan', amount: 1500000, source: 'Rekening Tabungan', note: 'Setoran target bulan berjalan' },
    { id: 'tx_demo_4', date: dateInCurrentCycle(2), type: 'expense', categoryId: 'makan', amount: 680000, source: 'E-Wallet', note: 'Belanja bahan makanan bulanan' },
    { id: 'tx_demo_5', date: dateInCurrentCycle(4), type: 'expense', categoryId: 'internet', amount: 320000, source: 'E-Wallet', note: 'Paket internet & transportasi' },
    { id: 'tx_demo_6', date: dateInCurrentCycle(6), type: 'expense', categoryId: 'darurat', amount: 500000, source: 'Rekening Tabungan', note: 'Sisih dana darurat' },
    { id: 'tx_demo_7', date: dateInCurrentCycle(8), type: 'expense', categoryId: 'fleksibel', amount: 290000, source: 'Tunai', note: 'Kopi & makan akhir pekan' },
    { id: 'tx_demo_8', date: dateInCurrentCycle(10), type: 'expense', categoryId: 'fleksibel', amount: 220000, source: 'E-Wallet', note: 'Hiburan & langganan digital' }
  ];
}

export function createDemoState() {
  return {
    settings: createDefaultSettings(),
    categories: createDefaultCategories(6000000),
    goals: createDefaultGoals('setup'),
    transactions: createDemoTransactions()
  };
}

let firebaseInitialized = false;
let auth = null;
let db = null;
let authApi = null;
let fsApi = null;
let currentUser = null;
let storageMode = 'local'; // 'local' | 'firebase' | 'error'
let lastSyncError = null;
let localBypass = false;

export function getStorageMode() {
  return storageMode;
}

export function getCurrentUser() {
  return currentUser;
}

export function getLastSyncError() {
  return lastSyncError;
}

function formatFirebaseError(err) {
  const code = err?.code || '';
  if (code === 'auth/unauthorized-domain') {
    return 'Domain ini belum terdaftar di Firebase Console > Authentication > Settings > Authorized domains.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Jendela login Google ditutup sebelum proses selesai.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Permintaan login sebelumnya dibatalkan. Silakan coba kembali.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Metode login Google belum aktif pada menu Authentication > Sign-in method.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi ke layanan login Google gagal. Periksa jaringan atau ekstensi pemblokir iklan.';
  }
  if (code === 'permission-denied') {
    return 'Akses Firestore ditolak (permission-denied). Pastikan Security Rules sudah dipublikasikan dan sesuai dengan email Google Anda.';
  }
  if (code === 'unavailable') {
    return 'Tidak dapat menjangkau Firestore. Periksa koneksi internet atau ekstensi pemblokir iklan.';
  }
  return code ? `${code}: ${err.message}` : (err?.message || 'Terjadi kendala saat mengakses Firebase.');
}

function saveLocal(state, ownerUid = undefined) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  if (ownerUid) {
    localStorage.setItem(OWNER_KEY, ownerUid);
  }
}

function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.settings || !Array.isArray(parsed.transactions)) return null;
    parsed.settings = { ...createDefaultSettings(), ...parsed.settings };
    return parsed;
  } catch {
    return null;
  }
}

function getLocalStateForUser(uid) {
  const storedOwner = localStorage.getItem(OWNER_KEY);
  if (!storedOwner || storedOwner === uid) {
    return loadLocal();
  }
  return null;
}

function userColRef(uid, name) {
  return fsApi.collection(db, 'users', uid, name);
}

function userDocRef(uid, name, id) {
  return fsApi.doc(db, 'users', uid, name, id);
}

function canSyncFirestore() {
  return Boolean(db && fsApi && currentUser && storageMode === 'firebase');
}

async function safeFirestoreWrite(operation) {
  if (!canSyncFirestore()) return true;
  try {
    await operation();
    lastSyncError = null;
    return true;
  } catch (err) {
    console.warn('Gagal menulis ke Firestore:', err);
    storageMode = 'error';
    lastSyncError = formatFirebaseError(err);
    return false;
  }
}

async function ensureFirebaseInitialized() {
  if (firebaseInitialized) return true;
  if (!isFirebaseConfigured()) return false;

  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`${base}/firebase-app.js`),
      import(`${base}/firebase-auth.js`),
      import(`${base}/firebase-firestore.js`)
    ]);

    const app = appMod.initializeApp(firebaseConfig);
    auth = authMod.getAuth(app);
    db = fsMod.getFirestore(app);
    authApi = authMod;
    fsApi = fsMod;
    firebaseInitialized = true;
    return true;
  } catch (err) {
    console.warn('Firebase SDK gagal dimuat, menggunakan mode lokal:', err);
    storageMode = 'error';
    lastSyncError = formatFirebaseError(err);
    return false;
  }
}

function waitForAuthInit() {
  return new Promise((resolve) => {
    const unsub = authApi.onAuthStateChanged(auth, (user) => {
      unsub();
      resolve(user || null);
    });
  });
}

async function syncAllToFirestore(state, uid) {
  if (!db || !fsApi || !uid) return;

  const replaceCollection = async (colName, items) => {
    const snap = await fsApi.getDocs(userColRef(uid, colName));
    const keepIds = new Set(items.map((item) => item.id));
    await Promise.all([
      ...snap.docs.filter((d) => !keepIds.has(d.id)).map((d) => fsApi.deleteDoc(d.ref)),
      ...items.map((item) => fsApi.setDoc(userDocRef(uid, colName, item.id), item))
    ]);
  };

  await Promise.all([
    fsApi.setDoc(userDocRef(uid, COLLECTIONS.settings, 'main'), state.settings),
    replaceCollection(COLLECTIONS.categories, state.categories),
    replaceCollection(COLLECTIONS.goals, state.goals),
    replaceCollection(COLLECTIONS.transactions, state.transactions)
  ]);
}

export async function initFirebaseSession() {
  localBypass = false;
  lastSyncError = null;

  const ready = await ensureFirebaseInitialized();
  if (!ready || !auth || !authApi) {
    currentUser = null;
    if (!isFirebaseConfigured()) {
      storageMode = 'local';
    }
    return { needsLogin: false, user: null, authError: lastSyncError };
  }

  let redirectError = null;
  try {
    await authApi.getRedirectResult(auth);
  } catch (err) {
    redirectError = formatFirebaseError(err);
  }

  currentUser = await waitForAuthInit();
  if (!currentUser) {
    storageMode = 'local';
    return { needsLogin: true, user: null, authError: redirectError };
  }

  return { needsLogin: false, user: currentUser, authError: null };
}

export async function signInWithGoogle() {
  const ready = await ensureFirebaseInitialized();
  if (!ready || !auth || !authApi) {
    return {
      user: null,
      redirected: false,
      error: lastSyncError || 'Konfigurasi Firebase belum diisi di js/firebase-config.js.'
    };
  }

  const provider = new authApi.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await authApi.signInWithPopup(auth, provider);
    currentUser = result.user;
    localBypass = false;
    lastSyncError = null;
    return { user: currentUser, redirected: false, error: null };
  } catch (err) {
    if (err?.code === 'auth/popup-blocked') {
      try {
        await authApi.signInWithRedirect(auth, provider);
        return { user: null, redirected: true, error: null };
      } catch (redirErr) {
        return { user: null, redirected: false, error: formatFirebaseError(redirErr) };
      }
    }
    return { user: null, redirected: false, error: formatFirebaseError(err) };
  }
}

export async function logoutGoogle() {
  if (auth && authApi) {
    try {
      await authApi.signOut(auth);
    } catch (err) {
      console.warn('Gagal keluar akun:', err);
    }
  }
  currentUser = null;
  localBypass = false;
  storageMode = 'local';
  lastSyncError = null;
}

export function enableLocalMode() {
  localBypass = true;
  storageMode = 'local';
}

export async function loadSessionState() {
  if (currentUser && !localBypass && db && fsApi) {
    try {
      const settingsSnap = await fsApi.getDoc(userDocRef(currentUser.uid, COLLECTIONS.settings, 'main'));
      if (settingsSnap.exists()) {
        const [catSnap, goalSnap, txSnap] = await Promise.all([
          fsApi.getDocs(userColRef(currentUser.uid, COLLECTIONS.categories)),
          fsApi.getDocs(userColRef(currentUser.uid, COLLECTIONS.goals)),
          fsApi.getDocs(userColRef(currentUser.uid, COLLECTIONS.transactions))
        ]);
        const state = {
          settings: { ...createDefaultSettings(), ...settingsSnap.data() },
          categories: catSnap.docs.map((d) => d.data()),
          goals: goalSnap.docs.map((d) => d.data()),
          transactions: txSnap.docs.map((d) => d.data())
        };
        storageMode = 'firebase';
        lastSyncError = null;
        saveLocal(state, currentUser.uid);
        return state;
      }

      const initial = getLocalStateForUser(currentUser.uid) || createDemoState();
      await syncAllToFirestore(initial, currentUser.uid);
      storageMode = 'firebase';
      lastSyncError = null;
      saveLocal(initial, currentUser.uid);
      return initial;
    } catch (err) {
      console.warn('Gagal memuat Firestore, menggunakan data lokal sementara:', err);
      storageMode = 'error';
      lastSyncError = formatFirebaseError(err);
      const fallback = getLocalStateForUser(currentUser.uid) || createDemoState();
      saveLocal(fallback, currentUser.uid);
      return fallback;
    }
  }

  storageMode = 'local';
  const localState = loadLocal();
  if (localState) return localState;

  const demo = createDemoState();
  saveLocal(demo);
  return demo;
}

export async function saveSettings(state) {
  saveLocal(state, currentUser?.uid);
  return safeFirestoreWrite(() =>
    fsApi.setDoc(userDocRef(currentUser.uid, COLLECTIONS.settings, 'main'), state.settings)
  );
}

export async function upsertTransaction(state, tx) {
  const record = { ...tx, id: tx.id || generateId('tx'), amount: Math.round(Number(tx.amount) || 0) };
  const idx = state.transactions.findIndex((item) => item.id === record.id);
  if (idx >= 0) {
    state.transactions[idx] = record;
  } else {
    state.transactions.push(record);
  }
  saveLocal(state, currentUser?.uid);
  const synced = await safeFirestoreWrite(() =>
    fsApi.setDoc(userDocRef(currentUser.uid, COLLECTIONS.transactions, record.id), record)
  );
  return { record, synced };
}

export async function removeTransaction(state, id) {
  state.transactions = state.transactions.filter((item) => item.id !== id);
  saveLocal(state, currentUser?.uid);
  return safeFirestoreWrite(() =>
    fsApi.deleteDoc(userDocRef(currentUser.uid, COLLECTIONS.transactions, id))
  );
}

export async function upsertCategory(state, category) {
  const record = { ...category, id: category.id || generateId('cat'), limit: Math.round(Number(category.limit) || 0) };
  const idx = state.categories.findIndex((item) => item.id === record.id);
  if (idx >= 0) {
    state.categories[idx] = record;
  } else {
    state.categories.push(record);
  }
  saveLocal(state, currentUser?.uid);
  const synced = await safeFirestoreWrite(() =>
    fsApi.setDoc(userDocRef(currentUser.uid, COLLECTIONS.categories, record.id), record)
  );
  return { record, synced };
}

export async function removeCategory(state, id) {
  state.categories = state.categories.filter((item) => item.id !== id);
  saveLocal(state, currentUser?.uid);
  return safeFirestoreWrite(() =>
    fsApi.deleteDoc(userDocRef(currentUser.uid, COLLECTIONS.categories, id))
  );
}

export async function upsertGoal(state, goal) {
  const record = { ...goal, id: goal.id || generateId('goal'), price: Math.round(Number(goal.price) || 0) };
  const idx = state.goals.findIndex((item) => item.id === record.id);
  if (idx >= 0) {
    state.goals[idx] = record;
  } else {
    state.goals.push(record);
  }
  saveLocal(state, currentUser?.uid);
  const synced = await safeFirestoreWrite(() =>
    fsApi.setDoc(userDocRef(currentUser.uid, COLLECTIONS.goals, record.id), record)
  );
  return { record, synced };
}

export async function removeGoal(state, id) {
  state.goals = state.goals.filter((item) => item.id !== id);
  saveLocal(state, currentUser?.uid);
  return safeFirestoreWrite(() =>
    fsApi.deleteDoc(userDocRef(currentUser.uid, COLLECTIONS.goals, id))
  );
}

export async function replaceGoals(state, newGoals) {
  const oldIds = state.goals.map((g) => g.id);
  state.goals = newGoals.map((g) => ({ ...g, id: g.id || generateId('goal') }));
  saveLocal(state, currentUser?.uid);
  return safeFirestoreWrite(async () => {
    const keepIds = new Set(state.goals.map((g) => g.id));
    await Promise.all([
      ...oldIds
        .filter((id) => !keepIds.has(id))
        .map((id) => fsApi.deleteDoc(userDocRef(currentUser.uid, COLLECTIONS.goals, id))),
      ...state.goals.map((g) => fsApi.setDoc(userDocRef(currentUser.uid, COLLECTIONS.goals, g.id), g))
    ]);
  });
}

export async function replaceAllData(state, nextData) {
  state.settings = { ...createDefaultSettings(), ...nextData.settings };
  state.categories = Array.isArray(nextData.categories) ? nextData.categories : [];
  state.goals = Array.isArray(nextData.goals) ? nextData.goals : [];
  state.transactions = Array.isArray(nextData.transactions) ? nextData.transactions : [];
  saveLocal(state, currentUser?.uid);
  return safeFirestoreWrite(() => syncAllToFirestore(state, currentUser.uid));
}

export async function resetToDemo(state) {
  return replaceAllData(state, createDemoState());
}

export async function clearAllData(state) {
  return replaceAllData(state, {
    settings: { ...createDefaultSettings(), openingBalance: 0, activeCycleOffset: 0 },
    categories: createDefaultCategories(state.settings.referenceIncome),
    goals: createDefaultGoals(state.settings.selectedPreset === 'travel' ? 'travel' : 'setup'),
    transactions: []
  });
}