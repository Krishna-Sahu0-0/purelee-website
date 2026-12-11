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
  var timeWindows = [
    { id: 'morning', label: 'Morning', hours: '9:00 AM – 12:00 PM', endHour: 12 },
    { id: 'afternoon', label: 'Afternoon', hours: '12:00 PM – 4:00 PM', endHour: 16 },
    { id: 'evening', label: 'Evening', hours: '4:00 PM – 8:00 PM', endHour: 20 }
  ];
  var serviceTypes = [
    'Installation',
    'Multi-Brand Repair',
    '6-Stage Filter Replacement',
    'Uninstallation / Relocation',
    'Free Home TDS Test',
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
        empty.textContent = 'Spare parts are temporarily unavailable. Please call +91 7008804323 for assistance.';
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
      return 'Free Home TDS Test';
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

  function dateKey(date) {
    return date.getFullYear() + '-' +
      String(date.getMonth() + 1).padStart(2, '0') + '-' +
      String(date.getDate()).padStart(2, '0');
  }

  function dateFromKey(key) {
    var parts = String(key).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function buildDateOptions() {
    var now = new Date();
    var options = [];
    for (var index = 0; index < 7; index += 1) {
      var date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + index);
      options.push({
        key: dateKey(date),
        weekday: new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(date),
        day: new Intl.DateTimeFormat('en-IN', { day: 'numeric' }).format(date),
        month: new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(date),
        label: index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : ''
      });
    }
    return options;
  }

  function dateLabel(key) {
    var date = dateFromKey(key);
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(date);
  }

  function availableTimes(key) {
    var now = new Date();
    var isToday = key === dateKey(now);
    return timeWindows.filter(function (windowOption) {
      return !isToday || now.getHours() < windowOption.endHour;
    });
  }

  function renderDates() {
    var list = document.querySelector('[data-srv-date-list]');
    if (!list) {
      return;
    }
    list.innerHTML = dateOptions.map(function (option) {
      return '<button class="pl-srv-date-card" type="button" data-srv-date="' +
        escapeHtml(option.key) + '" aria-label="' + escapeHtml(dateLabel(option.key)) +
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
    var options = availableTimes(selectedDate);
    if (!options.some(function (item) { return item.id === selectedTime; })) {
      selectedTime = options.length ? options[0].id : '';
    }
    list.innerHTML = options.map(function (item) {
      var selected = selectedTime === item.id;
      return '<button class="pl-srv-time-card" type="button" role="radio" data-srv-time="' +
        escapeHtml(item.id) + '" aria-checked="' + String(selected) + '" tabindex="' +
        (selected ? '0' : '-1') + '">' +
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
    dateOptions = buildDateOptions();
    selectedDate = dateOptions.filter(function (option) {
      return availableTimes(option.key).length > 0;
    })[0].key;
    selectedTime = availableTimes(selectedDate)[0].id;
    renderDates();
    renderTimes();
  }

  function getPincodeResult(pin) {
    var value = String(pin || '').trim();
    if (!/^[1-9][0-9]{5}$/.test(value)) {
      return { valid: false, pincode: value, error: 'Enter a valid 6-digit Indian pincode.' };
    }
    if (window.PureLeeQuickView && typeof window.PureLeeQuickView.checkPincode === 'function') {
      return window.PureLeeQuickView.checkPincode(value);
    }
    return {
      valid: true,
      pincode: value,
      region: 'India',
      delivery: '4–7 Business Days Courier Dispatch',
      installation: 'Guided Video & WhatsApp Setup'
    };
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
      if (field && field.value.trim().length === 6) {
        field.setAttribute('aria-invalid', 'true');
      }
      return;
    }
    node.classList.remove('is-error');
    node.textContent = textOr(result.region, 'India') + ' · ' +
      textOr(result.delivery, 'Delivery details confirmed') + ' · ' +
      textOr(result.installation, 'Service availability confirmed');
    node.hidden = false;
    if (field) {
      field.removeAttribute('aria-invalid');
    }
    if (ui && ui.storage && typeof ui.storage.set === 'function' && !ui.storage.set('pl_pincode', result.pincode)) {
      notify('Coverage is checked, but the pincode could not be saved in this browser.');
    }
  }

  function checkPincode(value) {
    var result = getPincodeResult(value);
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
    var pinResult = getPincodeResult(pinValue);
    check('service', serviceTypes.indexOf(serviceValue) >= 0 ? '' : 'Choose a service type.',
      service, service);
    check('brand', selectedBrand ? '' : 'Choose the purifier brand or Other / Commercial.',
      brandGroup, brandGroup);
    check('name', name && name.value.trim() ? '' : 'Enter your name.',
      name, name);
    check('phone', /^[6-9][0-9]{9}$/.test(phoneValue) ? '' : 'Enter a valid 10-digit Indian mobile number.',
      phone, phone);
    check('pincode', pinResult.valid ? '' : 'Enter a valid 6-digit Indian pincode and check coverage.',
      pin, pin);
    if (pinResult.valid) {
      showPincodeResult(pinResult);
    }
    check('address', address && address.value.trim() ? '' : 'Enter your street address or area.',
      address, address);
    check('date', dateOptions.some(function (option) { return option.key === selectedDate; }) ? '' : 'Choose a visit date.',
      document.querySelector('[data-srv-date-list]'),
      document.querySelector('[data-srv-date-list]'));
    check('time', availableTimes(selectedDate).some(function (option) { return option.id === selectedTime; })
      ? ''
      : 'Choose an available service time window.',
      document.querySelector('[data-srv-time-list]'),
      document.querySelector('[data-srv-time-list]'));
    if (firstInvalid && typeof firstInvalid.focus === 'function') {
      firstInvalid.focus({ preventScroll: true });
      firstInvalid.scrollIntoView({ block: 'center' });
    }
    return !firstInvalid;
  }

  function selectedSymptomsText() {
    return selectedSymptoms.length ? selectedSymptoms.join(', ') : 'Not specified';
  }

  function getTicketHistory() {
    var stored = ui && ui.storage ? ui.storage.get('pl_service_bookings', []) : [];
    return Array.isArray(stored) ? stored.filter(function (ticket) {
      return ticket && typeof ticket.ticketId === 'string';
    }) : [];
  }

  function serviceDateCode(date) {
    return date.getFullYear() + String(date.getMonth() + 1).padStart(2, '0') +
      String(date.getDate()).padStart(2, '0');
  }

  function generateTicketId(history) {
    var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var prefix = 'PL-SRV-' + serviceDateCode(new Date()) + '-';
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
        return alphabet[Math.floor(value) % alphabet.length];
      }).join('');
      attempts += 1;
    } while (attempts < 12 && history.some(function (ticket) {
      return ticket.ticketId === candidate;
    }));
    return candidate;
  }

  function bookingMessage(ticket) {
    return [
      'PURELEE SERVICE BOOKING REQUEST',
      'Ticket ID: ' + ticket.ticketId,
      'Service type: ' + ticket.serviceType,
      'Purifier brand: ' + ticket.brand,
      'Common issue: ' + ticket.symptoms,
      'Customer: ' + ticket.customer.name,
      'Mobile: +91 ' + ticket.customer.phone,
      'Pincode: ' + ticket.customer.pincode,
      'Address: ' + ticket.customer.address,
      'Preferred date: ' + ticket.slot.dateLabel,
      'Time window: ' + ticket.slot.timeLabel,
      '',
      'Please confirm visit availability and any applicable service charges.'
    ].join('\n');
  }

  function bookingWhatsAppUrl(ticket) {
    return 'https://wa.me/917008804323?text=' + encodeURIComponent(bookingMessage(ticket));
  }

  function safeWhatsAppUrl(value) {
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

  function currentBooking() {
    var option = timeWindows.filter(function (item) { return item.id === selectedTime; })[0];
    return {
      ticketId: generateTicketId(getTicketHistory()),
      createdAt: new Date().toISOString(),
      serviceType: document.querySelector('[data-srv-service]').value,
      brand: selectedBrand,
      symptoms: selectedSymptomsText(),
      customer: {
        name: document.getElementById('pl-srv-name').value.trim(),
        phone: document.getElementById('pl-srv-phone').value.trim(),
        pincode: document.getElementById('pl-srv-pincode').value.trim(),
        address: document.getElementById('pl-srv-address').value.trim()
      },
      slot: {
        date: selectedDate,
        dateLabel: dateLabel(selectedDate),
        time: selectedTime,
        timeLabel: option ? option.label + ' · ' + option.hours : ''
      },
      whatsappUrl: ''
    };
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
      notify('Service ticket ID copied.');
    } else {
      notify('Could not copy the ticket ID. Select and copy it manually.');
    }
  }

  function copyTicket(ticketId) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(ticketId).then(function () {
        notify('Service ticket ID copied.');
      }).catch(function () {
        copyFallback(ticketId);
      });
      return;
    }
    copyFallback(ticketId);
  }

  function renderTicket(ticket) {
    var form = document.querySelector('[data-srv-form]');
    var panel = document.querySelector('[data-srv-ticket]');
    if (!form || !panel) {
      return;
    }
    form.hidden = true;
    panel.hidden = false;
    panel.innerHTML =
      '<div class="pl-srv-ticket-head"><span class="pl-srv-ticket-check"><i data-lucide="check" aria-hidden="true"></i></span>' +
        '<div><p class="pl-srv-kicker">Request received</p><h3 id="pl-srv-ticket-title" tabindex="-1">Your service visit request is ready</h3>' +
        '<p>Keep this ticket ID. PureLee will confirm the visit window and any applicable charges.</p></div></div>' +
      '<div class="pl-srv-ticket-id"><span>Service Ticket ID</span><strong>' + escapeHtml(ticket.ticketId) +
        '</strong><button type="button" data-srv-copy="' + escapeHtml(ticket.ticketId) + '">Copy Ticket ID</button></div>' +
      '<div class="pl-srv-ticket-summary"><span><strong>Service:</strong> ' + escapeHtml(ticket.serviceType) +
        ' · ' + escapeHtml(ticket.brand) + '</span><span><strong>Symptoms:</strong> ' +
        escapeHtml(ticket.symptoms) + '</span><span><strong>Visit:</strong> ' +
        escapeHtml(ticket.slot.dateLabel) + ' · ' + escapeHtml(ticket.slot.timeLabel) +
        '</span><span><strong>Address:</strong> ' + escapeHtml(ticket.customer.address) +
        ', ' + escapeHtml(ticket.customer.pincode) + '</span></div>' +
      '<div class="pl-srv-ticket-actions"><a class="pl-btn pl-btn-whatsapp" href="' +
        escapeHtml(ticket.whatsappUrl) + '" target="_blank" rel="noopener noreferrer" data-srv-ticket-whatsapp>' +
        '<i data-lucide="message-circle" aria-hidden="true"></i>Send Booking on WhatsApp</a>' +
        '<button class="pl-btn pl-btn-outline" type="button" data-srv-another>Book Another Request</button></div>';
    createIcons();
    panel.querySelector('h3').focus({ preventScroll: true });
    panel.scrollIntoView({ block: 'start' });
  }

  function showRecentTicket() {
    var container = document.querySelector('[data-srv-recent]');
    if (!container) {
      return;
    }
    var ticket = getTicketHistory()[0];
    if (!ticket) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }
    var whatsappUrl = safeWhatsAppUrl(ticket.whatsappUrl);
    container.hidden = false;
    container.innerHTML =
      '<div class="pl-srv-recent"><span><strong>Your Recent Service Request</strong><br>' +
        escapeHtml(ticket.ticketId) + ' · ' + escapeHtml(textOr(ticket.serviceType, 'Service booking')) +
      '</span><span class="pl-srv-recent-actions"><button type="button" data-srv-copy="' +
        escapeHtml(ticket.ticketId) + '">Copy Ticket ID</button>' +
        (whatsappUrl
          ? '<a href="' + escapeHtml(whatsappUrl) + '" target="_blank" rel="noopener noreferrer">WhatsApp slip</a>'
          : '<span>WhatsApp slip unavailable</span>') +
      '</span></div>';
  }

  function submitBooking() {
    if (!validateForm()) {
      notify('Check the highlighted details before confirming your service request.');
      return false;
    }
    var ticket = currentBooking();
    ticket.whatsappUrl = bookingWhatsAppUrl(ticket);
    var history = getTicketHistory().filter(function (existing) {
      return existing.ticketId !== ticket.ticketId;
    });
    history.unshift(ticket);
    if (!ui || !ui.storage || !ui.storage.set('pl_service_bookings', history.slice(0, 5))) {
      notify('Your service request could not be saved in this browser. Please call +91 7008804323 to book.');
      return false;
    }
    showRecentTicket();
    renderTicket(ticket);
    return true;
  }

  function resetBooking() {
    var form = document.querySelector('[data-srv-form]');
    var ticket = document.querySelector('[data-srv-ticket]');
    if (!form || !ticket) {
      return false;
    }
    form.reset();
    form.hidden = false;
    ticket.hidden = true;
    ticket.innerHTML = '';
    selectedBrand = '';
    selectedSymptoms = [];
    initializeDates();
    document.querySelectorAll('[data-srv-brand], [data-srv-symptom]').forEach(function (button) {
      button.setAttribute('aria-pressed', 'false');
    });
    document.querySelectorAll('[data-srv-error]').forEach(function (node) {
      node.textContent = '';
      node.hidden = true;
    });
    document.querySelectorAll('[data-srv-form] [aria-invalid="true"]').forEach(function (node) {
      node.removeAttribute('aria-invalid');
    });
    var pinResult = document.querySelector('[data-srv-pin-result]');
    if (pinResult) {
      pinResult.textContent = '';
      pinResult.hidden = true;
      pinResult.classList.remove('is-error');
    }
    var booking = document.getElementById('book-service');
    if (booking) {
      booking.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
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
      selectedBrand = 'Other / Commercial';
      document.querySelectorAll('[data-srv-brand]').forEach(function (button) {
        button.setAttribute('aria-pressed', String(button.getAttribute('data-srv-brand') === selectedBrand));
      });
      clearError('brand');
      selectService('Commercial RO Maintenance');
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
    if (target.closest('[data-srv-pin-chip]')) {
      var pinField = document.getElementById('pl-srv-pincode');
      if (pinField) {
        pinField.value = '760001';
        checkPincode(pinField.value);
        clearError('pincode');
      }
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
    var copyButton = target.closest('[data-srv-copy]');
    if (copyButton) {
      copyTicket(copyButton.getAttribute('data-srv-copy'));
      return;
    }
    if (target.closest('[data-srv-another]')) {
      resetBooking();
    }
  }

  function handleInput(event) {
    var target = event.target;
    if (!target || !target.id) {
      return;
    }
    if (target.id === 'pl-srv-pincode') {
      clearError('pincode');
      if (target.value.trim().length === 6) {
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
    var pinField = document.getElementById('pl-srv-pincode');
    var savedPin = ui && ui.storage ? ui.storage.get('pl_pincode', '') : '';
    if (pinField && typeof savedPin === 'string' && /^[1-9][0-9]{5}$/.test(savedPin)) {
      pinField.value = savedPin;
      checkPincode(savedPin);
    }
    var queryService = new URLSearchParams(window.location.search).get('service');
    var resolvedService = resolveService(queryService);
    if (resolvedService) {
      selectService(resolvedService);
    }
    showRecentTicket();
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
