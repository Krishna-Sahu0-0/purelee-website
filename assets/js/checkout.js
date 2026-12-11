(function () {
  'use strict';

  var cart = window.PureLeeCart;
  var ui = window.PureLeeUI;
  var currentStep = 1;
  var selectedDate = '';
  var selectedTime = '';
  var selectedSource = '';
  var dateOptions = [];
  var confirmedOrder = null;
  var draftStorageNotified = false;
  var toastTimeout = 0;
  var paymentMethods = {
    installation: 'Pay on Installation / Delivery (Cash or UPI)',
    upi: 'UPI Prepay via PureLee Official Desk',
    assisted: 'WhatsApp Assisted Confirmation'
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
    { id: 'tds-check', label: 'Not Sure — Check Free TDS' }
  ];
  var fieldRules = [
    { id: 'pl-checkout-name', validate: function (value) { return value.trim() ? '' : 'Enter your full name.'; } },
    { id: 'pl-checkout-phone', validate: function (value) { return /^[6-9][0-9]{9}$/.test(value.trim()) ? '' : 'Enter a valid 10-digit Indian mobile number.'; } },
    { id: 'pl-checkout-email', validate: function (value) { return !value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? '' : 'Enter a valid email address or leave this optional field blank.'; } },
    { id: 'pl-checkout-pincode', validate: function (value) { return /^[1-9][0-9]{5}$/.test(value.trim()) ? '' : 'Enter a valid 6-digit Indian pincode.'; } },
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

  function getDraft() {
    try {
      var raw = window.sessionStorage.getItem('pl_checkout_draft');
      return raw ? JSON.parse(raw) : {};
    } catch (error) {
      if (!draftStorageNotified) {
        notify('This browser could not restore your checkout draft. Your cart is still available.');
        draftStorageNotified = true;
      }
      return {};
    }
  }

  function draftData() {
    var draft = {
      step: currentStep,
      selectedDate: selectedDate,
      selectedTime: selectedTime,
      selectedSource: selectedSource,
      cityAutoHint: Boolean(document.getElementById('pl-checkout-city') &&
        document.getElementById('pl-checkout-city').dataset.autoHint === 'true'),
      fields: {},
      paymentMethod: 'installation'
    };
    fieldRules.forEach(function (rule) {
      draft.fields[rule.id] = valueOf(rule.id);
    });
    var notes = document.getElementById('pl-checkout-notes');
    draft.fields['pl-checkout-notes'] = notes ? notes.value : '';
    var payment = document.querySelector('[name="pl-checkout-payment"]:checked');
    if (payment) {
      draft.paymentMethod = payment.value;
    }
    return draft;
  }

  function saveDraft() {
    try {
      window.sessionStorage.setItem('pl_checkout_draft', JSON.stringify(draftData()));
    } catch (error) {
      if (!draftStorageNotified) {
        notify('Your checkout details could not be saved for this session. Keep this page open until your order is confirmed.');
        draftStorageNotified = true;
      }
    }
  }

  function restoreDraft() {
    var draft = getDraft();
    if (!draft || typeof draft !== 'object') {
      return;
    }
    var fields = draft.fields && typeof draft.fields === 'object' ? draft.fields : {};
    Object.keys(fields).forEach(function (id) {
      var field = document.getElementById(id);
      if (field && typeof fields[id] === 'string') {
        field.value = fields[id];
      }
    });
    var city = document.getElementById('pl-checkout-city');
    if (city && draft.cityAutoHint === true) {
      city.dataset.autoHint = 'true';
    }
    if (waterSources.some(function (source) { return source.id === draft.selectedSource; })) {
      selectedSource = draft.selectedSource;
    }
    if (dateOption(draft.selectedDate)) {
      selectedDate = draft.selectedDate;
    }
    var validDraftStep = Number(draft.step);
    if (Number.isInteger(validDraftStep) && validDraftStep >= 1 && validDraftStep <= 3) {
      currentStep = validDraftStep;
    }
    if (Object.prototype.hasOwnProperty.call(paymentMethods, draft.paymentMethod)) {
      var payment = document.querySelector('[name="pl-checkout-payment"][value="' + draft.paymentMethod + '"]');
      if (payment) {
        payment.checked = true;
      }
    }
    selectedTime = typeof draft.selectedTime === 'string' ? draft.selectedTime : '';
  }

  function pincodeResult(pin) {
    var value = String(pin || '').trim();
    if (window.PureLeeQuickView && typeof window.PureLeeQuickView.checkPincode === 'function') {
      return window.PureLeeQuickView.checkPincode(value);
    }
    if (!/^[1-9][0-9]{5}$/.test(value)) {
      return { valid: false, pincode: value, error: 'Enter a valid 6-digit Indian pincode.' };
    }
    var result = {
      valid: true,
      pincode: value,
      region: 'India',
      delivery: '4–7 Business Days Courier Dispatch',
      installation: 'Guided Video & WhatsApp Setup'
    };
    if (/^76000[1-9]$|^760010$/.test(value)) {
      result.region = 'Berhampur City';
      result.delivery = 'Same-Day / Next-Day Delivery';
      result.installation = 'Free Technician Installation';
    } else if (value.indexOf('761') === 0) {
      result.region = 'Ganjam District';
      result.delivery = '1–2 Business Days Delivery';
      result.installation = 'Free Doorstep Installation';
    } else if (/^7[5-7][0-9]{4}$/.test(value)) {
      result.region = 'Odisha';
      result.delivery = '2–4 Business Days Delivery';
      result.installation = 'Regional Installation Support';
    }
    if (ui && ui.storage) {
      result.persisted = ui.storage.set('pl_pincode', value);
    }
    return result;
  }

  function setPincodeResult(result) {
    var resultNode = document.querySelector('[data-checkout-pin-result]');
    var city = document.getElementById('pl-checkout-city');
    if (!resultNode) {
      return;
    }
    if (!result || !result.pincode) {
      resultNode.hidden = true;
      resultNode.classList.remove('is-error');
      return;
    }
    resultNode.hidden = false;
    resultNode.classList.toggle('is-error', !result.valid);
    resultNode.innerHTML = result.valid
      ? '<i data-lucide="map-pin-check" aria-hidden="true"></i><span><strong>' +
        escapeHtml(result.region) + ' · ' + escapeHtml(result.delivery) +
        '</strong><br>' + escapeHtml(result.installation) + '</span>'
      : '<i data-lucide="circle-alert" aria-hidden="true"></i><span>' +
        escapeHtml(result.error || 'Check this pincode and try again.') + '</span>';
    if (result.valid && city) {
      var cityHint = result.region === 'Berhampur City'
        ? 'Berhampur'
        : result.region === 'Ganjam District'
          ? 'Ganjam'
          : result.region === 'Odisha'
            ? 'Odisha'
            : '';
      if (cityHint && (!city.value.trim() || city.dataset.autoHint === 'true')) {
        city.value = cityHint;
        city.dataset.autoHint = 'true';
      }
      if (ui && ui.storage && typeof ui.storage.set === 'function') {
        ui.storage.set('pl_pincode', result.pincode);
      }
    }
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function checkPincode(pin) {
    var result = pincodeResult(pin);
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
      if (rule.id === 'pl-checkout-pincode' && !message) {
        var pinCheck = checkPincode(field.value);
        if (!pinCheck.valid) {
          message = pinCheck.error || 'Enter a valid 6-digit Indian pincode.';
        }
      }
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
      heroTitle.textContent = 'Secure Checkout';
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
    var available = availableTimeWindows(selectedDate);
    if (!available.some(function (slot) { return slot.id === selectedTime; })) {
      selectedTime = available.length ? available[0].id : '';
    }
    return timeWindows.map(function (slot) {
      var enabled = available.some(function (candidate) { return candidate.id === slot.id; });
      return '<button class="pl-checkout-time-card" type="button" role="radio" data-checkout-time="' +
        escapeHtml(slot.id) + '" aria-checked="' + String(slot.id === selectedTime) +
        '" tabindex="' + (slot.id === selectedTime ? '0' : '-1') + '"' +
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

  function paymentLabel() {
    var payment = document.querySelector('[name="pl-checkout-payment"]:checked');
    return payment ? paymentMethods[payment.value] || paymentMethods.installation : paymentMethods.installation;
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
      addressNode.textContent = fullAddress() || 'Complete your delivery address in Step 1.';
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
        '<div class="pl-checkout-summary-total-row"><span>Installation</span><strong>' +
          (totals.hasPurifier ? 'FREE' : 'Standard / Included') + '</strong></div>' +
        '<div class="pl-checkout-summary-total-row is-grand"><span>Order Total</span><strong>' +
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

  function orders() {
    var stored = ui && ui.storage ? ui.storage.get('pl_orders', []) : [];
    return Array.isArray(stored) ? stored.filter(function (entry) {
      return entry && typeof entry.orderId === 'string';
    }) : [];
  }

  function safeOrderWhatsAppUrl(value) {
    if (typeof value !== 'string') {
      return '';
    }
    var url;
    try {
      url = new URL(value);
    } catch (error) {
      return '';
    }
    return url.protocol === 'https:' &&
      url.hostname === 'wa.me' &&
      url.pathname === '/917008804323' &&
      url.searchParams.has('text')
      ? url.href
      : '';
  }

  function renderRecentOrder() {
    var container = document.querySelector('[data-checkout-recent-order]');
    if (!container) {
      return;
    }
    var recent = orders()[0];
    if (!recent) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }
    var whatsappUrl = safeOrderWhatsAppUrl(recent.whatsappUrl);
    container.hidden = false;
    container.innerHTML =
      '<h3>Your Recent PureLee Order</h3>' +
      '<p>Order ID: <strong>' + escapeHtml(recent.orderId) + '</strong><br>' +
      'Order total: <strong>' + formatPrice(recent.totals && recent.totals.grandTotal || 0) + '</strong></p>' +
      '<div class="pl-checkout-recent-actions">' +
        '<button class="pl-btn pl-btn-outline" type="button" data-checkout-copy-id="' +
          escapeHtml(recent.orderId) + '"><i data-lucide="copy" aria-hidden="true"></i>Copy Order ID</button>' +
        (whatsappUrl
          ? '<a class="pl-btn pl-btn-whatsapp" href="' + escapeHtml(whatsappUrl) +
            '" target="_blank" rel="noopener noreferrer"><i data-lucide="message-circle" aria-hidden="true"></i>Open WhatsApp Slip</a>'
          : '<p class="pl-checkout-field-help">The WhatsApp slip is unavailable for this saved order.</p>') +
      '</div>';
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function renderCheckoutView() {
    if (confirmedOrder || !cart) {
      return;
    }
    var layout = document.querySelector('[data-checkout-layout]');
    var empty = document.querySelector('[data-checkout-empty]');
    var totals = cart.getTotals();
    var hasItems = totals.itemCount > 0;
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
      slotHeading.textContent = totals.hasPurifier
        ? 'Schedule Free Installation & Delivery'
        : 'Schedule Delivery / Technician Visit';
    }
    if (slotCopy) {
      slotCopy.textContent = totals.hasPurifier
        ? 'Choose a convenient date and arrival window. Our local team will confirm the final timing.'
        : 'Choose a delivery or technician visit window. Our local team will confirm the final timing.';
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
    return selected ? selected.value : 'installation';
  }

  function sourceLabel(sourceId) {
    var source = waterSources.filter(function (option) {
      return option.id === sourceId;
    })[0];
    return source ? source.label : 'Not specified';
  }

  function receiptMessage(order) {
    var lines = [
      'PURELEE ORDER DISPATCH SLIP',
      'Order ID: ' + order.orderId,
      'Placed: ' + new Intl.DateTimeFormat('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(new Date(order.createdAt)),
      '',
      'Customer: ' + order.customer.fullName,
      'Mobile: +91 ' + order.customer.phone,
      'Delivery address: ' + order.customer.formatted,
      'Delivery pincode: ' + order.customer.pincode,
      'Scheduled: ' + order.slot.dateLabel + ' · ' + order.slot.timeLabel,
      'Payment preference: ' + order.paymentLabel,
      'Water source: ' + order.slot.source
    ];
    if (order.slot.notes) {
      lines.push('Technician note: ' + order.slot.notes);
    }
    lines.push('', 'ORDER ITEMS');
    order.items.forEach(function (item, index) {
      lines.push(
        (index + 1) + '. ' + item.name + ' (SKU: ' + item.sku +
        (item.type === 'amc' ? ', ' + (item.billing === '2y' ? '2-Year AMC' : '1-Year AMC') : '') +
        '), Qty: ' + item.qty + ', Unit: ' + formatPrice(item.price) +
        ', Line total: ' + formatPrice(item.lineTotal)
      );
    });
    lines.push(
      '',
      'Items subtotal: ' + formatPrice(order.totals.subtotal),
      'Total savings: ' + formatPrice(order.totals.totalSavings),
      'Order total: ' + formatPrice(order.totals.grandTotal),
      order.totals.hasPurifier
        ? 'Installation: Free doorstep installation in Odisha (confirm local slot).'
        : 'Delivery / technician visit: Confirm with PureLee.',
      'Please confirm this order and share any verified UPI advance instructions if applicable.'
    );
    return lines.join('\n');
  }

  function orderWhatsappUrl(order) {
    return 'https://wa.me/917008804323?text=' + encodeURIComponent(receiptMessage(order));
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
      orderId: generateOrderId(orders()),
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
      paymentLabel: paymentMethods[selectedPayment] || paymentMethods.installation,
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
      },
      whatsappUrl: ''
    };
    snapshot.whatsappUrl = orderWhatsappUrl(snapshot);
    return freezeSnapshot(snapshot);
  }

  function confirmOrder() {
    if (!cart || cart.getTotals().itemCount === 0) {
      notify('Your cart is empty. Add items before confirming your order.');
      renderCheckoutView();
      return false;
    }
    if (!validateContactStep()) {
      return false;
    }
    if (!validateSlotStep()) {
      return false;
    }
    var snapshot = orderSnapshot();
    var previousOrders = orders();
    previousOrders.unshift(snapshot);
    if (!ui || !ui.storage || !ui.storage.set('pl_orders', previousOrders.slice(0, 10))) {
      notify('Your order could not be saved in this browser. Please keep this page open and contact PureLee to confirm.');
      return false;
    }
    try {
      window.sessionStorage.removeItem('pl_checkout_draft');
    } catch (error) {
      notify('Your order is saved, but this browser could not clear the checkout draft.');
    }
    confirmedOrder = snapshot;
    if (!cart.clear()) {
      notify('Your order is saved, but the cart could not be cleared. Please contact PureLee before placing another order.');
    }
    renderConfirmation(snapshot);
    return true;
  }

  function receiptItemMarkup(item) {
    return '<div class="pl-order-confirm-item"><span>' +
      escapeHtml(item.name) + '<br><small>SKU ' + escapeHtml(item.sku) +
      (item.type === 'amc' ? ' · ' + escapeHtml(item.billing === '2y' ? '2-Year AMC' : '1-Year AMC') : '') +
      ' · Qty ' + Number(item.qty) + '</small></span><strong>' +
      formatPrice(item.lineTotal) + '</strong></div>';
  }

  function renderConfirmation(order) {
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
    document.querySelector('[data-checkout-hero-title]').textContent = 'Order Confirmed';
    var stepper = document.querySelector('.pl-checkout-stepper');
    if (stepper) {
      stepper.hidden = true;
    }
    var customer = order.customer;
    var slot = order.slot;
    var totals = order.totals;
    receipt.innerHTML =
      '<header class="pl-order-confirm-header">' +
        '<span class="pl-order-confirm-icon"><i data-lucide="check" aria-hidden="true"></i></span>' +
        '<p>Thank you for choosing PureLee</p>' +
        '<h2 id="pl-order-confirm-title" tabindex="-1">Order received</h2>' +
        '<p class="pl-order-confirm-intro">Your order is saved. Our Berhampur team will confirm stock, delivery and the scheduled service window with you.</p>' +
      '</header>' +
      '<div class="pl-order-id-box"><span>Order ID</span><strong data-confirm-order-id>' +
        escapeHtml(order.orderId) + '</strong><button type="button" data-checkout-copy-id="' +
        escapeHtml(order.orderId) + '"><i data-lucide="copy" aria-hidden="true"></i>Copy Order ID</button></div>' +
      '<div class="pl-order-confirm-grid">' +
        '<section class="pl-order-confirm-card"><h3>Delivery address</h3><p><strong>' +
          escapeHtml(customer.fullName) + '</strong><br>' + escapeHtml(customer.formatted) +
          '<br>Mobile: +91 ' + escapeHtml(customer.phone) +
          (customer.email ? '<br>Email: ' + escapeHtml(customer.email) : '') +
        '</p></section>' +
        '<section class="pl-order-confirm-card"><h3>Delivery &amp; installation slot</h3><p>' +
          escapeHtml(slot.dateLabel) + '<br>' + escapeHtml(slot.timeLabel) +
          '<br>Water source: ' + escapeHtml(slot.source) +
          (slot.notes ? '<br>Technician note: ' + escapeHtml(slot.notes) : '') +
        '</p><p><strong>Payment:</strong> ' + escapeHtml(order.paymentLabel) + '</p></section>' +
      '</div>' +
      '<section class="pl-order-confirm-card pl-order-items-card"><h3>Order items</h3>' +
        '<div class="pl-order-confirm-items">' + order.items.map(receiptItemMarkup).join('') + '</div>' +
        '<div class="pl-order-confirm-totals">' +
          '<div class="pl-checkout-summary-total-row"><span>Items Subtotal</span><strong>' + formatPrice(totals.subtotal) + '</strong></div>' +
          '<div class="pl-checkout-summary-total-row is-saving"><span>Total Savings</span><strong>−' + formatPrice(totals.totalSavings) + '</strong></div>' +
          '<div class="pl-checkout-summary-total-row is-grand"><span>Order Total</span><strong>' + formatPrice(totals.grandTotal) + '</strong></div>' +
        '</div>' +
      '</section>' +
      '<div class="pl-order-confirm-actions">' +
        '<a class="pl-btn pl-btn-whatsapp" href="' + escapeHtml(order.whatsappUrl) +
          '" target="_blank" rel="noopener noreferrer" data-checkout-order-whatsapp><i data-lucide="message-circle" aria-hidden="true"></i>Send Order Slip on WhatsApp</a>' +
        '<button class="pl-btn pl-btn-outline" type="button" data-checkout-print><i data-lucide="printer" aria-hidden="true"></i>Print / Save Receipt</button>' +
        '<a class="pl-btn pl-btn-primary" href="shop.html"><i data-lucide="shopping-bag" aria-hidden="true"></i>Continue Shopping</a>' +
      '</div>';
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
    scrollToCheckout();
  }

  function copyFallback(value) {
    var field = document.createElement('textarea');
    field.value = value;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    var copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }
    field.remove();
    if (copied) {
      notify('Order ID copied.');
    } else {
      notify('Copy failed. Select and copy the Order ID shown on your receipt.');
    }
  }

  function copyOrderId(orderId) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(orderId).then(function () {
        notify('Order ID copied.');
      }).catch(function () {
        copyFallback(orderId);
      });
    } else {
      copyFallback(orderId);
    }
  }

  function updateMobileSummaryLabel(count) {
    var button = document.querySelector('[data-checkout-summary-toggle]');
    var label = document.querySelector('[data-checkout-summary-label]');
    if (button && label) {
      var verb = button.getAttribute('aria-expanded') === 'true' ? 'Hide' : 'Show';
      label.textContent = verb + ' Order Summary (' + count + (count === 1 ? ' item' : ' items') + ')';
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

  function updatePaymentAndDraft() {
    saveDraft();
  }

  function handleInput(event) {
    var target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    if (target.id === 'pl-checkout-city') {
      target.dataset.autoHint = 'false';
    }
    if (target.id === 'pl-checkout-pincode') {
      var pin = target.value.trim();
      if (pin.length === 6) {
        checkPincode(pin);
      } else {
        setPincodeResult(null);
      }
    }
    if (target.matches('input, textarea')) {
      setFieldError(target.id, '');
      renderReview();
      saveDraft();
    }
  }

  function handleClick(event) {
    var target = event.target instanceof Element ? event.target : null;
    if (!target) {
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
    var pinChip = target.closest('[data-checkout-pin-chip]');
    if (pinChip) {
      var pinInput = document.getElementById('pl-checkout-pincode');
      pinInput.value = pinChip.getAttribute('data-checkout-pin-chip');
      checkPincode(pinInput.value);
      setFieldError(pinInput.id, '');
      saveDraft();
      return;
    }
    var dateButton = target.closest('[data-checkout-date]');
    if (dateButton) {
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
    var confirmButton = target.closest('[data-checkout-confirm]');
    if (confirmButton) {
      confirmOrder();
      return;
    }
    var copyButton = target.closest('[data-checkout-copy-id]');
    if (copyButton) {
      copyOrderId(copyButton.getAttribute('data-checkout-copy-id'));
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
    selectedDate = dateOptions[0].key;
    restoreDraft();
    updateSourceButtons();
    var savedPin = ui.storage.get('pl_pincode', '');
    var pinField = document.getElementById('pl-checkout-pincode');
    if (pinField && !pinField.value && typeof savedPin === 'string') {
      pinField.value = savedPin;
      if (savedPin.length === 6) {
        checkPincode(savedPin);
      }
    } else if (pinField && pinField.value.length === 6) {
      checkPincode(pinField.value);
    }
    updateSlotMarkup();
    renderCheckoutView();
    renderSteps();
    renderReview();
    var form = currentForm();
    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (currentStep < 3) {
          goToStep(currentStep + 1);
        } else {
          confirmOrder();
        }
      });
    }
    document.addEventListener('click', handleClick);
    document.addEventListener('input', handleInput);
    document.addEventListener('change', function (event) {
      if (event.target && event.target.matches('[name="pl-checkout-payment"]')) {
        updatePaymentAndDraft();
      }
    });
    document.addEventListener('keydown', handleKeydown);
    document.querySelector('[data-checkout-date-list]')?.addEventListener('focusin', revealFocusedDate);
    window.addEventListener('purelee:cart-updated', function () {
      renderCheckoutView();
    });
  }

  window.PureLeeCheckout = {
    goToStep: goToStep,
    scrollToCheckout: scrollToCheckout,
    checkPincode: checkPincode,
    confirmOrder: confirmOrder
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
