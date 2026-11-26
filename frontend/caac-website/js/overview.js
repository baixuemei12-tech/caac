/* CAAC overview visual status layer */

function setFlowStatus(id, label, state) {
  const el = document.getElementById(id);
  if (!el) return;
  el.removeAttribute('data-i18n');
  el.textContent = label;
  el.classList.toggle('warn', state === 'warn');
  el.classList.toggle('off', state === 'off');
}

async function refreshOverviewFlow() {
  try {
    const res = await fetch(GATEWAY_URL + '/api/files/health', { signal: AbortSignal.timeout(2200) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    setFlowStatus('flowGatewayStatus', 'up', '');
    setFlowStatus('flowOracleStatus', 'unknown', 'warn');
    setFlowStatus('flowFabricStatus', 'unknown', 'warn');
    setFlowStatus('flowIpfsStatus', (data.registeredFiles || 0) + ' files', '');
  } catch {
    setFlowStatus('flowGatewayStatus', 'offline', 'off');
    setFlowStatus('flowOracleStatus', 'unknown', 'warn');
    setFlowStatus('flowFabricStatus', 'unknown', 'warn');
    setFlowStatus('flowIpfsStatus', 'unknown', 'warn');
  }
}

window.addEventListener('DOMContentLoaded', refreshOverviewFlow);
window.addEventListener('caac-demo-mode-change', refreshOverviewFlow);
