(function () {
  'use strict';

  // Only an explicitly requested summary goes in this tab. Older local histories stay read-only.
  const holder = document.querySelector('[data-support-history]');
  const key = 'pl_support_' + holder.dataset.supportHistory;
  const lifetime = 30 * 60 * 1000;
  let timer;

  function remove() {
    try {
      sessionStorage.removeItem(key);
      return sessionStorage.getItem(key) === null;
    } catch {
      return false;
    }
  }

  function resetSavedState(message) {
    holder.replaceChildren();
    holder.hidden = true;
    const actions = document.querySelector('[data-summary-actions]');
    if (actions?.querySelector('[data-keep]').disabled) {
      actions.querySelector('[data-keep]').disabled = false;
      actions.querySelector('[data-forget]').hidden = true;
      actions.querySelector('[role="status"]').textContent = message;
    }
  }

  function clearSummary(event) {
    if (!remove()) {
      event.currentTarget.parentElement.querySelector('[role="status"]').textContent =
        'Unable to clear storage. Close this tab before sharing your device.';
      return;
    }
    clearTimeout(timer);
    resetSavedState('Saved summary cleared. Nothing was sent.');
    (document.querySelector('[data-summary-actions] [data-keep]') ||
      document.querySelector('[data-support-start]'))?.focus();
  }

  function refresh() {
    clearTimeout(timer);
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(key));
    } catch {
      resetSavedState('Cannot access the saved summary. Close this tab before sharing your device.');
      return;
    }
    if (!saved || !Number.isSafeInteger(saved.expiresAt) || typeof saved.text !== 'string' ||
        saved.expiresAt <= Date.now() || saved.expiresAt > Date.now() + lifetime) {
      if (saved) remove();
      resetSavedState('This summary is no longer saved.');
      return;
    }
    timer = setTimeout(refresh, saved.expiresAt - Date.now());
    const previous = holder.querySelector('details p');
    if (previous?.textContent === saved.text) return;
    holder.hidden = false;
    holder.innerHTML =
      '<details><summary>View unsent draft summary in this tab</summary><p></p>' +
      '<div>Available for 30 minutes after saving. Nothing was sent.</div>' +
      '<a href="' + window.PureLeeBusinessContact.tel + '">Call PureLee to discuss this draft</a></details>' +
      '<button type="button" class="pl-btn pl-btn-outline" data-clear-summary>Clear saved summary</button>' +
      '<p role="status"></p>';
    holder.querySelector('details p').textContent = saved.text;
    holder.querySelector('button').addEventListener('click', clearSummary);
  }

  function offer(panel, reference, text, includes) {
    const actions = document.createElement('div');
    actions.dataset.summaryActions = '';
    actions.innerHTML =
      '<p></p><button type="button" class="pl-btn pl-btn-outline" data-keep>Keep summary in this tab</button>' +
      '<p role="status"></p>' +
      '<button type="button" class="pl-btn pl-btn-outline" data-forget hidden>Clear saved summary</button>';
    actions.querySelector('p').textContent =
      'Optional. Keep the reference, ' + includes + ' for 30 minutes. This replaces the previous summary on this page.';
    const button = actions.querySelector('[data-keep]');
    const forget = actions.querySelector('[data-forget]');
    const status = actions.querySelector('[role="status"]');
    forget.addEventListener('click', clearSummary);
    button.addEventListener('click', () => {
      if (button.disabled) return;
      const record = JSON.stringify({ text: reference + '\n' + text, expiresAt: Date.now() + lifetime });
      try {
        sessionStorage.setItem(key, record);
        if (sessionStorage.getItem(key) !== record) throw new Error();
        refresh();
        button.disabled = true;
        forget.hidden = false;
        status.textContent = 'Summary kept in this tab. Nothing was sent.';
        forget.focus();
      } catch {
        status.textContent = 'Unable to save this summary. Keep this page open and call PureLee.';
      }
    });
    panel.querySelector('[data-summary-actions]')?.remove();
    panel.append(actions);
  }

  async function copy(button, value, label = 'Local reference', status) {
    if (button.hasAttribute('aria-disabled')) return;
    button.setAttribute('aria-disabled', 'true');
    const copied = await window.PureLeeBusinessContact.copyText(value);
    const message = copied ? label + ' copied.' : 'Could not copy ' + label.toLowerCase() + '.';
    if (status) status.textContent = message;
    else window.PureLeeNav?.showToast(message);
    setTimeout(() => button.removeAttribute('aria-disabled'), 700);
  }

  refresh();
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  window.PureLeeSupportDraft = { offer, copy };
}());
