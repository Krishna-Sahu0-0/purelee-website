(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var activeBilling = '1y';
  var selectedPlanId = '';
  var selectedBrand = '';
  var familyLitresPerDay = 20;
  var waterSource = 'municipal';
  var purifierType = 'standard';
  var modal = null;
  var dialog = null;
  var previousFocus = null;
  var previousBodyOverflow = '';
  var modalOpen = false;
  var savedEstimate = null;
  var idAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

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

  function validAmount(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0;
  }

  function formatINR(amount) {
    var value = Number(amount);
    if (!Number.isFinite(value) || value < 0) {
      return 'Price to confirm';
    }
    if (ui && typeof ui.formatINR === 'function') {
      return ui.formatINR(value);
    }
    return '₹' + Math.round(value).toLocaleString('en-IN');
  }

  function notify(message) {
    if (window.PureLeeNav && typeof window.PureLeeNav.showToast === 'function') {
      window.PureLeeNav.showToast(message);
      return;
    }
    var toast = document.querySelector('[data-pl-nav-toast]');
    if (toast) {
      toast.textContent = message;
      toast.classList.add('is-visible');
    }
  }

  function createIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function getPlans() {
    return catalog && Array.isArray(catalog.amcPlans) ? catalog.amcPlans.filter(function (plan) {
      return plan && typeof plan.id === 'string';
    }) : [];
  }

  function getPlan(planId) {
    return getPlans().filter(function (plan) {
      return plan.id === planId;
    })[0] || null;
  }

  function getTerm(plan, durationYears) {
    if (!plan || !Array.isArray(plan.terms)) {
      return null;
    }
    return plan.terms.filter(function (term) {
      return term && Number(term.durationYears) === durationYears;
    })[0] || null;
  }

  function getPrice(plan, billing) {
    if (!plan) {
      return null;
    }
    var explicitPrice = billing === '2y'
      ? plan.price2Yr
      : plan.price1Yr;
    if (!validAmount(explicitPrice)) {
      explicitPrice = billing === '2y'
        ? plan.twoYearPrice
        : plan.oneYearPrice;
    }
    if (validAmount(explicitPrice)) {
      return explicitPrice;
    }
    var duration = billing === '2y' ? 2 : 1;
    var term = getTerm(plan, duration);
    return term && validAmount(term.price) ? term.price : null;
  }

  function getMonthlyPrice(plan, billing) {
    var price = getPrice(plan, billing);
    if (price === null) {
      return null;
    }
    return Math.round(price / (billing === '2y' ? 24 : 12));
  }

  function whatsappUrl(plan, billing) {
    var price = getPrice(plan, billing);
    var durationLabel = billing === '2y' ? '2 Years' : '1 Year';
    var priceLabel = price === null ? 'pricing to be confirmed' : formatINR(price);
    var message = 'Hi PureLee, I would like to enroll in the ' +
      textOr(plan && plan.name, 'AMC') + ' AMC plan for ' + durationLabel +
      ' at ' + priceLabel + '. Please confirm eligibility and coverage for my purifier.';
    return 'https://wa.me/917008804323?text=' + encodeURIComponent(message);
  }

  function audienceLabel(plan) {
    if (plan && plan.isSmartIoT === true) {
      return 'For compatible Smart IoT purifiers';
    }
    if (plan && plan.id === 'gold') {
      return 'For more scheduled service visits';
    }
    return 'For essential scheduled maintenance';
  }

  function twoYearSavings(plan) {
    var oneYearPrice = getPrice(plan, '1y');
    var twoYearPrice = getPrice(plan, '2y');
    if (oneYearPrice === null || twoYearPrice === null) {
      return null;
    }
    return Math.max(0, oneYearPrice * 2 - twoYearPrice);
  }

  function planCard(plan) {
    var isRecommended = plan.isSmartIoT === true;
    var isQuerySelected = selectedPlanId === plan.id;
    var term = getTerm(plan, activeBilling === '2y' ? 2 : 1);
    var price = term && validAmount(term.price) ? formatINR(term.price) : 'Price to confirm';
    var monthly = getMonthlyPrice(plan, activeBilling);
    var features = Array.isArray(plan.features) ? plan.features.filter(function (feature) {
      return typeof feature === 'string' && feature.trim();
    }) : [];
    var savings = activeBilling === '2y' ? twoYearSavings(plan) : null;
    var savingMarkup = savings !== null && savings > 0
      ? '<span class="pl-amc-saving">Save ' + escapeHtml(formatINR(savings)) + ' vs. two 1-year plans</span>'
      : '';
    var featuresMarkup = features.length
      ? features.map(function (feature) {
        return '<li><i data-lucide="check" aria-hidden="true"></i><span>' +
          escapeHtml(feature) + '</span></li>';
      }).join('')
      : '<li><i data-lucide="info" aria-hidden="true"></i><span>Plan inclusions to be confirmed.</span></li>';
    var monthlyMarkup = monthly === null
      ? 'Monthly equivalent to be confirmed'
      : escapeHtml(formatINR(monthly)) + ' / month';
    return '<article class="pl-amc-card' + (isRecommended ? ' is-recommended' : '') +
      (isQuerySelected ? ' is-query-selected' : '') + '">' +
      (isRecommended ? '<span class="pl-amc-card-badge">Recommended · Smart IoT</span>' : '') +
      '<span class="pl-amc-card-eyebrow">' + escapeHtml(plan.name) + ' AMC</span>' +
      '<h3>' + escapeHtml(textOr(plan.name, 'Maintenance Plan')) + '</h3>' +
      '<p class="pl-amc-card-description">' + escapeHtml(textOr(plan.description, 'Contact PureLee for plan details.')) + '</p>' +
      '<span class="pl-amc-audience">' + escapeHtml(audienceLabel(plan)) + '</span>' +
      '<div class="pl-amc-price-block" aria-live="polite">' +
        '<strong class="pl-amc-price">' + escapeHtml(price) + '</strong>' +
        '<span class="pl-amc-monthly">' + monthlyMarkup + ' · ' +
          (activeBilling === '2y' ? '24 months' : '12 months') + '</span>' + savingMarkup +
      '</div>' +
      '<ul class="pl-amc-feature-list">' + featuresMarkup + '</ul>' +
      '<div class="pl-amc-plan-actions">' +
        '<button class="pl-btn pl-btn-primary" type="button" data-amc-add="' + escapeHtml(plan.id) +
          '" aria-label="Add Plan to Cart: ' + escapeHtml(plan.name) + '">Add Plan to Cart</button>' +
        '<button class="pl-btn pl-btn-outline" type="button" data-amc-enroll="' + escapeHtml(plan.id) +
          '">Instant Enroll</button>' +
        '<a class="pl-amc-whatsapp-link" href="' + escapeHtml(whatsappUrl(plan, activeBilling)) +
          '" target="_blank" rel="noopener noreferrer"><i data-lucide="message-circle" aria-hidden="true"></i>Ask on WhatsApp</a>' +
      '</div></article>';
  }

  function renderPlans() {
    var root = document.querySelector('[data-amc-plans]');
    if (!root) {
      return;
    }
    var plans = getPlans();
    if (!plans.length) {
      root.innerHTML = '<p class="pl-amc-empty">AMC details are temporarily unavailable. Please call +91 7008804323.</p>';
      console.error('PureLee AMC plan data is unavailable; the plan cards could not be populated.');
      return;
    }
    root.innerHTML = plans.map(planCard).join('');
    root.setAttribute('aria-labelledby', 'pl-amc-billing-' + activeBilling);
    renderMatrix(plans);
    renderEstimator();
    updateModalPrice();
    createIcons();
  }

  function setBilling(billing) {
    if (billing !== '1y' && billing !== '2y') {
      return false;
    }
    activeBilling = billing;
    document.querySelectorAll('[data-amc-billing-choice]').forEach(function (button) {
      var selected = button.getAttribute('data-amc-billing-choice') === activeBilling;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    document.querySelectorAll('[data-amc-billing-select]').forEach(function (select) {
      select.value = activeBilling;
    });
    renderPlans();
    return true;
  }

  function matrixValue(plan, rowId) {
    var features = Array.isArray(plan.features) ? plan.features : [];
    var featureText = features.join(' ').toLowerCase();
    if (rowId === 'visits') {
      var scheduled = features.filter(function (feature) {
        return /scheduled service visits per year/i.test(feature);
      })[0];
      if (scheduled) {
        return scheduled;
      }
      var preventive = features.filter(function (feature) {
        return /preventive service/i.test(feature);
      })[0];
      return preventive
        ? preventive + ' (frequency not specified)'
        : 'Visit frequency not specified';
    }
    if (rowId === 'iot') {
      return plan.isSmartIoT === true && /filter.*tds|tds.*filter/i.test(featureText)
        ? 'Smart IoT filter and TDS monitoring listed; counter reset and calibration terms not specified'
        : 'Not specified in catalog';
    }
    if (rowId === 'brands') {
      if (/compatible purelee purifiers/i.test(plan.description || '')) {
        return 'Compatible PureLee models; confirm model eligibility';
      }
      if (/compatible smart iot purifiers/i.test(plan.description || '')) {
        return 'Compatible Smart IoT models; confirm model eligibility';
      }
      return 'Brand eligibility not specified';
    }
    if (rowId === 'breakdowns') {
      return 'Unlimited free visits not specified';
    }
    return 'Not specified in catalog';
  }

  var matrixRows = [
    { id: 'visits', label: 'Scheduled preventive visits per year' },
    { id: 'breakdowns', label: 'Unlimited free breakdown visits' },
    { id: 'prefilter', label: 'Pre-Filter (3,500 L) replacement included' },
    { id: 'carbon', label: 'Sediment (6,000 L) & Pre/Post Carbon (6,000–6,500 L) included' },
    { id: 'membrane', label: 'UF Membrane (6,500 L) & RO Membrane coverage' },
    { id: 'uv', label: 'UV Filter / Lamp (7,000 L) coverage' },
    { id: 'iot', label: 'Smart IoT cloud-counter reset & TDS sensor calibration' },
    { id: 'electrical', label: 'SMPS, pump & solenoid-valve discount / coverage' },
    { id: 'brands', label: 'Supported purifier brands' }
  ];

  function renderMatrix(plans) {
    var body = document.querySelector('[data-amc-matrix-body]');
    if (!body) {
      return;
    }
    document.querySelectorAll('[data-amc-plan-heading]').forEach(function (heading) {
      var plan = plans.filter(function (item) {
        return item.id === heading.getAttribute('data-amc-plan-heading');
      })[0];
      if (plan) {
        heading.textContent = textOr(plan.name, 'AMC Plan');
      }
    });
    body.innerHTML = matrixRows.map(function (row) {
      var cells = plans.map(function (plan) {
        return '<td data-plan="' + escapeHtml(plan.name) + '">' +
          escapeHtml(matrixValue(plan, row.id)) + '</td>';
      }).join('');
      return '<tr><th scope="row">' + escapeHtml(row.label) + '</th>' + cells + '</tr>';
    }).join('');
  }

  function getSpareProducts() {
    if (!catalog || typeof catalog.getByCategory !== 'function') {
      return [];
    }
    return catalog.getByCategory('spares').filter(function (product) {
      return product && product.category === 'spares';
    });
  }

  function getStageDefinition(product) {
    var stageNumber = Number(product && product.specs && product.specs.filterStage);
    var stages = catalog && Array.isArray(catalog.sixStageFilters) ? catalog.sixStageFilters : [];
    return stages.filter(function (stage) {
      return Number(stage.stage) === stageNumber;
    })[0] || null;
  }

  function getAnnualEstimate() {
    var annualLitres = familyLitresPerDay * 365;
    var filters = catalog && Array.isArray(catalog.sixStageFilters) ? catalog.sixStageFilters : [];
    var spares = getSpareProducts().filter(function (product) {
      return !(product.specs && Array.isArray(product.specs.includedFilters));
    });
    var due = [];
    var partsCost = 0;
    filters.forEach(function (filter) {
      var life = Number(filter.ratedLifeLitres);
      if (!Number.isFinite(life) || life <= 0) {
        return;
      }
      var count = Math.floor(annualLitres / life);
      var product = spares.filter(function (item) {
        return Number(item.specs && item.specs.filterStage) === Number(filter.stage);
      })[0];
      var price = product && Number(product.price);
      if (count > 0 && product && Number.isFinite(price) && price >= 0) {
        partsCost += count * price;
      }
      due.push({
        name: textOr(filter.name, 'Filter stage'),
        ratedLife: life,
        count: count,
        price: product && Number.isFinite(price) ? price : null
      });
    });
    return {
      annualLitres: annualLitres,
      due: due,
      totalDue: due.reduce(function (total, stage) { return total + stage.count; }, 0),
      partsCost: partsCost
    };
  }

  function recommendedPlan() {
    var preferredId = purifierType === 'smart' ? 'smart-iot-platinum' : 'silver';
    return getPlan(preferredId) || getPlans()[0] || null;
  }

  function sourceLabel() {
    var labels = {
      municipal: 'Municipal / Low TDS',
      borewell: 'Borewell / High TDS',
      tanker: 'Tanker / Mixed'
    };
    return labels[waterSource] || labels.municipal;
  }

  function renderEstimator() {
    var root = document.querySelector('[data-amc-estimate]');
    if (!root) {
      return;
    }
    var estimate = getAnnualEstimate();
    var plan = recommendedPlan();
    var annualizedPrice = plan ? getPrice(plan, activeBilling) : null;
    if (annualizedPrice !== null && activeBilling === '2y') {
      annualizedPrice = annualizedPrice / 2;
    }
    var priceGap = annualizedPrice === null ? null : estimate.partsCost - annualizedPrice;
    var gapText = priceGap === null
      ? 'AMC annualized price is unavailable from the current catalog terms.'
      : priceGap >= 0
        ? 'Listed filter-part estimate is ' + formatINR(priceGap) + ' above this plan’s annualized price.'
        : 'Listed filter-part estimate is ' + formatINR(Math.abs(priceGap)) + ' below this plan’s annualized price.';
    var dueMarkup = estimate.due.map(function (stage) {
      return '<li>' + escapeHtml(stage.name) + ' · ' +
        escapeHtml(String(stage.count)) + ' due at ' +
        escapeHtml(stage.ratedLife.toLocaleString('en-IN')) + ' L rated life</li>';
    }).join('');
    root.innerHTML =
      '<h3>Estimated annual filter schedule</h3>' +
      '<p class="pl-amc-estimate-summary">' + escapeHtml(String(familyLitresPerDay)) +
        ' L/day · ' + escapeHtml(sourceLabel()) + ' · ' +
        escapeHtml(purifierType === 'smart' ? 'PureLee Smart IoT RO' : 'Standard / Other Brand RO') + '</p>' +
      '<div class="pl-amc-estimate-stats">' +
        '<div class="pl-amc-estimate-stat"><span>Estimated purified water / year</span><strong>' +
          escapeHtml(estimate.annualLitres.toLocaleString('en-IN')) + ' L</strong></div>' +
        '<div class="pl-amc-estimate-stat"><span>Filter replacements due (rated cycles)</span><strong>' +
          escapeHtml(String(estimate.totalDue)) + '</strong></div>' +
        '<div class="pl-amc-estimate-stat"><span>Listed parts-only estimate</span><strong>' +
          escapeHtml(formatINR(estimate.partsCost)) + '</strong></div>' +
        '<div class="pl-amc-estimate-stat"><span>' + escapeHtml(textOr(plan && plan.name, 'AMC')) +
          ' AMC · annualized plan price</span><strong>' +
          escapeHtml(annualizedPrice === null ? 'Price to confirm' : formatINR(annualizedPrice)) + '</strong></div>' +
      '</div><ul class="pl-amc-stage-list">' + dueMarkup + '</ul>' +
      '<p class="pl-amc-estimate-gap">' + escapeHtml(gapText) + '</p>' +
      '<p class="pl-amc-estimate-limit">This is a parts-only price comparison, not a savings claim: the published AMC terms do not state which cartridges or visits are covered. It assumes a fresh set of filters, constant daily usage and replacements only at catalog-rated lifecycles. Costs use PureLee-listed parts and may not apply to other brands. No raw-water multiplier or service/labor fee is available.</p>' +
      '<p class="pl-amc-estimate-limit">Estimated annual savings cannot be calculated from the published coverage data.</p>' +
      '<div class="pl-amc-estimate-actions">' +
        (plan
          ? '<button class="pl-btn pl-btn-primary" type="button" data-amc-estimate-add="' +
            escapeHtml(plan.id) + '">Add Recommended Plan to Cart</button>' +
            '<button class="pl-btn pl-btn-outline" type="button" data-amc-enroll="' +
            escapeHtml(plan.id) + '">Enroll in Recommended Plan</button>'
          : '<a class="pl-btn pl-btn-outline" href="tel:+917008804323">Call to check current plan availability</a>') +
      '</div>';
    savedEstimate = {
      annualLitres: estimate.annualLitres,
      totalDue: estimate.totalDue,
      partsOnlyPrice: estimate.partsCost,
      annualizedPlanPrice: annualizedPrice,
      source: waterSource,
      purifierType: purifierType,
      recommendedPlanId: plan ? plan.id : ''
    };
  }

  function setChoice(attribute, value, callback) {
    document.querySelectorAll('[' + attribute + ']').forEach(function (button) {
      var selected = button.getAttribute(attribute) === value;
      button.setAttribute('aria-pressed', String(selected));
    });
    callback(value);
    renderEstimator();
  }

  function readEnrollments() {
    var saved = ui && ui.storage ? ui.storage.get('pl_amc_enrollments', []) : [];
    return Array.isArray(saved) ? saved.filter(function (item) {
      return item && typeof item.enrollmentId === 'string';
    }) : [];
  }

  function safeWhatsAppUrl(value) {
    if (typeof value !== 'string') {
      return '';
    }
    try {
      var url = new URL(value);
      return url.protocol === 'https:' && url.hostname === 'wa.me' &&
        url.pathname === '/917008804323' && url.searchParams.has('text') ? url.href : '';
    } catch (error) {
      return '';
    }
  }

  function enrollmentMessage(item) {
    return [
      'PURELEE AMC ENROLLMENT REQUEST',
      'AMC ID: ' + item.enrollmentId,
      'Plan: ' + item.planName,
      'Billing: ' + (item.billing === '2y' ? '2 Years' : '1 Year'),
      'Price: ' + item.priceLabel,
      'Customer: ' + item.customer.name,
      'Mobile: +91 ' + item.customer.phone,
      'Pincode: ' + item.customer.pincode,
      'Purifier: ' + item.customer.brand,
      'Smart Device ID: ' + (item.customer.deviceId || 'Not provided'),
      'Preferred start / inspection date: ' + item.customer.startDate,
      '',
      'Please confirm eligibility, written coverage, start date and any visit charges.'
    ].join('\n');
  }

  function createWhatsAppUrl(item) {
    return 'https://wa.me/917008804323?text=' + encodeURIComponent(enrollmentMessage(item));
  }

  function localDateCode(date) {
    return String(date.getFullYear()) +
      String(date.getMonth() + 1).padStart(2, '0') +
      String(date.getDate()).padStart(2, '0');
  }

  function createEnrollmentId(history) {
    var bytes = new Uint8Array(4);
    var candidate = '';
    var tries = 0;
    var dateCode = localDateCode(new Date());
    do {
      if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        window.crypto.getRandomValues(bytes);
      } else {
        bytes = [Math.random() * 256, Math.random() * 256, Math.random() * 256, Math.random() * 256];
      }
      candidate = 'PL-AMC-' + dateCode + '-' +
        Array.prototype.map.call(bytes, function (value) {
          return idAlphabet[Math.floor(value) % idAlphabet.length];
        }).join('');
      tries += 1;
    } while (tries < 12 && history.some(function (item) {
      return item.enrollmentId === candidate;
    }));
    if (history.some(function (item) {
      return item.enrollmentId === candidate;
    })) {
      for (var fallbackCode = 0; fallbackCode < Math.pow(idAlphabet.length, 4); fallbackCode += 1) {
        var fallbackId = 'PL-AMC-' + dateCode + '-' + Array(4).fill('').map(function (_, index) {
          var divisor = Math.pow(idAlphabet.length, 3 - index);
          return idAlphabet[Math.floor(fallbackCode / divisor) % idAlphabet.length];
        }).join('');
        if (!history.some(function (item) {
          return item.enrollmentId === fallbackId;
        })) {
          return fallbackId;
        }
      }
    }
    return candidate;
  }

  function renderRecent() {
    var root = document.querySelector('[data-amc-recent]');
    if (!root) {
      return;
    }
    var latest = readEnrollments()[0];
    if (!latest) {
      root.hidden = true;
      root.innerHTML = '';
      return;
    }
    root.hidden = false;
    root.innerHTML =
      '<div class="pl-amc-recent-card"><span><strong>Your Recent AMC Request</strong><br>' +
        escapeHtml(latest.enrollmentId) + ' · ' + escapeHtml(textOr(latest.planName, 'AMC Plan')) +
        ' · ' + escapeHtml(latest.billing === '2y' ? '2 Years' : '1 Year') + '</span>' +
        '<span class="pl-amc-recent-actions"><button type="button" data-amc-copy="' +
          escapeHtml(latest.enrollmentId) + '">Copy AMC ID</button>' +
          (safeWhatsAppUrl(latest.whatsappUrl)
            ? '<a href="' + escapeHtml(safeWhatsAppUrl(latest.whatsappUrl)) +
              '" target="_blank" rel="noopener noreferrer">WhatsApp request</a>'
            : '') +
        '</span></div>';
  }

  function updateModalPrice() {
    var node = document.querySelector('[data-amc-modal-price]');
    var planSelect = document.querySelector('[data-amc-plan-select]');
    var billingSelect = document.querySelector('[data-amc-billing-select]');
    if (!node || !planSelect || !billingSelect) {
      return;
    }
    var plan = getPlan(planSelect.value);
    var billing = billingSelect.value === '2y' ? '2y' : '1y';
    var price = getPrice(plan, billing);
    node.textContent = textOr(plan && plan.name, 'AMC Plan') + ' · ' +
      (billing === '2y' ? '2-Year' : '1-Year') + ' price: ' +
      (price === null ? 'to be confirmed' : formatINR(price));
  }

  function populatePlanSelect(planId) {
    var select = document.querySelector('[data-amc-plan-select]');
    if (!select) {
      return;
    }
    var plans = getPlans();
    select.innerHTML = plans.map(function (plan) {
      return '<option value="' + escapeHtml(plan.id) + '">' +
        escapeHtml(textOr(plan.name, 'AMC Plan')) + '</option>';
    }).join('');
    if (plans.some(function (plan) { return plan.id === planId; })) {
      select.value = planId;
    } else if (plans.length) {
      select.value = plans[0].id;
    }
  }

  function openEnrollment(planId, billing, trigger) {
    if (!modal || !dialog) {
      console.error('The AMC enrollment dialog is missing from the page.');
      return false;
    }
    var form = document.querySelector('[data-amc-form]');
    if (form) {
      form.reset();
    }
    var plan = getPlan(planId);
    var initialPlanId = plan ? plan.id : selectedPlanId;
    if (!initialPlanId && getPlans().length) {
      initialPlanId = getPlans()[0].id;
    }
    populatePlanSelect(initialPlanId);
    var durationSelect = document.querySelector('[data-amc-billing-select]');
    if (durationSelect) {
      durationSelect.value = billing === '2y' || billing === '1y' ? billing : activeBilling;
    }
    selectedBrand = '';
    document.querySelectorAll('[data-amc-brand]').forEach(function (button) {
      button.setAttribute('aria-pressed', 'false');
    });
    resetFormErrors();
    var receipt = document.querySelector('[data-amc-receipt]');
    if (form) {
      form.hidden = false;
    }
    if (receipt) {
      receipt.hidden = true;
      receipt.innerHTML = '';
    }
    updateModalPrice();
    previousFocus = trigger && trigger.isConnected ? trigger : document.activeElement;
    previousBodyOverflow = document.body.style.overflow;
    modal.hidden = false;
    modalOpen = true;
    document.body.style.overflow = 'hidden';
    var firstField = document.querySelector('[data-amc-plan-select]');
    if (firstField) {
      firstField.focus();
    } else {
      dialog.focus();
    }
    createIcons();
    return true;
  }

  function closeEnrollment(restoreFocus) {
    if (!modal || !modalOpen) {
      return false;
    }
    modal.hidden = true;
    modalOpen = false;
    document.body.style.overflow = previousBodyOverflow;
    if (restoreFocus !== false && previousFocus && previousFocus.isConnected &&
      typeof previousFocus.focus === 'function') {
      previousFocus.focus();
    }
    previousFocus = null;
    return true;
  }

  function errorNode(key) {
    return document.querySelector('[data-amc-error="' + key + '"]');
  }

  function fieldForError(key) {
    if (key === 'brand') {
      return document.querySelector('[data-amc-brands]');
    }
    var ids = {
      name: 'pl-amc-name',
      phone: 'pl-amc-phone',
      pincode: 'pl-amc-pincode',
      device: 'pl-amc-device',
      date: 'pl-amc-date'
    };
    return ids[key] ? document.getElementById(ids[key]) : null;
  }

  function setError(key, message, focusTarget) {
    var node = errorNode(key);
    if (node) {
      node.textContent = message;
      node.hidden = !message;
    }
    var field = fieldForError(key);
    if (field) {
      field.setAttribute('aria-invalid', String(Boolean(message)));
    }
    return message ? focusTarget || field : null;
  }

  function clearError(key) {
    var node = errorNode(key);
    if (node) {
      node.textContent = '';
      node.hidden = true;
    }
    var field = fieldForError(key);
    if (field) {
      field.removeAttribute('aria-invalid');
    }
  }

  function resetFormErrors() {
    document.querySelectorAll('[data-amc-error]').forEach(function (node) {
      node.textContent = '';
      node.hidden = true;
    });
    document.querySelectorAll('[data-amc-form] [aria-invalid="true"]').forEach(function (field) {
      field.removeAttribute('aria-invalid');
    });
    var result = document.querySelector('[data-amc-pin-result]');
    if (result) {
      result.textContent = '';
      result.hidden = true;
      result.classList.remove('is-error');
    }
  }

  function pincodeResult(value) {
    var pin = String(value || '').trim();
    if (!/^[1-9][0-9]{5}$/.test(pin)) {
      return { valid: false, pincode: pin, error: 'Enter a valid 6-digit Indian pincode.' };
    }
    if (window.PureLeeQuickView && typeof window.PureLeeQuickView.checkPincode === 'function') {
      return window.PureLeeQuickView.checkPincode(pin);
    }
    var persisted = Boolean(ui && ui.storage && ui.storage.set('pl_pincode', pin));
    return {
      valid: true,
      pincode: pin,
      region: 'India',
      delivery: 'Coverage confirmation available by phone',
      installation: 'Ask the team to confirm service availability',
      persisted: persisted
    };
  }

  function showPincodeResult(result) {
    var node = document.querySelector('[data-amc-pin-result]');
    var field = document.getElementById('pl-amc-pincode');
    if (!node) {
      return;
    }
    if (!result || !result.valid) {
      node.textContent = result && result.error ? result.error : 'Enter a valid 6-digit Indian pincode.';
      node.hidden = false;
      node.classList.add('is-error');
      if (field && field.value.trim().length === 6) {
        field.setAttribute('aria-invalid', 'true');
      }
      return;
    }
    node.classList.remove('is-error');
    node.textContent = textOr(result.region, 'India') + ' · ' +
      textOr(result.delivery, 'Coverage details to confirm') + ' · ' +
      textOr(result.installation, 'Service availability to confirm');
    node.hidden = false;
    if (field) {
      field.removeAttribute('aria-invalid');
    }
    if ((!window.PureLeeQuickView || typeof window.PureLeeQuickView.checkPincode !== 'function') &&
      ui && ui.storage && !result.persisted) {
      notify('Coverage is checked, but the pincode could not be saved in this browser.');
    }
  }

  function checkPincode(value) {
    var result = pincodeResult(value);
    showPincodeResult(result);
    if (result && result.valid) {
      clearError('pincode');
    }
    return result;
  }

  function validateEnrollment() {
    var firstInvalid = null;
    function check(key, message, target) {
      var invalid = setError(key, message, target);
      if (!firstInvalid && invalid) {
        firstInvalid = invalid;
      }
    }
    var name = document.getElementById('pl-amc-name');
    var phone = document.getElementById('pl-amc-phone');
    var pin = document.getElementById('pl-amc-pincode');
    var device = document.getElementById('pl-amc-device');
    var date = document.getElementById('pl-amc-date');
    var planSelect = document.querySelector('[data-amc-plan-select]');
    var billingSelect = document.querySelector('[data-amc-billing-select]');
    var pinCheck = pincodeResult(pin ? pin.value : '');
    check('name', name && name.value.trim() ? '' : 'Enter your full name.', name);
    check('phone', phone && /^[6-9][0-9]{9}$/.test(phone.value.trim())
      ? '' : 'Enter a valid 10-digit Indian mobile number.', phone);
    check('pincode', pinCheck.valid ? '' : 'Enter a valid 6-digit Indian pincode.',
      pin);
    if (pinCheck.valid) {
      showPincodeResult(pinCheck);
    } else {
      showPincodeResult(pinCheck);
    }
    check('brand', selectedBrand ? '' : 'Choose the purifier brand and model.',
      document.querySelector('[data-amc-brands]'));
    var deviceValue = device ? device.value.trim() : '';
    check('device', !deviceValue || /^PL-RO-[A-Z0-9-]+$/i.test(deviceValue)
      ? '' : 'Use a device ID beginning with PL-RO- or leave this optional field blank.', device);
    var dateValue = date ? date.value : '';
    check('date', dateValue && dateValue >= todayString() ? '' : 'Choose today or a future inspection date.', date);
    check('plan', planSelect && getPlan(planSelect.value) ? '' : 'Choose an available AMC plan.', planSelect);
    check('billing', billingSelect && (billingSelect.value === '1y' || billingSelect.value === '2y')
      ? '' : 'Choose a billing duration.', billingSelect);
    if (firstInvalid) {
      if (typeof firstInvalid.focus === 'function') {
        firstInvalid.focus();
      }
      if (typeof firstInvalid.scrollIntoView === 'function') {
        firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return false;
    }
    return true;
  }

  function todayString() {
    return localDateCode(new Date()).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3');
  }

  function enrollmentRecord() {
    var planSelect = document.querySelector('[data-amc-plan-select]');
    var billingSelect = document.querySelector('[data-amc-billing-select]');
    var plan = getPlan(planSelect ? planSelect.value : '');
    var billing = billingSelect && billingSelect.value === '2y' ? '2y' : '1y';
    var price = getPrice(plan, billing);
    var history = readEnrollments();
    var entry = {
      enrollmentId: createEnrollmentId(history),
      createdAt: new Date().toISOString(),
      planId: plan ? plan.id : '',
      planName: textOr(plan && plan.name, 'AMC Plan'),
      billing: billing,
      price: price,
      priceLabel: price === null ? 'Price to be confirmed' : formatINR(price),
      customer: {
        name: document.getElementById('pl-amc-name').value.trim(),
        phone: document.getElementById('pl-amc-phone').value.trim(),
        pincode: document.getElementById('pl-amc-pincode').value.trim(),
        brand: selectedBrand,
        deviceId: document.getElementById('pl-amc-device').value.trim(),
        startDate: document.getElementById('pl-amc-date').value
      },
      whatsappUrl: ''
    };
    entry.whatsappUrl = createWhatsAppUrl(entry);
    return entry;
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
    notify(copied ? 'AMC ID copied.' : 'Could not copy the AMC ID. Select and copy it manually.');
  }

  function copyEnrollmentId(value) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(value).then(function () {
        notify('AMC ID copied.');
      }).catch(function () {
        copyFallback(value);
      });
      return;
    }
    copyFallback(value);
  }

  function renderReceipt(entry) {
    var form = document.querySelector('[data-amc-form]');
    var receipt = document.querySelector('[data-amc-receipt]');
    if (!receipt || !form) {
      return;
    }
    var whatsApp = safeWhatsAppUrl(entry.whatsappUrl);
    form.hidden = true;
    receipt.hidden = false;
    receipt.innerHTML =
      '<h3 id="pl-amc-receipt-title" tabindex="-1">Your AMC request is ready</h3>' +
      '<p>Keep this ID. PureLee will confirm the start date, eligible purifier and written coverage.</p>' +
      '<div class="pl-amc-receipt-id"><span>AMC Enrollment ID</span><strong>' +
        escapeHtml(entry.enrollmentId) + '</strong><button type="button" data-amc-copy="' +
        escapeHtml(entry.enrollmentId) + '">Copy AMC ID</button></div>' +
      '<p>' + escapeHtml(entry.planName) + ' · ' +
        escapeHtml(entry.billing === '2y' ? '2 Years' : '1 Year') + ' · ' +
        escapeHtml(entry.priceLabel) + '</p>' +
      '<div class="pl-amc-receipt-actions">' +
        (whatsApp
          ? '<a class="pl-btn pl-btn-aqua" href="' + escapeHtml(whatsApp) +
            '" target="_blank" rel="noopener noreferrer"><i data-lucide="message-circle" aria-hidden="true"></i>Confirm on WhatsApp</a>'
          : '') +
        '<button class="pl-btn pl-btn-primary" type="button" data-amc-checkout="' +
          escapeHtml(entry.planId) + '" data-amc-checkout-billing="' +
          escapeHtml(entry.billing) + '"><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart &amp; Checkout</button>' +
        '<button class="pl-btn pl-btn-outline" type="button" data-amc-close>Done</button>' +
      '</div>';
    receipt.querySelector('h3').focus();
    createIcons();
  }

  function submitEnrollment(event) {
    event.preventDefault();
    if (!validateEnrollment()) {
      notify('Check the highlighted enrollment details before continuing.');
      return false;
    }
    var record = enrollmentRecord();
    var history = readEnrollments().filter(function (item) {
      return item.enrollmentId !== record.enrollmentId;
    });
    if (!ui || !ui.storage || !ui.storage.set('pl_amc_enrollments', [record].concat(history).slice(0, 5))) {
      notify('This AMC request could not be saved in browser storage. Please call +91 7008804323 to continue.');
      return false;
    }
    renderRecent();
    renderReceipt(record);
    return true;
  }

  function addPlanToCart(planId, billing) {
    var cart = window.PureLeeCart;
    if (!cart || typeof cart.addAmc !== 'function') {
      notify('Cart service is unavailable. Please refresh the page or call +91 7008804323.');
      return false;
    }
    var selectedBilling = billing === '2y' ? '2y' : billing === '1y' ? '1y' : activeBilling;
    if (!cart.addAmc(planId, selectedBilling)) {
      return false;
    }
    if (window.PureLeeNav && typeof window.PureLeeNav.syncBadges === 'function') {
      window.PureLeeNav.syncBadges();
    }
    if (typeof cart.open === 'function') {
      cart.open();
    } else {
      notify('AMC plan added. Open the cart to review it.');
    }
    return true;
  }

  function checkoutWithPlan(planId, billing) {
    if (!addPlanToCart(planId, billing)) {
      return false;
    }
    window.location.href = 'checkout.html';
    return true;
  }

  function hydrateQuery() {
    var params = new URLSearchParams(window.location.search);
    var queryPlan = params.get('plan');
    var queryBilling = params.get('billing');
    if (queryPlan && getPlan(queryPlan)) {
      selectedPlanId = queryPlan;
    }
    if (queryBilling === '1y' || queryBilling === '2y') {
      activeBilling = queryBilling;
    }
  }

  function focusableElements() {
    if (!dialog) {
      return [];
    }
    return Array.prototype.filter.call(dialog.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ), function (element) {
      return element.getClientRects().length > 0;
    });
  }

  function handleKeydown(event) {
    if (!modalOpen) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      closeEnrollment();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    var focusable = focusableElements();
    if (!focusable.length) {
      event.preventDefault();
      dialog.focus();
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

  function handleClick(event) {
    var target = event.target.closest('button, a');
    if (!target) {
      return;
    }
    var billingButton = target.closest('[data-amc-billing-choice]');
    if (billingButton) {
      event.preventDefault();
      setBilling(billingButton.getAttribute('data-amc-billing-choice'));
      return;
    }
    var familyButton = target.closest('[data-amc-family]');
    if (familyButton) {
      setChoice('data-amc-family', familyButton.getAttribute('data-amc-family'), function (value) {
        familyLitresPerDay = Number(value);
      });
      return;
    }
    var sourceButton = target.closest('[data-amc-source]');
    if (sourceButton) {
      setChoice('data-amc-source', sourceButton.getAttribute('data-amc-source'), function (value) {
        waterSource = value;
      });
      return;
    }
    var purifierButton = target.closest('[data-amc-purifier]');
    if (purifierButton) {
      setChoice('data-amc-purifier', purifierButton.getAttribute('data-amc-purifier'), function (value) {
        purifierType = value;
      });
      return;
    }
    var addButton = target.closest('[data-amc-add], [data-amc-estimate-add]');
    if (addButton) {
      event.preventDefault();
      var planId = addButton.getAttribute('data-amc-add') ||
        addButton.getAttribute('data-amc-estimate-add');
      addPlanToCart(planId, activeBilling);
      return;
    }
    var enrollButton = target.closest('[data-amc-enroll]');
    if (enrollButton) {
      event.preventDefault();
      openEnrollment(enrollButton.getAttribute('data-amc-enroll'), activeBilling, enrollButton);
      return;
    }
    var brandButton = target.closest('[data-amc-brand]');
    if (brandButton) {
      selectedBrand = brandButton.getAttribute('data-amc-brand');
      document.querySelectorAll('[data-amc-brand]').forEach(function (button) {
        button.setAttribute('aria-pressed', String(button === brandButton));
      });
      clearError('brand');
      return;
    }
    if (target.closest('[data-amc-pin-chip]')) {
      var pinField = document.getElementById('pl-amc-pincode');
      if (pinField) {
        pinField.value = '760001';
        checkPincode(pinField.value);
      }
      return;
    }
    if (target.closest('[data-amc-close]')) {
      closeEnrollment();
      return;
    }
    var copyButton = target.closest('[data-amc-copy]');
    if (copyButton) {
      copyEnrollmentId(copyButton.getAttribute('data-amc-copy'));
      return;
    }
    var checkoutButton = target.closest('[data-amc-checkout]');
    if (checkoutButton) {
      event.preventDefault();
      checkoutWithPlan(
        checkoutButton.getAttribute('data-amc-checkout'),
        checkoutButton.getAttribute('data-amc-checkout-billing')
      );
    }
  }

  function handleInput(event) {
    var target = event.target;
    if (target.id === 'pl-amc-pincode') {
      clearError('pincode');
      if (target.value.trim().length === 6) {
        checkPincode(target.value);
      } else {
        target.removeAttribute('aria-invalid');
        var resultNode = document.querySelector('[data-amc-pin-result]');
        if (resultNode) {
          resultNode.textContent = '';
          resultNode.hidden = true;
          resultNode.classList.remove('is-error');
        }
      }
      return;
    }
    var errorKeys = {
      'pl-amc-name': 'name',
      'pl-amc-phone': 'phone',
      'pl-amc-device': 'device',
      'pl-amc-date': 'date'
    };
    if (errorKeys[target.id]) {
      clearError(errorKeys[target.id]);
    }
  }

  function handleChange(event) {
    if (event.target.matches('[data-amc-plan-select]')) {
      selectedPlanId = event.target.value;
      updateModalPrice();
    } else if (event.target.matches('[data-amc-billing-select]')) {
      activeBilling = event.target.value === '2y' ? '2y' : '1y';
      setBilling(activeBilling);
      updateModalPrice();
    }
  }

  function handleBillingKeydown(event) {
    var button = event.target.closest('[data-amc-billing-choice]');
    if (!button || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' &&
      event.key !== 'Home' && event.key !== 'End')) {
      return;
    }
    event.preventDefault();
    var nextBilling = event.key === 'Home'
      ? '1y'
      : event.key === 'End'
        ? '2y'
        : button.getAttribute('data-amc-billing-choice') === '1y'
          ? '2y'
          : '1y';
    setBilling(nextBilling);
    var nextButton = document.querySelector('[data-amc-billing-choice="' + nextBilling + '"]');
    if (nextButton) {
      nextButton.focus();
    }
  }

  function initialize() {
    modal = document.querySelector('[data-amc-modal]');
    dialog = document.querySelector('[data-amc-dialog]');
    hydrateQuery();
    setBilling(activeBilling);
    if (selectedPlanId) {
      var estimatorPlan = getPlan(selectedPlanId);
      if (estimatorPlan && estimatorPlan.isSmartIoT === true) {
        purifierType = 'smart';
        document.querySelectorAll('[data-amc-purifier]').forEach(function (button) {
          button.setAttribute('aria-pressed', String(button.getAttribute('data-amc-purifier') === 'smart'));
        });
        renderEstimator();
      }
    }
    populatePlanSelect(selectedPlanId);
    var dateField = document.getElementById('pl-amc-date');
    if (dateField) {
      dateField.min = todayString();
    }
    updateModalPrice();
    renderRecent();
    document.addEventListener('click', handleClick);
    document.addEventListener('input', handleInput);
    document.addEventListener('change', handleChange);
    document.addEventListener('keydown', handleKeydown);
    var billingTabs = document.querySelector('[data-amc-billing]');
    if (billingTabs) {
      billingTabs.addEventListener('keydown', handleBillingKeydown);
    }
    var form = document.querySelector('[data-amc-form]');
    if (form) {
      form.addEventListener('submit', submitEnrollment);
    }
    window.PureLeeAmc = {
      setBilling: setBilling,
      openEnrollment: openEnrollment,
      closeEnrollment: closeEnrollment,
      getEstimate: function () { return savedEstimate; },
      getPrice: function (planId, billing) {
        return getPrice(getPlan(planId), billing);
      }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
