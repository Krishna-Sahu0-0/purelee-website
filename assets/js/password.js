(() => {
  'use strict';

  for (const input of document.querySelectorAll('input[type="password"]')) {
    const field = document.createElement('div');
    field.className = 'pl-password';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.setAttribute('aria-controls', input.id);
    toggle.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">' +
      '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>' +
      '<path class="pl-eye-slash" d="M3 3l18 18"/></svg>';
    input.before(field);
    field.append(input, toggle);

    function reveal(visible) {
      input.type = visible ? 'text' : 'password';
      toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
    }

    const conceal = () => reveal(false);
    conceal();
    toggle.addEventListener('click', () => reveal(input.type === 'password'));
    input.form.addEventListener('reset', conceal);
    input.form.addEventListener('submit', conceal);
    window.addEventListener('pagehide', conceal);
    document.querySelectorAll('.sp-auth-tab').forEach(tab => tab.addEventListener('click', conceal));
  }
})();
