(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var activeFilter = 'all';
  var selectedBrand = '';
  var selectedSymptoms = [];
  var selectedDate = '';
  var selectedTime = '';
  var dateOptions = [];
  var schedule = window.PureLeeSchedule;
  var timeWindows = schedule.windows;
  var availableTimes = schedule.remaining;
  var checkSchedule;
  var serviceTypes = [
    'Installation',
    'Multi-Brand Repair',
    '6-Stage Filter Replacement',
    'Uninstallation / Relocation',
    'Home TDS Test',
    'Smart IoT Setup',
    'Commercial RO Maintenance'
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

  function textOr(value, fallback) {
    return value == null || String(value).trim() === '' ? fallback : String(value);
  }

  function formatPrice(amount) {
    var value = Number(amount);
    if (!Number.isFinite(value)) {
      value = 0;
    }
    if (ui && typeof ui.formatINR === 'function') {
      return ui.formatINR(value);
    }
    return '₹' + value.toLocaleString('en-IN');
  }

  function notify(message) {
    if (window.PureLeeNav && typeof window.PureLeeNav.showToast === 'function') {
      window.PureLeeNav.showToast(message);
      return;
    }
    var status = document.querySelector('[data-srv-status]');
    if (status) {
      status.textContent = message;
      status.hidden = false;
    }
  }

  function createIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function getSpares() {
    if (!catalog || typeof catalog.getByCategory !== 'function') {
      return [];
    }
    return catalog.getByCategory('spares').filter(function (product) {
      return product && product.category === 'spares';
    });
  }

  function getStage(product) {
    var specStage = Number(product && product.specs && product.specs.filterStage);
    var stages = catalog && Array.isArray(catalog.sixStageFilters) ? catalog.sixStageFilters : [];
    return stages.filter(function (stage) {
      return Number(stage.stage) === specStage;
    })[0] || null;
  }

  function isBundle(product) {
    return Boolean(product && product.specs && Array.isArray(product.specs.includedFilters));
  }

  function productKind(product) {
    return isBundle(product) ? 'bundle' : 'individual';
  }

  function productMarkup(product) {
    var bundle = isBundle(product);
    var stage = getStage(product);
    var images = product.images || {};
    var image = textOr(images.primary, '');
    var imageAlt = textOr(images.alt, 'Representative PureLee spare-parts visual');
    var productName = textOr(product.shortName, textOr(product.name, 'PureLee spare part'));
    var productSlug = encodeURIComponent(textOr(product.slug, ''));
    var lifecycle = bundle
      ? 'Complete 6-Stage Kit'
      : textOr(product.specs && product.specs.ratedLifeLabel, stage && stage.ratedLifeLabel || 'Rated lifecycle');
    var stageLabel = bundle
      ? 'Annual Service Kit'
      : 'Stage ' + (stage ? Number(stage.stage) : Number(product.specs && product.specs.filterStage)) +
        ' Cartridge';
    var price = Number(product.price);
    var mrp = Number(product.mrp);
    var discount = Number.isFinite(mrp) && mrp > 0 && Number.isFinite(price)
      ? Math.max(0, Math.round((mrp - price) / mrp * 100))
      : 0;
    var iconName = textOr(product.visualIcon, bundle ? 'package-check' : 'filter');
    if (!/^[a-z0-9-]+$/i.test(iconName)) {
      iconName = 'filter';
    }
    var visualMarkup = image
      ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(imageAlt) + '" loading="lazy" decoding="async"/>'
      : '<span class="pl-srv-visual-fallback"><i data-lucide="' + escapeHtml(iconName) + '" aria-hidden="true"></i></span>';
    var mrpMarkup = Number.isFinite(mrp) && mrp > price
      ? '<del class="pl-srv-spare-mrp">' + formatPrice(mrp) + '</del><span class="pl-srv-spare-off">' +
        discount + '% OFF</span>'
      : '';
    return '<article class="pl-srv-spare-card" data-srv-product-kind="' + productKind(product) + '">' +
      '<a class="pl-srv-spare-visual" href="product.html?slug=' + escapeHtml(productSlug) +
        '" aria-label="View ' + escapeHtml(productName + ' · ' + lifecycle) + '">' + visualMarkup +
        '<span class="pl-srv-spare-life">' + escapeHtml(lifecycle) + '</span>' +
        '<span class="pl-srv-spare-icon"><i data-lucide="' + escapeHtml(iconName) + '" aria-hidden="true"></i></span>' +
      '</a><div class="pl-srv-spare-body">' +
        '<span class="pl-srv-spare-stage">' + escapeHtml(stageLabel) + '</span>' +
        '<a class="pl-srv-spare-title" href="product.html?slug=' + escapeHtml(productSlug) + '">' +
          escapeHtml(productName) + '</a>' +
        '<p class="pl-srv-spare-note">' +
          escapeHtml(textOr(product.shortDesc, 'For compatible PureLee 6-stage purifier servicing.')) +
        '</p><div class="pl-srv-spare-pricing"><strong class="pl-srv-spare-price">' +
          formatPrice(price) + '</strong>' + mrpMarkup +
        '</div><div class="pl-srv-spare-actions">' +
          '<button class="pl-btn pl-btn-primary" type="button" data-srv-cart="' + escapeHtml(product.id) +
            '" aria-label="Add to Cart: ' + escapeHtml(productName) + '">Add to Cart</button>' +
          '<button class="pl-btn pl-btn-outline" type="button" data-srv-quick-view="' +
            escapeHtml(product.id) + '">Quick View</button>' +
        '</div></div></article>';
  }

  function renderSpares() {
    var grid = document.querySelector('[data-srv-spares]');
    var empty = document.querySelector('[data-srv-spares-empty]');
    if (!grid) {
      return false;
    }
    var products = getSpares();
    var individuals = products.filter(function (product) { return productKind(product) === 'individual'; });
    var bundles = products.filter(function (product) { return productKind(product) === 'bundle'; });
    var counts = { all: products.length, individual: individuals.length, bundle: bundles.length };
    Object.keys(counts).forEach(function (filter) {
      var countNode = document.querySelector('[data-srv-count="' + filter + '"]');
      if (countNode) {
        countNode.textContent = String(counts[filter]);
      }
    });
    var visible = activeFilter === 'individual'
      ? individuals
      : activeFilter === 'bundle'
        ? bundles
        : products;
    if (!catalog || !products.length) {
      grid.innerHTML = '';
      if (empty) {
        empty.textContent = 'Spare parts are temporarily unavailable. Please call ' + window.PureLeeBusinessContact.display + ' for assistance.';
        empty.hidden = false;
      }
      return false;
    }
    grid.innerHTML = visible.map(productMarkup).join('');
    if (empty) {
      empty.textContent = 'No spare parts are available in this category right now.';
      empty.hidden = visible.length > 0;
    }
    createIcons();
    return true;
  }

  function setFilter(filter) {
    if (['all', 'individual', 'bundle'].indexOf(filter) < 0) {
      return false;
    }
    activeFilter = filter;
    document.querySelectorAll('[data-srv-filter]').forEach(function (button) {
      var active = button.getAttribute('data-srv-filter') === filter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    return renderSpares();
  }

  function selectService(service) {
    var select = document.querySelector('[data-srv-service]');
    if (!select || serviceTypes.indexOf(service) < 0) {
      return false;
    }
    select.value = service;
    clearError('service');
    select.focus({ preventScroll: true });
    select.scrollIntoView({ block: 'center' });
    return true;
  }

  function resolveService(value) {
    if (serviceTypes.indexOf(value) >= 0) {
      return value;
    }
    var normalized = String(value || '').toLowerCase();
    if (normalized.indexOf('commercial') >= 0) {
      return 'Commercial RO Maintenance';
    }
    if (normalized.indexOf('tds') >= 0) {
      return 'Home TDS Test';
    }
    if (normalized.indexOf('iot') >= 0 || normalized.indexOf('wi-fi') >= 0) {
      return 'Smart IoT Setup';
    }
    if (normalized.indexOf('filter') >= 0 || normalized.indexOf('cartridge') >= 0) {
      return '6-Stage Filter Replacement';
    }
    if (normalized.indexOf('relocat') >= 0 || normalized.indexOf('uninstall') >= 0) {
      return 'Uninstallation / Relocation';
    }
    if (normalized.indexOf('repair') >= 0 || normalized.indexOf('diagnostic') >= 0) {
      return 'Multi-Brand Repair';
    }
    if (normalized.indexOf('install') >= 0) {
      return 'Installation';
    }
    return '';
  }

  function refreshDates() {
    var focused = document.activeElement;
    var key = focused?.dataset.srvDate;
    var time = focused?.dataset.srvTime;
    dateOptions = schedule.days();
    if (!dateOptions.some(day => day.key === selectedDate && !day.ended)) {
      selectedDate = selectedTime = '';
    }
    renderDates();
    renderTimes();
    if (key || time) {
      var replacement = time
        ? document.querySelector('[data-srv-time][tabindex="0"]')
        : document.querySelector('[data-srv-date="' + key + '"]:enabled');
      (replacement || document.querySelector('[data-srv-date]:enabled'))?.focus();
    }
  }

  function renderDates() {
    var list = document.querySelector('[data-srv-date-list]');
    if (!list) {
      return;
    }
    list.innerHTML = dateOptions.map(function (option) {
      return '<button class="pl-srv-date-card" type="button" data-srv-date="' +
        escapeHtml(option.key) + '" aria-label="' + escapeHtml(option.full + (option.ended ? ' · Ended' : '')) +
        '"><span>' + escapeHtml(option.weekday) +
        '</span><strong>' + escapeHtml(option.day) + '</strong><span>' + escapeHtml(option.month) +
        '</span>' + (option.label ? '<small>' + escapeHtml(option.label) + '</small>' : '') +
        '<small data-srv-date-ended hidden>Ended</small></button>';
    }).join('');
    updateDateButtons();
  }

  function updateDateButtons() {
    document.querySelectorAll('[data-srv-date]').forEach(function (button) {
      var key = button.getAttribute('data-srv-date');
      var ended = availableTimes(key).length === 0;
      button.disabled = ended;
      button.setAttribute('aria-pressed', String(key === selectedDate));
      button.querySelector('[data-srv-date-ended]').hidden = !ended;
    });
  }

  function revealFocusedDate(event) {
    var button = event.target.closest('[data-srv-date]');
    if (!button) return;
    var rail = button.parentElement;
    var padding = parseFloat(getComputedStyle(rail).paddingInlineStart);
    var day = button.getBoundingClientRect();
    var frame = rail.getBoundingClientRect();
    if (day.left < frame.left + padding) {
      rail.scrollLeft += day.left - frame.left - padding;
    } else if (day.right > frame.right - padding) {
      rail.scrollLeft += day.right - frame.right + padding;
    }
  }

  function renderTimes() {
    var list = document.querySelector('[data-srv-time-list]');
    if (!list) {
      return;
    }
    if (!selectedDate) {
      list.innerHTML = '<p class="pl-srv-field-help">Choose a preferred date first.</p>';
      return;
    }
    var options = availableTimes(selectedDate);
    if (!options.some(function (item) { return item.id === selectedTime; })) {
      selectedTime = '';
    }
    list.innerHTML = options.map(function (item, index) {
      var selected = selectedTime === item.id;
      return '<button class="pl-srv-time-card" type="button" role="radio" data-srv-time="' +
        escapeHtml(item.id) + '" aria-checked="' + String(selected) + '" tabindex="' +
        (selected || (!selectedTime && index === 0) ? '0' : '-1') + '">' +
        '<strong>' + escapeHtml(item.label) + '</strong><span>' + escapeHtml(item.hours) +
        '</span></button>';
    }).join('');
    if (!options.length) {
      list.innerHTML = '<p class="pl-srv-field-help">No visit windows remain today. Choose another date.</p>';
    }
  }

  function selectTime(slot) {
    selectedTime = slot.getAttribute('data-srv-time');
    renderTimes();
    document.querySelector('[data-srv-time][aria-checked="true"]')?.focus();
    clearError('time');
  }

  function handleTimeKeydown(event) {
    var slot = event.target.closest('[data-srv-time]');
    var keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
    if (!slot || !keys.includes(event.key)) return;
    var slots = Array.from(slot.parentElement.querySelectorAll('[data-srv-time]'));
    var step = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
    var index = event.key === 'Home' ? 0 : event.key === 'End' ? slots.length - 1 :
      (slots.indexOf(slot) + step + slots.length) % slots.length;
    event.preventDefault();
    selectTime(slots[index]);
  }

  function initializeDates() {
    dateOptions = schedule.days();
    selectedDate = '';
    selectedTime = '';
    renderDates();
    renderTimes();
  }

  function showPincodeResult(result) {
    var node = document.querySelector('[data-srv-pin-result]');
    var field = document.getElementById('pl-srv-pincode');
    if (!node) {
      return;
    }
    if (!result || !result.valid) {
      node.textContent = result && result.error ? result.error : 'Enter a valid 6-digit Indian pincode.';
      node.classList.add('is-error');
      node.hidden = false;
      if (field && field.value.trim().length >= 6) {
        field.setAttribute('aria-invalid', 'true');
      }
      return;
    }
    node.classList.remove('is-error');
    node.textContent = result.region + '. ' + result.detail;
    node.hidden = false;
    if (field) {
      field.removeAttribute('aria-invalid');
    }
  }

  function checkPincode(value) {
    var result = ui.evaluatePincode(value);
    showPincodeResult(result);
    return result;
  }

  function errorNode(key) {
    return document.querySelector('[data-srv-error="' + key + '"]');
  }

  function clearError(key) {
    var node = errorNode(key);
    if (node) {
      node.textContent = '';
      node.hidden = true;
    }
    var field = document.querySelector('[data-srv-service]') && key === 'service'
      ? document.querySelector('[data-srv-service]')
      : key === 'brand'
        ? document.querySelector('[data-srv-brands]')
        : key === 'date'
          ? document.querySelector('[data-srv-date-list]')
          : key === 'time'
            ? document.querySelector('[data-srv-time-list]')
            : document.getElementById('pl-srv-' + key);
    if (field) {
      field.removeAttribute('aria-invalid');
    }
  }

  function setError(key, message, focusTarget, invalidField) {
    var node = errorNode(key);
    if (node) {
      node.textContent = message;
      node.hidden = !message;
    }
    if (invalidField) {
      invalidField.setAttribute('aria-invalid', String(Boolean(message)));
    }
    return message ? focusTarget : null;
  }

  function validateForm() {
    var firstInvalid = null;
    function check(key, message, focusTarget, invalidField) {
      var target = setError(key, message, focusTarget, invalidField);
      if (!firstInvalid && target) {
        firstInvalid = target;
      }
    }
    var service = document.querySelector('[data-srv-service]');
    var brandGroup = document.querySelector('[data-srv-brands]');
    var name = document.getElementById('pl-srv-name');
    var phone = document.getElementById('pl-srv-phone');
    var pin = document.getElementById('pl-srv-pincode');
    var address = document.getElementById('pl-srv-address');
    var serviceValue = service ? service.value : '';
    var phoneValue = phone ? phone.value.trim() : '';
    var pinValue = pin ? pin.value.trim() : '';
    checkSchedule();
    var pinResult = ui.evaluatePincode(pinValue);
    check('service', serviceTypes.indexOf(serviceValue) >= 0 ? '' : 'Choose a service type.',
      service, service);
    check('brand', selectedBrand ? '' : 'Choose the purifier brand or Other / Commercial.',
      brandGroup, brandGroup);
    check('name', name && name.value.trim() ? '' : 'Enter your name.',
      name, name);
    check('phone', /^[6-9][0-9]{9}$/.test(phoneValue) ? '' : 'Enter a valid 10-digit Indian mobile number.',
      phone, phone);
    if (pinResult.valid) showPincodeResult(pinResult);
    var required = serviceValue === 'Installation' ? 'installation' : 'service';
    check('pincode', ui.coverageError(pinResult, [required]), pin, pin);
    check('address', address && address.value.trim() ? '' : 'Enter your street address or area.',
      address, address);
    check('date', dateOptions.some(function (option) { return option.key === selectedDate && !option.ended; }) ? '' : 'Choose a visit date.',
      document.querySelector('[data-srv-date-list]'),
      document.querySelector('[data-srv-date-list]'));
    check('time', availableTimes(selectedDate).some(function (option) { return option.id === selectedTime; })
      ? ''
      : 'Choose a preferred time that has not ended in India.',
      document.querySelector('[data-srv-time-list]'),
      document.querySelector('[data-srv-time-list]'));
    if (firstInvalid && typeof firstInvalid.focus === 'function') {
      firstInvalid.focus({ preventScroll: true });
      firstInvalid.scrollIntoView({ block: 'center' });
    }
    return !firstInvalid;
  }

  function submitBooking() {
    if (!validateForm()) {
      notify('Check the highlighted details before continuing to WhatsApp.');
      return false;
    }

    var fields = new FormData(document.querySelector('[data-srv-form]'));
    var day = dateOptions.find(option => option.key === selectedDate);
    var time = timeWindows.find(option => option.id === selectedTime);
    var message = [
      'Hi PureLee, I would like to request a service visit.',
      'Service: ' + fields.get('service'),
      'Brand: ' + selectedBrand,
      selectedSymptoms.length ? 'Issues: ' + selectedSymptoms.join(', ') : '',
      'Name: ' + fields.get('name').trim(),
      'Phone: ' + fields.get('phone').trim(),
      'Address: ' + fields.get('address').trim() + ', ' + fields.get('pincode').trim(),
      'Preferred visit: ' + day.full + ', ' + time.label + ' (' + time.hours + ' IST)',
      'Please confirm availability and charges.'
    ].filter(Boolean).join('\n');

    window.PureLeeBusinessContact.openWhatsApp(message);
    return true;
  }

  function handleClick(event) {
    var target = event.target.closest('button, a');
    if (!target) {
      return;
    }
    var filter = target.closest('[data-srv-filter]');
    if (filter) {
      event.preventDefault();
      setFilter(filter.getAttribute('data-srv-filter'));
      return;
    }
    var serviceButton = target.closest('[data-srv-select-service]');
    if (serviceButton) {
      event.preventDefault();
      selectService(serviceButton.getAttribute('data-srv-select-service'));
      return;
    }
    var commercial = target.closest('[data-srv-commercial-prefill]');
    if (commercial) {
      event.preventDefault();
      if (!selectService('Commercial RO Maintenance')) return;
      selectedBrand = 'Other / Commercial';
      document.querySelectorAll('[data-srv-brand]').forEach(function (button) {
        button.setAttribute('aria-pressed', String(button.getAttribute('data-srv-brand') === selectedBrand));
      });
      clearError('brand');
      return;
    }
    var brand = target.closest('[data-srv-brand]');
    if (brand) {
      selectedBrand = brand.getAttribute('data-srv-brand');
      document.querySelectorAll('[data-srv-brand]').forEach(function (button) {
        button.setAttribute('aria-pressed', String(button === brand));
      });
      clearError('brand');
      return;
    }
    var symptom = target.closest('[data-srv-symptom]');
    if (symptom) {
      var symptomValue = symptom.getAttribute('data-srv-symptom');
      var symptomIndex = selectedSymptoms.indexOf(symptomValue);
      if (symptomIndex >= 0) {
        selectedSymptoms.splice(symptomIndex, 1);
      } else {
        selectedSymptoms.push(symptomValue);
      }
      symptom.setAttribute('aria-pressed', String(symptomIndex < 0));
      return;
    }
    var dateButton = target.closest('[data-srv-date]');
    if (dateButton && !dateButton.disabled) {
      if (selectedDate !== dateButton.getAttribute('data-srv-date')) selectedTime = '';
      selectedDate = dateButton.getAttribute('data-srv-date');
      updateDateButtons();
      renderTimes();
      clearError('date');
      clearError('time');
      return;
    }
    var timeButton = target.closest('[data-srv-time]');
    if (timeButton && !timeButton.disabled) {
      selectTime(timeButton);
      return;
    }
    var addCart = target.closest('[data-srv-cart]');
    if (addCart) {
      event.preventDefault();
      var productId = addCart.getAttribute('data-srv-cart');
      var product = catalog && typeof catalog.getById === 'function' ? catalog.getById(productId) : null;
      var cart = window.PureLeeCart;
      if (!cart || typeof cart.addItem !== 'function') {
        notify('Cart service is unavailable. Please refresh the page and try again.');
        return;
      }
      if (cart.addItem(productId, 1)) {
        if (window.PureLeeNav && typeof window.PureLeeNav.syncBadges === 'function') {
          window.PureLeeNav.syncBadges();
        }
        notify(textOr(product && product.shortName, 'Spare part') + ' added to cart. Open the cart to review your items.');
      }
      return;
    }
    var quickViewButton = target.closest('[data-srv-quick-view]');
    if (quickViewButton) {
      event.preventDefault();
      var quickView = window.PureLeeQuickView;
      var quickViewId = quickViewButton.getAttribute('data-srv-quick-view');
      if (quickView && typeof quickView.open === 'function') {
        quickView.open(quickViewId, quickViewButton);
      } else {
        notify('Quick View is unavailable right now. Open the product page for details.');
      }
      return;
    }
  }

  function handleInput(event) {
    var target = event.target;
    if (!target || !target.id) {
      return;
    }
    if (target.id === 'pl-srv-pincode') {
      clearError('pincode');
      if (target.value.trim().length >= 6) {
        checkPincode(target.value);
      } else {
        target.removeAttribute('aria-invalid');
        var resultNode = document.querySelector('[data-srv-pin-result]');
        if (resultNode) {
          resultNode.textContent = '';
          resultNode.hidden = true;
          resultNode.classList.remove('is-error');
        }
      }
      return;
    }
    var keyById = {
      'pl-srv-name': 'name',
      'pl-srv-phone': 'phone',
      'pl-srv-address': 'address'
    };
    if (keyById[target.id]) {
      clearError(keyById[target.id]);
    }
  }

  function handleChange(event) {
    if (event.target && event.target.matches('[data-srv-service]')) {
      clearError('service');
      clearError('pincode');
    }
  }

  function handleSubmit(event) {
    if (!event.target.matches('[data-srv-form]')) {
      return;
    }
    event.preventDefault();
    submitBooking();
  }

  function initialize() {
    renderSpares();
    initializeDates();
    checkSchedule = schedule.watch(refreshDates);
    var pinField = document.getElementById('pl-srv-pincode');
    var saved = ui.savedCoverage();
    if (pinField && saved) {
      pinField.value = saved.pincode;
      showPincodeResult(saved);
    }
    var queryService = new URLSearchParams(window.location.search).get('service');
    var resolvedService = resolveService(queryService);
    if (resolvedService) {
      selectService(resolvedService);
    }
    document.addEventListener('click', handleClick);
    document.addEventListener('input', handleInput);
    document.addEventListener('change', handleChange);
    document.addEventListener('submit', handleSubmit);
    document.querySelector('[data-srv-date-list]')?.addEventListener('focusin', revealFocusedDate);
    document.querySelector('[data-srv-time-list]')?.addEventListener('keydown', handleTimeKeydown);
  }

  window.PureLeeServices = {
    renderSpares: renderSpares,
    setFilter: setFilter,
    selectService: selectService,
    checkPincode: checkPincode,
    submitBooking: submitBooking
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
