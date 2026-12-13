(function () {
  'use strict';

  var cart = window.PureLeeCart;
  var ui = window.PureLeeUI;
  var currentStep = 1;
  var selectedDate = '';
  var selectedTime = '';
  var selectedSource = '';
  var dateOptions = [];
  var reviewedRequest = null;
  var draftKey = 'pl_checkout_draft';
  var draftLifetime = 30 * 60 * 1000;
  var expiresAt = 0;
  var expiryTimer = 0;
  var legacyPending = false;
  var toastTimeout = 0;
  var paymentMethods = {
    installation: 'Cash, if available',
    upi: 'UPI, if available',
    assisted: 'Discuss by phone'
  };
  var timeWindows = [
    { id: 'morning', label: 'Morning', hours: '9:00 AM – 12:00 PM', endHour: 12, icon: 'sunrise' },
    { id: 'afternoon', label: 'Afternoon', hours: '12:00 PM – 4:00 PM', endHour: 16, icon: 'sun' },
    { id: 'evening', label: 'Evening', hours: '4:00 PM – 8:00 PM', endHour: 20, icon: 'sunset' }
  ];
  var waterSources = [
    { id: 'borewell', label: 'Borewell' },
    { id: 'municipal', label: 'Municipal / Tap' },
    { id: 'tanker', label: 'Tanker / Mixed' },
    { id: 'tds-check', label: 'Not Sure — Ask About a TDS Test' }
  ];
  var fieldRules = [
    { id: 'pl-checkout-name', validate: function (value) { return value.trim() ? '' : 'Enter your full name.'; } },
    { id: 'pl-checkout-phone', validate: function (value) { return /^[6-9][0-9]{9}$/.test(value.trim()) ? '' : 'Enter a valid 10-digit Indian mobile number.'; } },
    { id: 'pl-checkout-email', validate: function (value) { return !value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? '' : 'Enter a valid email address or leave this optional field blank.'; } },
    { id: 'pl-checkout-pincode', validate: function (value) { return checkoutCoverageError(checkPincode(value)); } },
    { id: 'pl-checkout-address', validate: function (value) { return value.trim() ? '' : 'Enter your house, flat and street address.'; } },
    { id: 'pl-checkout-city', validate: function (value) { return value.trim() ? '' : 'Enter your city or town.'; } },
    { id: 'pl-checkout-state', validate: function (value) { return value.trim() ? '' : 'Enter your state.'; } }
  ];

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

  function formatPrice(amount) {
    var value = Number(amount);
    return ui && typeof ui.formatINR === 'function'
      ? ui.formatINR(Number.isFinite(value) ? value : 0)
      : '₹' + (Number.isFinite(value) ? value : 0).toLocaleString('en-IN');
  }

  function notify(message) {
    if (window.PureLeeNav && typeof window.PureLeeNav.showToast === 'function') {
      window.PureLeeNav.showToast(message);
      return;
    }
    var status = document.querySelector('[data-checkout-status]');
    if (status) {
      status.textContent = message;
      status.classList.add('is-visible');
      window.clearTimeout(toastTimeout);
      toastTimeout = window.setTimeout(function () {
        status.classList.remove('is-visible');
      }, 3200);
    }
  }

  function currentForm() {
    return document.querySelector('[data-checkout-form]');
  }

  function valueOf(id) {
    var field = document.getElementById(id);
    return field ? field.value.trim() : '';
  }

  function localDateKey(date) {
    return date.getFullYear() + '-' +
      String(date.getMonth() + 1).padStart(2, '0') + '-' +
      String(date.getDate()).padStart(2, '0');
  }

  function dateFromKey(key) {
    var parts = String(key).split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function buildDateOptions() {
    var start = new Date();
    start.setHours(0, 0, 0, 0);
    var dates = [];
    for (var index = 0; index < 7; index += 1) {
      var date = new Date(start);
      date.setDate(start.getDate() + index);
      dates.push({
        key: localDateKey(date),
        weekday: new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(date),
        day: new Intl.DateTimeFormat('en-IN', { day: 'numeric' }).format(date),
        month: new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(date),
        label: index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : '',
        full: new Intl.DateTimeFormat('en-IN', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        }).format(date)
      });
    }
    return dates;
  }

  function dateOption(key) {
    return dateOptions.filter(function (option) {
      return option.key === key;
    })[0] || null;
  }

  function availableTimeWindows(dateKey) {
    if (dateKey !== localDateKey(new Date())) {
      return timeWindows.slice();
    }
    var now = new Date();
    var currentMinute = now.getHours() * 60 + now.getMinutes();
    return timeWindows.filter(function (slot) {
      return currentMinute < slot.endHour * 60;
    });
  }

  function draftStatus(message, warning) {
    var status = document.querySelector('[data-draft-status]');
    status.toggleAttribute('data-warning', Boolean(warning));
    if (status.textContent === message) return;
    status.textContent = message;
    if (warning && status.getBoundingClientRect().bottom < 0) notify(message);
  }

  function showLegacyOption(show) {
    legacyPending = show;
    document.querySelector('[data-legacy-notice]').hidden = !show;
    document.querySelector('[data-restore-legacy]').hidden = !show;
  }

  function removeDraft() {
    try {
      sessionStorage.removeItem(draftKey);
      return sessionStorage.getItem(draftKey) === null;
    } catch {
      return false;
    }
  }

  function scheduleExpiry(deadline) {
    clearTimeout(expiryTimer);
    expiresAt = deadline;
    if (expiresAt) expiryTimer = setTimeout(expireDraft, Math.max(0, deadline - Date.now()));
  }

  function expireDraft() {
    if (!expiresAt) return false;
    if (Date.now() < expiresAt) {
      scheduleExpiry(expiresAt);
      return false;
    }
    clearDraft(true);
    return true;
  }

  function resetEditor() {
    scheduleExpiry(0);
    currentForm().reset();
    currentStep = 1;
    selectedSource = selectedDate = selectedTime = '';
    dateOptions = buildDateOptions();
    document.querySelector('[data-checkout-date-list]').replaceChildren();
    fieldRules.forEach(rule => setFieldError(rule.id, ''));
    setPincodeResult(null);
    updateSourceButtons();
    closeReview();
    renderReview();
  }

  function clearDraft(expired) {
    var keepLegacy = expired && legacyPending;
    var removed = !keepLegacy && removeDraft();
    if (!keepLegacy) showLegacyOption(false);
    resetEditor();
    if (keepLegacy) {
      draftStatus('New edits expired. Choose whether to restore or clear the older draft.');
    } else if (removed) {
      draftStatus(expired ? 'The inactive checkout draft expired.' : 'Checkout draft cleared. Your cart is unchanged.');
    } else {
      draftStatus('Fields cleared on screen. Browser storage could not be cleared. Close this tab or clear site data before sharing this device.', true);
    }
    if (!expired) document.querySelector('[data-clear-draft]').focus();
  }

  function saveDraft() {
    scheduleExpiry(Date.now() + draftLifetime);
    if (legacyPending) {
      draftStatus('New changes are in memory only while an older draft is pending.', true);
      return;
    }
    var result = ui.evaluatePincode(valueOf('pl-checkout-pincode'));
    // Allowlist only recovery choices. Never serialize the form or the review.
    var draft = {
      version: 2,
      expiresAt: expiresAt,
      pincode: result.valid ? result.pincode : '',
      selectedDate: selectedDate,
      selectedTime: selectedTime,
      selectedSource: selectedSource
    };
    try {
      var encoded = JSON.stringify(draft);
      sessionStorage.setItem(draftKey, encoded);
      if (sessionStorage.getItem(draftKey) !== encoded) throw new Error();
      draftStatus('');
    } catch {
      var removed = removeDraft();
      draftStatus('Changes could not be saved. Keep this page open to review or copy your request.' +
        (removed ? '' : ' An earlier draft may still be stored.'), true);
    }
  }

  function restoreDraft(restoreLegacy) {
    var raw;
    try {
      raw = sessionStorage.getItem(draftKey);
    } catch {
      draftStatus('Tab storage unavailable. Keep this page open to review or copy your request.', true);
      return;
    }
    if (!raw) return;
    var draft;
    try {
      draft = JSON.parse(raw);
    } catch {
      draftStatus('This draft is unreadable. Clear it or enter your details again.', true);
      return;
    }
    if (!draft || typeof draft !== 'object') return;
    if (draft.version === undefined && draft.expiresAt === undefined && draft.fields) {
      if (!restoreLegacy) {
        showLegacyOption(true);
        return;
      }
      // Never combine old contact fields with new edits or a prior preview.
      resetEditor();
      fieldRules.map(rule => rule.id).concat('pl-checkout-landmark', 'pl-checkout-notes').forEach(id => {
        var value = draft.fields[id];
        var field = document.getElementById(id);
        if (typeof value === 'string' && field) field.value = value;
      });
      showLegacyOption(false);
      var pin = ui.evaluatePincode(valueOf('pl-checkout-pincode'));
      setPincodeResult(pin);
      saveDraft();
      renderReview();
      scrollToCheckout();
      return;
    }

    var now = Date.now();
    if (draft.version !== 2 || !Number.isSafeInteger(draft.expiresAt) ||
        draft.expiresAt <= now || draft.expiresAt > now + draftLifetime) {
      var removed = removeDraft();
      draftStatus(removed ? 'An expired or invalid draft was cleared.' :
        'An expired or invalid draft was ignored. Browser storage could not be cleared.', !removed);
      return;
    }

    scheduleExpiry(draft.expiresAt);
    var result = ui.evaluatePincode(draft.pincode);
    if (!result.valid) return;
    document.getElementById('pl-checkout-pincode').value = result.pincode;
    if (checkoutCoverageError(result)) return;
    if (waterSources.some(source => source.id === draft.selectedSource)) selectedSource = draft.selectedSource;
    if (dateOption(draft.selectedDate)) {
      selectedDate = draft.selectedDate;
      if (availableTimeWindows(selectedDate).some(slot => slot.id === draft.selectedTime)) {
        selectedTime = draft.selectedTime;
      }
    }
    draftStatus('PIN restored. Review your visit preferences and re-enter contact details.');
  }

  function checkoutCoverageError(result) {
    var totals = cart.getTotals();
    var required = [];
    if (totals.hasPurifier || totals.hasSpares) required.push('delivery');
    if (totals.hasAmc) required.push('amc');
    return ui.coverageError(result, required);
  }

  function setPincodeResult(result) {
    var resultNode = document.querySelector('[data-checkout-pin-result]');
    if (!resultNode) {
      return;
    }
    if (!result || !result.pincode) {
      resultNode.hidden = true;
      resultNode.classList.remove('is-error');
      return;
    }
    resultNode.hidden = false;
    resultNode.classList.toggle('is-error', Boolean(checkoutCoverageError(result)));
    resultNode.innerHTML = result.valid
      ? '<i data-lucide="map-pin" aria-hidden="true"></i><span><strong>' +
        escapeHtml(result.region) +
        '</strong><br>' + escapeHtml(result.detail) + '</span>'
      : '<i data-lucide="circle-alert" aria-hidden="true"></i><span>' +
        escapeHtml(result.error || 'Check this pincode and try again.') + '</span>';
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function checkPincode(pin) {
    var result = ui.evaluatePincode(pin);
    setPincodeResult(result);
    return result;
  }

  function setFieldError(id, message) {
    var field = document.getElementById(id);
    var error = document.querySelector('[data-checkout-error="' + id + '"]');
    if (!field || !error) {
      return;
    }
    if (message) {
      field.setAttribute('aria-invalid', 'true');
      error.textContent = message;
      error.hidden = false;
    } else {
      field.removeAttribute('aria-invalid');
      error.textContent = '';
      error.hidden = true;
    }
  }

  function validateContactStep() {
    var firstInvalid = null;
    fieldRules.forEach(function (rule) {
      var field = document.getElementById(rule.id);
      if (!field) {
        return;
      }
      var message = rule.validate(field.value);
      setFieldError(rule.id, message);
      if (message && !firstInvalid) {
        firstInvalid = field;
      }
    });
    if (firstInvalid) {
      focusField(1, firstInvalid);
      return false;
    }
    return true;
  }

  function validateSlotStep() {
    var dateIsValid = Boolean(dateOption(selectedDate));
    var times = availableTimeWindows(selectedDate);
    var timeIsValid = times.some(function (slot) {
      return slot.id === selectedTime;
    });
    var slotError = document.querySelector('[data-checkout-slot-error]');
    var group = document.querySelector('[data-checkout-time-group]');
    if (!dateIsValid || !timeIsValid) {
      if (slotError) {
        slotError.hidden = false;
        slotError.textContent = dateIsValid
          ? 'Choose an available delivery time window.'
          : 'Choose a delivery date.';
      }
      if (group) {
        group.setAttribute('aria-invalid', 'true');
        focusField(2, dateIsValid ? group : document.querySelector('[data-checkout-date]'));
      }
      return false;
    }
    if (slotError) {
      slotError.hidden = true;
    }
    if (group) {
      group.removeAttribute('aria-invalid');
    }
    return true;
  }

  function validateStep(step) {
    if (step === 1) {
      return validateContactStep();
    }
    if (step === 2) {
      return validateSlotStep();
    }
    return true;
  }

  function goToStep(step) {
    var target = Number(step);
    if (!Number.isInteger(target) || target < 1 || target > 3) {
      return false;
    }
    if (target > currentStep) {
      for (var stepToValidate = currentStep; stepToValidate < target; stepToValidate += 1) {
        if (!validateStep(stepToValidate)) {
          return false;
        }
      }
    }
    currentStep = target;
    renderSteps();
    renderReview();
    saveDraft();
    scrollToCheckout();
    return true;
  }

  function focusField(step, field) {
    if (currentStep !== step) {
      currentStep = step;
      renderSteps();
      saveDraft();
    }
    if (field) {
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: 'center' });
    }
  }

  function scrollToCheckout() {
    var target = document.querySelector('[data-order-confirm]:not([hidden]), [data-checkout-empty]:not([hidden])') ||
      document.querySelector('[data-checkout-step-panel="' + currentStep + '"]');
    if (target) {
      document.getElementById(target.getAttribute('aria-labelledby'))?.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    }
  }

  function renderSteps() {
    document.querySelectorAll('[data-checkout-step-panel]').forEach(function (panel) {
      panel.hidden = Number(panel.getAttribute('data-checkout-step-panel')) !== currentStep;
    });
    document.querySelectorAll('[data-checkout-step-indicator]').forEach(function (indicator) {
      var step = Number(indicator.getAttribute('data-checkout-step-indicator'));
      indicator.classList.toggle('is-active', step === currentStep);
      indicator.classList.toggle('is-complete', step < currentStep);
      if (step === currentStep) {
        indicator.setAttribute('aria-current', 'step');
      } else {
        indicator.removeAttribute('aria-current');
      }
      var marker = indicator.querySelector('.pl-checkout-step-marker');
      if (marker) {
        marker.textContent = step < currentStep ? '✓' : String(step);
      }
    });
    var heroTitle = document.querySelector('[data-checkout-hero-title]');
    if (heroTitle) {
      heroTitle.textContent = 'Prepare an order request';
    }
  }

  function dateListMarkup() {
    return dateOptions.map(function (option) {
      return '<button class="pl-checkout-date-card" type="button" data-checkout-date="' +
        escapeHtml(option.key) + '" aria-label="' + escapeHtml(option.full) +
        '" aria-pressed="' + String(option.key === selectedDate) + '">' +
        '<span>' + escapeHtml(option.weekday) + '</span><strong>' + escapeHtml(option.day) +
        '</strong><span>' + escapeHtml(option.month) + '</span><small>' +
        escapeHtml(option.label) + '</small></button>';
    }).join('');
  }

  function timeListMarkup() {
    if (!selectedDate) return '<p>Choose a preferred date first.</p>';
    var available = availableTimeWindows(selectedDate);
    if (!available.some(function (slot) { return slot.id === selectedTime; })) {
      selectedTime = '';
    }
    if (!available.length) return '<p>No time windows remain today. Choose another date.</p>';
    return timeWindows.map(function (slot) {
      var enabled = available.some(function (candidate) { return candidate.id === slot.id; });
      return '<button class="pl-checkout-time-card" type="button" role="radio" data-checkout-time="' +
        escapeHtml(slot.id) + '" aria-checked="' + String(slot.id === selectedTime) +
        '" tabindex="' + (slot.id === (selectedTime || available[0].id) ? '0' : '-1') + '"' +
        (enabled ? '' : ' disabled') + '>' +
        '<i data-lucide="' + escapeHtml(slot.icon) + '" aria-hidden="true"></i>' +
        '<span><strong>' + escapeHtml(slot.label) + '</strong><small>' +
        escapeHtml(slot.hours) + (enabled ? '' : ' · Passed') + '</small></span></button>';
    }).join('');
  }

  function updateSlotMarkup() {
    var dateList = document.querySelector('[data-checkout-date-list]');
    var timeGroup = document.querySelector('[data-checkout-time-group]');
    if (dateList) {
      if (!dateList.children.length) dateList.innerHTML = dateListMarkup();
      dateList.querySelectorAll('[data-checkout-date]').forEach(function (button) {
        button.setAttribute('aria-pressed', String(button.getAttribute('data-checkout-date') === selectedDate));
      });
    }
    if (timeGroup) {
      timeGroup.removeAttribute('aria-invalid');
      document.querySelector('[data-checkout-slot-error]').hidden = true;
      var restoreTimeFocus = timeGroup.contains(document.activeElement) && document.activeElement !== timeGroup;
      timeGroup.innerHTML = timeListMarkup();
      if (restoreTimeFocus) timeGroup.querySelector('[aria-checked="true"]')?.focus();
    }
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
    renderReview();
  }

  function revealFocusedDate(event) {
    var button = event.target.closest('[data-checkout-date]');
    if (!button) return;
    var rail = button.parentElement;
    var padding = parseFloat(getComputedStyle(rail).paddingInlineStart);
    var bounds = button.getBoundingClientRect();
    var view = rail.getBoundingClientRect();
    if (bounds.left < view.left + padding) {
      rail.scrollLeft += bounds.left - view.left - padding;
    } else if (bounds.right > view.right - padding) {
      rail.scrollLeft += bounds.right - view.right + padding;
    }
  }

  function updateSourceButtons() {
    document.querySelectorAll('[data-checkout-source]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-checkout-source') === selectedSource));
    });
  }

  function slotSummary() {
    var option = dateOption(selectedDate);
    var time = timeWindows.filter(function (slot) {
      return slot.id === selectedTime;
    })[0];
    return {
      date: option ? option.key : '',
      dateLabel: option ? option.full : '',
      time: time ? time.id : '',
      timeLabel: time ? time.label + ' · ' + time.hours : '',
      source: waterSources.filter(function (source) {
        return source.id === selectedSource;
      })[0]?.label || '',
      notes: valueOf('pl-checkout-notes')
    };
  }

  function fullAddress() {
    var address = [valueOf('pl-checkout-address'), valueOf('pl-checkout-landmark'),
      valueOf('pl-checkout-city'), valueOf('pl-checkout-state'), valueOf('pl-checkout-pincode')]
      .filter(Boolean);
    return address.join(', ');
  }

  function renderReview() {
    var addressNode = document.querySelector('[data-checkout-review-address]');
    var slotNode = document.querySelector('[data-checkout-review-slot]');
    if (addressNode) {
      var coverage = ui.evaluatePincode(valueOf('pl-checkout-pincode'));
      addressNode.textContent = fullAddress() || 'Complete your delivery address in Step 1.';
      if (coverage.valid) addressNode.textContent += ' · ' + coverage.region + '. ' + coverage.detail;
    }
    if (slotNode) {
      var slot = slotSummary();
      slotNode.textContent = slot.dateLabel && slot.timeLabel
        ? slot.dateLabel + ' · ' + slot.timeLabel
        : 'Choose a date and time window in Step 2.';
    }
  }

  function itemSummaryMarkup(item) {
    var imageMarkup = item.type === 'amc'
      ? '<span class="pl-checkout-summary-item-icon"><i data-lucide="shield-check" aria-hidden="true"></i></span>'
      : item.image
        ? '<img src="' + escapeHtml(item.image) + '" alt="" loading="lazy" decoding="async"/>'
        : '<span class="pl-checkout-summary-item-icon"><i data-lucide="droplets" aria-hidden="true"></i></span>';
    return '<div class="pl-checkout-summary-item">' + imageMarkup +
      '<span class="pl-checkout-summary-item-copy"><strong>' + escapeHtml(item.name || item.shortName) +
      '</strong><small>Qty ' + Number(item.qty || 1) + ' · SKU ' + escapeHtml(item.sku || item.id) +
      (item.billing ? ' · ' + escapeHtml(item.billing === '2y' ? '2-Year AMC' : '1-Year AMC') : '') +
      '</small></span><strong class="pl-checkout-summary-item-price">' +
      formatPrice(item.lineTotal) + '</strong></div>';
  }

  function renderSummary() {
    if (!cart) {
      return;
    }
    var items = cart.getDetailedItems();
    var totals = cart.getTotals();
    var itemsMarkup = items.map(itemSummaryMarkup).join('');
    var summaryMarkup = '<div class="pl-checkout-summary-items">' + itemsMarkup + '</div>' +
      '<div class="pl-checkout-summary-totals">' +
        '<div class="pl-checkout-summary-total-row"><span>Items Subtotal</span><strong>' +
          formatPrice(totals.subtotal) + '</strong></div>' +
        '<div class="pl-checkout-summary-total-row is-saving"><span>Total Savings</span><strong>−' +
          formatPrice(totals.totalSavings) + '</strong></div>' +
        '<div class="pl-checkout-summary-total-row"><span>Delivery &amp; service charges</span><strong>Confirm by phone</strong></div>' +
        '<div class="pl-checkout-summary-total-row is-grand"><span>Item Total</span><strong>' +
          formatPrice(totals.subtotal) + '</strong></div>' +
      '</div>';
    var mobileContent = document.querySelector('[data-checkout-summary-mobile-content]');
    var desktopContent = document.querySelector('[data-checkout-summary-desktop-content]');
    var mobileTotal = document.querySelector('[data-checkout-summary-total]');
    if (mobileContent) {
      mobileContent.innerHTML = summaryMarkup;
    }
    if (desktopContent) {
      desktopContent.innerHTML = summaryMarkup;
    }
    updateMobileSummaryLabel(totals.itemCount);
    if (mobileTotal) {
      mobileTotal.textContent = formatPrice(totals.subtotal);
    }
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function legacyDrafts() {
    var stored = ui && ui.storage ? ui.storage.get('pl_orders', []) : [];
    return Array.isArray(stored) ? stored.filter(function (entry) {
      return entry && typeof entry.orderId === 'string';
    }) : [];
  }

  function renderRecentOrder() {
    var container = document.querySelector('[data-checkout-recent-order]');
    if (!container) {
      return;
    }
    var recent = legacyDrafts()[0];
    if (!recent) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }
    container.hidden = false;
    container.innerHTML =
      '<h3>Earlier draft on this browser</h3>' +
      '<p>Local reference <strong>' + escapeHtml(recent.orderId) + '</strong><br>' +
      'This browser has no information about order or payment status.</p>' +
      '<div class="pl-checkout-recent-actions">' +
        '<button class="pl-btn pl-btn-outline" type="button" data-checkout-copy-id="' +
          escapeHtml(recent.orderId) + '"><i data-lucide="copy" aria-hidden="true"></i>Copy reference</button>' +
        '<a class="pl-btn pl-btn-call" href="' + window.PureLeeBusinessContact.tel +
          '"><i data-lucide="phone" aria-hidden="true"></i>Call to confirm</a>' +
      '</div>';
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function canReadCart() {
    try {
      var raw = localStorage.getItem('pl_cart');
      return raw === null || Array.isArray(JSON.parse(raw));
    } catch {
      return false;
    }
  }

  function renderCheckoutView() {
    if (reviewedRequest || !cart) {
      return;
    }
    var layout = document.querySelector('[data-checkout-layout]');
    var empty = document.querySelector('[data-checkout-empty]');
    var totals = cart.getTotals();
    var readable = canReadCart();
    var hasItems = readable && totals.itemCount > 0;
    document.getElementById('pl-checkout-empty-title').textContent =
      readable ? 'Your cart is waiting' : 'Your cart is unavailable';
    document.querySelector('[data-empty-info]').hidden = !readable;
    document.querySelector('[data-cart-help]').hidden = readable;
    var stepper = document.querySelector('.pl-checkout-stepper');
    if (stepper) {
      stepper.hidden = !hasItems;
    }
    if (layout) {
      layout.hidden = !hasItems;
    }
    if (empty) {
      empty.hidden = hasItems;
    }
    var slotHeading = document.querySelector('[data-checkout-slot-heading]');
    var slotCopy = document.querySelector('[data-checkout-slot-copy]');
    if (slotHeading) {
      slotHeading.textContent = 'Preferred Date and Time';
    }
    if (slotCopy) {
      slotCopy.textContent = 'This is a preference only. Call PureLee to confirm availability and charges.';
    }
    renderRecentOrder();
    if (hasItems) {
      renderSummary();
      renderSteps();
      renderReview();
      updateSlotMarkup();
    }
  }

  function addressSnapshot() {
    var pin = valueOf('pl-checkout-pincode');
    return {
      fullName: valueOf('pl-checkout-name'),
      phone: valueOf('pl-checkout-phone'),
      email: valueOf('pl-checkout-email'),
      line1: valueOf('pl-checkout-address'),
      landmark: valueOf('pl-checkout-landmark'),
      city: valueOf('pl-checkout-city'),
      state: valueOf('pl-checkout-state'),
      pincode: pin,
      formatted: fullAddress()
    };
  }

  function orderDate(date) {
    return date.getFullYear() + String(date.getMonth() + 1).padStart(2, '0') +
      String(date.getDate()).padStart(2, '0');
  }

  function generateOrderId(existingOrders) {
    var characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var prefix = 'PL-' + orderDate(new Date()) + '-';
    var candidate = '';
    var attempts = 0;
    do {
      var randomBytes = new Uint8Array(4);
      if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        window.crypto.getRandomValues(randomBytes);
      } else {
        randomBytes = [Math.random() * 256, Math.random() * 256, Math.random() * 256, Math.random() * 256];
      }
      candidate = prefix + Array.prototype.map.call(randomBytes, function (value) {
        return characters[Math.floor(value) % characters.length];
      }).join('');
      attempts += 1;
    } while (attempts < 10 && existingOrders.some(function (order) {
      return order.orderId === candidate;
    }));
    return candidate;
  }

  function paymentMethodKey() {
    var selected = document.querySelector('[name="pl-checkout-payment"]:checked');
    return selected ? selected.value : '';
  }

  function sourceLabel(sourceId) {
    var source = waterSources.filter(function (option) {
      return option.id === sourceId;
    })[0];
    return source ? source.label : 'Not specified';
  }

  function freezeSnapshot(value) {
    if (!value || typeof value !== 'object' || Object.isFrozen(value)) {
      return value;
    }
    Object.keys(value).forEach(function (key) {
      freezeSnapshot(value[key]);
    });
    return Object.freeze(value);
  }

  function displayDate(isoDate) {
    if (!isoDate) {
      return '';
    }
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(dateFromKey(isoDate));
  }

  function orderSnapshot() {
    var details = cart.getDetailedItems().map(function (item) {
      return {
        id: item.id,
        key: item.key,
        type: item.type,
        billing: item.billing || '',
        name: item.name,
        shortName: item.shortName,
        sku: item.sku,
        qty: item.qty,
        price: item.price,
        mrp: item.mrp,
        lineTotal: item.lineTotal,
        lineMrp: item.lineMrp
      };
    });
    var totals = cart.getTotals();
    var slot = slotSummary();
    var customer = addressSnapshot();
    var selectedPayment = paymentMethodKey();
    var snapshot = {
      orderId: generateOrderId(legacyDrafts()),
      createdAt: new Date().toISOString(),
      customer: customer,
      slot: {
        date: slot.date,
        dateLabel: displayDate(slot.date),
        time: slot.time,
        timeLabel: slot.timeLabel,
        source: sourceLabel(selectedSource),
        notes: slot.notes
      },
      paymentMethod: selectedPayment,
      paymentLabel: paymentMethods[selectedPayment] || 'Confirm by phone',
      items: details,
      totals: {
        itemCount: totals.itemCount,
        subtotal: totals.subtotal,
        mrpTotal: totals.mrpTotal,
        totalSavings: totals.totalSavings,
        grandTotal: totals.subtotal,
        hasPurifier: totals.hasPurifier,
        hasSpares: totals.hasSpares,
        hasAmc: totals.hasAmc
      }
    };
    return freezeSnapshot(snapshot);
  }

  function reviewRequest() {
    if (reviewedRequest || expireDraft()) return false;
    if (!canReadCart()) {
      renderCheckoutView();
      scrollToCheckout();
      return false;
    }
    if (!cart || !cart.getTotals().itemCount) {
      notify('Add items to your cart before reviewing a request.');
      renderCheckoutView();
      return false;
    }
    if (!validateContactStep() || !validateSlotStep()) return false;

    reviewedRequest = orderSnapshot();
    renderRequest(reviewedRequest);
    return true;
  }

  function closeReview() {
    reviewedRequest = null;
    var preview = document.querySelector('[data-order-confirm]');
    preview.hidden = true;
    preview.replaceChildren();
    renderCheckoutView();
  }

  function requestText(request) {
    var lines = [
      'PureLee order enquiry · local draft ' + request.orderId,
      'Please confirm stock, delivery and any extra charges for PIN ' + request.customer.pincode + '.'
    ];
    request.items.forEach(function (item) {
      lines.push(item.qty + ' × ' + item.name + ' (' + item.sku + ') · ' + formatPrice(item.lineTotal));
    });
    lines.push(
      'Item total ' + formatPrice(request.totals.subtotal),
      'Preferred time ' + request.slot.dateLabel + ' · ' + request.slot.timeLabel,
      'Payment preference only · ' + request.paymentLabel,
      'Awaiting confirmation. No payment made through this page.'
    );
    return lines.join('\n');
  }

  function receiptItemMarkup(item) {
    return '<div class="pl-order-confirm-item"><span>' +
      escapeHtml(item.name) + '<br><small>SKU ' + escapeHtml(item.sku) +
      (item.type === 'amc' ? ' · ' + escapeHtml(item.billing === '2y' ? '2-Year AMC' : '1-Year AMC') : '') +
      ' · Qty ' + Number(item.qty) + '</small></span><strong>' +
      formatPrice(item.lineTotal) + '</strong></div>';
  }

  function renderRequest(order) {
    var layout = document.querySelector('[data-checkout-layout]');
    var empty = document.querySelector('[data-checkout-empty]');
    var receipt = document.querySelector('[data-order-confirm]');
    if (layout) {
      layout.hidden = true;
    }
    if (empty) {
      empty.hidden = true;
    }
    if (!receipt) {
      return;
    }
    receipt.hidden = false;
    document.querySelector('[data-checkout-hero-title]').textContent = 'Review your request';
    var stepper = document.querySelector('.pl-checkout-stepper');
    if (stepper) {
      stepper.hidden = true;
    }
    var customer = order.customer;
    var slot = order.slot;
    var totals = order.totals;
    receipt.innerHTML =
      '<header class="pl-order-confirm-header">' +
        '<span class="pl-order-confirm-icon"><i data-lucide="file-text" aria-hidden="true"></i></span>' +
        '<p>Local draft</p>' +
        '<h2 id="pl-order-confirm-title" tabindex="-1">Order request · unsent</h2>' +
        '<p class="pl-order-confirm-intro">PureLee has not received this request. No order, stock or time slot is confirmed. No payment has been taken.</p>' +
      '</header>' +
      '<div class="pl-order-id-box"><span>Local reference</span><strong data-confirm-order-id>' +
        escapeHtml(order.orderId) + '</strong></div>' +
      '<div class="pl-order-confirm-grid">' +
        '<section class="pl-order-confirm-card"><h3>Delivery address</h3><p><strong>' +
          escapeHtml(customer.fullName) + '</strong><br>' + escapeHtml(customer.formatted) +
          '<br>Mobile: +91 ' + escapeHtml(customer.phone) +
          (customer.email ? '<br>Email: ' + escapeHtml(customer.email) : '') +
        '</p></section>' +
        '<section class="pl-order-confirm-card"><h3>Preferred date and time</h3><p>' +
          escapeHtml(slot.dateLabel) + '<br>' + escapeHtml(slot.timeLabel) +
          '<br>Water source: ' + escapeHtml(slot.source) +
          (slot.notes ? '<br>Technician note: ' + escapeHtml(slot.notes) : '') +
        '</p><p><strong>Payment preference:</strong> ' + escapeHtml(order.paymentLabel) + '</p></section>' +
      '</div>' +
      '<section class="pl-order-confirm-card pl-order-items-card"><h3>Requested items</h3>' +
        '<div class="pl-order-confirm-items">' + order.items.map(receiptItemMarkup).join('') + '</div>' +
        '<div class="pl-order-confirm-totals">' +
          '<div class="pl-checkout-summary-total-row"><span>Items Subtotal</span><strong>' + formatPrice(totals.subtotal) + '</strong></div>' +
          '<div class="pl-checkout-summary-total-row is-saving"><span>Total Savings</span><strong>−' + formatPrice(totals.totalSavings) + '</strong></div>' +
          '<div class="pl-checkout-summary-total-row is-grand"><span>Item Total</span><strong>' + formatPrice(totals.grandTotal) + '</strong></div>' +
        '</div>' +
      '</section>' +
      '<p class="pl-order-confirm-intro">Call PureLee at <strong>' + window.PureLeeBusinessContact.display +
        '</strong> to confirm availability, charges and payment options.</p>' +
      '<div class="pl-order-confirm-actions">' +
        '<button class="pl-btn pl-btn-primary" type="button" data-copy-request><i data-lucide="copy" aria-hidden="true"></i>Copy order request</button>' +
        '<a class="pl-btn pl-btn-call" href="' + window.PureLeeBusinessContact.tel +
          '"><i data-lucide="phone" aria-hidden="true"></i>Call to confirm</a>' +
        '<button class="pl-btn pl-btn-outline" type="button" data-edit-request>Edit request</button>' +
        '<button class="pl-btn pl-btn-outline" type="button" data-checkout-print><i data-lucide="printer" aria-hidden="true"></i>Print draft</button>' +
      '</div>' +
      '<div class="pl-request-copy">' +
        '<p>Copy includes items, pincode and preferences. Your name, contact details, street address and notes stay out of the copied text.</p>' +
        '<p role="status" data-copy-status></p>' +
        '<textarea readonly hidden aria-label="Order request to copy manually" rows="7"></textarea>' +
      '</div>';
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
    scrollToCheckout();
  }

  async function copyRequest() {
    var request = reviewedRequest;
    if (!request || expireDraft()) return;
    var button = document.querySelector('[data-copy-request]');
    if (button.getAttribute('aria-disabled') === 'true') return;
    button.setAttribute('aria-disabled', 'true');
    var text = requestText(request);
    var copied = false;
    try {
      copied = await window.PureLeeBusinessContact.copyText(text);
    } catch {
      // Allow manual copy if the browser refuses clipboard access.
    } finally {
      setTimeout(() => button.removeAttribute('aria-disabled'), 700);
    }
    if (request !== reviewedRequest) return;
    var status = document.querySelector('[data-copy-status]');
    var manual = document.querySelector('.pl-request-copy textarea');
    manual.hidden = copied;
    status.textContent = copied
      ? 'Request copied. Nothing has been sent.'
      : 'Copy unavailable. Select and copy the text below or call PureLee.';
    if (!copied) {
      manual.value = text;
      manual.focus();
      manual.select();
    }
  }

  function updateMobileSummaryLabel(count) {
    var button = document.querySelector('[data-checkout-summary-toggle]');
    var label = document.querySelector('[data-checkout-summary-label]');
    if (button && label) {
      var verb = button.getAttribute('aria-expanded') === 'true' ? 'Hide' : 'Show';
      label.textContent = verb + ' Item Summary (' + count + (count === 1 ? ' item' : ' items') + ')';
    }
  }

  function toggleMobileSummary(button) {
    var panel = document.querySelector('[data-checkout-summary-mobile-content]');
    if (!panel) {
      return;
    }
    var expanded = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', String(!expanded));
    panel.hidden = expanded;
    updateMobileSummaryLabel(cart.getTotals().itemCount);
  }

  function handleInput(event) {
    var target = event.target;
    if (!(target instanceof Element) || !target.matches('input, textarea')) return;
    setFieldError(target.id, '');
    if (target.id === 'pl-checkout-pincode') {
      var pin = target.value.trim();
      if (selectedDate || selectedTime) {
        selectedDate = selectedTime = '';
        updateSlotMarkup();
      }
      document.querySelectorAll('[name="pl-checkout-payment"]').forEach(input => { input.checked = false; });
      if (pin.length >= 6) {
        if (checkoutCoverageError(checkPincode(pin))) target.setAttribute('aria-invalid', 'true');
      } else {
        setPincodeResult(null);
      }
    }
    renderReview();
    saveDraft();
  }

  function handleClick(event) {
    var target = event.target instanceof Element ? event.target : null;
    if (!target) {
      return;
    }
    if (target.closest('[data-clear-draft]')) {
      clearDraft(false);
      return;
    }
    if (target.closest('[data-restore-legacy]')) {
      restoreDraft(true);
      return;
    }
    var next = target.closest('[data-checkout-next]');
    if (next) {
      goToStep(currentStep + 1);
      return;
    }
    var back = target.closest('[data-checkout-back]');
    if (back) {
      goToStep(currentStep - 1);
      return;
    }
    var stepLink = target.closest('[data-checkout-step-link]');
    if (stepLink) {
      var requestedStep = Number(stepLink.getAttribute('data-checkout-step-link'));
      if (requestedStep <= currentStep) {
        goToStep(requestedStep);
      }
      return;
    }
    var editLink = target.closest('[data-checkout-edit]');
    if (editLink) {
      goToStep(Number(editLink.getAttribute('data-checkout-edit')));
      return;
    }
    var dateButton = target.closest('[data-checkout-date]');
    if (dateButton) {
      if (selectedDate !== dateButton.getAttribute('data-checkout-date')) selectedTime = '';
      selectedDate = dateButton.getAttribute('data-checkout-date');
      updateSlotMarkup();
      saveDraft();
      return;
    }
    var timeButton = target.closest('[data-checkout-time]');
    if (timeButton && !timeButton.disabled) {
      selectedTime = timeButton.getAttribute('data-checkout-time');
      updateSlotMarkup();
      saveDraft();
      return;
    }
    var sourceButton = target.closest('[data-checkout-source]');
    if (sourceButton) {
      selectedSource = selectedSource === sourceButton.getAttribute('data-checkout-source')
        ? ''
        : sourceButton.getAttribute('data-checkout-source');
      updateSourceButtons();
      saveDraft();
      return;
    }
    var summaryToggle = target.closest('[data-checkout-summary-toggle]');
    if (summaryToggle) {
      toggleMobileSummary(summaryToggle);
      return;
    }
    if (target.closest('[data-checkout-confirm]')) {
      reviewRequest();
      return;
    }
    if (target.closest('[data-edit-request]')) {
      closeReview();
      scrollToCheckout();
      return;
    }
    if (target.closest('[data-copy-request]')) {
      copyRequest();
      return;
    }
    var copyButton = target.closest('[data-checkout-copy-id]');
    if (copyButton) {
      window.PureLeeBusinessContact.copyText(copyButton.dataset.checkoutCopyId).then(function (copied) {
        notify(copied ? 'Local reference copied.' : 'Copy unavailable. Select the reference above.');
      });
      return;
    }
    var printButton = target.closest('[data-checkout-print]');
    if (printButton) {
      window.print();
    }
  }

  function handleKeydown(event) {
    var target = event.target instanceof Element ? event.target : null;
    if (!target || target.getAttribute('role') !== 'radio' || !target.matches('[data-checkout-time]')) {
      return;
    }
    if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].indexOf(event.key) === -1) {
      return;
    }
    event.preventDefault();
    var enabled = Array.prototype.slice.call(document.querySelectorAll('[data-checkout-time]:not(:disabled)'));
    var current = enabled.indexOf(target);
    var nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? enabled.length - 1
        : (current + (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : enabled.length - 1)) % enabled.length;
    if (enabled[nextIndex]) {
      selectedTime = enabled[nextIndex].getAttribute('data-checkout-time');
      updateSlotMarkup();
      saveDraft();
    }
  }

  function initialize() {
    var layout = document.querySelector('[data-checkout-layout]');
    if (!layout || !cart || !ui) {
      notify('Checkout is temporarily unavailable. Please return to your cart or contact PureLee.');
      return;
    }
    dateOptions = buildDateOptions();
    restoreDraft(false);
    updateSourceButtons();
    var saved = ui.savedCoverage();
    var pinField = document.getElementById('pl-checkout-pincode');
    if (!legacyPending && pinField && !pinField.value && saved) {
      pinField.value = saved.pincode;
    }
    if (pinField && pinField.value) {
      setPincodeResult(ui.evaluatePincode(pinField.value));
    }
    updateSlotMarkup();
    renderCheckoutView();
    renderSteps();
    renderReview();
    var form = currentForm();
    if (form) {
      form.addEventListener('input', handleInput);
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (currentStep < 3) {
          goToStep(currentStep + 1);
        } else {
          reviewRequest();
        }
      });
    }
    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeydown);
    document.querySelector('[data-checkout-date-list]')?.addEventListener('focusin', revealFocusedDate);
    function refreshCart() {
      if (reviewedRequest) closeReview();
      else renderCheckoutView();
    }
    window.addEventListener('purelee:cart-updated', refreshCart);
    window.addEventListener('storage', function (event) {
      if (!event.key || event.key === 'pl_cart') refreshCart();
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) expireDraft();
    });
    window.addEventListener('pageshow', function (event) {
      if (event.persisted && !expireDraft()) refreshCart();
    });
  }

  window.PureLeeCheckout = {
    goToStep: goToStep,
    scrollToCheckout: scrollToCheckout,
    checkPincode: checkPincode,
    reviewRequest: reviewRequest,
    confirmOrder: reviewRequest
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
