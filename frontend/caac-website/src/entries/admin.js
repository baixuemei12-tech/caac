import { mountApplication, connectApplication } from '../ui/app-shell.js';
import { installUiLocales } from '../ui/locales.js';
import Chart from 'chart.js/auto';
import config from '../../js/config.js?raw';
import common from '../../js/common.js?raw';
import i18n from '../../js/i18n.js?raw';
// Pure topology — registers window.CAAC_TOPOLOGY as a side effect.
// Must run before runtime-monitor.js so the IIFE sees the global.
import '../../js/runtime-topology.js';
// Pure translator — registers window.CAAC_TRANSLATOR so the IIFE
// can turn /api/events/stream frames into bench-bus events.
import '../../js/runtime-monitor-translator.js';
import runtimeMonitor from '../../js/runtime-monitor.js?raw';
import admin from '../../js/admin.js?raw';
import { runLegacyStack } from '../legacy/run-legacy.js';

window.Chart = Chart;
Chart.defaults.animation = matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 180 };

mountApplication();

runLegacyStack([
  ['js/config.js', config],
  ['js/common.js', common],
  ['js/i18n.js', i18n],
  ['js/runtime-monitor.js', runtimeMonitor],
  ['js/admin.js', admin]
]);

installUiLocales();
connectApplication();

function syncChartColors() {
  const style = getComputedStyle(document.documentElement);
  const text = style.getPropertyValue('--text2').trim();
  const border = style.getPropertyValue('--border').trim();
  Chart.defaults.color = text;
  Chart.defaults.font.family = style.getPropertyValue('--sans').trim();
  for (const chart of Object.values(Chart.instances)) {
    for (const scale of Object.values(chart.options.scales || {})) {
      if (scale.ticks) scale.ticks.color = text;
      if (scale.grid) scale.grid.color = border;
    }
    if (chart.options.plugins.legend?.labels) chart.options.plugins.legend.labels.color = text;
    chart.update('none');
  }
}
window.addEventListener('caac-theme-change', syncChartColors);
window.addEventListener('DOMContentLoaded', syncChartColors);

window.addEventListener('caac-charts-ready', syncChartColors);
