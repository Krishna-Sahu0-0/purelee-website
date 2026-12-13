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

  // Only owner-approved exact PINs belong here. For each service, true means
  // covered, false means unavailable and an omitted decision needs confirmation.
  const coveragePolicy = Object.freeze({
  });
  const serviceNames = {
    delivery: 'delivery',
    installation: 'installation',
    service: 'technician visits',
    amc: 'AMC'
  };

  // Pure lookup for saved PINs and drafts. 'valid' describes syntax only.
  function evaluatePincode(pin, policy = coveragePolicy) {
    const pincode = typeof pin === 'string' || typeof pin === 'number' ? String(pin).trim() : '';
    if (!/^[1-9]\d{5}$/.test(pincode)) {
      return { valid: false, state: 'invalid', pincode, error: 'Enter a valid 6-digit Indian pincode.' };
    }

    const row = policy[pincode];
    const services = {};
    const groups = { covered: [], unavailable: [], pending: [] };
    for (const [key, label] of Object.entries(serviceNames)) {
      const decision = row?.[key];
      const state = decision === true ? 'covered' : decision === false ? 'unavailable' : 'pending';
      services[key] = state;
      groups[state].push(label);
    }

    const { covered, unavailable, pending } = groups;
    const state = covered.length ? 'covered' : pending.length ? 'pending' : 'unavailable';
    const region = covered.length ? 'Covered: ' + covered.join(', ') :
      pending.length ? 'Availability unconfirmed' : 'Coverage unavailable';
    const details = [];
    if (unavailable.length) details.push('Unavailable: ' + unavailable.join(', ') + '.');
    if (pending.length) {
      details.push(covered.length || unavailable.length
        ? 'Call PureLee to confirm ' + pending.join(', ') + '.'
        : 'Call PureLee to confirm delivery and service for this pincode.');
    } else if (covered.length) {
      details.push('Call PureLee to confirm arrangements.');
    }
    return { valid: true, pincode, state, services, region, detail: details.join(' ') };
  }

  function savedCoverage() {
    const result = evaluatePincode(storage.get('pl_pincode', ''));
    return result.valid ? result : null;
  }

  // A phone-confirmed draft is possible while a decision is pending.
  // A specific refusal only blocks requests that need that service.
  function coverageError(result, required) {
    if (!result.valid) return result.error;
    const blocked = required.filter(key => result.services[key] === 'unavailable');
    return blocked.length
      ? 'Unavailable for this pincode: ' + blocked.map(key => serviceNames[key]).join(', ') +
        '. Call PureLee to discuss alternatives.'
      : '';
  }

  function checkPincode(pin) {
    const result = evaluatePincode(pin);
    if (result.valid && !storage.set('pl_pincode', result.pincode)) {
      window.PureLeeNav?.showToast('This pincode could not be saved in your browser.');
    }
    return result;
  }

  let activeModal;
  let savedOverflow;
  let notifications;
  const isolated = new Set();
  const tabbable = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]';

  function canFocus(element) {
    return element instanceof HTMLElement && element !== document.body &&
      element.isConnected && !element.matches(':disabled') && !element.closest('[inert]') &&
      element.getClientRects().length && getComputedStyle(element).visibility === 'visible';
  }

  function focusModal() {
    const { panel, initialFocus } = activeModal;
    const initial = panel.querySelector(initialFocus);
    (canFocus(initial) ? initial : panel).focus({ preventScroll: true });
  }

  function restoreFocus(element) {
    if (canFocus(element) && (!activeModal || activeModal.panel.contains(element))) {
      element.focus({ preventScroll: true });
    } else if (activeModal) {
      focusModal();
    } else {
      document.querySelector('.pl-header .pl-brand, #main-content')?.focus({ preventScroll: true });
    }
  }

  function isolateBackground() {
    const blocked = new Set();
    function visit(parent) {
      for (const child of parent.children) {
        if (child === activeModal.panel || child === activeModal.backdrop) continue;
        if (child.contains(activeModal.panel) || child.contains(activeModal.backdrop)) visit(child);
        else if (child instanceof HTMLElement) blocked.add(child);
      }
    }
    if (activeModal) visit(document.body);
    for (const element of isolated) {
      if (blocked.has(element)) continue;
      element.inert = false;
      isolated.delete(element);
    }
    for (const element of blocked) {
      if (element.inert) continue;
      element.inert = true;
      isolated.add(element);
    }
  }

  const backgroundObserver = new MutationObserver(records => {
    if (activeModal && records.some(record => record.target.contains(activeModal.panel))) {
      isolateBackground();
    }
  });

  function placeNotifications() {
    if (!notifications) return;
    (activeModal?.panel || document.body).append(notifications);
    notifications.classList.toggle('is-in-modal', Boolean(activeModal));
  }

  const modal = {
    open: function (root, { panel = root, backdrop, opener = document.activeElement, initialFocus, dismiss }) {
      const previous = activeModal;
      if (previous?.root === root) {
        focusModal();
        return;
      }
      if (!previous) {
        savedOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        document.body.setAttribute('data-pl-modal-open', '');
        backgroundObserver.observe(document.body, { childList: true, subtree: true });
      } else if (previous.panel.contains(opener) || !opener || opener === document.body) {
        opener = previous.opener;
      }
      if (!panel.hasAttribute('tabindex')) panel.tabIndex = -1;
      if (backdrop instanceof HTMLButtonElement) {
        backdrop.tabIndex = -1;
        backdrop.setAttribute('aria-hidden', 'true');
      }

      // Transfer ownership before dismissal so the previous layer cannot unlock the page.
      activeModal = { root, panel, backdrop, opener, initialFocus, dismiss };
      placeNotifications();
      previous?.dismiss(false);
      isolateBackground();
      focusModal();
    },
    close: function (root, shouldRestore = true) {
      if (activeModal?.root !== root) return;
      const { opener } = activeModal;
      activeModal = null;
      backgroundObserver.disconnect();
      isolateBackground();
      placeNotifications();
      document.body.style.overflow = savedOverflow;
      document.body.removeAttribute('data-pl-modal-open');
      if (shouldRestore) restoreFocus(opener);
    },
    setNotifications: function (stack) {
      notifications = stack;
      placeNotifications();
    },
    restoreFocus
  };

  document.addEventListener('keydown', event => {
    if (!activeModal) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      activeModal.dismiss(true);
    } else if (event.key === 'Tab') {
      const controls = [...activeModal.panel.querySelectorAll(tabbable)]
        .filter(element => element.tabIndex >= 0 && canFocus(element));
      const index = controls.indexOf(document.activeElement);
      if (index < 0 || (event.shiftKey ? index === 0 : index === controls.length - 1)) {
        event.preventDefault();
        const next = event.shiftKey ? controls.at(-1) : controls[0];
        (next || activeModal.panel).focus();
      }
    }
  }, true);

  document.addEventListener('focusin', event => {
    if (activeModal && !activeModal.panel.contains(event.target)) focusModal();
  });

  function measureLayer(element, property) {
    if (!element) return;
    const update = () => document.documentElement.style.setProperty(property, `${element.offsetHeight}px`);
    update();
    if (!window.ResizeObserver) return;
    const observer = new ResizeObserver(update);
    observer.observe(element, { box: 'border-box' });
    return () => observer.disconnect();
  }

  window.PureLeeUI = {
    initReveal: initReveal,
    formatINR: formatINR,
    debounce: debounce,
    storage: storage,
    evaluatePincode,
    savedCoverage,
    coverageError,
    checkPincode,
    modal,
    measureLayer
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
        modal.close(dialog);
        opener = null;
      } else {
        modal.open(dialog, {
          opener,
          initialFocus: '#closeClaimBtn',
          dismiss: () => dialog.querySelector('#closeClaimBtn').click()
        });
      }
    });
    observer.observe(dialog, { attributes: true, attributeFilter: ['class'] });
  }

  function initializeUI() {
    initReveal();
    initClaimDialogFocus();
    measureLayer(document.querySelector('.pl-mobile-bar'), '--pl-mobile-bar-height');
    measureLayer(document.querySelector('[data-pdp-sticky]'), '--pl-sticky-buy-height');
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
