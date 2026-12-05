(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var state = {
    query: '',
    category: 'all',
    pricePreset: 'all',
    maxPrice: 0,
    smartOnly: false,
    copperOnly: false,
    inStockOnly: false,
    color: 'all',
    sort: 'featured'
  };
  var pricePresets = [
    { id: 'all', label: 'All Prices', min: 0, max: null },
    { id: 'under-2000', label: 'Under ₹2,000', min: 0, max: 1999 },
    { id: '2000-10000', label: '₹2,000 – ₹10,000', min: 2000, max: 10000 },
    { id: '10000-15000', label: '₹10,000 – ₹15,000', min: 10000, max: 15000 },
    { id: '15000-plus', label: '₹15,000+', min: 15000, max: null }
  ];
  var sortOptions = ['featured', 'price-asc', 'price-desc', 'discount'];
  var allProducts = [];
  var maxCatalogPrice = 1;
  var colors = [];
  var searchInput = null;
  var previousSheetFocus = null;
  var previousModalFocus = null;
  var bodyOverflowBeforeSheet = '';
  var bodyOverflowBeforeModal = '';
  var sheetCloseTimer = 0;
  var sheetIsOpen = false;
  var modalIsOpen = false;
  var modalProductId = '';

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

  function textOrEmpty(value) {
    return value == null ? '' : String(value).trim();
  }

  function validNumber(value) {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    var number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function formatPrice(value) {
    var amount = validNumber(value);
    if (amount === null) {
      return 'Price on request';
    }
    return ui && typeof ui.formatINR === 'function'
      ? ui.formatINR(amount)
      : '₹' + amount.toLocaleString('en-IN');
  }

  function categoryLabel(categoryId) {
    var category = catalog.categories.filter(function (item) {
      return item.id === categoryId;
    })[0];
    return category ? textOrEmpty(category.label) : 'PureLee';
  }

  function categoryIsValid(categoryId) {
    return categoryId === 'all' || catalog.categories.some(function (category) {
      return category.id === categoryId;
    });
  }

  function getColorHex(product) {
    var hex = textOrEmpty(product && product.swatchHex);
    return /^#[0-9a-f]{6}$/i.test(hex) ? hex : '';
  }

  function collectColors() {
    var seen = {};
    colors = [];
    allProducts.forEach(function (product) {
      var name = textOrEmpty(product.colorName);
      var hex = getColorHex(product);
      if (name && hex && !seen[name]) {
        seen[name] = true;
        colors.push({ name: name, hex: hex });
      }
    });
    colors.sort(function (a, b) {
      return a.name.localeCompare(b.name);
    });
  }

  function getInitialMaxPrice() {
    return allProducts.reduce(function (maximum, product) {
      var price = validNumber(product.price);
      return price !== null && price > maximum ? price : maximum;
    }, 1);
  }

  function getPreset(presetId) {
    return pricePresets.filter(function (preset) {
      return preset.id === presetId;
    })[0] || null;
  }

  function hydrateStateFromUrl() {
    var params = new URLSearchParams(window.location.search);
    var category = params.get('category');
    var query = params.get('q');
    var preset = params.get('price');
    var maxPrice = validNumber(params.get('max'));
    var color = params.get('color');
    var sort = params.get('sort');

    state.category = category && categoryIsValid(category) ? category : 'all';
    state.query = query ? query.slice(0, 120).trim() : '';
    state.smartOnly = params.get('smart') === '1';
    state.copperOnly = params.get('copper') === '1';
    state.inStockOnly = params.get('stock') === '1';
    state.sort = sortOptions.indexOf(sort) !== -1 ? sort : 'featured';

    if (getPreset(preset)) {
      state.pricePreset = preset;
      var selectedPreset = getPreset(preset);
      state.maxPrice = selectedPreset.max === null
        ? maxCatalogPrice
        : Math.min(selectedPreset.max, maxCatalogPrice);
    } else {
      state.pricePreset = 'all';
      state.maxPrice = maxCatalogPrice;
    }

    if (maxPrice !== null && maxPrice >= 0) {
      state.maxPrice = Math.min(Math.round(maxPrice), maxCatalogPrice);
      if (state.pricePreset === 'all') {
        state.pricePreset = 'custom';
      }
    }
    state.color = colors.some(function (item) {
      return item.name === color;
    }) ? color : 'all';

    if (searchInput) {
      searchInput.value = state.query;
    }
  }

  function getPriceBounds() {
    var preset = getPreset(state.pricePreset);
    if (!preset) {
      return { minPrice: 0, maxPrice: state.maxPrice };
    }
    return {
      minPrice: preset.min,
      maxPrice: Math.min(
        state.maxPrice,
        preset.max === null ? maxCatalogPrice : preset.max
      )
    };
  }

  function filterProducts(overrides) {
    var options = Object.assign({
      query: state.query,
      category: state.category,
      smartOnly: state.smartOnly,
      copperOnly: state.copperOnly,
      inStockOnly: state.inStockOnly,
      sort: state.sort
    }, overrides || {});
    var bounds = getPriceBounds();
    if (!Object.prototype.hasOwnProperty.call(overrides || {}, 'minPrice')) {
      options.minPrice = bounds.minPrice;
    }
    if (!Object.prototype.hasOwnProperty.call(overrides || {}, 'maxPrice')) {
      options.maxPrice = bounds.maxPrice;
    }

    return catalog.filterProducts(options).filter(function (product) {
      return !state.color || state.color === 'all' || product.colorName === state.color;
    });
  }

  function updateUrl() {
    var params = new URLSearchParams();
    if (state.category !== 'all') {
      params.set('category', state.category);
    }
    if (state.query) {
      params.set('q', state.query);
    }
    if (state.pricePreset !== 'all' && state.pricePreset !== 'custom') {
      params.set('price', state.pricePreset);
    }
    if (state.maxPrice < maxCatalogPrice || state.pricePreset === 'custom') {
      params.set('max', String(Math.round(state.maxPrice)));
    }
    if (state.smartOnly) {
      params.set('smart', '1');
    }
    if (state.copperOnly) {
      params.set('copper', '1');
    }
    if (state.inStockOnly) {
      params.set('stock', '1');
    }
    if (state.color !== 'all') {
      params.set('color', state.color);
    }
    if (state.sort !== 'featured') {
      params.set('sort', state.sort);
    }

    var query = params.toString();
    var url = window.location.pathname + (query ? '?' + query : '') + window.location.hash;
    window.history.replaceState(null, '', url);
  }

  function renderCategoryChips() {
    var container = document.querySelector('[data-shop-categories]');
    if (!container) {
      return;
    }
    var categories = [{ id: 'all', label: 'All Products' }].concat(catalog.categories);
    container.innerHTML = categories.map(function (category) {
      var count = filterProducts({ category: category.id }).length;
      return '<button class="pl-shop-cat" type="button" data-category="' +
        escapeHtml(category.id) + '" aria-pressed="' +
        String(state.category === category.id) + '">' +
        escapeHtml(category.label) +
        '<span class="pl-shop-cat-count" aria-label="' + count +
        (count === 1 ? ' product' : ' products') + '">' + count + '</span>' +
        '</button>';
    }).join('');
  }

  function filterPanelMarkup() {
    var presetButtons = pricePresets.map(function (preset) {
      return '<button type="button" data-price-preset="' + escapeHtml(preset.id) +
        '" aria-pressed="' + String(state.pricePreset === preset.id) + '">' +
        escapeHtml(preset.label) + '</button>';
    }).join('');
    var checkboxes = [
      { key: 'smartOnly', label: 'Smart IoT Cloud Enabled' },
      { key: 'copperOnly', label: '3-in-1 Copper + Zinc + Alkaline' },
      { key: 'inStockOnly', label: 'In Stock Only' }
    ].map(function (item) {
      return '<label class="pl-shop-check-row"><input type="checkbox" data-filter-key="' +
        item.key + '" aria-label="' + escapeHtml(item.label) + '"/><span>' +
        escapeHtml(item.label) + '</span></label>';
    }).join('');
    var swatches = '<button class="pl-shop-color" type="button" data-color="all" aria-pressed="' +
      String(state.color === 'all') + '"><span class="pl-shop-color-dot" style="--pl-swatch:#FFFFFF"></span>All finishes</button>' +
      colors.map(function (color) {
        return '<button class="pl-shop-color" type="button" data-color="' +
          escapeHtml(color.name) + '" aria-pressed="' +
          String(state.color === color.name) + '"><span class="pl-shop-color-dot" style="--pl-swatch:' +
          escapeHtml(color.hex) + '"></span>' + escapeHtml(color.name) + '</button>';
      }).join('');

    return '<section class="pl-shop-filter-group">' +
      '<h3>Price Budget</h3>' +
      '<div class="pl-shop-price-pills">' + presetButtons + '</div>' +
      '<div class="pl-shop-range-row"><label>Max price</label><output data-max-price-output>' +
      escapeHtml(formatPrice(state.maxPrice)) + '</output></div>' +
      '<input type="range" min="0" max="' + maxCatalogPrice + '" step="100" value="' +
      state.maxPrice + '" data-max-price aria-label="Maximum price"/>' +
      '</section>' +
      '<section class="pl-shop-filter-group">' +
      '<h3>Smart &amp; Health Features</h3>' +
      '<div class="pl-shop-checks">' + checkboxes + '</div>' +
      '</section>' +
      '<section class="pl-shop-filter-group">' +
      '<h3>Cabinet Finish / Color</h3>' +
      '<div class="pl-shop-swatches">' + swatches + '</div>' +
      '</section>';
  }

  function renderFilterPanels() {
    document.querySelectorAll('[data-shop-filter-panel]').forEach(function (panel) {
      panel.innerHTML = filterPanelMarkup();
    });
  }

  function productSpecs(product) {
    var specs = product.specs || {};
    var values = [];
    if (textOrEmpty(specs.tankCapacity)) {
      values.push(textOrEmpty(specs.tankCapacity) + ' Tank');
    }
    if (validNumber(specs.stages) !== null) {
      values.push(String(specs.stages) + '-Stage');
    }
    if (textOrEmpty(specs.ratedLifeLabel)) {
      values.push(textOrEmpty(specs.ratedLifeLabel) + ' Life');
    }
    if (textOrEmpty(specs.filterStage)) {
      values.push('Stage ' + textOrEmpty(specs.filterStage));
    }
    if (!values.length && textOrEmpty(specs.technology)) {
      values.push(textOrEmpty(specs.technology));
    }
    return values.slice(0, 3);
  }

  function discountPercent(product) {
    if (catalog && typeof catalog.getDiscountPercent === 'function') {
      return catalog.getDiscountPercent(product);
    }
    var price = validNumber(product.price);
    var mrp = validNumber(product.mrp);
    return price !== null && mrp !== null && mrp > price && mrp > 0
      ? Math.round((mrp - price) / mrp * 100)
      : 0;
  }

  function getWishlistIds() {
    var saved = ui.storage.get('pl_wishlist', []);
    if (!Array.isArray(saved)) {
      return [];
    }
    return saved.map(function (item) {
      return typeof item === 'string' ? item : item && item.id;
    }).filter(Boolean);
  }

  function isWishlisted(productId) {
    return getWishlistIds().indexOf(productId) !== -1;
  }

  function whatsappUrl(product) {
    var message = 'Hi PureLee, I would like to order ' + textOrEmpty(product.name) +
      ' (SKU: ' + textOrEmpty(product.sku) + ') at ' + formatPrice(product.price) + '.';
    return 'https://wa.me/917008804323?text=' + encodeURIComponent(message);
  }

  function variantMarkup(product) {
    if (!catalog || typeof catalog.getVariants !== 'function') {
      return '';
    }
    var variants = catalog.getVariants(product.id).filter(function (variant) {
      return textOrEmpty(variant.colorName) && getColorHex(variant);
    });
    if (variants.length < 2) {
      return '';
    }
    return '<div class="pl-shop-variants" aria-label="Available cabinet finishes">' +
      '<span class="pl-shop-variants-label">Finish</span>' +
      variants.map(function (variant) {
        return '<button class="pl-shop-variant" type="button" data-card-variant="' +
          escapeHtml(variant.id) + '" aria-label="' + escapeHtml(variant.colorName) +
          '" aria-pressed="' + String(variant.id === product.id) + '">' +
          '<span class="pl-shop-variant-dot" style="--pl-swatch:' +
          escapeHtml(getColorHex(variant)) + '"></span></button>';
      }).join('') + '</div>';
  }

  function cardMarkup(product) {
    var name = textOrEmpty(product.name) || 'PureLee Water Purifier';
    var image = textOrEmpty(product.images && product.images.primary);
    var alt = textOrEmpty(product.images && product.images.alt) || name;
    var category = categoryLabel(product.category);
    var badges = Array.isArray(product.badges) ? product.badges : [];
    var smart = Boolean(product.isSmartIoT);
    var copper = Boolean(product.hasCopperAlkaline);
    var off = discountPercent(product);
    var price = validNumber(product.price);
    var mrp = validNumber(product.mrp);
    var saving = price !== null && mrp !== null && mrp > price ? mrp - price : 0;
    var technology = textOrEmpty(product.specs && product.specs.technology);
    var specs = productSpecs(product);
    var wishlistActive = isWishlisted(product.id);
    var badgeHtml = '';

    if (smart || copper) {
      badgeHtml += '<span class="pl-shop-card-badge ' +
        (copper ? 'pl-shop-card-badge-copper' : 'pl-shop-card-badge-smart') + '">' +
        (copper ? 'Copper' : 'Smart IoT') + '</span>';
    }
    if (off > 0) {
      badgeHtml += '<span class="pl-shop-card-badge pl-shop-card-badge-discount">' + off + '% OFF</span>';
    } else {
      badges.some(function (badge) {
        var text = textOrEmpty(badge);
        if (text && text !== 'Smart IoT' && text.indexOf('Copper') === -1) {
          badgeHtml += '<span class="pl-shop-card-badge">' + escapeHtml(text) + '</span>';
          return true;
        }
        return false;
      });
    }

    var imageMarkup = image
      ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(alt) + '" loading="lazy"/>' +
        '<span class="pl-shop-card-image-fallback" hidden><i data-lucide="' +
        escapeHtml(textOrEmpty(product.visualIcon) || 'droplets') + '" aria-hidden="true"></i></span>'
      : '<i data-lucide="' + escapeHtml(textOrEmpty(product.visualIcon) || 'droplets') +
        '" aria-hidden="true"></i>';
    var specsHtml = specs.map(function (spec) {
      return '<span class="pl-shop-spec">' + escapeHtml(spec) + '</span>';
    }).join('');
    var priceHtml = price === null
      ? '<strong>Price on request</strong>'
      : '<strong>' + escapeHtml(formatPrice(price)) + '</strong>';
    var mrpHtml = saving > 0
      ? '<del class="pl-shop-mrp">' + escapeHtml(formatPrice(mrp)) + '</del>' +
        '<span class="pl-shop-savings">Save ' + escapeHtml(formatPrice(saving)) +
        (off > 0 ? ' · ' + off + '% off' : '') + '</span>'
      : '';
    var emi = validNumber(product.emiPerMonth);
    var emiHtml = emi !== null && emi > 0
      ? '<p class="pl-shop-emi">EMI from ' + escapeHtml(formatPrice(emi)) + '/month</p>'
      : '';
    var accent = textOrEmpty(product.visualAccent) || 'linear-gradient(135deg,#F4F9FD,#FFFFFF)';

    return '<article class="pl-shop-card" data-shop-card="' + escapeHtml(product.id) + '">' +
      '<div class="pl-shop-card-media" style="--pl-card-accent:' + escapeHtml(accent) + '">' +
      imageMarkup +
      '<div class="pl-shop-card-badges">' + badgeHtml + '</div>' +
      '<button class="pl-shop-wishlist' + (wishlistActive ? ' is-active' : '') +
      '" type="button" data-pl-wishlist-product="' + escapeHtml(product.id) +
      '" aria-pressed="' + String(wishlistActive) + '" aria-label="' +
      (wishlistActive ? 'Remove from wishlist' : 'Add to wishlist') +
      '"><i data-lucide="heart" aria-hidden="true"></i></button></div>' +
      '<div class="pl-shop-card-body">' +
      '<p class="pl-shop-card-category">' + escapeHtml(category) + '</p>' +
      '<h2 class="pl-shop-card-title">' + escapeHtml(name) + '</h2>' +
      '<p class="pl-shop-card-technology">' + escapeHtml(technology || textOrEmpty(product.shortDesc)) + '</p>' +
      variantMarkup(product) +
      '<div class="pl-shop-specs">' + specsHtml + '</div>' +
      '<div class="pl-shop-card-price">' + priceHtml + mrpHtml + '</div>' + emiHtml +
      '<div class="pl-shop-card-actions">' +
      '<button class="pl-shop-add" type="button" data-add-to-cart="' + escapeHtml(product.id) +
      '"><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart</button>' +
      '<button type="button" data-quick-specs="' + escapeHtml(product.id) +
      '"><i data-lucide="list-checks" aria-hidden="true"></i>Quick Specs</button>' +
      '<a class="pl-shop-whatsapp" href="' + escapeHtml(whatsappUrl(product)) +
      '" target="_blank" rel="noopener noreferrer" aria-label="Order ' +
      escapeHtml(name) + ' on WhatsApp"><i data-lucide="message-circle" aria-hidden="true"></i></a>' +
      '</div></div></article>';
  }

  function renderProducts() {
    var grid = document.querySelector('[data-shop-grid]');
    var empty = document.querySelector('[data-shop-empty]');
    var resultCount = document.querySelector('[data-shop-result-count]');
    var products = filterProducts();
    var countText = 'Showing ' + products.length + ' of ' + allProducts.length + ' products';
    if (grid) {
      grid.innerHTML = products.map(cardMarkup).join('');
      grid.hidden = products.length === 0;
    }
    if (empty) {
      empty.hidden = products.length > 0;
    }
    if (resultCount) {
      resultCount.innerHTML = 'Showing <strong>' + products.length + '</strong> of ' +
        allProducts.length + ' products';
      resultCount.setAttribute('aria-label', countText);
    }
    document.querySelectorAll('[data-shop-show-count]').forEach(function (button) {
      button.textContent = 'Show ' + products.length + ' Products';
    });
    return products;
  }

  function renderActiveChips() {
    var container = document.querySelector('[data-shop-active-chips]');
    if (!container) {
      return;
    }
    var chips = [];
    if (state.query) {
      chips.push({ key: 'query', label: 'Search: "' + state.query + '"' });
    }
    if (state.category !== 'all') {
      chips.push({ key: 'category', label: categoryLabel(state.category) });
    }
    if (state.pricePreset !== 'all') {
      var preset = getPreset(state.pricePreset);
      chips.push({
        key: 'price',
        label: preset ? preset.label : 'Up to ' + formatPrice(state.maxPrice)
      });
    }
    if (state.smartOnly) {
      chips.push({ key: 'smartOnly', label: 'Smart IoT' });
    }
    if (state.copperOnly) {
      chips.push({ key: 'copperOnly', label: 'Copper + Zinc + Alkaline' });
    }
    if (state.inStockOnly) {
      chips.push({ key: 'inStockOnly', label: 'In Stock' });
    }
    if (state.color !== 'all') {
      chips.push({ key: 'color', label: state.color });
    }
    container.innerHTML = chips.map(function (chip) {
      return '<button class="pl-active-chip" type="button" data-remove-filter="' +
        escapeHtml(chip.key) + '">' + escapeHtml(chip.label) +
        ' <span aria-hidden="true">×</span></button>';
    }).join('') + (chips.length
      ? '<button class="pl-active-chip pl-active-chip-clear" type="button" data-clear-filters>Clear All</button>'
      : '');
  }

  function syncControls() {
    document.querySelectorAll('[data-category]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-category') === state.category));
    });
    document.querySelectorAll('[data-price-preset]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-price-preset') === state.pricePreset));
    });
    document.querySelectorAll('[data-filter-key]').forEach(function (input) {
      input.checked = Boolean(state[input.getAttribute('data-filter-key')]);
    });
    document.querySelectorAll('[data-color]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-color') === state.color));
    });
    document.querySelectorAll('[data-max-price]').forEach(function (input) {
      input.value = String(state.maxPrice);
    });
    document.querySelectorAll('[data-max-price-output]').forEach(function (output) {
      output.textContent = formatPrice(state.maxPrice);
    });
    document.querySelectorAll('[data-shop-sort]').forEach(function (select) {
      select.value = state.sort;
    });
    if (searchInput) {
      document.querySelectorAll('[data-clear-search]').forEach(function (button) {
        button.hidden = !searchInput.value;
      });
    }
    var activeCount = [
      Boolean(state.query),
      state.category !== 'all',
      state.pricePreset !== 'all',
      state.smartOnly,
      state.copperOnly,
      state.inStockOnly,
      state.color !== 'all'
    ].filter(Boolean).length;
    document.querySelectorAll('[data-shop-filter-count]').forEach(function (badge) {
      badge.textContent = String(activeCount);
      badge.hidden = activeCount === 0;
    });
    renderCategoryChips();
  }

  function render() {
    updateUrl();
    syncControls();
    renderActiveChips();
    renderProducts();
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function resetFilters() {
    state.query = '';
    state.category = 'all';
    state.pricePreset = 'all';
    state.maxPrice = maxCatalogPrice;
    state.smartOnly = false;
    state.copperOnly = false;
    state.inStockOnly = false;
    state.color = 'all';
    state.sort = 'featured';
    if (searchInput) {
      searchInput.value = '';
    }
    render();
  }

  function updateFilterCountOnly() {
    var products = filterProducts();
    document.querySelectorAll('[data-shop-show-count]').forEach(function (button) {
      button.textContent = 'Show ' + products.length + ' Products';
    });
  }

  function openFilterSheet() {
    var sheet = document.querySelector('[data-filter-sheet]');
    var trigger = document.querySelector('[data-open-filter-sheet]');
    if (!sheet || sheetIsOpen) {
      return false;
    }
    window.clearTimeout(sheetCloseTimer);
    previousSheetFocus = document.activeElement;
    bodyOverflowBeforeSheet = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheet.hidden = false;
    sheetIsOpen = true;
    if (trigger) {
      trigger.setAttribute('aria-expanded', 'true');
    }
    window.requestAnimationFrame(function () {
      sheet.classList.add('is-open');
      var closeButton = sheet.querySelector('[data-close-filter-sheet]');
      if (closeButton) {
        closeButton.focus();
      }
    });
    return true;
  }

  function closeFilterSheet(restoreFocus) {
    var sheet = document.querySelector('[data-filter-sheet]');
    var trigger = document.querySelector('[data-open-filter-sheet]');
    if (!sheet || !sheetIsOpen) {
      return false;
    }
    sheetIsOpen = false;
    sheet.classList.remove('is-open');
    document.body.style.overflow = bodyOverflowBeforeSheet;
    if (trigger) {
      trigger.setAttribute('aria-expanded', 'false');
    }
    sheetCloseTimer = window.setTimeout(function () {
      if (!sheetIsOpen) {
        sheet.hidden = true;
      }
    }, 230);
    if (restoreFocus !== false) {
      var focusTarget = previousSheetFocus && previousSheetFocus.isConnected
        ? previousSheetFocus
        : trigger;
      if (focusTarget) {
        focusTarget.focus();
      }
    }
    return true;
  }

  function specLabel(key) {
    var labels = {
      stages: 'Stages',
      technology: 'Technology',
      tankCapacity: 'Tank capacity',
      cabinetMaterial: 'Cabinet / finish',
      maxInputTds: 'Maximum input TDS',
      purificationRate: 'Purification rate',
      warranty: 'Warranty',
      installation: 'Installation',
      powerConsumption: 'Power consumption',
      filterStage: 'Filter stage',
      ratedLifeLitres: 'Rated filter life',
      ratedLifeLabel: 'Rated life label',
      warningBehavior: 'Warning behavior',
      pumpContinues: 'Pump continues during warning',
      autoServiceLock: 'Automatic service lock',
      firmwareVersion: 'Firmware',
      includedFilters: 'Included filters'
    };
    return labels[key] || key.replace(/([A-Z])/g, ' $1').replace(/^./, function (letter) {
      return letter.toUpperCase();
    });
  }

  function specValue(value) {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    if (typeof value === 'boolean') {
      return value ? 'Yes' : 'No';
    }
    if (Array.isArray(value)) {
      return value.map(textOrEmpty).filter(Boolean).join(', ');
    }
    return String(value);
  }

  function specsRows(product) {
    var specs = product.specs || {};
    return Object.keys(specs).map(function (key) {
      var value = specValue(specs[key]);
      if (!value) {
        return '';
      }
      return '<tr><th scope="row">' + escapeHtml(specLabel(key)) +
        '</th><td>' + escapeHtml(value) + '</td></tr>';
    }).filter(Boolean).join('');
  }

  function modalMarkup(product) {
    var name = textOrEmpty(product.name) || 'PureLee product';
    var image = textOrEmpty(product.images && product.images.primary);
    var alt = textOrEmpty(product.images && product.images.alt) || name;
    var accent = textOrEmpty(product.visualAccent) || 'linear-gradient(135deg,#F4F9FD,#FFFFFF)';
    var highlights = Array.isArray(product.highlights) ? product.highlights : [];
    var percent = discountPercent(product);
    var price = validNumber(product.price);
    var mrp = validNumber(product.mrp);
    var highlightMarkup = highlights.map(function (highlight) {
      var text = textOrEmpty(highlight);
      return text
        ? '<li><i data-lucide="check" aria-hidden="true"></i><span>' +
          escapeHtml(text) + '</span></li>'
        : '';
    }).filter(Boolean).join('');
    var badges = (Array.isArray(product.badges) ? product.badges : []).map(function (badge) {
      var text = textOrEmpty(badge);
      return text ? '<span class="pl-shop-card-badge">' + escapeHtml(text) + '</span>' : '';
    }).filter(Boolean).join('');
    var wishlisted = isWishlisted(product.id);
    var imageMarkup = image
      ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(alt) + '" loading="lazy"/>'
      : '<i data-lucide="' + escapeHtml(textOrEmpty(product.visualIcon) || 'droplets') +
        '" aria-hidden="true"></i>';
    return '<button class="pl-shop-modal-close" type="button" data-close-shop-modal aria-label="Close product specifications"><i data-lucide="x" aria-hidden="true"></i></button>' +
      '<h2 class="pl-shop-modal-heading" id="pl-shop-modal-title">' + escapeHtml(name) + '</h2>' +
      '<p class="pl-shop-modal-category">' + escapeHtml(categoryLabel(product.category)) +
      (textOrEmpty(product.sku) ? ' · ' + escapeHtml(product.sku) : '') + '</p>' +
      '<div class="pl-shop-modal-product"><div>' +
      '<div class="pl-shop-modal-media" style="--pl-card-accent:' + escapeHtml(accent) + '">' +
      imageMarkup + '<div class="pl-shop-card-badges">' + badges +
      (percent > 0 ? '<span class="pl-shop-card-badge pl-shop-card-badge-discount">' +
        percent + '% OFF</span>' : '') + '</div></div></div>' +
      '<div class="pl-shop-modal-copy"><p class="pl-shop-modal-price"><strong>' +
      escapeHtml(formatPrice(price)) + '</strong>' +
      (mrp !== null && price !== null && mrp > price
        ? '<del>' + escapeHtml(formatPrice(mrp)) + '</del>'
        : '') + '</p>' +
      (textOrEmpty(product.description)
        ? '<p class="pl-shop-card-technology">' + escapeHtml(product.description) + '</p>'
        : '') +
      '<h3 class="pl-shop-modal-section-title">Specifications</h3>' +
      '<table class="pl-shop-spec-table"><tbody>' + specsRows(product) + '</tbody></table>' +
      (highlightMarkup
        ? '<h3 class="pl-shop-modal-section-title">Highlights</h3><ul class="pl-shop-highlights">' +
          highlightMarkup + '</ul>'
        : '') +
      '<div class="pl-shop-modal-actions">' +
      '<button class="pl-btn pl-btn-primary" type="button" data-add-to-cart="' +
      escapeHtml(product.id) + '"><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart</button>' +
      '<button class="pl-btn pl-btn-outline pl-shop-modal-wishlist" type="button" data-pl-wishlist-product="' +
      escapeHtml(product.id) + '" aria-pressed="' + String(wishlisted) + '">' +
      '<i data-lucide="heart" aria-hidden="true"></i>Wishlist</button>' +
      '<a class="pl-btn pl-btn-whatsapp" href="' + escapeHtml(whatsappUrl(product)) +
      '" target="_blank" rel="noopener noreferrer"><i data-lucide="message-circle" aria-hidden="true"></i>Order on WhatsApp</a>' +
      '</div></div></div>';
  }

  function openQuickSpecs(productId) {
    var product = catalog.getById(productId);
    var modal = document.querySelector('[data-shop-modal]');
    var content = document.querySelector('[data-shop-modal-content]');
    var dialog = document.querySelector('[data-shop-modal-dialog]');
    if (!product || !modal || !content || !dialog) {
      return false;
    }
    previousModalFocus = document.activeElement;
    bodyOverflowBeforeModal = document.body.style.overflow;
    modalProductId = product.id;
    content.innerHTML = modalMarkup(product);
    dialog.setAttribute('aria-labelledby', 'pl-shop-modal-title');
    modal.hidden = false;
    modalIsOpen = true;
    document.body.style.overflow = 'hidden';
    if (window.lucide) {
      window.lucide.createIcons();
    }
    window.requestAnimationFrame(function () {
      var closeButton = modal.querySelector('[data-close-shop-modal]');
      if (closeButton) {
        closeButton.focus();
      }
    });
    return true;
  }

  function closeQuickSpecs(restoreFocus) {
    var modal = document.querySelector('[data-shop-modal]');
    if (!modal || !modalIsOpen) {
      return false;
    }
    modal.hidden = true;
    modalIsOpen = false;
    modalProductId = '';
    document.body.style.overflow = bodyOverflowBeforeModal;
    if (restoreFocus !== false) {
      var focusTarget = previousModalFocus && previousModalFocus.isConnected
        ? previousModalFocus
        : null;
      if (focusTarget) {
        focusTarget.focus();
      }
    }
    return true;
  }

  function wishlistToggle(productId) {
    var product = catalog.getById(productId);
    if (!product) {
      return false;
    }
    var saved = getWishlistIds();
    var index = saved.indexOf(productId);
    var added = index === -1;
    if (added) {
      saved.push(productId);
    } else {
      saved.splice(index, 1);
    }
    if (!ui.storage.set('pl_wishlist', saved)) {
      notify('Wishlist could not be saved. Please enable browser storage and try again.');
      return false;
    }
    syncWishlistButtons();
    window.dispatchEvent(new CustomEvent('purelee:wishlist-updated', {
      detail: { productId: productId }
    }));
    notify(added
      ? textOrEmpty(product.shortName) + ' saved to your wishlist.'
      : textOrEmpty(product.shortName) + ' removed from your wishlist.');
    return true;
  }

  function syncWishlistButtons() {
    var saved = getWishlistIds();
    document.querySelectorAll('[data-pl-wishlist-product]').forEach(function (button) {
      var active = saved.indexOf(button.getAttribute('data-pl-wishlist-product')) !== -1;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-label', active ? 'Remove from wishlist' : 'Add to wishlist');
      if (button.classList.contains('pl-shop-modal-wishlist')) {
        button.innerHTML = '<i data-lucide="heart" aria-hidden="true"></i>' +
          (active ? 'Saved to Wishlist' : 'Wishlist');
      }
    });
    if (window.lucide) {
      window.lucide.createIcons();
    }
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

  function addToCart(productId, button) {
    var product = catalog.getById(productId);
    if (!product) {
      return false;
    }
    var cart = ui.storage.get('pl_cart', []);
    if (!Array.isArray(cart)) {
      cart = [];
    }
    var existing = cart.filter(function (item) {
      return item && item.id === productId;
    })[0];
    if (existing) {
      var quantity = Number(existing.qty || existing.quantity) || 0;
      existing.qty = quantity + 1;
      existing.quantity = existing.qty;
    } else {
      cart.push({
        id: productId,
        qty: 1,
        quantity: 1,
        addedAt: new Date().toISOString()
      });
    }
    if (!ui.storage.set('pl_cart', cart)) {
      notify('Cart could not be saved. Please enable browser storage and try again.');
      return false;
    }
    window.dispatchEvent(new CustomEvent('purelee:cart-updated', {
      detail: { productId: productId }
    }));
    notify(textOrEmpty(product.shortName) + ' added to your cart.');
    if (button) {
      var original = button.innerHTML;
      button.textContent = 'Added ✓';
      button.disabled = true;
      window.setTimeout(function () {
        if (button.isConnected) {
          button.innerHTML = original;
          button.disabled = false;
          if (window.lucide) {
            window.lucide.createIcons();
          }
        }
      }, 1200);
    }
    return true;
  }

  function focusTrap(event, container) {
    if (event.key !== 'Tab' || !container) {
      return;
    }
    var focusable = container.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (!focusable.length) {
      event.preventDefault();
      container.focus();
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

  function setPricePreset(presetId) {
    var preset = getPreset(presetId);
    if (!preset) {
      return;
    }
    state.pricePreset = preset.id;
    state.maxPrice = preset.max === null
      ? maxCatalogPrice
      : Math.min(preset.max, maxCatalogPrice);
    render();
  }

  function removeFilter(key) {
    if (key === 'query') {
      state.query = '';
      if (searchInput) {
        searchInput.value = '';
      }
    } else if (key === 'category') {
      state.category = 'all';
    } else if (key === 'price') {
      state.pricePreset = 'all';
      state.maxPrice = maxCatalogPrice;
    } else if (key === 'smartOnly' || key === 'copperOnly' || key === 'inStockOnly') {
      state[key] = false;
    } else if (key === 'color') {
      state.color = 'all';
    }
    render();
  }

  function handleDocumentClick(event) {
    var target = event.target instanceof Element ? event.target : event.target.parentElement;
    if (!target) {
      return;
    }
    var categoryButton = target.closest('[data-category]');
    var presetButton = target.closest('[data-price-preset]');
    var colorButton = target.closest('[data-color]');
    var clearButton = target.closest('[data-clear-filters], [data-shop-empty-reset], [data-filter-reset]');
    var removeButton = target.closest('[data-remove-filter]');
    var openFiltersButton = target.closest('[data-open-filter-sheet]');
    var closeFiltersButton = target.closest('[data-close-filter-sheet]');
    var showProductsButton = target.closest('[data-shop-show-count]');
    var closeModalButton = target.closest('[data-close-shop-modal]');
    var addButton = target.closest('[data-add-to-cart]');
    var wishlistButton = target.closest('[data-pl-wishlist-product]');
    var specsButton = target.closest('[data-quick-specs]');
    var variantButton = target.closest('[data-card-variant]');
    var clearSearchButton = target.closest('[data-clear-search]');

    if (categoryButton) {
      state.category = categoryIsValid(categoryButton.getAttribute('data-category'))
        ? categoryButton.getAttribute('data-category')
        : 'all';
      render();
      var activeCategory = document.querySelector('[data-shop-categories] [data-category="' +
        state.category + '"]');
      if (activeCategory) {
        activeCategory.focus();
      }
    } else if (presetButton) {
      setPricePreset(presetButton.getAttribute('data-price-preset'));
    } else if (colorButton) {
      state.color = colorButton.getAttribute('data-color') || 'all';
      render();
    } else if (clearButton) {
      resetFilters();
      if (sheetIsOpen) {
        closeFilterSheet(false);
      }
    } else if (removeButton) {
      removeFilter(removeButton.getAttribute('data-remove-filter'));
    } else if (openFiltersButton) {
      openFilterSheet();
    } else if (closeFiltersButton || target.matches('[data-filter-sheet-backdrop]')) {
      closeFilterSheet(true);
    } else if (showProductsButton) {
      closeFilterSheet(true);
      var results = document.querySelector('#products');
      if (results) {
        results.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else if (closeModalButton || target.matches('[data-shop-modal-backdrop]')) {
      closeQuickSpecs(true);
    } else if (addButton) {
      addToCart(addButton.getAttribute('data-add-to-cart'), addButton);
    } else if (wishlistButton) {
      wishlistToggle(wishlistButton.getAttribute('data-pl-wishlist-product'));
    } else if (specsButton) {
      openQuickSpecs(specsButton.getAttribute('data-quick-specs'));
    } else if (variantButton) {
      var variant = catalog.getById(variantButton.getAttribute('data-card-variant'));
      var card = variantButton.closest('[data-shop-card]');
      if (variant && card) {
        card.outerHTML = cardMarkup(variant);
        if (window.lucide) {
          window.lucide.createIcons();
        }
        var variantFocus = Array.prototype.filter.call(
          document.querySelectorAll('[data-card-variant]'),
          function (button) {
            return button.getAttribute('data-card-variant') === variant.id;
          }
        )[0];
        if (variantFocus) {
          variantFocus.focus();
        }
      }
    } else if (clearSearchButton && searchInput) {
      searchInput.value = '';
      state.query = '';
      render();
      searchInput.focus();
    }
  }

  function handleFilterChange(event) {
    var target = event.target;
    if (target.matches('[data-filter-key]')) {
      var key = target.getAttribute('data-filter-key');
      state[key] = target.checked;
      render();
    } else if (target.matches('[data-shop-sort]')) {
      state.sort = sortOptions.indexOf(target.value) !== -1 ? target.value : 'featured';
      render();
    }
  }

  function handleRangeInput(event) {
    var target = event.target;
    if (!target.matches('[data-max-price]')) {
      return;
    }
    state.maxPrice = Math.min(maxCatalogPrice, Math.max(0, Number(target.value) || 0));
    state.pricePreset = 'custom';
    render();
  }

  function handleSearchInput() {
    if (searchInput) {
      document.querySelectorAll('[data-clear-search]').forEach(function (button) {
        button.hidden = !searchInput.value;
      });
    }
    if (ui && typeof ui.debounce === 'function') {
      debouncedSearch();
    } else {
      state.query = searchInput ? searchInput.value.trim() : '';
      render();
    }
  }

  function focusSearchFromHash() {
    if (window.location.hash === '#shop-search' && searchInput) {
      window.setTimeout(function () {
        searchInput.focus({ preventScroll: true });
      }, 0);
    }
  }

  var debouncedSearch = ui && typeof ui.debounce === 'function'
    ? ui.debounce(function () {
      state.query = searchInput ? searchInput.value.trim() : '';
      render();
    }, 180)
    : function () {};

  function initialize() {
    var error = document.querySelector('[data-shop-error]');
    if (!catalog || !Array.isArray(catalog.products) ||
      !Array.isArray(catalog.categories) || typeof catalog.filterProducts !== 'function' ||
      !ui || !ui.storage || typeof ui.storage.get !== 'function' ||
      typeof ui.storage.set !== 'function') {
      if (error) {
        error.hidden = false;
        error.textContent = 'The storefront could not load product data. Please refresh or call +91 7008804323 for assistance.';
      }
      return;
    }

    allProducts = catalog.products.slice();
    maxCatalogPrice = getInitialMaxPrice();
    state.maxPrice = maxCatalogPrice;
    searchInput = document.getElementById('shopSearchInput');
    collectColors();
    hydrateStateFromUrl();
    renderFilterPanels();
    render();
    if (document.readyState === 'complete') {
      focusSearchFromHash();
    } else {
      window.addEventListener('load', focusSearchFromHash, { once: true });
    }

    if (searchInput) {
      searchInput.addEventListener('input', handleSearchInput);
      searchInput.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && searchInput.value) {
          event.preventDefault();
          searchInput.value = '';
          state.query = '';
          render();
        }
      });
      var form = searchInput.closest('form');
      if (form) {
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          state.query = searchInput.value.trim();
          render();
        });
      }
    }

    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('change', handleFilterChange);
    document.addEventListener('input', handleRangeInput);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        if (modalIsOpen) {
          event.preventDefault();
          closeQuickSpecs(true);
        } else if (sheetIsOpen) {
          event.preventDefault();
          closeFilterSheet(true);
        }
        return;
      }
      if (modalIsOpen) {
        focusTrap(event, document.querySelector('[data-shop-modal-dialog]'));
      } else if (sheetIsOpen) {
        focusTrap(event, document.querySelector('[data-filter-sheet-dialog]'));
      }
    });

    window.addEventListener('purelee:open-search', function (event) {
      event.preventDefault();
      if (!searchInput) {
        return;
      }
      searchInput.scrollIntoView({
        behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
        block: 'center'
      });
      searchInput.focus({ preventScroll: true });
    });

    window.addEventListener('purelee:wishlist-updated', syncWishlistButtons);
    window.addEventListener('storage', function (event) {
      if (event.key === 'pl_wishlist') {
        syncWishlistButtons();
      }
    });
  }

  window.PureLeeShop = {
    state: state,
    openFilterSheet: openFilterSheet,
    closeFilterSheet: closeFilterSheet,
    openQuickSpecs: openQuickSpecs,
    closeQuickSpecs: closeQuickSpecs,
    resetFilters: resetFilters
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
