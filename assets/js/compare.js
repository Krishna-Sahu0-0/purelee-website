(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var storageKey = 'pl_compare';
  var maxItems = 3;
  var maxMessage = 'You can compare up to 3 purifiers at once. Remove one from the tray to add another.';
  var currentIds = [];
  var tray = null;
  var compareRoot = null;
  var differenceOnly = false;
  var mobileTray = window.matchMedia('(max-width: 900px)');
  var collapsed = true;
  var lastCompareTrigger = null;
  var compareHeadingObserver = null;

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function productFor(id) {
    return catalog && typeof catalog.getById === 'function' ? catalog.getById(id) : null;
  }

  function isComparable(product) {
    return Boolean(product && product.id && product.category !== 'spares');
  }

  function normalizeIds(ids) {
    if (!Array.isArray(ids)) {
      return [];
    }
    var normalized = [];
    ids.forEach(function (id) {
      var value = typeof id === 'string' ? id.trim() : '';
      var product = value ? productFor(value) : null;
      if (isComparable(product) && normalized.indexOf(product.id) === -1 &&
        normalized.length < maxItems) {
        normalized.push(product.id);
      }
    });
    return normalized;
  }

  function formatINR(amount) {
    var value = Number(amount);
    if (!Number.isFinite(value)) {
      return 'Not specified';
    }
    if (ui && typeof ui.formatINR === 'function') {
      return ui.formatINR(value);
    }
    return '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value);
  }

  function showToast(message) {
    if (window.PureLeeNav && typeof window.PureLeeNav.showToast === 'function') {
      window.PureLeeNav.showToast(message);
      return;
    }
    var toast = document.querySelector('[data-pl-nav-toast]');
    if (toast) {
      toast.textContent = message;
      toast.classList.add('is-visible');
      window.setTimeout(function () {
        toast.classList.remove('is-visible');
      }, 3000);
    }
  }

  function productUrl(product) {
    return product && product.slug
      ? 'product.html?slug=' + encodeURIComponent(product.slug)
      : 'shop.html#products';
  }

  function getIds() {
    return currentIds.slice();
  }

  function setIds(ids) {
    currentIds = normalizeIds(ids);
    if (ui && ui.storage && !ui.storage.set(storageKey, currentIds)) {
      showToast('Your comparison list could not be saved in this browser.');
    }
    window.dispatchEvent(new CustomEvent('purelee:compare-updated', {
      detail: { ids: currentIds.slice() }
    }));
    return getIds();
  }

  function has(id) {
    return currentIds.indexOf(id) !== -1;
  }

  function pulseTray() {
    if (!tray) {
      return;
    }
    tray.classList.remove('is-pulsing');
    void tray.offsetWidth;
    tray.classList.add('is-pulsing');
    window.setTimeout(function () {
      if (tray) {
        tray.classList.remove('is-pulsing');
      }
    }, 800);
  }

  function add(id) {
    var product = productFor(id);
    if (!isComparable(product)) {
      return false;
    }
    if (has(product.id)) {
      return true;
    }
    if (currentIds.length >= maxItems) {
      showToast(maxMessage);
      pulseTray();
      return false;
    }
    setIds(currentIds.concat(product.id));
    return true;
  }

  function remove(id) {
    if (!has(id)) {
      return false;
    }
    setIds(currentIds.filter(function (itemId) {
      return itemId !== id;
    }));
    return true;
  }

  function toggle(id) {
    return has(id) ? remove(id) : add(id);
  }

  function clear() {
    if (!currentIds.length) {
      return;
    }
    setIds([]);
  }

  function syncButtons() {
    var buttons = document.querySelectorAll('[data-pl-compare-toggle]');
    buttons.forEach(function (button) {
      var id = button.getAttribute('data-pl-compare-toggle');
      var product = productFor(id);
      var comparable = isComparable(product);
      var active = comparable && has(id);
      var label = button.querySelector('[data-pl-compare-label]');
      var labelText = active ? 'Comparing ✓' : 'Compare';
      button.hidden = !comparable;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-label', active
        ? labelText + ' ' + product.name + ', remove from comparison'
        : 'Compare ' + (product ? product.name : 'purifier'));
      if (label && label.textContent !== labelText) {
        label.textContent = labelText;
      }
    });
  }

  function encodedIds(ids) {
    return ids.map(encodeURIComponent).join(',');
  }

  function compareUrl(ids) {
    return 'compare.html' + (ids.length ? '?ids=' + encodedIds(ids) : '');
  }

  function updateCompareUrl() {
    if (!document.body.classList.contains('pl-compare-page')) {
      return;
    }
    var params = new URLSearchParams(window.location.search);
    params.delete('ids');
    if (currentIds.length) {
      params.set('ids', currentIds.join(','));
    }
    var query = params.toString();
    window.history.replaceState(null, '', window.location.pathname +
      (query ? '?' + query : '') + window.location.hash);
  }

  function renderTraySlot(product, ids) {
    if (product) {
      var image = product.images && product.images.primary;
      return '<div class="pl-compare-slot is-filled">' +
        '<a href="' + escapeHtml(productUrl(product)) + '" class="pl-compare-slot-product" aria-label="' +
          escapeHtml(product.name) + '">' +
          (image ? '<img src="' + escapeHtml(image) + '" alt="" loading="lazy" decoding="async"/>' : '<i class="pl-compare-slot-placeholder" data-lucide="' + escapeHtml(product.visualIcon || 'droplets') + '" aria-hidden="true"></i>') +
          '<span class="pl-compare-slot-name"><strong>' + escapeHtml(product.shortName || product.name) + '</strong>' +
          (product.colorName ? '<small>' + escapeHtml(product.colorName) + '</small>' : '') + '</span>' +
        '</a>' +
        '<button type="button" class="pl-compare-slot-remove" data-compare-remove="' +
          escapeHtml(product.id) + '" aria-label="' + escapeHtml('Remove ' + product.name) + '">×</button>' +
      '</div>';
    }
    return '<a class="pl-compare-slot is-empty" href="' + escapeHtml(compareUrl(ids)) +
      '" aria-label="Add purifier to compare"><span aria-hidden="true">+</span><span>Add purifier</span></a>';
  }

  function syncTrayMode() {
    if (!tray) return;
    var toggleButton = tray.querySelector('[data-compare-collapse]');
    var focused = document.activeElement;
    var isCollapsed = mobileTray.matches && collapsed;
    tray.classList.toggle('is-collapsed', isCollapsed);
    toggleButton.setAttribute('aria-expanded', String(!isCollapsed));
    if (!mobileTray.matches && focused === toggleButton) {
      tray.querySelector('[data-compare-now]').focus({ preventScroll: true });
    } else if (isCollapsed && focused !== toggleButton && tray.contains(focused)) {
      toggleButton.focus({ preventScroll: true });
    }
  }

  function ensureTray() {
    if (tray || document.body.classList.contains('pl-compare-page')) {
      return;
    }
    tray = document.createElement('section');
    tray.className = 'pl-compare-tray';
    tray.setAttribute('aria-label', 'Purifier comparison tray');
    tray.hidden = true;
    tray.innerHTML = '<button class="pl-compare-tray-toggle" type="button" data-compare-collapse aria-controls="compare-tray-content" aria-expanded="false">' +
      '<i data-lucide="scale" aria-hidden="true"></i><span data-compare-count>Compare (0/3)</span>' +
      '<i class="pl-compare-tray-chevron" data-lucide="chevron-up" aria-hidden="true"></i></button>' +
      '<div class="pl-compare-tray-content" id="compare-tray-content" data-compare-tray-content>' +
        '<div class="pl-compare-tray-slots" data-compare-tray-slots></div>' +
        '<div class="pl-compare-tray-actions">' +
          '<a class="pl-btn pl-btn-aqua" data-compare-now href="compare.html">Compare Now (0/3)</a>' +
          '<button class="pl-btn pl-btn-ghost" type="button" data-compare-clear>Clear</button>' +
        '</div>' +
      '</div>';
    var floatingTools = document.querySelector('.pl-floating-tools');
    if (floatingTools && floatingTools.parentNode) {
      floatingTools.parentNode.insertBefore(tray, floatingTools);
    } else {
      document.body.appendChild(tray);
    }
    if (window.lucide) {
      window.lucide.createIcons();
    }
    ui.measureLayer(tray, '--pl-compare-tray-height');
    tray.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && mobileTray.matches && !collapsed) {
        event.preventDefault();
        collapsed = true;
        syncTrayMode();
      }
    });
    tray.addEventListener('focusin', function (event) {
      var slot = event.target.closest('.pl-compare-slot');
      if (slot) {
        slot.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
      }
    });
  }

  function renderTray() {
    if (document.body.classList.contains('pl-compare-page')) {
      return;
    }
    ensureTray();
    if (!tray) {
      return;
    }
    var ids = getIds();
    var focused = tray.contains(document.activeElement) ? document.activeElement : null;
    var removedIndex = Array.from(tray.querySelectorAll('[data-compare-remove]')).indexOf(focused);
    tray.hidden = ids.length === 0;
    document.body.classList.toggle('has-compare-tray', !tray.hidden);
    var count = tray.querySelector('[data-compare-count]');
    var countLabel = 'Compare (' + ids.length + '/' + maxItems + ')';
    if (count) {
      count.textContent = countLabel;
    }
    syncTrayMode();
    var slots = tray.querySelector('[data-compare-tray-slots]');
    if (slots) {
      var products = ids.map(productFor);
      if (ids.length < maxItems) products.push(null);
      slots.style.setProperty('--pl-tray-slot-count', products.length);
      slots.innerHTML = products.map(function (product) {
        return renderTraySlot(product, ids);
      }).join('');
    }
    var compareButton = tray.querySelector('[data-compare-now]');
    if (compareButton) {
      compareButton.href = compareUrl(ids);
      compareButton.textContent = 'Compare Now (' + ids.length + '/' + maxItems + ')';
    }
    if (window.lucide) {
      window.lucide.createIcons();
    }
    if (focused && tray.hidden) ui.modal.restoreFocus(lastCompareTrigger);
    else if (focused && !focused.isConnected) {
      var remaining = tray.querySelectorAll('[data-compare-remove]');
      var next = remaining[Math.min(Math.max(0, removedIndex), remaining.length - 1)] || compareButton;
      next.focus();
    }
  }

  function valueOr(value, fallback) {
    return value === null || value === undefined || value === '' ? fallback : String(value);
  }

  function productSavings(product) {
    var price = Number(product.price);
    var mrp = Number(product.mrp);
    return Number.isFinite(price) && Number.isFinite(mrp) && mrp > price ? mrp - price : 0;
  }

  function comparisonRows() {
    return [
      {
        section: 'Price & Value',
        rows: [
          { key: 'price', label: 'Selling Price', value: function (product) {
            return formatINR(product.price);
          } },
          { key: 'mrp-savings', label: 'MRP & Savings', value: function (product) {
            var discount = catalog.getDiscountPercent(product);
            return formatINR(product.mrp) + ' · Save ' + formatINR(productSavings(product)) +
              (discount ? ' (' + discount + '% OFF)' : '');
          } },
          { key: 'emi', label: 'EMI', value: function (product) {
            var emi = Number(product.emiPerMonth);
            return Number.isFinite(emi) && emi > 0 ? formatINR(emi) + '/month' : 'Not available';
          } }
        ]
      },
      {
        section: 'Smart & Purification Tech',
        rows: [
          { key: 'technology', label: 'Technology', value: function (product) {
            return valueOr(product.specs && product.specs.technology, 'Not specified');
          } },
          { key: 'stages', label: 'Purification Stages', value: function (product) {
            var stages = product.specs && product.specs.stages;
            return Number.isFinite(Number(stages)) && Number(stages) > 0
              ? String(stages) + ' stages'
              : 'Not specified';
          } },
          { key: 'iot', label: 'Smart IoT Cloud Portal', value: function (product) {
            return product.isSmartIoT ? 'Yes — Live TDS & 6-Stage Tracking' : 'Standard';
          } },
          { key: 'copper', label: '3-in-1 Copper + Zinc + Alkaline', value: function (product) {
            return product.category === 'copper-alkaline' ? 'Yes' : 'No';
          } },
          { key: 'filter-tracking', label: '6-Stage Individual Filter Tracking', value: function (product) {
            return product.isSmartIoT
              ? 'Yes — 3,500 L–7,000 L'
              : 'Standard filter service';
          } }
        ]
      },
      {
        section: 'Capacity & Build',
        rows: [
          { key: 'tank', label: 'Storage Tank', field: 'tankCapacity' },
          { key: 'cabinet', label: 'Cabinet Material', field: 'cabinetMaterial' },
          { key: 'tds', label: 'Max Input TDS', field: 'maxInputTds' },
          { key: 'rate', label: 'Purification Rate', field: 'purificationRate' },
          { key: 'power', label: 'Power', field: 'powerConsumption' }
        ].map(function (row) {
          row.value = function (product) {
            return valueOr(product.specs && product.specs[row.field], 'Not specified');
          };
          return row;
        })
      },
      {
        section: 'Ownership & Support',
        rows: [
          { key: 'warranty', label: 'Warranty', field: 'warranty' },
          { key: 'installation', label: 'Installation', field: 'installation' }
        ].map(function (row) {
          row.value = function (product) {
            return valueOr(product.specs && product.specs[row.field], 'Not specified');
          };
          return row;
        }).concat([{
          key: 'finish',
          label: 'Finish / Color',
          value: function (product) {
            return valueOr(product.colorName, 'Standard finish');
          }
        }])
      }
    ];
  }

  function normalizedValue(value) {
    return String(value).trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function rowDiffers(row, products) {
    var values = products.map(function (product) {
      return normalizedValue(row.value(product));
    });
    return values.some(function (value, index) {
      return index > 0 && value !== values[0];
    });
  }

  function selectableProducts(ids) {
    return catalog.getAll().filter(function (product) {
      return isComparable(product) && ids.indexOf(product.id) === -1;
    });
  }

  function renderPicker(ids, label) {
    var options = selectableProducts(ids).map(function (product) {
      return '<option value="' + escapeHtml(product.id) + '">' +
        escapeHtml(product.name) + '</option>';
    }).join('');
    return '<label class="pl-compare-picker-label">' +
      '<span>' + escapeHtml(label || 'Choose a purifier') + '</span>' +
      '<select data-compare-picker aria-label="' + escapeHtml(label || 'Choose a purifier') + '">' +
        '<option value="">+ Add a purifier</option>' + options +
      '</select>' +
    '</label>';
  }

  function renderEmptyState() {
    return '<section class="pl-compare-empty-state">' +
      '<span class="pl-compare-empty-icon"><i data-lucide="scale" aria-hidden="true"></i></span>' +
      '<h2>Start your purifier comparison</h2>' +
      '<p>Add up to three PureLee purifier models, or choose one of the curated matchups above.</p>' +
      renderPicker([], 'Choose a purifier to compare') +
      '<a class="pl-btn pl-btn-outline" href="shop.html#products">Browse all purifiers</a>' +
    '</section>';
  }

  function compareBadges(product, lowestPrice, bestSaving) {
    var badges = [];
    if (Number(product.price) === lowestPrice) {
      badges.push('<span class="pl-compare-badge">Lowest Price</span>');
    }
    if (productSavings(product) > 0 && productSavings(product) === bestSaving) {
      badges.push('<span class="pl-compare-badge is-saving">Best Savings</span>');
    }
    if (product.isSmartIoT) {
      badges.push('<span class="pl-compare-badge is-smart">Smart IoT Cloud</span>');
    }
    return badges.join('');
  }

  function renderProductCard(product, lowestPrice, bestSaving) {
    var image = product.images && product.images.primary;
    var discount = catalog.getDiscountPercent(product);
    return '<article class="pl-compare-product-card">' +
      '<a class="pl-compare-product-link" href="' + escapeHtml(productUrl(product)) + '">' +
        (image
          ? '<img class="pl-compare-product-image" src="' + escapeHtml(image) + '" alt="" loading="lazy" decoding="async"/>'
          : '<i class="pl-compare-product-image is-placeholder" data-lucide="' + escapeHtml(product.visualIcon || 'droplets') + '" aria-hidden="true"></i>') +
        '<span class="pl-compare-product-name">' + escapeHtml(product.name) + '</span>' +
      '</a>' +
      '<div class="pl-compare-product-badges">' + compareBadges(product, lowestPrice, bestSaving) +
        (discount ? '<span class="pl-compare-badge is-discount">' + discount + '% OFF</span>' : '') +
      '</div>' +
      '<p class="pl-compare-product-price">' + escapeHtml(formatINR(product.price)) + '</p>' +
      (Number(product.mrp) > Number(product.price)
        ? '<p class="pl-compare-product-mrp">MRP <del>' + escapeHtml(formatINR(product.mrp)) + '</del></p>'
        : '') +
      '<div class="pl-compare-card-actions"><button class="pl-btn pl-btn-primary pl-compare-add-cart" type="button" data-compare-cart="' +
        escapeHtml(product.id) + '"><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart</button>' +
      '<button class="pl-compare-remove" type="button" data-compare-remove="' +
        escapeHtml(product.id) + '" aria-label="' + escapeHtml('Remove ' + product.name) + '">×</button></div></article>';
  }

  function columnId(product) {
    return 'compare-model-' + product.id;
  }

  function renderRow(row, products, differs) {
    var rowId = 'compare-feature-' + row.key;
    var cells = products.map(function (product) {
      return '<td class="pl-compare-cell" role="cell" headers="' + rowId + ' ' +
        escapeHtml(columnId(product)) + '"><span class="pl-compare-cell-model" aria-hidden="true">' +
        escapeHtml(product.shortName || product.name) + '</span>' +
        '<span>' + escapeHtml(row.value(product)) + '</span></td>';
    }).join('');
    return '<tr class="pl-compare-row' + (differs ? ' is-different' : '') +
      '" role="row" data-compare-row data-different="' + String(differs) + '">' +
      '<th class="pl-compare-row-label" role="rowheader" id="' + rowId + '" scope="row">' +
      escapeHtml(row.label) + '</th>' + cells + '</tr>';
  }

  function renderOverview(ids, products) {
    var prices = products.map(function (product) {
      return Number(product.price);
    }).filter(Number.isFinite);
    var lowestPrice = prices.length ? Math.min.apply(Math, prices) : -1;
    var savings = products.map(productSavings);
    var bestSaving = savings.length ? Math.max.apply(Math, savings) : 0;
    var cards = products.map(function (product) {
      return renderProductCard(product, lowestPrice, bestSaving);
    }).join('');
    return '<div class="pl-compare-overview-tools">' +
      (products.length < maxItems ? renderPicker(ids, 'Add a purifier to compare') : '') +
      '<a class="pl-compare-jump" href="#compare-specifications">Jump to specifications <span aria-hidden="true">↓</span></a></div>' +
      '<div class="pl-compare-overview" style="--pl-compare-slot-count:' + products.length + '">' + cards + '</div>';
  }

  function renderMatrix(products) {
    var filtered = differenceOnly && products.length > 1;
    var columns = products.length + 1;
    var sections = comparisonRows().map(function (group) {
      var rows = group.rows.map(function (row) {
        var differs = rowDiffers(row, products);
        return !filtered || differs ? renderRow(row, products, differs) : '';
      }).join('');
      if (!rows) return '';
      var groupId = 'compare-group-' + group.section.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return '<tbody class="pl-compare-group" role="rowgroup" aria-labelledby="' + groupId + '">' +
        '<tr role="row"><td class="pl-compare-group-heading" role="cell" colspan="' + columns + '"><h3 class="pl-compare-group-title" id="' +
        groupId + '">' + escapeHtml(group.section) + '</h3></td></tr>' + rows + '</tbody>';
    }).join('');
    if (!sections) {
      return '<h2 class="pl-compare-spec-title" id="compare-specifications" tabindex="-1">Specifications</h2>' +
        '<p class="pl-compare-no-differences" data-compare-no-differences>No differing specifications found for these models.</p>';
    }
    var modelHeaders = products.map(function (product) {
      return '<th role="columnheader" scope="col" id="' + escapeHtml(columnId(product)) +
        '" aria-label="' + escapeHtml(product.name) + '">' +
        escapeHtml(product.shortName || product.name) + '</th>';
    }).join('');
    return '<h2 class="pl-compare-spec-title" id="compare-specifications" tabindex="-1">Specifications</h2>' +
      '<table class="pl-compare-matrix" role="table" aria-labelledby="compare-specifications" ' +
      'style="--pl-compare-slot-count:' + products.length + '">' +
      '<thead class="pl-compare-product-headers" role="rowgroup"><tr role="row">' +
      '<th class="pl-compare-header-label" role="columnheader" scope="col">Feature</th>' +
      modelHeaders + '</tr></thead>' + sections + '</table>';
  }

  function fitCompareHeading() {
    var models = compareRoot.querySelector('.pl-compare-product-headers');
    var header = document.querySelector('.pl-header');
    if (models) {
      var combined = models.offsetHeight + (header ? header.offsetHeight : 0);
      models.classList.toggle('can-pin', combined <= window.innerHeight / 4);
    }
  }

  function renderComparePage() {
    compareRoot = document.querySelector('[data-compare-root]');
    if (!compareRoot) {
      return;
    }
    var ids = getIds();
    var products = ids.map(productFor).filter(isComparable);
    compareRoot.innerHTML = products.length ? renderOverview(ids, products) + renderMatrix(products) : renderEmptyState();
    var switchButton = document.querySelector('[data-compare-differences]');
    if (switchButton) {
      var showingDifferences = differenceOnly && products.length > 1;
      switchButton.setAttribute('aria-checked', String(showingDifferences));
      switchButton.classList.toggle('is-on', showingDifferences);
      switchButton.disabled = products.length < 2;
    }
    var status = document.querySelector('[data-compare-status]');
    if (status) {
      status.textContent = products.length
        ? products.length + (products.length === 1 ? ' purifier selected' : ' purifiers selected') +
          (differenceOnly && products.length > 1 ? ' · Showing differences' : '')
        : '';
    }
    if (compareHeadingObserver) {
      compareHeadingObserver.disconnect();
      var models = compareRoot.querySelector('.pl-compare-product-headers');
      if (models) {
        compareHeadingObserver.observe(models);
        var header = document.querySelector('.pl-header');
        if (header) compareHeadingObserver.observe(header);
      }
    }
    fitCompareHeading();
    syncButtons();
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function refreshViews() {
    syncButtons();
    renderTray();
    updateCompareUrl();
    renderComparePage();
  }

  function updateCart(productId) {
    var product = productFor(productId);
    if (!product || !ui || !ui.storage) {
      showToast('Cart storage is unavailable. Please contact PureLee to order.');
      return false;
    }
    var cart = ui.storage.get('pl_cart', []);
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
    if (!ui.storage.set('pl_cart', cart)) {
      showToast('Cart could not be saved in this browser. Please contact PureLee to order.');
      return false;
    }
    window.dispatchEvent(new CustomEvent('purelee:cart-updated'));
    if (window.PureLeeNav && typeof window.PureLeeNav.syncBadges === 'function') {
      window.PureLeeNav.syncBadges();
    }
    showToast(valueOr(product.shortName, product.name) + ' added to your cart.');
    return true;
  }

  function copyShareLink() {
    var link = window.location.href;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(link).then(function () {
        showToast('Comparison link copied.');
      }).catch(function () {
        fallbackCopy(link);
      });
      return;
    }
    fallbackCopy(link);
  }

  function fallbackCopy(text) {
    var field = document.createElement('textarea');
    field.value = text;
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
    } finally {
      field.remove();
    }
    showToast(copied ? 'Comparison link copied.' : 'Copy this link from your browser address bar.');
  }

  function hydrateComparePage() {
    if (!document.body.classList.contains('pl-compare-page')) {
      return;
    }
    var params = new URLSearchParams(window.location.search);
    var queryIds = params.get('ids');
    if (queryIds !== null) {
      setIds(queryIds.split(','));
    } else {
      setIds(ui && ui.storage ? ui.storage.get(storageKey, []) : []);
    }
  }

  function handleDocumentClick(event) {
    var target = event.target instanceof Element ? event.target : event.target.parentElement;
    if (!target) {
      return;
    }
    var toggleButton = target.closest('[data-pl-compare-toggle]');
    if (toggleButton) {
      event.preventDefault();
      lastCompareTrigger = toggleButton;
      toggle(toggleButton.getAttribute('data-pl-compare-toggle'));
      return;
    }
    var removeButton = target.closest('[data-compare-remove]');
    if (removeButton) {
      var removeId = removeButton.getAttribute('data-compare-remove');
      var pageRemove = compareRoot && compareRoot.contains(removeButton);
      var removedIndex = currentIds.indexOf(removeId);
      if (remove(removeId) && pageRemove) {
        var remaining = compareRoot.querySelectorAll('[data-compare-remove]');
        (remaining[Math.min(removedIndex, remaining.length - 1)] ||
          compareRoot.querySelector('[data-compare-picker]'))?.focus();
      }
      return;
    }
    if (target.closest('[data-compare-clear]')) {
      clear();
      return;
    }
    if (target.closest('[data-compare-collapse]')) {
      collapsed = !collapsed;
      syncTrayMode();
      return;
    }
    var presetButton = target.closest('[data-compare-preset]');
    if (presetButton) {
      var presets = {
        'aqua-4070-vs-503': ['pl-aqua-4070-copper', 'pl-503-winner-blue'],
        '500-series': ['pl-501-mirror-black', 'pl-502-premium-grey', 'pl-503-winner-blue'],
        'smart-vs-classic': ['pl-501-mirror-black', 'pl-aqua-edge-7'],
        'uv-commercial': ['pl-uv-uf-purifier', 'pl-commercial-ro-plant']
      };
      setIds(presets[presetButton.getAttribute('data-compare-preset')] || []);
      return;
    }
    if (target.closest('[data-compare-differences]')) {
      differenceOnly = !differenceOnly;
      renderComparePage();
      return;
    }
    var cartButton = target.closest('[data-compare-cart]');
    if (cartButton) {
      updateCart(cartButton.getAttribute('data-compare-cart'));
      return;
    }
    if (target.closest('[data-compare-copy]')) {
      copyShareLink();
    }
  }

  function handleDocumentChange(event) {
    var target = event.target;
    if (target && target.matches('[data-compare-picker]') && target.value) {
      var pagePicker = compareRoot && compareRoot.contains(target);
      if (add(target.value) && pagePicker) {
        compareRoot.querySelector('[data-compare-picker], .pl-compare-jump')?.focus();
      }
      target.value = '';
    }
  }

  function init() {
    if (!catalog || !ui || !ui.storage) {
      showToast('Product comparison is unavailable. Please refresh the page.');
      return;
    }
    currentIds = normalizeIds(ui.storage.get(storageKey, []));
    compareRoot = document.querySelector('[data-compare-root]');
    if (compareRoot) {
      window.addEventListener('resize', fitCompareHeading);
      if (window.ResizeObserver) compareHeadingObserver = new ResizeObserver(fitCompareHeading);
    }
    ensureTray();
    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('change', handleDocumentChange);
    window.addEventListener('purelee:compare-updated', refreshViews);
    if (window.MutationObserver) {
      var pendingSync = false;
      var contentObserver = new MutationObserver(function (records) {
        if (pendingSync || !records.some(function (record) {
          return record.addedNodes && record.addedNodes.length;
        })) {
          return;
        }
        pendingSync = true;
        window.requestAnimationFrame(function () {
          pendingSync = false;
          syncButtons();
        });
      });
      contentObserver.observe(document.body, { childList: true, subtree: true });
    }
    mobileTray.addEventListener('change', syncTrayMode);
    hydrateComparePage();
    refreshViews();
  }

  window.PureLeeCompare = {
    isComparable: isComparable,
    getIds: getIds,
    has: has,
    toggle: toggle,
    add: add,
    remove: remove,
    clear: clear,
    setIds: setIds,
    syncButtons: syncButtons,
    renderTray: renderTray
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
}());
