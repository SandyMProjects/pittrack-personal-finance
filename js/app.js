import {
  GROUP_META,
  GOAL_PRESETS,
  CHECKLIST_ITEMS,
  getStorageMode,
  getCurrentUser,
  getLastSyncError,
  initFirebaseSession,
  signInWithGoogle,
  logoutGoogle,
  enableLocalMode,
  loadSessionState,
  createDefaultCategories,
  createDefaultGoals,
  saveSettings,
  upsertTransaction,
  removeTransaction,
  upsertCategory,
  removeCategory,
  upsertGoal,
  removeGoal,
  replaceGoals,
  replaceAllData,
  resetToDemo,
  clearAllData
} from './state.js';
import {
  formatRupiah,
  formatNumberDots,
  parseRupiahInput,
  escapeHtml,
  todayISO,
  getCycleRange,
  isDateInCycle,
  formatCycleLabel,
  formatShortDate,
  formatEtaDate,
  calculateGoalStats,
  calculateTotalBalance,
  exportTransactionsCSV
} from './utils.js';
import { renderDashboardCharts } from './charts.js';
import { isFirebaseConfigured } from './firebase-config.js';

const VIEW_TITLES = {
  dashboard: 'Dashboard Keuangan',
  transactions: 'Transaksi & Riwayat',
  budget: 'Anggaran 50 / 15 / 10 / 25',
  goals: 'Target Tabungan',
  settings: 'Pengaturan & PWA'
};

let state = null;
let toastTimer = null;

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function notifySave(successMsg, synced) {
  showToast(synced ? successMsg : 'Tersimpan lokal, gagal sinkron ke Firestore.');
}

function formatRupiahInputEl(el) {
  const raw = el.value;
  const caret = el.selectionStart ?? raw.length;
  const digitsBefore = raw.slice(0, caret).replace(/\D/g, '').length;
  const formatted = formatNumberDots(raw);
  el.value = formatted;

  if (document.activeElement === el && typeof el.setSelectionRange === 'function') {
    if (digitsBefore === 0) {
      el.setSelectionRange(0, 0);
      return;
    }
    let seen = 0;
    let nextPos = formatted.length;
    for (let i = 0; i < formatted.length; i += 1) {
      if (/\d/.test(formatted[i])) {
        seen += 1;
        if (seen === digitsBefore) {
          nextPos = i + 1;
          break;
        }
      }
    }
    el.setSelectionRange(nextPos, nextPos);
  }
}

function showAuthScreen(errorMsg = '') {
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('auth-loading').classList.add('hidden');
  document.getElementById('auth-content').classList.remove('hidden');

  const errEl = document.getElementById('auth-error');
  if (errorMsg) {
    errEl.textContent = errorMsg;
    errEl.classList.remove('hidden');
  } else {
    errEl.textContent = '';
    errEl.classList.add('hidden');
  }
}

function enterApp() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
  renderAll();
}

function buildAvatarHtml(user) {
  const initial = escapeHtml((user.displayName || user.email || 'U').charAt(0).toUpperCase());
  if (user.photoURL) {
    return `<img src="${escapeHtml(user.photoURL)}" class="user-avatar" alt="Foto profil" referrerpolicy="no-referrer" />`;
  }
  return `<div class="user-avatar-fallback">${initial}</div>`;
}

function getCategoryMap() {
  return Object.fromEntries((state.categories || []).map((c) => [c.id, c]));
}

function getCurrentCycle() {
  return getCycleRange(state.settings.cycleStartDay, state.settings.activeCycleOffset || 0);
}

function getCycleTransactions(cycle) {
  return (state.transactions || [])
    .filter((tx) => isDateInCycle(tx.date, cycle))
    .sort((a, b) => b.date.localeCompare(a.date));
}

function computeSpentByCategory(cycleTxs) {
  const spent = {};
  for (const tx of cycleTxs) {
    if (tx.type === 'expense' || tx.type === 'goal') {
      const key = tx.categoryId || (tx.type === 'goal' ? 'tabungan' : '');
      if (!key) continue;
      spent[key] = (spent[key] || 0) + Number(tx.amount || 0);
    }
  }
  return spent;
}

function switchView(viewName) {
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  document.getElementById('page-title').textContent = VIEW_TITLES[viewName] || 'PitTrack';

  if (viewName === 'dashboard' && state) {
    const cycle = getCurrentCycle();
    const spent = computeSpentByCategory(getCycleTransactions(cycle));
    renderDashboardCharts(state.categories, spent);
  }
}

function updateStorageIndicator() {
  const mode = getStorageMode();
  const user = getCurrentUser();
  const syncError = getLastSyncError();

  const pill = document.getElementById('storage-status-pill');
  const detail = document.getElementById('storage-mode-detail');
  const errBox = document.getElementById('sync-error-box');
  const sidebarUser = document.getElementById('sidebar-user');
  const sidebarAvatar = document.getElementById('sidebar-user-avatar');
  const btnLogout = document.getElementById('btn-logout');
  const accountBox = document.getElementById('auth-account-box');
  const btnSettingsLogin = document.getElementById('btn-settings-login');
  const btnSettingsLogout = document.getElementById('btn-settings-logout');
  const btnRetrySync = document.getElementById('btn-retry-sync');

  pill.classList.remove('online', 'error');

  if (user) {
    sidebarUser.classList.remove('hidden');
    btnLogout.classList.remove('hidden');
    document.getElementById('sidebar-user-name').textContent = user.displayName || 'Akun Google';
    document.getElementById('sidebar-user-email').textContent = user.email || '';
    if (user.photoURL) {
      sidebarAvatar.outerHTML = `<img id="sidebar-user-avatar" src="${escapeHtml(user.photoURL)}" class="user-avatar" alt="Foto profil" referrerpolicy="no-referrer" />`;
    } else {
      const initial = escapeHtml((user.displayName || user.email || 'U').charAt(0).toUpperCase());
      sidebarAvatar.outerHTML = `<div id="sidebar-user-avatar" class="user-avatar-fallback">${initial}</div>`;
    }

    accountBox.classList.remove('hidden');
    accountBox.innerHTML = `
      <div class="user-card">
        ${buildAvatarHtml(user)}
        <div class="user-info">
          <strong>${escapeHtml(user.displayName || 'Akun Google')}</strong>
          <span>${escapeHtml(user.email || '')}</span>
        </div>
      </div>
    `;
    btnSettingsLogin.classList.add('hidden');
    btnSettingsLogout.classList.remove('hidden');
  } else {
    sidebarUser.classList.add('hidden');
    btnLogout.classList.add('hidden');
    accountBox.classList.add('hidden');
    accountBox.innerHTML = '';
    btnSettingsLogout.classList.add('hidden');
    btnSettingsLogin.classList.toggle('hidden', !isFirebaseConfigured());
  }

  if (mode === 'firebase') {
    pill.textContent = 'Firestore Online';
    pill.classList.add('online');
    detail.textContent = 'Tersambung ke Firebase Firestore pada jalur pribadi akun Anda. Data disinkronkan otomatis dan dicadangkan di browser.';
    errBox.classList.add('hidden');
    btnRetrySync.classList.add('hidden');
  } else if (mode === 'error') {
    pill.textContent = 'Sinkron Gagal';
    pill.classList.add('error');
    detail.textContent = 'Aplikasi sementara menyimpan data di browser ini (localStorage) karena akses Firestore gagal.';
    errBox.textContent = syncError || 'Periksa Security Rules atau koneksi ke Firestore.';
    errBox.classList.remove('hidden');
    btnRetrySync.classList.toggle('hidden', !user);
  } else {
    pill.textContent = isFirebaseConfigured() ? 'Mode Lokal' : 'Mode Lokal (Demo)';
    detail.textContent = isFirebaseConfigured()
      ? 'Saat ini data disimpan di browser (localStorage). Masuk dengan Google untuk menyinkronkan ke Firestore.'
      : 'Berjalan dalam mode demo lokal menggunakan localStorage browser. Isi js/firebase-config.js jika ingin menghubungkan Firebase Firestore.';
    errBox.classList.add('hidden');
    btnRetrySync.classList.add('hidden');
  }
}

function populateCategorySelects(selectedTxCat = null) {
  const txType = document.getElementById('tx-type').value;
  const txCatSelect = document.getElementById('tx-category');
  const txCatWrap = document.getElementById('tx-category-wrap');
  const filterCat = document.getElementById('filter-category');

  if (txType === 'income') {
    txCatWrap.classList.add('hidden');
  } else if (txType === 'goal') {
    txCatWrap.classList.remove('hidden');
    const targetCats = state.categories.filter((c) => c.group === 'target');
    const list = targetCats.length > 0 ? targetCats : state.categories;
    txCatSelect.innerHTML = list
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
      .join('');
    if (selectedTxCat && list.some((c) => c.id === selectedTxCat)) {
      txCatSelect.value = selectedTxCat;
    }
  } else {
    txCatWrap.classList.remove('hidden');
    const expCats = state.categories.filter((c) => c.group !== 'target');
    txCatSelect.innerHTML = expCats
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
      .join('');
    if (selectedTxCat && expCats.some((c) => c.id === selectedTxCat)) {
      txCatSelect.value = selectedTxCat;
    }
  }

  const prevFilter = filterCat.value;
  filterCat.innerHTML = `<option value="all">Semua Kategori</option>` + state.categories
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
    .join('');
  if ([...filterCat.options].some((o) => o.value === prevFilter)) {
    filterCat.value = prevFilter;
  }
}

function renderDashboard(cycle, cycleTxs, spentByCategory) {
  const income = cycleTxs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
  const expense = cycleTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
  const goalCycle = cycleTxs.filter((t) => t.type === 'goal').reduce((s, t) => s + Number(t.amount), 0);
  const balance = income - expense - goalCycle;

  document.getElementById('metric-income').textContent = formatRupiah(income);
  document.getElementById('metric-expense').textContent = formatRupiah(expense);
  document.getElementById('metric-goal-cycle').textContent = formatRupiah(goalCycle);
  const balEl = document.getElementById('metric-balance');
  balEl.textContent = formatRupiah(balance);
  balEl.className = `metric-value mono ${balance < 0 ? 'text-red' : 'text-green'}`;

  const totalStats = calculateTotalBalance(state);
  const totalValEl = document.getElementById('total-balance-value');
  totalValEl.textContent = formatRupiah(totalStats.totalBalance);
  totalValEl.className = `total-balance-value mono ${totalStats.totalBalance < 0 ? 'text-red' : 'text-cyan'}`;
  document.getElementById('total-balance-free').textContent = formatRupiah(totalStats.freeBalance);
  document.getElementById('total-balance-goal').textContent = formatRupiah(totalStats.goalPocket);
  document.getElementById('total-balance-opening').textContent = formatRupiah(totalStats.openingBalance);

  const alertBox = document.getElementById('alert-container');
  const fleksCats = state.categories.filter((c) => c.group === 'fleksibel');
  const fleksLimit = fleksCats.reduce((s, c) => s + Number(c.limit || 0), 0);
  const fleksSpent = fleksCats.reduce((s, c) => s + Number(spentByCategory[c.id] || 0), 0);
  const fleksPct = fleksLimit > 0 ? Math.round((fleksSpent / fleksLimit) * 100) : 0;

  if (fleksLimit > 0 && fleksPct > 100) {
    alertBox.innerHTML = `<div class="alert danger"><strong>Peringatan Pos Fleksibel (${fleksPct}%):</strong> Pengeluaran fleksibel sudah melewati batas ${formatRupiah(fleksLimit)}. Kendalikan pengeluaran agar target tabungan tidak terpotong.</div>`;
  } else if (fleksLimit > 0 && fleksPct >= 80) {
    alertBox.innerHTML = `<div class="alert warn"><strong>Perhatian Pos Fleksibel (${fleksPct}%):</strong> Sudah terpakai ${formatRupiah(fleksSpent)} dari ${formatRupiah(fleksLimit)}. Sisa aman tinggal ${formatRupiah(fleksLimit - fleksSpent)}.</div>`;
  } else {
    alertBox.innerHTML = '';
  }

  const stats = calculateGoalStats(state);
  const presetName = GOAL_PRESETS[state.settings.selectedPreset]?.name || 'Target Tabungan Kustom';
  document.getElementById('dash-goal-target-name').textContent = presetName;
  document.getElementById('dash-goal-saved').textContent = formatRupiah(stats.totalPurchased + Math.min(stats.availableFunds, stats.remainingTarget));
  document.getElementById('dash-goal-total').textContent = formatRupiah(stats.totalPrice);
  document.getElementById('dash-goal-percent').textContent = `${stats.progressPct}%`;
  document.getElementById('dash-goal-bar').style.width = `${stats.progressPct}%`;
  document.getElementById('dash-goal-eta').textContent = stats.monthsNeeded === 0
    ? 'Siap dibeli!'
    : (Number.isFinite(stats.monthsNeeded) ? `${stats.monthsNeeded} bulan lagi` : 'Atur target');
  document.getElementById('dash-goal-rate-note').textContent = stats.activeMonths > 0
    ? `Rata-rata (${stats.activeMonths} siklus): ${formatRupiah(stats.avgMonthlyRate)}/bln`
    : `Simulasi tabungan: ${formatRupiah(stats.avgMonthlyRate)}/bln`;

  renderDashboardCharts(state.categories, spentByCategory);

  const recentEl = document.getElementById('dash-recent-list');
  const catMap = getCategoryMap();
  const top5 = cycleTxs.slice(0, 5);
  if (top5.length === 0) {
    recentEl.innerHTML = `<div class="empty-state">Belum ada transaksi di siklus ini.</div>`;
    return;
  }

  recentEl.innerHTML = top5.map((tx) => {
    const label = tx.note || (tx.type === 'income' ? 'Pemasukan' : catMap[tx.categoryId]?.name || 'Transaksi');
    const sign = tx.type === 'income' ? '+' : '-';
    const cls = tx.type === 'income' ? 'text-green' : (tx.type === 'goal' ? 'text-cyan' : 'text-red');
    const sub = tx.type === 'income' ? 'Pemasukan' : (catMap[tx.categoryId]?.name || 'Kategori Dihapus');
    return `
      <div class="recent-item">
        <div class="recent-meta">
          <strong>${escapeHtml(label)}</strong>
          <span>${formatShortDate(tx.date)} &bull; ${escapeHtml(sub)} &bull; ${escapeHtml(tx.source)}</span>
        </div>
        <strong class="mono ${cls}">${sign}${formatRupiah(tx.amount)}</strong>
      </div>
    `;
  }).join('');
}

function getFilteredTransactions(cycle) {
  const q = document.getElementById('filter-search').value.trim().toLowerCase();
  const typeFilter = document.getElementById('filter-type').value;
  const catFilter = document.getElementById('filter-category').value;
  const scope = document.getElementById('filter-scope').value;

  return (state.transactions || [])
    .filter((tx) => (scope === 'cycle' ? isDateInCycle(tx.date, cycle) : true))
    .filter((tx) => (typeFilter === 'all' ? true : tx.type === typeFilter))
    .filter((tx) => (catFilter === 'all' ? true : tx.categoryId === catFilter))
    .filter((tx) => {
      if (!q) return true;
      return (tx.note || '').toLowerCase().includes(q) || (tx.source || '').toLowerCase().includes(q);
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

function renderTransactions(cycle) {
  const list = getFilteredTransactions(cycle);
  const catMap = getCategoryMap();
  const tbody = document.getElementById('tx-table-body');
  document.getElementById('tx-summary-count').textContent = `${list.length} transaksi`;

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">Tidak ada transaksi yang sesuai filter.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map((tx) => {
    const catObj = catMap[tx.categoryId];
    const tagClass = tx.type === 'income' ? 'income' : (catObj?.group || '');
    const tagText = tx.type === 'income' ? 'Pemasukan' : (catObj?.name || 'Kategori Dihapus');
    const sign = tx.type === 'income' ? '+' : '-';
    const cls = tx.type === 'income' ? 'text-green' : (tx.type === 'goal' ? 'text-cyan' : 'text-red');

    return `
      <tr>
        <td data-label="Tanggal" class="mono">${formatShortDate(tx.date)}</td>
        <td data-label="Catatan">${escapeHtml(tx.note || '-')}</td>
        <td data-label="Kategori"><span class="tag ${tagClass}">${escapeHtml(tagText)}</span></td>
        <td data-label="Sumber">${escapeHtml(tx.source)}</td>
        <td data-label="Nominal" class="align-right mono ${cls}"><strong>${sign}${formatRupiah(tx.amount)}</strong></td>
        <td data-label="Aksi" class="align-right">
          <div class="row-actions">
            <button type="button" class="action-btn" data-edit-tx="${escapeHtml(tx.id)}">Edit</button>
            <button type="button" class="action-btn del" data-del-tx="${escapeHtml(tx.id)}">Hapus</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function renderBudget(spentByCategory) {
  const ref = Number(state.settings.referenceIncome || 0);
  const totalLimit = state.categories.reduce((s, c) => s + Number(c.limit || 0), 0);
  document.getElementById('budget-income-ref').textContent = formatRupiah(ref);
  document.getElementById('budget-total-limit').textContent = formatRupiah(totalLimit);

  const diff = ref - totalLimit;
  const noteEl = document.getElementById('budget-diff-note');
  if (diff > 0) {
    noteEl.textContent = `Masih terdapat sisa ${formatRupiah(diff)} yang belum dialokasikan ke kategori.`;
  } else if (diff < 0) {
    noteEl.textContent = `Total batas melebihi acuan pemasukan sebesar ${formatRupiah(Math.abs(diff))}.`;
  } else {
    noteEl.textContent = 'Sesuai 100% dengan acuan pemasukan bulanan.';
  }

  const groupWrap = document.getElementById('budget-group-summary');
  groupWrap.innerHTML = Object.entries(GROUP_META).map(([key, meta]) => {
    const gCats = state.categories.filter((c) => c.group === key);
    const gLimit = gCats.reduce((s, c) => s + Number(c.limit || 0), 0);
    const gSpent = gCats.reduce((s, c) => s + Number(spentByCategory[c.id] || 0), 0);
    const pct = gLimit > 0 ? Math.min(100, Math.round((gSpent / gLimit) * 100)) : 0;
    const targetPct = Math.round(meta.ratio * 100);
    return `
      <div class="group-card">
        <div class="group-card-head">
          <strong>${meta.label} (${targetPct}%)</strong>
          <span class="mono muted">${pct}%</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${gSpent > gLimit && gLimit > 0 ? 'red' : meta.color}" style="width:${pct}%"></div>
        </div>
        <div class="small muted mono mt-xs">${formatRupiah(gSpent)} / ${formatRupiah(gLimit)}</div>
      </div>
    `;
  }).join('');

  const listEl = document.getElementById('budget-list');
  listEl.innerHTML = state.categories.map((cat) => {
    const spent = spentByCategory[cat.id] || 0;
    const limit = Number(cat.limit || 0);
    const rawPct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
    const barPct = Math.min(100, rawPct);

    let barColor = GROUP_META[cat.group]?.color || 'cyan';
    if (cat.group !== 'target') {
      if (rawPct > 100) barColor = 'red';
      else if (rawPct >= 80) barColor = 'amber';
      else barColor = 'green';
    }

    return `
      <div class="budget-item">
        <div class="budget-item-top">
          <div class="budget-title">
            <strong>${escapeHtml(cat.name)}</strong>
            <span class="tag ${cat.group}">${GROUP_META[cat.group]?.label || cat.group}</span>
          </div>
          <div class="budget-edit-row">
            <input type="text" inputmode="numeric" class="cat-limit-input" data-rupiah value="${formatNumberDots(limit)}" data-limit-input="${escapeHtml(cat.id)}" aria-label="Batas ${escapeHtml(cat.name)}" autocomplete="off" />
            <button type="button" class="action-btn" data-save-limit="${escapeHtml(cat.id)}">Simpan</button>
            ${cat.custom ? `<button type="button" class="action-btn del" data-del-cat="${escapeHtml(cat.id)}">Hapus</button>` : ''}
          </div>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${barColor}" style="width:${barPct}%"></div>
        </div>
        <div class="small muted mono">
          ${formatRupiah(spent)} / ${formatRupiah(limit)} (${rawPct}%)
        </div>
      </div>
    `;
  }).join('');
}

function updateSimDisplay() {
  const sliderVal = Number(document.getElementById('goal-sim-slider').value || 0);
  const stats = calculateGoalStats(state, sliderVal);
  document.getElementById('goal-sim-value').textContent = `${formatRupiah(sliderVal)}/bln`;
  document.getElementById('goal-sim-eta').textContent = stats.monthsNeeded === 0
    ? 'Sudah cukup!'
    : `${stats.monthsNeeded} bulan`;
  document.getElementById('goal-sim-date').textContent = formatEtaDate(stats.monthsNeeded);
}

function renderGoals() {
  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === state.settings.selectedPreset);
  });

  const stats = calculateGoalStats(state);
  document.getElementById('goal-total-price').textContent = formatRupiah(stats.totalPrice);
  document.getElementById('goal-total-saved').textContent = formatRupiah(stats.totalSaved);
  document.getElementById('goal-available').textContent = formatRupiah(stats.availableFunds);
  document.getElementById('goal-remaining').textContent = formatRupiah(stats.remainingTarget);
  document.getElementById('goal-progress-bar').style.width = `${stats.progressPct}%`;
  document.getElementById('goal-progress-text').textContent = `${stats.progressPct}% tercapai • Kekurangan: ${formatRupiah(stats.deficit)}`;

  const slider = document.getElementById('goal-sim-slider');
  const currentSim = Number(state.settings.monthlySavingsSim || 1500000);
  slider.value = Math.min(Number(slider.max), Math.max(Number(slider.min), currentSim));
  updateSimDisplay();

  const goalsEl = document.getElementById('goals-list');
  if (state.goals.length === 0) {
    goalsEl.innerHTML = `<div class="empty-state">Belum ada item di wishlist target. Tambahkan melalui formulir di bawah.</div>`;
  } else {
    goalsEl.innerHTML = state.goals.map((g) => `
      <div class="goal-item ${g.purchased ? 'done' : ''}">
        <div class="goal-left">
          <input type="checkbox" data-toggle-goal="${escapeHtml(g.id)}" ${g.purchased ? 'checked' : ''} />
          <div>
            <div class="goal-name">${escapeHtml(g.name)}</div>
            ${g.note ? `<div class="goal-note">${escapeHtml(g.note)}</div>` : ''}
          </div>
        </div>
        <div class="goal-right">
          <strong class="mono">${formatRupiah(g.price)}</strong>
          <button type="button" class="action-btn del" data-del-goal="${escapeHtml(g.id)}">Hapus</button>
        </div>
      </div>
    `).join('');
  }

  const checkEl = document.getElementById('goal-checklist');
  const checks = state.settings.checklist || {};
  checkEl.innerHTML = CHECKLIST_ITEMS.map((item) => `
    <label class="check-item">
      <input type="checkbox" data-check-key="${item.key}" ${checks[item.key] ? 'checked' : ''} />
      <span>${escapeHtml(item.text)}</span>
    </label>
  `).join('');
}

function renderSettings() {
  document.getElementById('set-income').value = formatNumberDots(state.settings.referenceIncome);
  document.getElementById('set-cycle-day').value = state.settings.cycleStartDay;
  document.getElementById('set-opening-balance').value = formatNumberDots(state.settings.openingBalance || 0);
  const totalStats = calculateTotalBalance(state);
  document.getElementById('set-total-preview').textContent =
    `Total uang tercatat sekarang: ${formatRupiah(totalStats.totalBalance)} (Saldo awal + semua pemasukan − semua pengeluaran − target dibeli).`;
  updateStorageIndicator();
}

function renderAll() {
  const cycle = getCurrentCycle();
  document.getElementById('cycle-badge').textContent = formatCycleLabel(cycle);
  const cycleTxs = getCycleTransactions(cycle);
  const spent = computeSpentByCategory(cycleTxs);

  populateCategorySelects(document.getElementById('tx-category').value);
  renderDashboard(cycle, cycleTxs, spent);
  renderTransactions(cycle);
  renderBudget(spent);
  renderGoals();
  renderSettings();
}

function resetTxForm() {
  document.getElementById('tx-id').value = '';
  document.getElementById('tx-amount').value = '';
  document.getElementById('tx-date').value = todayISO();
  document.getElementById('tx-note').value = '';
  document.getElementById('tx-form-title').textContent = 'Catat Transaksi Cepat';
  document.getElementById('tx-submit-btn').textContent = 'Simpan Transaksi';
  document.getElementById('tx-cancel-edit').classList.add('hidden');
}

function setTxType(type, categoryId = null) {
  document.getElementById('tx-type').value = type;
  document.querySelectorAll('#tx-type-group .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.type === type);
  });
  populateCategorySelects(categoryId);
}

async function handleGoogleLogin(triggerBtn) {
  const defaultHtml = triggerBtn.innerHTML;
  triggerBtn.disabled = true;
  triggerBtn.textContent = 'Menghubungkan...';

  const result = await signInWithGoogle();
  if (result.redirected) {
    return;
  }

  triggerBtn.disabled = false;
  triggerBtn.innerHTML = defaultHtml;

  if (result.error) {
    const isAuthVisible = !document.getElementById('auth-screen').classList.contains('hidden');
    if (isAuthVisible) {
      showAuthScreen(result.error);
    } else {
      showToast(result.error);
    }
    return;
  }

  state = await loadSessionState();
  enterApp();
  if (getStorageMode() === 'firebase') {
    showToast('Berhasil masuk dan tersambung ke Firestore.');
  } else {
    showToast('Masuk berhasil, tetapi akses Firestore ditolak atau terblokir.');
  }
}

async function handleLogout() {
  await logoutGoogle();
  state = null;
  showAuthScreen();
  showToast('Anda telah keluar dari akun Google.');
}

function bindEvents() {
  // Format titik ribuan otomatis
  document.addEventListener('input', (e) => {
    if (e.target instanceof Element && e.target.matches('input[data-rupiah]')) {
      formatRupiahInputEl(e.target);
    }
  });

  // Autentikasi
  document.getElementById('btn-google-login').addEventListener('click', (e) => {
    handleGoogleLogin(e.currentTarget);
  });

  document.getElementById('btn-settings-login').addEventListener('click', (e) => {
    handleGoogleLogin(e.currentTarget);
  });

  document.getElementById('btn-continue-local').addEventListener('click', async () => {
    enableLocalMode();
    state = await loadSessionState();
    enterApp();
    showToast('Menggunakan mode lokal di browser.');
  });

  document.getElementById('btn-logout').addEventListener('click', handleLogout);
  document.getElementById('btn-settings-logout').addEventListener('click', handleLogout);

  document.getElementById('btn-retry-sync').addEventListener('click', async () => {
    state = await loadSessionState();
    renderAll();
    if (getStorageMode() === 'firebase') {
      showToast('Sinkronisasi Firestore berhasil pulih.');
    } else {
      showToast('Masih gagal terhubung ke Firestore.');
    }
  });

  // Navigasi
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.jump));
  });

  document.getElementById('btn-quick-add').addEventListener('click', () => {
    switchView('transactions');
    resetTxForm();
    document.getElementById('tx-amount').focus();
  });

  // Kontrol siklus
  document.getElementById('btn-prev-cycle').addEventListener('click', async () => {
    state.settings.activeCycleOffset = (state.settings.activeCycleOffset || 0) - 1;
    await saveSettings(state);
    renderAll();
  });

  document.getElementById('btn-next-cycle').addEventListener('click', async () => {
    state.settings.activeCycleOffset = (state.settings.activeCycleOffset || 0) + 1;
    await saveSettings(state);
    renderAll();
  });

  document.getElementById('btn-current-cycle').addEventListener('click', async () => {
    state.settings.activeCycleOffset = 0;
    await saveSettings(state);
    renderAll();
    showToast('Kembali ke siklus aktif.');
  });

  // Form transaksi
  document.querySelectorAll('#tx-type-group .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => setTxType(btn.dataset.type));
  });

  document.getElementById('tx-cancel-edit').addEventListener('click', resetTxForm);

  document.getElementById('tx-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('tx-id').value;
    const type = document.getElementById('tx-type').value;
    const amount = parseRupiahInput(document.getElementById('tx-amount').value);
    const date = document.getElementById('tx-date').value;
    const source = document.getElementById('tx-source').value;
    const note = document.getElementById('tx-note').value.trim();
    const categoryId = type === 'income' ? '' : document.getElementById('tx-category').value;

    if (!amount || amount <= 0 || !date) {
      showToast('Nominal harus lebih dari 0.');
      return;
    }

    const { synced } = await upsertTransaction(state, { id: id || undefined, type, amount, date, source, note, categoryId });
    resetTxForm();
    renderAll();
    notifySave(id ? 'Transaksi diperbarui.' : 'Transaksi dicatat.', synced);
  });

  // Filter & Export CSV
  ['filter-search', 'filter-type', 'filter-category', 'filter-scope'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => renderTransactions(getCurrentCycle()));
  });

  document.getElementById('btn-export-csv').addEventListener('click', () => {
    const filtered = getFilteredTransactions(getCurrentCycle());
    if (filtered.length === 0) {
      showToast('Tidak ada data untuk diunduh.');
      return;
    }
    exportTransactionsCSV(filtered, getCategoryMap());
    showToast('CSV berhasil diunduh.');
  });

  // Edit / Hapus transaksi
  document.getElementById('tx-table-body').addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit-tx]');
    const delBtn = e.target.closest('[data-del-tx]');

    if (editBtn) {
      const tx = state.transactions.find((item) => item.id === editBtn.dataset.editTx);
      if (!tx) return;
      document.getElementById('tx-id').value = tx.id;
      setTxType(tx.type, tx.categoryId);
      document.getElementById('tx-amount').value = formatNumberDots(tx.amount);
      document.getElementById('tx-date').value = tx.date;
      document.getElementById('tx-source').value = tx.source;
      document.getElementById('tx-note').value = tx.note || '';
      document.getElementById('tx-form-title').textContent = 'Edit Transaksi';
      document.getElementById('tx-submit-btn').textContent = 'Simpan Perubahan';
      document.getElementById('tx-cancel-edit').classList.remove('hidden');
      document.getElementById('tx-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('tx-amount').focus();
    }

    if (delBtn) {
      const synced = await removeTransaction(state, delBtn.dataset.delTx);
      renderAll();
      notifySave('Transaksi dihapus.', synced);
    }
  });

  // Anggaran
  document.getElementById('budget-list').addEventListener('click', async (e) => {
    const saveBtn = e.target.closest('[data-save-limit]');
    const delBtn = e.target.closest('[data-del-cat]');

    if (saveBtn) {
      const catId = saveBtn.dataset.saveLimit;
      const input = document.querySelector(`[data-limit-input="${catId}"]`);
      const cat = state.categories.find((c) => c.id === catId);
      if (!cat || !input) return;
      const { synced } = await upsertCategory(state, { ...cat, limit: Math.max(0, parseRupiahInput(input.value)) });
      renderAll();
      notifySave('Batas anggaran disimpan.', synced);
    }

    if (delBtn) {
      const synced = await removeCategory(state, delBtn.dataset.delCat);
      renderAll();
      notifySave('Kategori dihapus.', synced);
    }
  });

  document.getElementById('btn-rebalance-50151025').addEventListener('click', async () => {
    const nextCats = createDefaultCategories(state.settings.referenceIncome);
    const synced = await replaceAllData(state, { ...state, categories: nextCats });
    renderAll();
    notifySave('Proporsi direset ke 50/15/10/25.', synced);
  });

  document.getElementById('cat-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('cat-name').value.trim();
    const group = document.getElementById('cat-group').value;
    const limit = Math.max(0, parseRupiahInput(document.getElementById('cat-limit').value));
    if (!name) return;
    const { synced } = await upsertCategory(state, { name, group, limit, custom: true });
    e.target.reset();
    renderAll();
    notifySave('Kategori baru ditambahkan.', synced);
  });

  // Preset Target
  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const preset = btn.dataset.preset;
      state.settings.selectedPreset = preset;
      const syncedSet = await saveSettings(state);
      let syncedGoals = true;
      if (preset === 'setup' || preset === 'travel') {
        syncedGoals = await replaceGoals(state, createDefaultGoals(preset));
        notifySave(`Paket diganti ke ${GOAL_PRESETS[preset].name}.`, syncedSet && syncedGoals);
      } else {
        notifySave('Mode kustom aktif, silakan ubah daftar item.', syncedSet);
      }
      renderAll();
    });
  });

  // Simulator tabungan
  const slider = document.getElementById('goal-sim-slider');
  slider.addEventListener('input', updateSimDisplay);
  slider.addEventListener('change', async () => {
    state.settings.monthlySavingsSim = Number(slider.value);
    await saveSettings(state);
    renderDashboard(getCurrentCycle(), getCycleTransactions(getCurrentCycle()), computeSpentByCategory(getCycleTransactions(getCurrentCycle())));
  });

  // Wishlist Target
  document.getElementById('goals-list').addEventListener('change', async (e) => {
    const cb = e.target.closest('[data-toggle-goal]');
    if (!cb) return;
    const goal = state.goals.find((g) => g.id === cb.dataset.toggleGoal);
    if (!goal) return;
    const { synced } = await upsertGoal(state, { ...goal, purchased: cb.checked });
    renderAll();
    notifySave(cb.checked ? 'Item ditandai sudah dibeli.' : 'Status pembelian dibatalkan.', synced);
  });

  document.getElementById('goals-list').addEventListener('click', async (e) => {
    const delBtn = e.target.closest('[data-del-goal]');
    if (!delBtn) return;
    state.settings.selectedPreset = 'custom';
    const syncedSet = await saveSettings(state);
    const syncedDel = await removeGoal(state, delBtn.dataset.delGoal);
    renderAll();
    notifySave('Item target dihapus.', syncedSet && syncedDel);
  });

  document.getElementById('goal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('goal-name').value.trim();
    const price = parseRupiahInput(document.getElementById('goal-price').value);
    const note = document.getElementById('goal-note').value.trim();
    if (!name || price <= 0) {
      showToast('Isi nama item dan harga yang valid.');
      return;
    }
    state.settings.selectedPreset = 'custom';
    const syncedSet = await saveSettings(state);
    const { synced } = await upsertGoal(state, { name, price, note, purchased: false });
    e.target.reset();
    renderAll();
    notifySave('Item target ditambahkan.', syncedSet && synced);
  });

  // Checklist Target
  document.getElementById('goal-checklist').addEventListener('change', async (e) => {
    const cb = e.target.closest('[data-check-key]');
    if (!cb) return;
    state.settings.checklist = state.settings.checklist || {};
    state.settings.checklist[cb.dataset.checkKey] = cb.checked;
    await saveSettings(state);
    updateStorageIndicator();
  });

  // Pengaturan
  document.getElementById('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const income = Math.max(0, parseRupiahInput(document.getElementById('set-income').value));
    const startDay = Math.max(1, Math.min(28, Number(document.getElementById('set-cycle-day').value) || 1));
    const openingBalance = Math.max(0, parseRupiahInput(document.getElementById('set-opening-balance').value));
    state.settings.referenceIncome = income;
    state.settings.cycleStartDay = startDay;
    state.settings.openingBalance = openingBalance;
    state.settings.activeCycleOffset = 0;
    const synced = await saveSettings(state);
    renderAll();
    notifySave('Pengaturan disimpan.', synced);
  });

  // Backup / Restore / Demo / Clear
  document.getElementById('btn-backup-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pittrack-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON diunduh.');
  });

  document.getElementById('btn-restore-trigger').addEventListener('click', () => {
    document.getElementById('input-restore-json').click();
  });

  document.getElementById('input-restore-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed.settings || !Array.isArray(parsed.transactions)) {
        throw new Error('Format JSON tidak valid.');
      }
      const synced = await replaceAllData(state, parsed);
      renderAll();
      notifySave('Backup berhasil dipulihkan.', synced);
    } catch {
      showToast('File backup tidak valid.');
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('btn-seed-demo').addEventListener('click', async () => {
    const synced = await resetToDemo(state);
    renderAll();
    notifySave('Data demo berhasil dimuat ulang.', synced);
  });

  document.getElementById('btn-clear-data').addEventListener('click', async () => {
    if (!confirm('Apakah Anda yakin ingin menghapus semua transaksi dan mengosongkan data?')) return;
    const synced = await clearAllData(state);
    renderAll();
    notifySave('Semua data telah dikosongkan.', synced);
  });
}

async function boot() {
  document.getElementById('tx-date').value = todayISO();
  bindEvents();

  const session = await initFirebaseSession();
  if (session.needsLogin) {
    showAuthScreen(session.authError || '');
  } else {
    state = await loadSessionState();
    enterApp();
  }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

boot();
