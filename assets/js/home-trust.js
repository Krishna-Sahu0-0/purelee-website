(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var activeDuration = 1;
  var previousFocus = null;
  var previousBodyOverflow = '';
  var modalIsOpen = false;
  var toastTimeout;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[character];
    });
  }

  function formatINR(amount) {
    if (ui && typeof ui.formatINR === 'function') {
      return ui.formatINR(amount);
    }
    return '₹' + Number(amount).toLocaleString('en-IN');
  }

  function createIcons() {
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function showConfirmationToast(message) {
    var navigation = window.PureLeeNav;
    if (navigation && typeof navigation.showToast === 'function') {
      navigation.showToast(message);
      return;
    }

    var toast = document.querySelector('[data-pl-nav-toast]');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'pl-nav-toast';
      toast.setAttribute('data-pl-nav-toast', '');
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      toast.setAttribute('aria-atomic', 'true');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 3000);
  }

  function getPlanTerm(plan, durationYears) {
    if (!plan || !Array.isArray(plan.terms)) {
      return null;
    }
    return plan.terms.filter(function (term) {
      return term && Number(term.durationYears) === durationYears;
    })[0] || null;
  }

  function validAmount(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0;
  }

  function planCard(plan) {
    plan = plan && typeof plan === 'object' ? plan : {};
    var name = typeof plan.name === 'string' && plan.name.trim()
      ? plan.name.trim()
      : 'Maintenance Plan';
    var description = typeof plan.description === 'string' && plan.description.trim()
      ? plan.description.trim()
      : 'Contact PureLee for plan details.';
    var planId = typeof plan.id === 'string' ? plan.id : '';
    var term = getPlanTerm(plan, activeDuration);
    var hasPrice = term && validAmount(term.price);
    var price = hasPrice ? formatINR(term.price) : 'Contact for pricing';
    var inclusions = Array.isArray(plan.features)
      ? plan.features.filter(function (feature) {
        return typeof feature === 'string' && feature.trim();
      })
      : [];
    var savings = term && validAmount(term.mrp) && hasPrice
      ? Math.max(0, term.mrp - term.price)
      : 0;
    var isPopular = plan.isSmartIoT === true || /platinum/i.test(planId + ' ' + name);
    var billingLabel = activeDuration + (activeDuration === 1 ? ' Year' : ' Years');
    var amountLabel = hasPrice ? formatINR(term.price) : 'pricing to be confirmed';
    var message = 'Hi PureLee, I would like to enroll in the ' + name +
      ' AMC plan for ' + billingLabel + ' at ' + amountLabel + '.';
    var whatsappUrl = 'https://wa.me/917008804323?text=' + encodeURIComponent(message);

    return '<article class="pl-amc-card' + (isPopular ? ' is-popular' : '') + '">' +
      (isPopular ? '<span class="pl-amc-popular">Most Popular</span>' : '') +
      '<div class="pl-amc-card-heading">' +
        '<span class="pl-amc-plan-label">' + escapeHtml(name) + '</span>' +
        '<h3>' + escapeHtml(name) + ' AMC</h3>' +
        '<p>' + escapeHtml(description) + '</p>' +
      '</div>' +
      '<div class="pl-amc-price-area" aria-live="polite">' +
        '<strong class="pl-amc-price">' + escapeHtml(price) + '</strong>' +
        (term && validAmount(term.mrp) && hasPrice && term.mrp > term.price
          ? '<span class="pl-amc-mrp">' + escapeHtml(formatINR(term.mrp)) + '</span>' +
            '<span class="pl-amc-savings">Save ' + escapeHtml(formatINR(savings)) + '</span>'
          : '') +
        '<span class="pl-amc-duration">' + escapeHtml(billingLabel) + ' coverage</span>' +
      '</div>' +
      '<ul class="pl-amc-inclusions">' +
        (inclusions.length
          ? inclusions.map(function (feature) {
            return '<li><i data-lucide="check" aria-hidden="true"></i><span>' + escapeHtml(feature) + '</span></li>';
          }).join('')
          : '<li><i data-lucide="info" aria-hidden="true"></i><span>Contact PureLee for inclusions.</span></li>') +
      '</ul>' +
      '<a class="pl-btn ' + (isPopular ? 'pl-btn-aqua' : 'pl-btn-primary') +
        ' pl-amc-enroll" href="' + escapeHtml(whatsappUrl) +
        '" target="_blank" rel="noopener noreferrer"><i data-lucide="message-circle" aria-hidden="true"></i>Enroll on WhatsApp</a>' +
    '</article>';
  }

  function renderAMCPlans() {
    var root = document.querySelector('[data-pl-amc-grid]');
    if (!root) {
      return;
    }
    var plans = catalog && Array.isArray(catalog.amcPlans) ? catalog.amcPlans : [];
    if (!plans.length) {
      root.innerHTML = '<p class="pl-amc-empty">AMC plan details are temporarily unavailable. Please call +91 7008804323.</p>';
      console.error('PureLee AMC plan data is unavailable; the plans preview could not be populated.');
      return;
    }
    root.innerHTML = plans.map(planCard).join('');
    createIcons();
  }

  function setBillingDuration(durationYears, focusTab) {
    var duration = Number(durationYears);
    if (duration !== 1 && duration !== 2) {
      return false;
    }
    activeDuration = duration;
    var tabs = document.querySelectorAll('[data-pl-amc-duration]');
    Array.prototype.forEach.call(tabs, function (tab) {
      var selected = Number(tab.getAttribute('data-pl-amc-duration')) === activeDuration;
      tab.setAttribute('aria-selected', String(selected));
      tab.setAttribute('tabindex', selected ? '0' : '-1');
      if (selected) {
        tab.classList.add('is-active');
      } else {
        tab.classList.remove('is-active');
      }
    });
    var planGrid = document.querySelector('[data-pl-amc-grid]');
    if (planGrid) {
      planGrid.setAttribute('aria-labelledby', 'pl-amc-tab-' + activeDuration);
    }
    renderAMCPlans();
    if (focusTab) {
      var activeTab = document.querySelector('[data-pl-amc-duration="' + activeDuration + '"]');
      if (activeTab) {
        activeTab.focus();
      }
    }
    return true;
  }

  function openServiceModal(defaultService) {
    var modal = document.querySelector('[data-pl-service-modal]');
    if (!modal) {
      console.error('The service request dialog is missing from the page.');
      return false;
    }
    var serviceSelect = modal.querySelector('[name="serviceType"]');
    if (serviceSelect) {
      var requestedService = typeof defaultService === 'string' ? defaultService : '';
      var hasMatchingOption = Array.prototype.some.call(serviceSelect.options, function (option) {
        return option.value === requestedService;
      });
      serviceSelect.value = hasMatchingOption ? requestedService : '';
    }
    previousFocus = document.activeElement;
    previousBodyOverflow = document.body.style.overflow;
    modal.hidden = false;
    modalIsOpen = true;
    document.body.style.overflow = 'hidden';
    var firstField = modal.querySelector('[name="serviceType"]');
    if (firstField) {
      firstField.focus();
    }
    return true;
  }

  function closeServiceModal() {
    var modal = document.querySelector('[data-pl-service-modal]');
    if (!modal || !modalIsOpen) {
      return false;
    }
    modal.hidden = true;
    modalIsOpen = false;
    document.body.style.overflow = previousBodyOverflow;
    if (previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') {
      previousFocus.focus();
    }
    previousFocus = null;
    return true;
  }

  function serviceBookingUrl(form) {
    var fields = new FormData(form);
    var service = String(fields.get('serviceType') || '').trim();
    var purifier = String(fields.get('purifier') || '').trim();
    var area = String(fields.get('area') || '').trim() || 'Berhampur, Odisha';
    var preferredTime = String(fields.get('preferredTime') || '').trim();
    var message = [
      'Hi PureLee, I would like to book a service.',
      'Service: ' + service,
      'Purifier brand/model: ' + (purifier || 'Not specified'),
      'Area/Pincode: ' + area,
      'Preferred time: ' + (preferredTime || 'Flexible')
    ].join('\n');
    return 'https://wa.me/917008804323?text=' + encodeURIComponent(message);
  }

  function handleServiceSubmit(event) {
    event.preventDefault();
    var form = event.currentTarget;
    var serviceSelect = form.querySelector('[name="serviceType"]');
    if (!serviceSelect || !serviceSelect.value) {
      if (serviceSelect) {
        serviceSelect.focus();
      }
      showConfirmationToast('Choose a service to prepare your WhatsApp booking.');
      return;
    }
    var bookingWindow = window.open(serviceBookingUrl(form), '_blank');
    if (!bookingWindow) {
      showConfirmationToast('Your browser blocked WhatsApp. Use the call option below or allow popups to continue.');
      return;
    }
    bookingWindow.opener = null;
    showConfirmationToast('Your service request is ready in WhatsApp. You can also call +91 7008804323.');
    closeServiceModal();
  }

  function handleModalKeydown(event) {
    if (!modalIsOpen) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      closeServiceModal();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    var modal = document.querySelector('[data-pl-service-modal]');
    var focusable = modal ? modal.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])') : [];
    if (!focusable.length) {
      event.preventDefault();
      if (modal) {
        modal.querySelector('[role="dialog"]').focus();
      }
      return;
    }
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function initialize() {
    var billingTabs = document.querySelector('[data-pl-amc-billing]');
    if (billingTabs) {
      billingTabs.addEventListener('click', function (event) {
        var tab = event.target.closest('[data-pl-amc-duration]');
        if (tab) {
          setBillingDuration(tab.getAttribute('data-pl-amc-duration'));
        }
      });
      billingTabs.addEventListener('keydown', function (event) {
        var tab = event.target.closest('[data-pl-amc-duration]');
        if (!tab || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' &&
          event.key !== 'Home' && event.key !== 'End')) {
          return;
        }
        event.preventDefault();
        var durations = [1, 2];
        var current = durations.indexOf(Number(tab.getAttribute('data-pl-amc-duration')));
        var next = event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? durations.length - 1
            : (current + (event.key === 'ArrowRight' ? 1 : durations.length - 1)) % durations.length;
        setBillingDuration(durations[next], true);
      });
    }
    setBillingDuration(activeDuration);

    document.addEventListener('click', function (event) {
      var openButton = event.target.closest('[data-pl-open-service]');
      var closeButton = event.target.closest('[data-pl-close-service]');
      if (openButton) {
        openServiceModal(openButton.getAttribute('data-pl-open-service'));
      } else if (closeButton) {
        closeServiceModal();
      }
    });

    var form = document.querySelector('[data-pl-service-form]');
    if (form) {
      form.addEventListener('submit', handleServiceSubmit);
    }
    document.addEventListener('keydown', handleModalKeydown);

    var modal = document.querySelector('[data-pl-service-modal]');
    if (modal) {
      modal.addEventListener('click', function (event) {
        if (event.target === modal) {
          closeServiceModal();
        }
      });
    }
  }

  window.PureLeeHomeTrust = {
    openServiceModal: openServiceModal,
    closeServiceModal: closeServiceModal,
    setBillingDuration: setBillingDuration
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
