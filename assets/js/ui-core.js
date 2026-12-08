(function () {
  'use strict';

  function initReveal() {
    var elements = document.querySelectorAll('.pl-reveal');
    var prefersReducedMotion = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      elements.forEach(function (element) {
        element.classList.add('is-visible');
      });
      return;
    }

    var observer = new IntersectionObserver(function (entries, currentObserver) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          currentObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });

    elements.forEach(function (element) {
      observer.observe(element);
    });
  }

  function formatINR(amount) {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount);
  }

  function debounce(fn, delay) {
    var timeoutId;

    return function () {
      var context = this;
      var args = arguments;

      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(function () {
        fn.apply(context, args);
      }, delay);
    };
  }

  var storage = {
    get: function (key, fallback) {
      try {
        var value = window.localStorage.getItem(key);
        return value === null ? fallback : JSON.parse(value);
      } catch (error) {
        return fallback;
      }
    },
    set: function (key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (error) {
        return false;
      }
    }
  };

  window.PureLeeUI = {
    initReveal: initReveal,
    formatINR: formatINR,
    debounce: debounce,
    storage: storage
  };

  function initClaimDialogFocus() {
    const dialog = document.getElementById('claimModal');
    if (!dialog) return;

    let opener = null;
    document.querySelectorAll('#openClaimBtn, #emptyAddBtn').forEach(button => {
      button.addEventListener('click', () => { opener = button; });
    });

    const observer = new MutationObserver(() => {
      if (dialog.classList.contains('sp-hidden')) {
        opener?.focus({ preventScroll: true });
        opener = null;
      } else {
        dialog.querySelector('#closeClaimBtn').focus({ preventScroll: true });
      }
    });
    observer.observe(dialog, { attributes: true, attributeFilter: ['class'] });

    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const controls = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled)')]
        .filter(control => control.getClientRects().length && control.tabIndex >= 0);
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey ? event.target === first : event.target === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    });
  }

  function initializeUI() {
    initReveal();
    initClaimDialogFocus();
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeUI);
  } else {
    initializeUI();
  }
}());
