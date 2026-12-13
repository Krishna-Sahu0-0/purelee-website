(function () {
  'use strict';

  var conciergeIsOpen = false;

  function reducedMotionPreferred() {
    return window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function scrollToElement(element) {
    if (!element) {
      return false;
    }
    element.scrollIntoView({
      behavior: reducedMotionPreferred() ? 'auto' : 'smooth',
      block: 'start'
    });
    return true;
  }

  function activateCategory(category) {
    var pills = document.querySelectorAll('[data-category]');
    var activePill = null;
    Array.prototype.some.call(pills, function (pill) {
      if (pill.getAttribute('data-category') === category) {
        activePill = pill;
        return true;
      }
      return false;
    });
    if (activePill) {
      activePill.click();
    }
    var products = document.getElementById('products');
    if (products) {
      if (!document.querySelector('[data-shop-categories]') &&
        window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, '', '#products');
      }
      scrollToElement(products);
    }
  }

  function setCallbackError(form, message, nameInvalid, phoneInvalid) {
    var error = form.querySelector('[data-pl-callback-error]');
    var nameField = form.querySelector('[name="callbackName"]');
    var phoneField = form.querySelector('[name="callbackPhone"]');
    if (error) {
      error.textContent = message;
      error.hidden = !message;
    }
    if (nameField) {
      nameField.setAttribute('aria-invalid', String(Boolean(nameInvalid)));
    }
    if (phoneField) {
      phoneField.setAttribute('aria-invalid', String(Boolean(phoneInvalid)));
    }
  }

  function validateCallback(form) {
    var nameField = form.querySelector('[name="callbackName"]');
    var phoneField = form.querySelector('[name="callbackPhone"]');
    var name = nameField ? nameField.value.trim() : '';
    var phone = phoneField ? phoneField.value.trim() : '';
    var nameInvalid = !name;
    var phoneInvalid = !/^[6-9][0-9]{9}$/.test(phone);
    var message = '';

    if (nameInvalid && phoneInvalid) {
      message = 'Enter your name and a valid 10-digit Indian mobile number.';
    } else if (nameInvalid) {
      message = 'Enter your name so the PureLee team knows who to call.';
    } else if (phoneInvalid) {
      message = 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
    }
    setCallbackError(form, message, nameInvalid, phoneInvalid);
    return !nameInvalid && !phoneInvalid;
  }

  function setupCallbackForm() {
    var form = document.querySelector('[data-pl-callback-form]');
    if (!form) return;
    var attempted = false;
    var status = form.querySelector('[data-pl-callback-status]');
    var preview = document.createElement('div');
    preview.className = 'pl-callback-preview';
    preview.hidden = true;
    preview.innerHTML =
      '<p tabindex="-1"></p>' +
      '<button class="pl-btn pl-btn-outline" type="button" data-copy-callback>Copy name and number</button>' +
      '<button class="pl-btn pl-btn-outline" type="button" data-clear-callback>Clear draft</button>';
    form.append(preview);
    var message = preview.querySelector('p');
    var copy = preview.querySelector('[data-copy-callback]');
    var revision = 0;

    function invalidate() {
      revision++;
      preview.hidden = true;
      message.textContent = status.textContent = '';
      copy.removeAttribute('aria-disabled');
    }

    form.noValidate = true;
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      attempted = true;
      if (!validateCallback(form)) {
        form.querySelector('[aria-invalid="true"]')?.focus();
        return;
      }
      if (!preview.hidden) return;
      message.textContent = 'Please call me about choosing a purifier. My name is ' +
        form.elements.callbackName.value.trim() + ' and my number is ' +
        form.elements.callbackPhone.value.trim() + '.';
      preview.hidden = false;
      status.textContent = 'Unsent draft. Call PureLee on ' + window.PureLeeBusinessContact.display +
        ' to ask for a callback. Copying only puts the text on your clipboard.';
      message.focus();
    });

    copy.addEventListener('click', async function () {
      if (preview.hidden || copy.hasAttribute('aria-disabled')) return;
      var current = revision;
      copy.setAttribute('aria-disabled', 'true');
      var copied = await window.PureLeeBusinessContact.copyText(message.textContent);
      if (current !== revision) return;
      status.textContent = (copied ? 'Copied to clipboard. ' : 'Copy unavailable. ') +
        'Nothing was sent. Call ' + window.PureLeeBusinessContact.display + ' to request a callback.';
      setTimeout(() => {
        if (current === revision) copy.removeAttribute('aria-disabled');
      }, 700);
    });
    function clear() {
      invalidate();
      attempted = false;
      form.reset();
      setCallbackError(form, '', false, false);
    }
    preview.querySelector('[data-clear-callback]').addEventListener('click', function () {
      clear();
      form.elements.callbackName.focus();
    });
    form.addEventListener('input', function () {
      invalidate();
      if (attempted) validateCallback(form);
    });
    window.addEventListener('pagehide', clear);
    form.hidden = false;
  }

  function setupCategoryLinks() {
    var links = document.querySelectorAll('[data-pl-filter-category]');
    Array.prototype.forEach.call(links, function (link) {
      link.addEventListener('click', function (event) {
        event.preventDefault();
        activateCategory(link.getAttribute('data-pl-filter-category'));
      });
    });
  }

  function fallbackToServices() {
    scrollToElement(document.getElementById('services'));
  }

  function setupServiceTriggers() {
    var triggers = document.querySelectorAll('[data-pl-footer-service][data-pl-open-service]');
    Array.prototype.forEach.call(triggers, function (trigger) {
      trigger.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        if (conciergeIsOpen) {
          closeConcierge(true);
        }
        var service = trigger.getAttribute('data-pl-open-service');
        var homeTrust = window.PureLeeHomeTrust;
        if (homeTrust && typeof homeTrust.openServiceModal === 'function' &&
          homeTrust.openServiceModal(service)) {
          return;
        }
        fallbackToServices();
      });
    });
  }

  function setConciergeState(open) {
    var button = document.querySelector('[data-pl-concierge-toggle]');
    var menu = document.getElementById('pl-concierge-menu');
    if (!button || !menu) {
      return false;
    }
    conciergeIsOpen = Boolean(open);
    button.setAttribute('aria-expanded', String(conciergeIsOpen));
    menu.hidden = !conciergeIsOpen;
    if (conciergeIsOpen) {
      var firstAction = menu.querySelector('a[href], button:not([disabled])');
      if (firstAction) {
        firstAction.focus();
      }
    }
    return true;
  }

  function openConcierge() {
    return setConciergeState(true);
  }

  function closeConcierge(restoreFocus) {
    var changed = setConciergeState(false);
    var button = document.querySelector('[data-pl-concierge-toggle]');
    var shouldRestoreFocus = typeof restoreFocus === 'undefined' ? true : restoreFocus;
    if (changed && shouldRestoreFocus && button) {
      button.focus();
    }
    return changed;
  }

  function toggleConcierge() {
    return conciergeIsOpen ? closeConcierge(true) : openConcierge();
  }

  function setupConcierge() {
    var container = document.querySelector('[data-pl-floating-tools]');
    var button = document.querySelector('[data-pl-concierge-toggle]');
    var menu = document.getElementById('pl-concierge-menu');
    var backTop = document.querySelector('[data-pl-back-top]');
    if (!container || !button || !menu || !backTop) {
      return;
    }

    button.addEventListener('click', toggleConcierge);
    backTop.addEventListener('click', function () {
      if (reducedMotionPreferred()) {
        window.scrollTo(0, 0);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    document.addEventListener('click', function (event) {
      var menuAction = event.target.closest('#pl-concierge-menu a[href]');
      if (menuAction && !menuAction.hasAttribute('data-pl-footer-service')) {
        closeConcierge(true);
      }
      if (conciergeIsOpen && !container.contains(event.target)) {
        closeConcierge(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (conciergeIsOpen && event.key === 'Escape') {
        event.preventDefault();
        closeConcierge(true);
      }
    });

    function updateBackTop() {
      var threshold = window.innerWidth <= 900 ? 600 : 500;
      var visible = window.scrollY > threshold;
      backTop.classList.toggle('is-visible', visible);
      backTop.setAttribute('aria-hidden', String(!visible));
      backTop.tabIndex = visible ? 0 : -1;
    }
    window.addEventListener('scroll', updateBackTop, { passive: true });
    window.addEventListener('resize', updateBackTop);
    updateBackTop();
  }

  function initialize() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-pl-year]'), function (year) {
      year.textContent = String(new Date().getFullYear());
    });
    setupCallbackForm();
    setupCategoryLinks();
    setupServiceTriggers();
    setupConcierge();
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  window.PureLeeFooter = {
    open: openConcierge,
    close: closeConcierge,
    toggle: toggleConcierge
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
