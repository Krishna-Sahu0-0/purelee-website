(function (window, document) {
  'use strict';

  const storageKey = 'pl_quiz_last';
  const waterValues = ['borewell', 'municipal', 'tanker', 'unknown'];
  const familyValues = ['1-3', '4-6', '6+', 'commercial'];
  const priorityValues = ['smart-iot', 'copper-health', 'budget', 'commercial'];
  const state = {
    water: '',
    family: '',
    priority: '',
    smart: false,
    copper: false
  };
  let step = 1;
  let initialized = false;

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

  function announce(message) {
    const status = document.querySelector('[data-quiz-status]');
    if (status) {
      status.textContent = message;
    }
    if (window.PureLeeNav && typeof window.PureLeeNav.showToast === 'function') {
      window.PureLeeNav.showToast(message);
    }
  }

  function storage() {
    return window.PureLeeUI && window.PureLeeUI.storage;
  }

  function validState(value) {
    if (!value || typeof value !== 'object') {
      return false;
    }
    const validValues = waterValues.indexOf(value.water) !== -1 &&
      familyValues.indexOf(value.family) !== -1 &&
      priorityValues.indexOf(value.priority) !== -1 &&
      typeof value.smart === 'boolean' &&
      typeof value.copper === 'boolean';
    const consistent = !(value.copper && !value.smart) &&
      !(value.priority === 'smart-iot' && !value.smart) &&
      !(value.priority === 'copper-health' && (!value.smart || !value.copper)) &&
      !((value.family === 'commercial' || value.priority === 'commercial') && (value.smart || value.copper)) &&
      !(value.family === 'commercial' && value.priority !== 'commercial');
    return validValues && consistent;
  }

  function copyState() {
    return {
      water: state.water,
      family: state.family,
      priority: state.priority,
      smart: state.smart,
      copper: state.copper
    };
  }

  function loadState(value) {
    state.water = value.water;
    state.family = value.family;
    state.priority = value.priority;
    state.smart = value.smart;
    state.copper = value.copper;
  }

  function persistState() {
    const uiStorage = storage();
    if (!uiStorage || typeof uiStorage.set !== 'function') {
      announce('Your match is ready, but this browser cannot save it for later.');
      return false;
    }
    if (!uiStorage.set(storageKey, copyState())) {
      announce('Your match is ready, but it could not be saved in this browser.');
      return false;
    }
    return true;
  }

  function answerLabels() {
    const waterLabels = {
      borewell: 'Borewell / Ground Water',
      municipal: 'Municipal / Corporation Tap',
      tanker: 'Tanker / Mixed Supply',
      unknown: 'Not Sure — Check Free TDS'
    };
    const familyLabels = {
      '1-3': '1–3 Members',
      '4-6': '4–6 Members',
      '6+': '6+ Members',
      commercial: 'Office / Commercial'
    };
    const priorityLabels = {
      'smart-iot': 'Smart IoT Monitoring',
      'copper-health': 'Smart IoT + Copper Alkaline',
      budget: 'Best Value Everyday RO / UV',
      commercial: 'Commercial High-Output Plant'
    };
    return {
      water: waterLabels[state.water] || '',
      family: familyLabels[state.family] || '',
      priority: priorityLabels[state.priority] || ''
    };
  }

  function hasCommercialPriority() {
    return state.family === 'commercial' || state.priority === 'commercial';
  }

  function syncFeatureControls() {
    const smart = document.querySelector('[data-quiz-smart]');
    const copper = document.querySelector('[data-quiz-copper]');
    const fieldset = document.querySelector('[data-quiz-feature-toggles]');
    const commercial = hasCommercialPriority();
    if (smart) {
      smart.checked = state.smart;
      smart.disabled = commercial;
    }
    if (copper) {
      copper.checked = state.copper;
      copper.disabled = commercial;
    }
    if (fieldset) {
      fieldset.classList.toggle('is-disabled', commercial);
    }
    document.querySelectorAll('[data-quiz-answer="priority"]').forEach(function (option) {
      const isCommercial = option.getAttribute('data-quiz-value') === 'commercial';
      option.disabled = state.family === 'commercial' && !isCommercial;
    });
  }

  function updateRadioGroup(answer) {
    const group = document.querySelector('[data-quiz-group="' + answer + '"]');
    if (!group) {
      return;
    }
    const selected = answer === 'water' ? state.water :
      answer === 'family' ? state.family : state.priority;
    const options = Array.from(group.querySelectorAll('[role="radio"]'));
    const selectedOption = options.filter(function (option) {
      return option.getAttribute('data-quiz-value') === selected && !option.disabled;
    })[0];
    const firstAvailable = options.filter(function (option) {
      return !option.disabled;
    })[0];
    options.forEach(function (option) {
      const active = option.getAttribute('data-quiz-value') === selected;
      option.setAttribute('aria-checked', String(active));
      option.tabIndex = active || (!selectedOption && option === firstAvailable) ? 0 : -1;
    });
  }

  function updateProgress(value) {
    const progress = document.querySelector('[data-quiz-progress]');
    const fill = document.querySelector('[data-quiz-progress-fill]');
    const label = document.querySelector('[data-quiz-progress-label]');
    const count = document.querySelector('[data-quiz-step-count]');
    const steps = document.querySelectorAll('[data-quiz-progress-step]');
    const names = ['Water', 'Household', 'Priority', 'Your Matches'];
    const current = value === 'results' ? 4 : value;
    if (progress) {
      progress.setAttribute('aria-valuenow', String(current));
      progress.setAttribute('aria-valuetext', current === 4 ? 'Your Matches' : 'Step ' + current + ' of 3');
    }
    if (fill) {
      fill.style.width = (current * 25) + '%';
    }
    if (label) {
      label.textContent = current === 4 ? 'Your Matches' : 'Step ' + current + ' of 3 · ' + names[current - 1];
    }
    if (count) {
      count.textContent = 'Question ' + current + ' of 3';
      if (current === 4) {
        count.textContent = 'Your tailored results';
      }
    }
    steps.forEach(function (item) {
      const index = Number(item.getAttribute('data-quiz-progress-step'));
      item.classList.toggle('is-current', index === current);
      item.classList.toggle('is-complete', index < current);
    });
  }

  function updateWizard() {
    const wizard = document.querySelector('[data-quiz-wizard]');
    const back = document.querySelector('[data-quiz-back]');
    const next = document.querySelector('[data-quiz-next]');
    const prompt = document.querySelector('[data-quiz-prompt]');
    const panels = document.querySelectorAll('[data-quiz-step]');
    const requirements = {
      1: { selected: Boolean(state.water), message: 'Choose one water source to continue.' },
      2: { selected: Boolean(state.family), message: 'Choose who will use the purifier to continue.' },
      3: { selected: Boolean(state.priority), message: 'Choose the priority that matters most.' }
    };
    const requirement = requirements[step];
    if (wizard) {
      wizard.hidden = false;
      wizard.setAttribute('aria-labelledby', 'pl-quiz-question-' + step);
    }
    panels.forEach(function (panel) {
      panel.hidden = Number(panel.getAttribute('data-quiz-step')) !== step;
    });
    if (back) {
      back.hidden = step === 1;
    }
    if (next) {
      next.disabled = !requirement.selected;
      next.innerHTML = step === 3
        ? 'Show My Purifiers<i data-lucide="arrow-right" aria-hidden="true"></i>'
        : 'Next Step<i data-lucide="arrow-right" aria-hidden="true"></i>';
    }
    if (prompt) {
      prompt.textContent = requirement.selected
        ? (step === 3 ? 'Your selections are ready to match against the PureLee catalog.' : 'Selection saved. Continue whenever you’re ready.')
        : requirement.message;
    }
    updateProgress(step);
    syncFeatureControls();
    updateRadioGroup('priority');
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function catalogPreferences() {
    const commercial = hasCommercialPriority();
    if (commercial) {
      return {
        familySize: '6+',
        smartIoT: false,
        copperAlkaline: false
      };
    }
    return {
      waterSource: state.water === 'unknown' ? 'mixed' : state.water,
      familySize: state.family,
      smartIoT: state.smart,
      copperAlkaline: state.copper
    };
  }

  function safeText(value) {
    if (value === null || value === undefined || typeof value === 'object') {
      return '';
    }
    const text = String(value).trim();
    return text && !/\b(?:null|undefined|nan)\b/i.test(text) ? text : '';
  }

  function priceValue(value) {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const amount = Number(value);
    return Number.isFinite(amount) && amount >= 0 ? amount : null;
  }

  function formatPrice(value) {
    const amount = priceValue(value);
    if (amount === null) {
      return '';
    }
    if (window.PureLeeUI && typeof window.PureLeeUI.formatINR === 'function') {
      return window.PureLeeUI.formatINR(amount);
    }
    return '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount);
  }

  function productHref(product) {
    const slug = safeText(product.slug);
    return slug ? 'product.html?slug=' + encodeURIComponent(slug) : 'shop.html#products';
  }

  function imageMarkup(product, best) {
    const image = product.images && safeText(product.images.primary);
    const alt = safeText(product.images && product.images.alt) || safeText(product.name) || 'PureLee purifier';
    const href = productHref(product);
    const placeholder = '<span class="pl-quiz-image-placeholder" aria-hidden="true"><i data-lucide="droplets"></i></span>';
    const photo = image
      ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(alt) + '" loading="lazy" decoding="async"/>'
      : '';
    if (best) {
      return '<div class="pl-quiz-best-media"><span class="pl-quiz-best-badge"><i data-lucide="badge-check" aria-hidden="true"></i>Best Match</span><a href="' +
        escapeHtml(href) + '" aria-label="View ' + escapeHtml(alt) + '">' + placeholder + photo + '</a></div>';
    }
    return '<a class="pl-quiz-runner-media" href="' + escapeHtml(href) + '" aria-label="View ' +
      escapeHtml(alt) + '">' + placeholder + photo + '</a>';
  }

  function productBadges(product) {
    const badges = [];
    if (product.isSmartIoT === true) {
      badges.push('<span class="pl-quiz-tag">Smart IoT</span>');
    }
    if (product.hasCopperAlkaline === true) {
      badges.push('<span class="pl-quiz-tag pl-quiz-tag-copper">Copper + Zinc + Alkaline</span>');
    }
    if (product.category === 'commercial') {
      badges.push('<span class="pl-quiz-tag pl-quiz-tag-dark">Commercial</span>');
    }
    const catalog = window.PureLeeCatalog;
    const discount = catalog && typeof catalog.getDiscountPercent === 'function'
      ? Number(catalog.getDiscountPercent(product)) : 0;
    if (Number.isFinite(discount) && discount > 0) {
      badges.push('<span class="pl-quiz-tag pl-quiz-tag-eco">' + escapeHtml(discount) + '% OFF</span>');
    }
    return badges.join('');
  }

  function specsMarkup(product) {
    const specs = [];
    const catalogSpecs = product.specs && typeof product.specs === 'object' ? product.specs : {};
    const stages = safeText(catalogSpecs.stages) || safeText(product.stages);
    const tank = safeText(catalogSpecs.tankCapacity) || safeText(product.tankCapacity);
    const maxTds = safeText(catalogSpecs.maxInputTds) || safeText(product.maxInputTds);
    const warranty = safeText(catalogSpecs.warranty) || safeText(product.warranty);
    if (stages) {
      specs.push(['Stages', /stage/i.test(stages) ? stages : stages + ' stages']);
    }
    if (tank) {
      specs.push(['Tank', tank]);
    }
    if (maxTds) {
      specs.push(['Max input TDS', /ppm/i.test(maxTds) ? maxTds : maxTds + ' ppm']);
    }
    if (warranty) {
      specs.push(['Warranty', warranty]);
    }
    if (!specs.length) {
      return '';
    }
    return '<ul class="pl-quiz-specs">' + specs.map(function (spec) {
      return '<li>' + escapeHtml(spec[0] + ': ' + spec[1]) + '</li>';
    }).join('') + '</ul>';
  }

  function productActions(product) {
    const id = safeText(product.id);
    const href = productHref(product);
    return '<div class="pl-quiz-product-actions">' +
      '<button class="pl-btn pl-btn-primary" type="button" data-quiz-cart="' + escapeHtml(id) + '"><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart</button>' +
      '<button class="pl-quiz-quick-view" type="button" data-quiz-quick-view="' + escapeHtml(id) + '"><i data-lucide="eye" aria-hidden="true"></i>Quick View</button>' +
      '<button class="pl-quiz-compare-toggle" type="button" data-pl-compare-toggle="' + escapeHtml(id) + '" aria-pressed="false"><i data-lucide="scale" aria-hidden="true"></i><span data-pl-compare-label>Compare</span></button>' +
      '<a class="pl-quiz-details-link" href="' + escapeHtml(href) + '">Full Details<i data-lucide="arrow-right" aria-hidden="true"></i></a>' +
      '</div>';
  }

  function matchReason(product) {
    const reason = safeText(product.matchReason);
    if (reason) {
      return reason;
    }
    const labels = answerLabels();
    return 'Catalog match based on your ' + labels.water + ' source and ' + labels.family + ' household.';
  }

  function productCard(product, best) {
    const name = safeText(product.name) || safeText(product.shortName) || 'PureLee purifier';
    const shortDescription = safeText(product.shortDesc);
    const price = formatPrice(product.price);
    const mrp = priceValue(product.mrp);
    const sellingPrice = priceValue(product.price);
    const description = shortDescription
      ? '<p class="pl-quiz-product-short">' + escapeHtml(shortDescription) + '</p>'
      : '';
    const reason = '<div class="pl-quiz-match-reason"><strong>Why this matches</strong>' +
      escapeHtml(matchReason(product)) + '</div>';
    const commercialNote = best && hasCommercialPriority()
      ? '<p class="pl-quiz-commercial-note">Commercial plant capacity and treatment design depend on a site assessment, including your water source.</p>'
      : '';
    const priceMarkup = price
      ? '<p class="pl-quiz-price-row"><strong class="pl-quiz-price">' + escapeHtml(price) + '</strong>' +
        (mrp !== null && sellingPrice !== null && mrp > sellingPrice
          ? '<span class="pl-quiz-mrp">MRP <del>' + escapeHtml(formatPrice(mrp)) + '</del></span>' : '') +
        '</p>'
      : '';
    const content = '<div class="' + (best ? 'pl-quiz-product-content' : 'pl-quiz-runner-content') + '">' +
      '<div class="pl-quiz-product-badges">' + productBadges(product) + '</div>' +
      '<h' + (best ? '2' : '3') + '>' + escapeHtml(name) + '</h' + (best ? '2' : '3') + '>' +
      description + reason + commercialNote + priceMarkup + specsMarkup(product) + productActions(product) + '</div>';
    return '<article class="' + (best ? 'pl-quiz-best-card' : 'pl-quiz-runner-card') + '">' +
      imageMarkup(product, best) + content + '</article>';
  }

  function renderSummary() {
    const summary = document.querySelector('[data-quiz-summary]');
    if (!summary) {
      return;
    }
    const labels = answerLabels();
    const pills = [labels.water, labels.family, labels.priority];
    if (state.smart && state.priority !== 'smart-iot' && state.priority !== 'copper-health') {
      pills.push('Smart IoT');
    }
    if (state.copper && state.priority !== 'copper-health') {
      pills.push('Copper Alkaline');
    }
    summary.innerHTML = pills.filter(Boolean).map(function (label) {
      return '<span>' + escapeHtml(label) + '</span>';
    }).join('');
  }

  function updateWhatsApp(products) {
    const link = document.querySelector('[data-quiz-whatsapp]');
    if (!link) {
      return;
    }
    const labels = answerLabels();
    const models = products.map(function (product) {
      return safeText(product.name) || safeText(product.shortName);
    }).filter(Boolean);
    const text = 'Hi PureLee, please help me verify my purifier choices. My answers: water source: ' +
      labels.water + '; daily users: ' + labels.family + '; priority: ' + labels.priority +
      '. My catalog matches: ' + (models.length ? models.join(', ') : 'no available models') +
      '. Please advise on the best fit and a free home TDS test.';
    link.href = 'https://wa.me/917008804323?text=' + encodeURIComponent(text);
  }

  function hydrateImages() {
    document.querySelectorAll('.pl-quiz-best-media img, .pl-quiz-runner-media img').forEach(function (image) {
      image.addEventListener('error', function () {
        image.remove();
      }, { once: true });
    });
  }

  function renderRecommendations() {
    const catalog = window.PureLeeCatalog;
    const best = document.querySelector('[data-quiz-best]');
    const runners = document.querySelector('[data-quiz-runners]');
    if (!catalog || typeof catalog.recommendProducts !== 'function' || !best || !runners) {
      if (best) {
        best.innerHTML = '<p class="pl-quiz-empty">Product recommendations are unavailable right now. Please refresh this page or contact PureLee for help.</p>';
      }
      if (runners) {
        runners.innerHTML = '';
      }
      announce('The product catalog could not be loaded. Please refresh the page to try again.');
      return [];
    }
    const recommendations = catalog.recommendProducts(catalogPreferences());
    const products = Array.isArray(recommendations) ? recommendations.filter(function (product) {
      return product && safeText(product.id) && product.category !== 'spares';
    }).slice(0, 3) : [];
    if (!products.length) {
      best.innerHTML = '<p class="pl-quiz-empty">No catalog matches are available for this combination yet. Please contact PureLee for a personalized recommendation.</p>';
      runners.innerHTML = '';
      announce('No eligible catalog matches were returned. Please contact PureLee for a recommendation.');
      updateWhatsApp([]);
      return [];
    }
    best.innerHTML = productCard(products[0], true);
    runners.innerHTML = products.slice(1).map(function (product) {
      return productCard(product, false);
    }).join('') || '<p class="pl-quiz-empty">The catalog returned one eligible match for your selections.</p>';
    renderSummary();
    updateWhatsApp(products);
    hydrateImages();
    if (window.PureLeeCompare && typeof window.PureLeeCompare.syncButtons === 'function') {
      window.PureLeeCompare.syncButtons();
    }
    if (window.lucide) {
      window.lucide.createIcons();
    }
    return products;
  }

  function queryValues() {
    const params = new URLSearchParams(window.location.search);
    const values = {
      water: params.get('water'),
      family: params.get('family'),
      priority: params.get('priority'),
      smart: params.get('smart'),
      copper: params.get('copper')
    };
    return {
      hasAny: ['water', 'family', 'priority', 'smart', 'copper'].some(function (key) {
        return params.has(key);
      }),
      values: values
    };
  }

  function booleanParam(value) {
    if (value === '1') {
      return true;
    }
    if (value === '0') {
      return false;
    }
    return null;
  }

  function parseQueryState() {
    const query = queryValues();
    if (!query.hasAny) {
      return { hasAny: false, value: null, valid: false };
    }
    const values = query.values;
    const smart = booleanParam(values.smart);
    const copper = booleanParam(values.copper);
    const value = {
      water: values.water,
      family: values.family,
      priority: values.priority,
      smart: smart,
      copper: copper
    };
    return { hasAny: true, value: value, valid: smart !== null && copper !== null && validState(value) };
  }

  function resultUrl(value) {
    const params = new URLSearchParams();
    params.set('water', value.water);
    params.set('family', value.family);
    params.set('priority', value.priority);
    params.set('smart', value.smart ? '1' : '0');
    params.set('copper', value.copper ? '1' : '0');
    return window.location.pathname + '?' + params.toString() + window.location.hash;
  }

  function replaceUrl(url) {
    if (window.history && typeof window.history.replaceState === 'function') {
      window.history.replaceState(window.history.state, '', url);
    }
  }

  function showResults(options) {
    const settings = options || {};
    const wizard = document.querySelector('[data-quiz-wizard]');
    const results = document.querySelector('[data-quiz-results]');
    const resume = document.querySelector('[data-quiz-resume]');
    if (!wizard || !results) {
      return [];
    }
    wizard.hidden = true;
    results.hidden = false;
    if (resume) {
      resume.hidden = true;
    }
    updateProgress('results');
    const products = renderRecommendations();
    if (settings.updateUrl !== false) {
      replaceUrl(resultUrl(copyState()));
    }
    if (settings.persist !== false) {
      persistState();
    }
    if (window.lucide) {
      window.lucide.createIcons();
    }
    if (settings.scroll) {
      results.scrollIntoView({
        behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start'
      });
    }
    return products;
  }

  function goToStep(nextStep) {
    const target = Math.max(1, Math.min(3, Number(nextStep)));
    if (!Number.isFinite(target)) {
      return;
    }
    step = target;
    const results = document.querySelector('[data-quiz-results]');
    if (results) {
      results.hidden = true;
    }
    updateRadioGroup('water');
    updateRadioGroup('family');
    updateRadioGroup('priority');
    updateWizard();
  }

  function setAnswer(key, value) {
    if (key === 'water' && waterValues.indexOf(value) !== -1) {
      state.water = value;
      updateRadioGroup('water');
    } else if (key === 'family' && familyValues.indexOf(value) !== -1) {
      state.family = value;
      if (value === 'commercial') {
        state.priority = 'commercial';
        state.smart = false;
        state.copper = false;
      } else if (state.priority === 'commercial') {
        state.priority = '';
        state.smart = false;
        state.copper = false;
      }
      updateRadioGroup('family');
      updateRadioGroup('priority');
    } else if (key === 'priority' && priorityValues.indexOf(value) !== -1) {
      if (state.family === 'commercial' && value !== 'commercial') {
        return;
      }
      state.priority = value;
      if (value === 'smart-iot') {
        state.smart = true;
      } else if (value === 'copper-health') {
        state.smart = true;
        state.copper = true;
      } else if (value === 'budget' || value === 'commercial') {
        state.smart = false;
        state.copper = false;
      }
      updateRadioGroup('priority');
    }
    syncFeatureControls();
    updateWizard();
  }

  function setFeature(key, checked) {
    if (hasCommercialPriority()) {
      syncFeatureControls();
      return;
    }
    if (key === 'copper') {
      state.copper = checked;
      if (checked) {
        state.smart = true;
      } else if (state.priority === 'copper-health') {
        state.priority = state.smart ? 'smart-iot' : 'budget';
      }
    } else if (key === 'smart') {
      if (!checked && state.copper) {
        state.smart = true;
        announce('The catalog’s Copper Alkaline purifier also includes Smart IoT, so both preferences stay selected.');
      } else {
        state.smart = checked;
        if (!checked && state.priority === 'smart-iot') {
          state.priority = 'budget';
        }
      }
    }
    updateRadioGroup('priority');
    syncFeatureControls();
    updateWizard();
  }

  function clearSavedState() {
    const uiStorage = storage();
    if (uiStorage && typeof uiStorage.set === 'function' && !uiStorage.set(storageKey, null)) {
      announce('Your quiz has restarted, but the previous match could not be cleared from this browser.');
    }
  }

  function clearQuery() {
    replaceUrl(window.location.pathname + window.location.hash);
  }

  function retakeQuiz() {
    state.water = '';
    state.family = '';
    state.priority = '';
    state.smart = false;
    state.copper = false;
    clearSavedState();
    clearQuery();
    step = 1;
    const results = document.querySelector('[data-quiz-results]');
    if (results) {
      results.hidden = true;
    }
    const resume = document.querySelector('[data-quiz-resume]');
    if (resume) {
      resume.hidden = true;
    }
    updateRadioGroup('water');
    updateRadioGroup('family');
    updateRadioGroup('priority');
    updateWizard();
    const wizard = document.querySelector('[data-quiz-wizard]');
    if (wizard) {
      wizard.scrollIntoView({
        behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start'
      });
    }
  }

  function fallbackCopy(text) {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.left = '-9999px';
    document.body.appendChild(field);
    field.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    } finally {
      field.remove();
    }
    announce(copied ? 'Your result link has been copied.' : 'Copy did not work here. You can copy the link from your browser address bar.');
  }

  function copyResultLink() {
    const link = window.location.origin + resultUrl(copyState());
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(link).then(function () {
        announce('Your result link has been copied.');
      }).catch(function () {
        fallbackCopy(link);
      });
      return;
    }
    fallbackCopy(link);
  }

  function compareAll() {
    const catalog = window.PureLeeCatalog;
    const recommendations = catalog && typeof catalog.recommendProducts === 'function'
      ? catalog.recommendProducts(catalogPreferences()) : [];
    const ids = Array.isArray(recommendations) ? recommendations.filter(function (product) {
      return product && product.category !== 'spares' && safeText(product.id);
    }).slice(0, 3).map(function (product) {
      return product.id;
    }) : [];
    if (!ids.length || !window.PureLeeCompare || typeof window.PureLeeCompare.setIds !== 'function') {
      announce('Comparison is unavailable for these matches right now. Please refresh and try again.');
      return;
    }
    window.PureLeeCompare.setIds(ids);
    window.location.href = 'compare.html?ids=' + ids.map(encodeURIComponent).join(',');
  }

  function onClick(event) {
    const target = event.target.closest('[data-quiz-answer], [data-quiz-next], [data-quiz-back], [data-quiz-edit], [data-quiz-retake], [data-quiz-copy], [data-quiz-resume-action], [data-quiz-cart], [data-quiz-quick-view], [data-quiz-compare-all]');
    if (!target) {
      return;
    }
    if (target.hasAttribute('data-quiz-answer')) {
      setAnswer(target.getAttribute('data-quiz-answer'), target.getAttribute('data-quiz-value'));
    } else if (target.hasAttribute('data-quiz-next')) {
      const selected = step === 1 ? state.water : step === 2 ? state.family : state.priority;
      if (!selected) {
        return;
      }
      if (step < 3) {
        goToStep(step + 1);
      } else {
        showResults({ scroll: true });
      }
    } else if (target.hasAttribute('data-quiz-back')) {
      goToStep(step - 1);
    } else if (target.hasAttribute('data-quiz-edit')) {
      goToStep(1);
      document.querySelector('[data-quiz-wizard]').scrollIntoView({
        behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start'
      });
    } else if (target.hasAttribute('data-quiz-retake')) {
      retakeQuiz();
    } else if (target.hasAttribute('data-quiz-copy')) {
      copyResultLink();
    } else if (target.hasAttribute('data-quiz-resume-action')) {
      const uiStorage = storage();
      const last = uiStorage && typeof uiStorage.get === 'function' ? uiStorage.get(storageKey, null) : null;
      if (validState(last)) {
        loadState(last);
        showResults({ scroll: true });
      } else {
        announce('Your previous match is no longer available. Please start the quiz again.');
      }
    } else if (target.hasAttribute('data-quiz-cart')) {
      const cart = window.PureLeeCart;
      if (!cart || typeof cart.addItem !== 'function') {
        announce('Cart is unavailable right now. Please refresh the page and try again.');
        return;
      }
      const added = cart.addItem(target.getAttribute('data-quiz-cart'), 1);
      if (added === false) {
        return;
      }
    } else if (target.hasAttribute('data-quiz-quick-view')) {
      const quickView = window.PureLeeQuickView;
      if (!quickView || typeof quickView.open !== 'function') {
        announce('Quick View is unavailable right now. Please open the product details instead.');
        return;
      }
      quickView.open(target.getAttribute('data-quiz-quick-view'));
    } else if (target.hasAttribute('data-quiz-compare-all')) {
      compareAll();
    }
  }

  function onChange(event) {
    if (event.target.matches('[data-quiz-smart]')) {
      setFeature('smart', event.target.checked);
    } else if (event.target.matches('[data-quiz-copper]')) {
      setFeature('copper', event.target.checked);
    }
  }

  function onKeydown(event) {
    const option = event.target.closest('[role="radio"]');
    if (!option || !option.closest('[data-quiz-group]')) {
      return;
    }
    const group = option.closest('[data-quiz-group]');
    const options = Array.from(group.querySelectorAll('[role="radio"]:not(:disabled)'));
    const index = options.indexOf(option);
    let nextIndex = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % options.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + options.length) % options.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = options.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const nextOption = options[nextIndex];
    setAnswer(nextOption.getAttribute('data-quiz-answer'), nextOption.getAttribute('data-quiz-value'));
    nextOption.focus();
  }

  function init() {
    if (initialized) {
      return;
    }
    initialized = true;
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('keydown', onKeydown);
    updateRadioGroup('water');
    updateRadioGroup('family');
    updateRadioGroup('priority');
    const query = parseQueryState();
    if (query.valid) {
      loadState(query.value);
      showResults({ updateUrl: true });
      return;
    }
    if (query.hasAny) {
      clearQuery();
      announce('That shared quiz link is incomplete or invalid. Please answer the questions to get a new match.');
    }
    updateWizard();
    const uiStorage = storage();
    const last = uiStorage && typeof uiStorage.get === 'function' ? uiStorage.get(storageKey, null) : null;
    const resume = document.querySelector('[data-quiz-resume]');
    if (validState(last) && resume) {
      resume.hidden = false;
      if (window.lucide) {
        window.lucide.createIcons();
      }
    }
  }

  window.PureLeeQuiz = {
    init: init,
    getState: copyState,
    goToStep: goToStep,
    showResults: showResults,
    retake: retakeQuiz,
    escapeHtml: escapeHtml
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
}(window, document));
