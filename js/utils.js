const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0
});

export function formatRupiah(value) {
  const num = Number(value) || 0;
  return rupiahFormatter.format(Math.round(num)).replace(/\s+/g, '');
}

export function formatNumberDots(value) {
  if (value === '' || value === null || value === undefined) return '';
  const cleaned = String(value).trim().replace(/,\d{1,2}$/, '').replace(/\D/g, '');
  if (!cleaned) return '';
  const normalized = cleaned.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseRupiahInput(value) {
  const cleaned = String(value ?? '').trim().replace(/,\d{1,2}$/, '').replace(/\D/g, '');
  return cleaned ? Number(cleaned) : 0;
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateId(prefix = 'id') {
  if (crypto && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function todayISO() {
  return toLocalISO(new Date());
}

export function toLocalISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseISO(isoStr) {
  const [y, m, d] = isoStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function daysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function getCycleRange(cycleStartDay = 1, offset = 0, refDate = new Date()) {
  const startDay = Math.max(1, Math.min(28, Number(cycleStartDay) || 1));
  const baseYear = refDate.getFullYear();
  let baseMonth = refDate.getMonth();

  if (refDate.getDate() < startDay) {
    baseMonth -= 1;
  }
  baseMonth += offset;

  const start = new Date(baseYear, baseMonth, 1);
  start.setDate(Math.min(startDay, daysInMonth(start.getFullYear(), start.getMonth())));

  const nextMonthStart = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  nextMonthStart.setDate(
    Math.min(startDay, daysInMonth(nextMonthStart.getFullYear(), nextMonthStart.getMonth()))
  );

  const end = new Date(nextMonthStart);
  end.setDate(end.getDate() - 1);

  return {
    start,
    end,
    startISO: toLocalISO(start),
    endISO: toLocalISO(end)
  };
}

export function isDateInCycle(isoDate, cycle) {
  return isoDate >= cycle.startISO && isoDate <= cycle.endISO;
}

export function formatCycleLabel(cycle) {
  const fmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtShort = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
  if (cycle.start.getFullYear() === cycle.end.getFullYear()) {
    return `${fmtShort.format(cycle.start)} – ${fmt.format(cycle.end)}`;
  }
  return `${fmt.format(cycle.start)} – ${fmt.format(cycle.end)}`;
}

export function formatShortDate(isoStr) {
  const d = parseISO(isoStr);
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

export function formatEtaDate(monthsNeeded) {
  if (monthsNeeded === 0) return 'Siap dibeli';
  if (!Number.isFinite(monthsNeeded)) return '-';
  const d = new Date();
  d.setMonth(d.getMonth() + monthsNeeded);
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(d);
}

export function calculateTotalBalance(state) {
  const openingBalance = Number(state.settings?.openingBalance || 0);
  const txs = state.transactions || [];
  const totalIncome = txs
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const totalExpense = txs
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const totalGoalSaved = txs
    .filter((t) => t.type === 'goal')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const totalGoalPurchased = (state.goals || [])
    .filter((g) => g.purchased)
    .reduce((sum, g) => sum + Number(g.price || 0), 0);

  const goalPocket = Math.max(0, totalGoalSaved - totalGoalPurchased);
  const totalBalance = openingBalance + totalIncome - totalExpense - totalGoalPurchased;
  const freeBalance = totalBalance - goalPocket;

  return {
    openingBalance,
    totalIncome,
    totalExpense,
    totalGoalSaved,
    totalGoalPurchased,
    goalPocket,
    totalBalance,
    freeBalance
  };
}

export function calculateGoalStats(state, rateOverride = null) {
  const goals = state.goals || [];
  const totalPrice = goals.reduce((sum, g) => sum + Number(g.price || 0), 0);
  const totalPurchased = goals
    .filter((g) => g.purchased)
    .reduce((sum, g) => sum + Number(g.price || 0), 0);
  const remainingTarget = goals
    .filter((g) => !g.purchased)
    .reduce((sum, g) => sum + Number(g.price || 0), 0);

  const totalSaved = (state.transactions || [])
    .filter((t) => t.type === 'goal')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const availableFunds = Math.max(0, totalSaved - totalPurchased);
  const deficit = Math.max(0, remainingTarget - availableFunds);
  const covered = totalPurchased + Math.min(availableFunds, remainingTarget);
  const progressPct = totalPrice > 0 ? Math.min(100, Math.round((covered / totalPrice) * 100)) : 0;

  let monthlySum = 0;
  let activeMonths = 0;
  for (let i = 0; i < 3; i += 1) {
    const c = getCycleRange(state.settings.cycleStartDay, -i);
    const savedInCycle = (state.transactions || [])
      .filter((t) => t.type === 'goal' && isDateInCycle(t.date, c))
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    if (savedInCycle > 0) {
      monthlySum += savedInCycle;
      activeMonths += 1;
    }
  }

  const avgMonthlyRate = activeMonths > 0
    ? Math.round(monthlySum / activeMonths)
    : Number(state.settings.monthlySavingsSim || 0);

  const usedRate = rateOverride !== null ? Number(rateOverride) : avgMonthlyRate;
  const monthsNeeded = deficit === 0 ? 0 : (usedRate > 0 ? Math.ceil(deficit / usedRate) : Infinity);

  return {
    totalPrice,
    totalPurchased,
    remainingTarget,
    totalSaved,
    availableFunds,
    deficit,
    progressPct,
    avgMonthlyRate,
    usedRate,
    monthsNeeded,
    activeMonths
  };
}

export function exportTransactionsCSV(transactions, categoryMap) {
  const header = ['Tanggal', 'Tipe', 'Kategori', 'Sumber Dana', 'Nominal', 'Catatan'];
  const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const rows = transactions.map((tx) => {
    const tipeLabel = tx.type === 'income' ? 'Pemasukan' : tx.type === 'goal' ? 'Setor Target' : 'Pengeluaran';
    const catLabel = tx.type === 'income'
      ? '-'
      : (categoryMap[tx.categoryId]?.name || 'Kategori Dihapus');
    return [
      tx.date,
      tipeLabel,
      catLabel,
      tx.source,
      tx.amount,
      tx.note || ''
    ].map(csvCell).join(',');
  });

  const csvContent = `\uFEFF${[header.map(csvCell).join(','), ...rows].join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pittrack-transaksi-${todayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}