import { formatRupiah } from './utils.js';

let categoryChart = null;
let budgetChart = null;

const PALETTE = ['#38bdf8', '#22c55e', '#a78bfa', '#f59e0b', '#fb7185', '#2dd4bf', '#818cf8', '#facc15'];

export function renderDashboardCharts(categories, spentByCategory) {
  if (typeof window.Chart === 'undefined') return;

  const catCanvas = document.getElementById('chart-category');
  const barCanvas = document.getElementById('chart-budget-vs-actual');
  if (!catCanvas || !barCanvas) return;

  if (categoryChart) categoryChart.destroy();
  if (budgetChart) budgetChart.destroy();

  // Doughnut: hanya kategori yang punya realisasi > 0
  const activeSlices = categories
    .map((cat, idx) => ({
      label: cat.name,
      value: spentByCategory[cat.id] || 0,
      color: PALETTE[idx % PALETTE.length]
    }))
    .filter((item) => item.value > 0);

  const hasData = activeSlices.length > 0;

  categoryChart = new window.Chart(catCanvas, {
    type: 'doughnut',
    data: {
      labels: hasData ? activeSlices.map((i) => i.label) : ['Belum ada data'],
      datasets: [
        {
          data: hasData ? activeSlices.map((i) => i.value) : [1],
          backgroundColor: hasData ? activeSlices.map((i) => i.color) : ['#1e293b'],
          borderColor: '#121824',
          borderWidth: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '64%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: '#9fb0c9', boxWidth: 11, padding: 12, font: { size: 11 } }
        },
        tooltip: {
          enabled: hasData,
          callbacks: {
            label: (ctx) => `${ctx.label}: ${formatRupiah(ctx.raw)}`
          }
        }
      }
    }
  });

  // Bar: Anggaran vs Realisasi semua kategori
  const barLabels = categories.map((c) => (c.name.length > 15 ? `${c.name.slice(0, 14)}…` : c.name));
  const limits = categories.map((c) => Number(c.limit || 0));
  const actuals = categories.map((c) => Number(spentByCategory[c.id] || 0));

  budgetChart = new window.Chart(barCanvas, {
    type: 'bar',
    data: {
      labels: barLabels,
      datasets: [
        {
          label: 'Batas Anggaran',
          data: limits,
          backgroundColor: 'rgba(139, 155, 180, 0.35)',
          borderColor: '#8b9bb4',
          borderWidth: 1,
          borderRadius: 6
        },
        {
          label: 'Realisasi',
          data: actuals,
          backgroundColor: actuals.map((val, i) => (limits[i] > 0 && val > limits[i] ? '#ef4444' : '#22c55e')),
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          ticks: { color: '#9fb0c9', font: { size: 11 } },
          grid: { display: false }
        },
        y: {
          ticks: {
            color: '#9fb0c9',
            font: { size: 10 },
            callback: (val) => `${Math.round(val / 1000)}rb`
          },
          grid: { color: 'rgba(35, 47, 69, 0.6)' }
        }
      },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: '#9fb0c9', boxWidth: 11, font: { size: 11 } }
        },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${formatRupiah(ctx.raw)}`
          }
        }
      }
    }
  });
}