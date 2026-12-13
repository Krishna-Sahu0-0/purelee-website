(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var activeDuration = 1;
  var modalIsOpen = false;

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
        ' pl-amc-enroll" href="' + window.PureLeeBusinessContact.tel +
        '"><i data-lucide="phone" aria-hidden="true"></i>Call About This Plan</a>' +
    '</article>';
  }

  function renderAMCPlans() {
    var root = document.querySelector('[data-pl-amc-grid]');
    if (!root) {
      return;
    }
    var plans = catalog && Array.isArray(catalog.amcPlans) ? catalog.amcPlans : [];
    if (!plans.length) {
      root.innerHTML = '<p class="pl-amc-empty">AMC plan details are temporarily unavailable. Please call ' + window.PureLeeBusinessContact.display + '.</p>';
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
    modal.querySelector('[data-pl-service-status]').textContent = '';
    modal.hidden = false;
    modalIsOpen = true;
    window.PureLeeUI.modal.open(modal, {
      panel: modal.querySelector('[role="dialog"]'),
      backdrop: modal.querySelector('.pl-service-backdrop'),
      initialFocus: '[name="serviceType"]',
      dismiss: closeServiceModal
    });
    return true;
  }

  var serviceRevision = 0;

  function closeServiceModal(restoreFocus) {
    var modal = document.querySelector('[data-pl-service-modal]');
    if (!modal || !modalIsOpen) {
      return false;
    }
    modal.hidden = true;
    modalIsOpen = false;
    serviceRevision++;
    modal.querySelector('form').reset();
    modal.querySelector('[type="submit"]').removeAttribute('aria-disabled');
    window.PureLeeUI.modal.close(modal, restoreFocus);
    return true;
  }

  function serviceDraft(form) {
    var fields = new FormData(form);
    var service = String(fields.get('serviceType') || '').trim();
    var purifier = String(fields.get('purifier') || '').trim();
    var area = String(fields.get('area') || '').trim() || 'Not specified';
    var preferredTime = String(fields.get('preferredTime') || '').trim();
    return [
      'PURELEE SERVICE REQUEST DRAFT',
      'Service: ' + service,
      'Purifier brand/model: ' + (purifier || 'Not specified'),
      'Area/Pincode: ' + area,
      'Preferred time (IST): ' + (preferredTime || 'Flexible')
    ].join('\n');
  }

  async function handleServiceSubmit(event) {
    event.preventDefault();
    var form = event.currentTarget;
    var status = form.querySelector('[data-pl-service-status]');
    var button = form.querySelector('[type="submit"]');
    if (!modalIsOpen || button.hasAttribute('aria-disabled')) return;
    var revision = serviceRevision;
    button.setAttribute('aria-disabled', 'true');
    var copied = await window.PureLeeBusinessContact.copyText(serviceDraft(form));
    if (revision !== serviceRevision) return;
    status.textContent = (copied ? 'Draft copied. ' : 'Copy unavailable. ') +
      'No request sent or visit booked. Call PureLee to arrange service.';
    setTimeout(() => {
      if (revision === serviceRevision) button.removeAttribute('aria-disabled');
    }, 700);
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
      form.addEventListener('input', function () {
        serviceRevision++;
        form.querySelector('[type="submit"]').removeAttribute('aria-disabled');
        form.querySelector('[data-pl-service-status]').textContent = '';
      });
      form.querySelector('button[type="submit"]').disabled = false;
    }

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
