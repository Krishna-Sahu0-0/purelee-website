(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var activeScenario = 'healthy';
  var activeSpecialty = 'all';
  var toastTimeout;

  var scenarios = {
    healthy: {
      label: 'Healthy (58 ppm)',
      tds: '58 ppm',
      status: 'All Systems Normal',
      icon: 'circle-check',
      statusTone: 'healthy',
      filterPercent: [82, 76, 88, 69, 92, 86],
      filterHealth: ['healthy', 'healthy', 'healthy', 'healthy', 'healthy', 'healthy']
    },
    'high-tds': {
      label: 'High TDS Alert (540 ppm)',
      tds: '540 ppm',
      status: 'High TDS Warning — Red LED Blinking, Pump Running',
      icon: 'triangle-alert',
      statusTone: 'high-tds',
      filterPercent: [82, 76, 88, 69, 92, 86],
      filterHealth: ['healthy', 'healthy', 'healthy', 'healthy', 'healthy', 'healthy']
    },
    'pre-filter': {
      label: 'Pre-Filter Due',
      tds: '64 ppm',
      status: 'Pre-Filter Due — Replace Soon, Pump Running',
      icon: 'filter',
      statusTone: 'pre-filter',
      filterPercent: [100, 34, 32, 28, 22, 18],
      filterHealth: ['alert', 'healthy', 'healthy', 'healthy', 'healthy', 'healthy']
    }
  };

  var filterShortNames = {
    'pre-filter': 'Pre',
    'sediment-filter': 'Sediment',
    'pre-carbon-filter': 'Pre-Carb',
    'post-carbon-filter': 'Post-Carb',
    'uf-membrane': 'UF',
    'uv-filter': 'UV'
  };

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
    return ui && ui.formatINR
      ? ui.formatINR(amount)
      : '₹' + Number(amount).toLocaleString('en-IN');
  }

  function createIcons() {
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function showToast(message) {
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
    }, 2800);
  }

  function stageData() {
    return catalog && Array.isArray(catalog.sixStageFilters)
      ? catalog.sixStageFilters
      : [];
  }

  function renderScenarioTabs() {
    var root = document.querySelector('[data-pl-preview-tabs]');
    if (!root) {
      return;
    }
    root.innerHTML = Object.keys(scenarios).map(function (key) {
      var scenario = scenarios[key];
      var selected = key === activeScenario;
      return '<button class="pl-preview-tab" id="pl-preview-tab-' + escapeHtml(key) + '" type="button" role="tab" data-pl-preview-scenario="' + escapeHtml(key) + '" aria-selected="' + String(selected) + '" tabindex="' + (selected ? '0' : '-1') + '" aria-controls="pl-preview-panel">' + escapeHtml(scenario.label) + '</button>';
    }).join('');
  }

  function compactCapacity(stage) {
    var value = Number(stage.ratedLifeLitres) / 1000;
    return Number.isInteger(value) ? value + 'k' : value.toFixed(1) + 'k';
  }

  function renderScenarioPanel() {
    var root = document.querySelector('[data-pl-preview-panel]');
    var scenario = scenarios[activeScenario];
    if (!root || !scenario) {
      return;
    }
    var filters = stageData();
    var filterBars = filters.map(function (filter, index) {
      var percent = scenario.filterPercent[index] || 0;
      var health = scenario.filterHealth[index] || 'healthy';
      var shortName = filterShortNames[filter.id] || filter.name;
      return '<div class="pl-preview-filter" data-health="' + escapeHtml(health) + '">' +
        '<div class="pl-preview-filter-top"><strong>' + escapeHtml(shortName) + '</strong><span>' + escapeHtml(compactCapacity(filter)) + '</span></div>' +
        '<div class="pl-preview-meter" role="progressbar" aria-label="' + escapeHtml(filter.name + ' filter health') + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + percent + '"><span style="width:' + percent + '%"></span></div>' +
      '</div>';
    }).join('');
    root.setAttribute('aria-labelledby', 'pl-preview-tab-' + activeScenario);
    root.innerHTML =
      '<div class="pl-preview-status" data-scenario="' + escapeHtml(scenario.statusTone) + '" role="status" aria-live="polite"><i data-lucide="' + escapeHtml(scenario.icon) + '" aria-hidden="true"></i><span>' + escapeHtml(scenario.status) + '</span></div>' +
      '<div class="pl-preview-kpis">' +
        '<div class="pl-preview-kpi"><span>TDS Quality</span><strong>' + escapeHtml(scenario.tds) + '</strong></div>' +
        '<div class="pl-preview-kpi"><span>Pump Status</span><strong>Pump Running</strong></div>' +
        '<div class="pl-preview-kpi"><span>Today’s Usage</span><strong>18.4 L</strong></div>' +
        '<div class="pl-preview-kpi"><span>Flow Rate</span><strong>1.2 L/min</strong></div>' +
      '</div>' +
      '<div class="pl-preview-filters-heading"><span>6-Stage Filter Health</span><small>Individual lifecycle gauges</small></div>' +
      '<div class="pl-preview-filter-grid">' + filterBars + '</div>' +
      '<div class="pl-preview-caption"><span>Real-time preview of the live PureLee customer portal</span><a href="smart-purifier.html">Launch Portal →</a></div>';
    createIcons();
  }

  function setScenario(key, focusTab) {
    if (!Object.prototype.hasOwnProperty.call(scenarios, key)) {
      return false;
    }
    activeScenario = key;
    renderScenarioTabs();
    renderScenarioPanel();
    if (focusTab) {
      var tab = document.querySelector('[data-pl-preview-scenario="' + key + '"]');
      if (tab) {
        tab.focus();
      }
    }
    return true;
  }

  function specialtyProducts() {
    if (!catalog) {
      return [];
    }
    var uv = catalog.getByCategory('uv');
    var commercial = catalog.getByCategory('commercial');
    if (activeSpecialty === 'uv') {
      return uv;
    }
    if (activeSpecialty === 'commercial') {
      return commercial;
    }
    return uv.concat(commercial);
  }

  function renderSpecialtyTabs() {
    var root = document.querySelector('[data-pl-specialty-tabs]');
    if (!root) {
      return;
    }
    var tabs = [
      { id: 'all', label: 'All Specialty' },
      { id: 'uv', label: 'UV Purifiers' },
      { id: 'commercial', label: 'Commercial RO (25–50+ LPH)' }
    ];
    root.innerHTML = tabs.map(function (tab) {
      return '<button class="pl-specialty-tab" type="button" data-pl-specialty-filter="' + tab.id + '" aria-pressed="' + String(activeSpecialty === tab.id) + '">' + escapeHtml(tab.label) + '</button>';
    }).join('');
  }

  function whatsappUrl(message) {
    return 'https://wa.me/917008804323?text=' + encodeURIComponent(message);
  }

  function productUrl(product) {
    return product.slug
      ? 'product.html?slug=' + encodeURIComponent(product.slug)
      : 'product.html?id=' + encodeURIComponent(product.id);
  }

  function productQuoteMessage(product) {
    var rate = product.specs && product.specs.purificationRate;
    var capacity = typeof rate === 'number' && Number.isFinite(rate)
      ? rate + ' LPH'
      : typeof rate === 'string' && rate.trim()
        ? rate
        : 'capacity to be confirmed after site assessment (25–50+ LPH options)';
    return 'Hi PureLee, I would like a commercial quote for ' + product.name +
      ' (SKU: ' + product.sku + '), capacity: ' + capacity + '.';
  }

  function productSpecsChips(product) {
    var chips = [];
    if (product.specs && product.specs.purificationRate) {
      chips.push(String(product.specs.purificationRate));
    } else if (product.category === 'commercial') {
      chips.push('Site-configured capacity');
    } else if (product.category === 'uv') {
      chips.push('For suitable low-TDS sources');
    }
    if (product.specs && product.specs.technology) {
      chips.push(product.specs.technology);
    }
    if (product.category === 'commercial') {
      chips.push('Site assessment');
    } else if (product.category === 'uv') {
      chips.push('No RO required');
    }
    return chips.map(function (chip) {
      return '<span class="pl-specialty-spec-chip">' + escapeHtml(chip) + '</span>';
    }).join('');
  }

  function productCard(product) {
    var isCommercial = product.category === 'commercial';
    var badge = isCommercial ? 'Commercial Grade' : 'UV Protection';
    var icon = isCommercial ? 'factory' : 'sun';
    var image = product.images && product.images.primary || '';
    var alt = product.images && product.images.alt || product.name;
    var accent = product.visualAccent || 'linear-gradient(135deg, #E0F5FE, #FFFFFF)';
    var discount = catalog.getDiscountPercent(product);
    var mrp = Number(product.mrp);
    var price = Number(product.price);

    return '<article class="pl-specialty-card" data-specialty-card="' + escapeHtml(product.id) + '">' +
      '<div class="pl-specialty-visual" style="--specialty-accent:' + escapeHtml(accent) + '">' +
        '<span class="pl-specialty-badge">' + escapeHtml(badge) + '</span>' +
        '<a class="pl-specialty-image-link" href="' + escapeHtml(productUrl(product)) + '" aria-label="' + escapeHtml('View details for ' + product.name) + '"><img src="' + escapeHtml(image) + '" alt="' + escapeHtml(alt) + '" loading="lazy" decoding="async"/></a>' +
        '<span class="pl-specialty-icon"><i data-lucide="' + escapeHtml(icon) + '" aria-hidden="true"></i></span>' +
      '</div>' +
      '<div class="pl-specialty-card-body">' +
        '<h3><a href="' + escapeHtml(productUrl(product)) + '">' + escapeHtml(product.name) + '</a></h3>' +
        '<p class="pl-specialty-card-description">' + escapeHtml(product.shortDesc || product.specs.technology || '') + '</p>' +
        '<div class="pl-specialty-specs">' + productSpecsChips(product) + '</div>' +
        '<div class="pl-specialty-pricing">' +
          '<strong class="pl-specialty-price">' + escapeHtml(formatPrice(price)) + '</strong>' +
          (Number.isFinite(mrp) && mrp >= price ? '<span class="pl-specialty-mrp">' + escapeHtml(formatPrice(mrp)) + '</span>' : '') +
          (discount > 0 ? '<span class="pl-specialty-saving">' + discount + '% OFF</span>' : '') +
        '</div>' +
        '<div class="pl-specialty-actions">' +
          '<button class="pl-btn pl-btn-primary" type="button" data-pl-specialty-cart="' + escapeHtml(product.id) + '"><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart</button>' +
          '<button class="pl-btn pl-btn-outline" type="button" data-pl-specialty-specs="' + escapeHtml(product.id) + '"><i data-lucide="scan-search" aria-hidden="true"></i>Quick View</button>' +
          '<button class="pl-compare-btn" type="button" data-pl-compare-toggle="' + escapeHtml(product.id) + '" aria-pressed="false"><i data-lucide="scale" aria-hidden="true"></i><span data-pl-compare-label>Compare</span></button>' +
          '<a class="pl-btn pl-btn-outline" href="' + escapeHtml(productUrl(product)) + '">View Details <span aria-hidden="true">→</span></a>' +
          (isCommercial ? '<a class="pl-btn pl-btn-whatsapp" href="' + escapeHtml(whatsappUrl(productQuoteMessage(product))) + '" target="_blank" rel="noopener noreferrer"><i data-lucide="message-circle" aria-hidden="true"></i>Get Commercial Quote</a>' : '') +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderSpecialtyCards() {
    var root = document.querySelector('[data-pl-specialty-grid]');
    if (!root) {
      return;
    }
    var products = specialtyProducts();
    root.innerHTML = products.length
      ? products.map(productCard).join('')
      : '<p class="pl-specialty-empty">No products are currently listed in this specialty. Contact PureLee to discuss an appropriate solution.</p>';
    createIcons();
    if (window.PureLeeCompare) {
      window.PureLeeCompare.syncButtons();
    }
  }

  function setSpecialtyFilter(filter) {
    if (['all', 'uv', 'commercial'].indexOf(filter) === -1) {
      return false;
    }
    activeSpecialty = filter;
    renderSpecialtyTabs();
    renderSpecialtyCards();
    return true;
  }

  function fallbackAddToCart(product, button) {
    var storage = ui && ui.storage;
    if (!storage) {
      showToast('Cart storage is unavailable. Please contact PureLee to order.');
      return false;
    }
    var cart = storage.get('pl_cart', []);
    if (!Array.isArray(cart)) {
      cart = [];
    }
    var existing = cart.filter(function (item) {
      return item && item.id === product.id;
    })[0];
    if (existing) {
      existing.qty = (Number(existing.qty || existing.quantity) || 0) + 1;
      existing.quantity = existing.qty;
    } else {
      cart.push({ id: product.id, qty: 1, quantity: 1, addedAt: new Date().toISOString() });
    }
    if (!storage.set('pl_cart', cart)) {
      showToast('Cart could not be saved. Please contact PureLee to order.');
      return false;
    }
    window.dispatchEvent(new CustomEvent('purelee:cart-updated', {
      detail: { productId: product.id }
    }));
    showToast(product.shortName + ' added to your cart.');
    if (button) {
      button.textContent = 'Added ✓';
      button.disabled = true;
      window.setTimeout(function () {
        if (button.isConnected) {
          button.disabled = false;
          button.innerHTML = '<i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart';
          createIcons();
        }
      }, 1400);
    }
    return true;
  }

  function exploreSmartModels() {
    var smartPill = document.querySelector('[data-category="smart-ro"]');
    if (smartPill) {
      smartPill.click();
    }
    var products = document.getElementById('products');
    if (products) {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', '#products');
      }
      var reducedMotion = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      products.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }
  }

  function initialize() {
    var preview = document.querySelector('[data-pl-portal-preview]');
    var specialty = document.querySelector('[data-pl-specialty]');
    if (!catalog) {
      if (preview) {
        preview.textContent = 'The Smart Portal preview is temporarily unavailable.';
      }
      if (specialty) {
        specialty.textContent = 'Product listings are temporarily unavailable. Please contact PureLee.';
      }
      console.error('PureLee product catalog is unavailable; IoT and specialty showcases could not be initialized.');
      return;
    }

    renderScenarioTabs();
    renderScenarioPanel();
    renderSpecialtyTabs();
    renderSpecialtyCards();

    var smartModelsLink = document.querySelector('[data-pl-explore-smart]');
    if (smartModelsLink) {
      smartModelsLink.addEventListener('click', function (event) {
        event.preventDefault();
        exploreSmartModels();
      });
    }

    if (preview) {
      preview.addEventListener('click', function (event) {
        var tab = event.target.closest('[data-pl-preview-scenario]');
        if (tab) {
          setScenario(tab.getAttribute('data-pl-preview-scenario'));
        }
      });
      preview.addEventListener('keydown', function (event) {
        if (!event.target.matches('[data-pl-preview-scenario]')) {
          return;
        }
        var keys = Object.keys(scenarios);
        var index = keys.indexOf(event.target.getAttribute('data-pl-preview-scenario'));
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
          var nextIndex = (index + (event.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length;
          setScenario(keys[nextIndex], true);
        }
      });
    }

    if (specialty) {
      specialty.addEventListener('click', function (event) {
        var filterButton = event.target.closest('[data-pl-specialty-filter]');
        var cartButton = event.target.closest('[data-pl-specialty-cart]');
        var specsButton = event.target.closest('[data-pl-specialty-specs]');

        if (filterButton) {
          setSpecialtyFilter(filterButton.getAttribute('data-pl-specialty-filter'));
        } else if (cartButton) {
          var product = catalog.getById(cartButton.getAttribute('data-pl-specialty-cart'));
          if (!product) {
            showToast('This product is no longer available.');
          } else if (window.PureLeeHomeProducts && typeof window.PureLeeHomeProducts.addToCart === 'function') {
            window.PureLeeHomeProducts.addToCart(product.id, cartButton);
          } else {
            fallbackAddToCart(product, cartButton);
          }
        } else if (specsButton) {
          var selectedProduct = catalog.getById(specsButton.getAttribute('data-pl-specialty-specs'));
          if (selectedProduct && window.PureLeeQuickView &&
            typeof window.PureLeeQuickView.open === 'function') {
            window.PureLeeQuickView.open(selectedProduct.id);
          } else {
            showToast('Product specifications are temporarily unavailable. Contact PureLee for details.');
          }
        }
      });
    }
  }

  window.PureLeeIotCommercial = {
    setScenario: setScenario,
    setSpecialtyFilter: setSpecialtyFilter,
    exploreSmartModels: exploreSmartModels
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
