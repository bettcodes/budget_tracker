// The "spending over time" bar chart. Chart.js is only downloaded when first needed.
import { formatKsh, shortDate } from './shared.js';

const css = getComputedStyle(document.documentElement);
const color = (name) => css.getPropertyValue(name).trim();
const compact = new Intl.NumberFormat('en-US', { notation: 'compact' });

let library;
let chart;

function loadChartJs() {
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/chart.js';
    script.onload = () => resolve(window.Chart);
    script.onerror = () => {
      library = undefined; // allow another try later
      script.remove();
      reject(new Error('The chart could not be loaded.'));
    };
    document.head.append(script);
  });
  return library;
}

const format = (date, options) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });

/** Short text under a bar, and full text for the tooltip and table. */
export function bucketLabels(view, date) {
  if (view === 'year') {
    return { short: format(date, { month: 'narrow' }), full: format(date, { month: 'long' }) };
  }
  if (view === 'week') {
    return { short: format(date, { weekday: 'short' }), full: `${format(date, { weekday: 'long' })}, ${shortDate(date)}` };
  }
  return { short: format(date, { day: 'numeric' }), full: shortDate(date) };
}

export async function drawSpendingChart(canvas, { view, buckets }, isCurrent) {
  const Chart = await loadChartJs();
  if (!isCurrent()) return; // another report was opened meanwhile

  Chart.defaults.font.family = 'Figtree, system-ui, sans-serif';
  Chart.defaults.font.size = 13;
  const labels = buckets.map((bucket) => bucketLabels(view, bucket.start));
  chart?.destroy();
  chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: labels.map((label) => label.short),
      datasets: [{
        data: buckets.map((bucket) => bucket.cents / 100),
        backgroundColor: color('--blue'),
        borderRadius: 4,
        maxBarThickness: 24,
        categoryPercentage: 0.9,
        barPercentage: 0.85,
      }],
    },
    options: {
      maintainAspectRatio: false,
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 300 },
      // Touching anywhere above a day selects it, so thin bars are easy to tap.
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          grid: { display: false },
          border: { color: color('--grid') },
          ticks: { color: color('--muted'), maxRotation: 0, autoSkip: view === 'month', autoSkipPadding: 8 },
        },
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: color('--grid') },
          ticks: {
            color: color('--muted'),
            maxTicksLimit: 5,
            callback(value) {
              return this.max >= 10_000 ? compact.format(value) : value.toLocaleString('en-US');
            },
          },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          displayColors: false,
          backgroundColor: color('--ink'),
          padding: 10,
          cornerRadius: 10,
          titleFont: { size: 13 },
          bodyFont: { size: 15, weight: 'bold' },
          callbacks: {
            title: ([item]) => labels[item.dataIndex].full,
            label: (item) => formatKsh(buckets[item.dataIndex].cents),
          },
        },
      },
    },
  });
}
