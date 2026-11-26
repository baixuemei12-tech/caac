import { element, translated } from './dom.js';

const t = (key, fallback) => window.CAAC_I18N?.t(key, fallback) || fallback;

export function showDataError(containerId, retry, detail = '') {
  const container = document.getElementById(containerId);
  if (!container) return;
  const state = element('div', 'data-error');
  state.setAttribute('role', 'alert');
  state.append(translated('strong', 'ui.loadFailed', 'Could not load data'));
  const description = translated('p', 'ui.loadFailedDesc', 'Check your connection and try again.');
  state.append(description);
  if (detail) {
    const message = element('p', 'error-detail');
    message.textContent = detail;
    state.append(message);
  }
  const button = translated('button', 'ui.retry', 'Try again', 'btn-secondary');
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    try { await retry(); } finally { button.disabled = false; }
  });
  state.append(button);
  const oldError = container.querySelector(':scope > .data-error');
  oldError?.remove();
  // Existing tables and message history remain available during a transient failure.
  if (!container.querySelector('table, .bubble')) container.replaceChildren(state);
  else container.prepend(state);
  window.CAAC_I18N?.translateDOM();
}

export function confirmAction(message, options = {}) {
  return new Promise(resolve => {
    if (document.querySelector('.action-dialog[open]')) { resolve(false); return; }
    const previousFocus = document.activeElement;
    const dialog = element('dialog', 'action-dialog');
    const title = translated('h2', 'ui.confirm', 'Confirm action');
    title.id = 'action-dialog-title';
    dialog.setAttribute('aria-labelledby', title.id);
    const description = element('p', 'dialog-description');
    description.textContent = message;
    description.id = 'action-dialog-description';
    dialog.setAttribute('aria-describedby', description.id);
    dialog.append(title, description);
    let input;
    if (options.input) {
      const label = element('label');
      label.textContent = options.input;
      label.htmlFor = 'action-dialog-input';
      input = element('input');
      input.id = label.htmlFor;
      input.autocomplete = 'one-time-code';
      input.inputMode = 'numeric';
      input.maxLength = 6;
      dialog.append(label, input);
    }
    const actions = element('div', 'dialog-actions');
    const cancel = translated('button', 'ui.cancel', 'Cancel', 'btn-secondary');
    const confirm = translated('button', 'ui.continue', 'Continue', options.input ? 'btn-primary' : 'btn-block btn-primary');
    cancel.type = confirm.type = 'button';
    actions.append(cancel, confirm);
    dialog.append(actions);
    const finish = value => {
      dialog.close();
      dialog.remove();
      previousFocus?.focus();
      resolve(value);
    };
    cancel.addEventListener('click', () => finish(false));
    confirm.addEventListener('click', () => finish(input ? input.value : true));
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false); });
    document.body.append(dialog);
    window.CAAC_I18N?.translateDOM();
    dialog.showModal();
    (input || cancel).focus();
  });
}

export function showResetCode(username, code) {
  const previousFocus = document.activeElement;
  const dialog = element('dialog', 'action-dialog');
  const title = element('h2');
  title.textContent = t('ui.resetCodeFor', 'Reset code for') + ' ' + username;
  title.id = 'reset-dialog-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const value = element('div', 'secret-code');
  value.id = 'resetCodeDisplay';
  value.textContent = code;
  const description = translated('p', 'ui.resetCodeHelp', 'The user enters this code on the login page. It expires in 30 minutes.', 'dialog-description');
  const actions = element('div', 'dialog-actions');
  const copy = translated('button', 'ui.copyCode', 'Copy code', 'btn-primary');
  const close = translated('button', 'ui.close', 'Close', 'btn-secondary');
  copy.type = close.type = 'button';
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(code); window.toast(t('ui.copied', 'Copied'), 'ok'); }
    catch { window.toast(t('ui.copyFailed', 'Copy failed. Select and copy the code manually.'), 'err'); }
  });
  actions.append(copy, close);
  dialog.append(title, description, value, actions);
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { dialog.remove(); previousFocus?.focus(); });
  document.body.append(dialog);
  window.CAAC_I18N?.translateDOM();
  dialog.showModal();
  close.focus();
}

// Keep the existing global actions as the compatibility boundary. Prevent duplicate
// mutations while preserving each original request, validation and return value.
export function guardActions(names) {
  for (const name of names) {
    const original = window[name];
    if (typeof original !== 'function') continue;
    let pending = false;
    window[name] = async (...args) => {
      if (pending) return;
      pending = true;
      const controls = [...document.querySelectorAll('button[onclick]')].filter(button => button.getAttribute('onclick').includes(name + '('));
      const disabled = controls.map(button => button.disabled);
      controls.forEach(button => { button.disabled = true; button.setAttribute('aria-busy', 'true'); });
      try { return await original(...args); }
      finally {
        pending = false;
        controls.forEach((button, index) => { button.disabled = disabled[index]; button.removeAttribute('aria-busy'); });
      }
    };
  }
}

export function installFeedback() {
  window.CAAC_UI = { showDataError, showResetCode, confirm: confirmAction, prompt: message => confirmAction(message, { input: t('login.enterCode', 'Authenticator code') }) };
  guardActions(['approveFile', 'rejectFile', 'deleteFile', 'deleteUser', 'changeStatus', 'changeTrust', 'changeRole', 'requestReset', 'markAllReviewed', 'reviewAnomaly', 'deleteAnomaly', 'deleteAllAnomalies', 'saveAbout', 'changePassword', 'setup2FA', 'confirm2FA', 'disable2FA', 'doResetWithCode', 'sendAdminChat', 'sendMsg']);
}
