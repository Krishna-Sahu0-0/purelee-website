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
  var collapsed = window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
  var stickyObserver = null;
  var trayResizeObserver = null;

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

  function renderTraySlot(product, index, ids) {
    if (product) {
      var image = product.images && product.images.primary;
      return '<div class="pl-compare-slot is-filled">' +
        '<a href="' + escapeHtml(productUrl(product)) + '" class="pl-compare-slot-product">' +
          (image ? '<img src="' + escapeHtml(image) + '" alt="" loading="lazy" decoding="async"/>' : '<span class="pl-compare-slot-placeholder" aria-hidden="true"></span>') +
          '<span>' + escapeHtml(product.shortName || product.name) + '</span>' +
        '</a>' +
        '<button type="button" class="pl-compare-slot-remove" data-compare-remove="' +
          escapeHtml(product.id) + '" aria-label="' + escapeHtml('Remove ' + product.name) + '">×</button>' +
      '</div>';
    }
    var nextIds = ids.slice();
    return '<a class="pl-compare-slot is-empty" href="' + escapeHtml(compareUrl(nextIds)) +
      '" aria-label="Add purifier to compare"><span aria-hidden="true">+</span><span>Add purifier</span></a>';
  }

  function updateOverlaySpacing() {
    if (!tray) {
      return;
    }
    var visible = !tray.hidden;
    document.body.classList.toggle('has-compare-tray', visible);
    if (visible) {
      var trayHeight = Math.ceil(tray.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--pl-compare-tray-height', trayHeight + 'px');
    } else {
      document.documentElement.style.removeProperty('--pl-compare-tray-height');
    }
  }

  function syncStickyBar() {
    var sticky = document.querySelector('.pl-sticky-buy');
    var isVisible = Boolean(sticky && !sticky.hidden);
    document.body.classList.toggle('has-sticky-buy-visible', isVisible);
    if (sticky) {
      sticky.classList.toggle('is-visible', isVisible);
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
    tray.innerHTML = '<button class="pl-compare-tray-toggle" type="button" data-compare-collapse aria-expanded="false">' +
      '<i data-lucide="scale" aria-hidden="true"></i><span data-compare-count>Compare (0/3)</span>' +
      '<i class="pl-compare-tray-chevron" data-lucide="chevron-up" aria-hidden="true"></i></button>' +
      '<div class="pl-compare-tray-content" data-compare-tray-content>' +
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
    if (window.ResizeObserver) {
      trayResizeObserver = new window.ResizeObserver(updateOverlaySpacing);
      trayResizeObserver.observe(tray);
    }
    var sticky = document.querySelector('.pl-sticky-buy');
    if (sticky && window.MutationObserver) {
      stickyObserver = new MutationObserver(syncStickyBar);
      stickyObserver.observe(sticky, { attributes: true, attributeFilter: ['hidden'] });
    }
    syncStickyBar();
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
    tray.hidden = ids.length === 0;
    var count = tray.querySelector('[data-compare-count]');
    var countLabel = 'Compare (' + ids.length + '/' + maxItems + ')';
    if (count) {
      count.textContent = countLabel;
    }
    var toggleButton = tray.querySelector('[data-compare-collapse]');
    var mobile = window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
    tray.classList.toggle('is-collapsed', mobile && collapsed);
    if (toggleButton) {
      toggleButton.setAttribute('aria-expanded', String(!mobile || !collapsed));
    }
    var slots = tray.querySelector('[data-compare-tray-slots]');
    if (slots) {
      slots.innerHTML = [0, 1, 2].map(function (index) {
        return renderTraySlot(index < ids.length ? productFor(ids[index]) : null, index, ids);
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
    updateOverlaySpacing();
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

  function renderProductHeader(product, lowestPrice, bestSaving) {
    var image = product.images && product.images.primary;
    var discount = catalog.getDiscountPercent(product);
    return '<article class="pl-compare-product-card">' +
      '<button class="pl-compare-remove" type="button" data-compare-remove="' +
        escapeHtml(product.id) + '" aria-label="' + escapeHtml('Remove ' + product.name) + '">×</button>' +
      '<a class="pl-compare-product-link" href="' + escapeHtml(productUrl(product)) + '">' +
        (image
          ? '<img class="pl-compare-product-image" src="' + escapeHtml(image) + '" alt="' +
            escapeHtml(product.images.alt || product.name) + '" loading="lazy" decoding="async"/>'
          : '<span class="pl-compare-product-image is-placeholder" aria-hidden="true"></span>') +
        '<span class="pl-compare-product-name">' + escapeHtml(product.name) + '</span>' +
      '</a>' +
      '<div class="pl-compare-product-badges">' + compareBadges(product, lowestPrice, bestSaving) +
        (discount ? '<span class="pl-compare-badge is-discount">' + discount + '% OFF</span>' : '') +
      '</div>' +
      '<p class="pl-compare-product-price">' + escapeHtml(formatINR(product.price)) + '</p>' +
      (Number(product.mrp) > Number(product.price)
        ? '<p class="pl-compare-product-mrp">MRP <del>' + escapeHtml(formatINR(product.mrp)) + '</del></p>'
        : '') +
      '<button class="pl-btn pl-btn-primary pl-compare-add-cart" type="button" data-compare-cart="' +
        escapeHtml(product.id) + '"><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart</button>' +
    '</article>';
  }

  function renderRow(row, products, slotCount, differs) {
    var filteredOut = differenceOnly && products.length > 1 && !differs;
    var cells = products.map(function (product) {
      return '<div class="pl-compare-cell">' + escapeHtml(row.value(product)) + '</div>';
    }).join('');
    for (var index = products.length; index < slotCount; index += 1) {
      cells += '<div class="pl-compare-cell is-empty" aria-hidden="true">Pick another purifier</div>';
    }
    return '<div class="pl-compare-row' + (differs ? ' is-different' : '') +
      (filteredOut ? ' is-filtered-out' : '') + '" data-compare-row data-different="' +
      String(differs) + '" aria-hidden="' + String(filteredOut) +
      (filteredOut ? '" inert>' : '">') +
      '<div class="pl-compare-row-label">' + escapeHtml(row.label) + '</div>' +
      '<div class="pl-compare-values" style="--pl-compare-slot-count:' + slotCount + '">' +
        cells +
      '</div>' +
    '</div>';
  }

  function renderMatrix(ids) {
    var products = ids.map(productFor).filter(isComparable);
    if (!products.length) {
      return renderEmptyState();
    }
    var slotCount = Math.min(maxItems, products.length + (products.length < maxItems ? 1 : 0));
    var prices = products.map(function (product) {
      return Number(product.price);
    }).filter(Number.isFinite);
    var lowestPrice = prices.length ? Math.min.apply(Math, prices) : -1;
    var savings = products.map(productSavings);
    var bestSaving = savings.length ? Math.max.apply(Math, savings) : 0;
    var headerCells = products.map(function (product) {
      return renderProductHeader(product, lowestPrice, bestSaving);
    }).join('');
    if (products.length < maxItems) {
      headerCells += '<div class="pl-compare-add-slot">' +
        '<span class="pl-compare-add-slot-icon" aria-hidden="true">+</span>' +
        '<strong>' + (products.length === 1 ? 'Pick a 2nd purifier to compare' : 'Add a purifier') + '</strong>' +
        renderPicker(ids, 'Add a purifier to compare') +
      '</div>';
    }
    var sections = comparisonRows().map(function (group) {
      var rows = group.rows.map(function (row) {
        return renderRow(row, products, slotCount, rowDiffers(row, products));
      }).join('');
      return '<section class="pl-compare-group" aria-labelledby="compare-group-' +
        escapeHtml(group.section.toLowerCase().replace(/[^a-z0-9]+/g, '-')) + '">' +
        '<h2 id="compare-group-' + escapeHtml(group.section.toLowerCase().replace(/[^a-z0-9]+/g, '-')) +
          '" class="pl-compare-group-title">' + escapeHtml(group.section) + '</h2>' + rows +
      '</section>';
    }).join('');
    return '<div class="pl-compare-matrix" style="--pl-compare-slot-count:' + slotCount + '">' +
      '<div class="pl-compare-product-headers">' +
        '<div class="pl-compare-header-label"><span>Compare features</span></div>' +
        headerCells +
      '</div>' +
      '<div class="pl-compare-groups">' + sections + '</div>' +
      (differenceOnly && products.length > 1
        ? '<p class="pl-compare-no-differences" data-compare-no-differences hidden>No differing specifications found for these models.</p>'
        : '') +
    '</div>';
  }

  function syncExpertLink(products) {
    var link = document.querySelector('[data-compare-expert]');
    if (!link) {
      return;
    }
    var choices = products.map(function (product) {
      return product.name + ' (' + formatINR(product.price) + ')';
    });
    var text = choices.length
      ? 'Hi PureLee, please help me compare ' + choices.join(' vs ') + '.'
      : 'Hi PureLee, please help me choose a water purifier.';
    link.href = 'https://wa.me/917008804323?text=' + encodeURIComponent(text);
  }

  function renderComparePage() {
    compareRoot = document.querySelector('[data-compare-root]');
    if (!compareRoot) {
      return;
    }
    var ids = getIds();
    var products = ids.map(productFor).filter(isComparable);
    compareRoot.innerHTML = renderMatrix(ids);
    var switchButton = document.querySelector('[data-compare-differences]');
    if (switchButton) {
      switchButton.setAttribute('aria-checked', String(differenceOnly));
      switchButton.classList.toggle('is-on', differenceOnly);
    }
    var noDifferences = document.querySelector('[data-compare-no-differences]');
    if (noDifferences) {
      var rows = Array.prototype.slice.call(compareRoot.querySelectorAll('[data-compare-row]'));
      noDifferences.hidden = !differenceOnly || rows.some(function (row) {
        return row.getAttribute('data-different') === 'true';
      });
    }
    syncExpertLink(products);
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
      toggle(toggleButton.getAttribute('data-pl-compare-toggle'));
      return;
    }
    var removeButton = target.closest('[data-compare-remove]');
    if (removeButton) {
      remove(removeButton.getAttribute('data-compare-remove'));
      return;
    }
    if (target.closest('[data-compare-clear]')) {
      clear();
      return;
    }
    if (target.closest('[data-compare-collapse]')) {
      collapsed = !collapsed;
      renderTray();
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
      add(target.value);
      target.value = '';
    }
  }

  function init() {
    if (!catalog || !ui || !ui.storage) {
      showToast('Product comparison is unavailable. Please refresh the page.');
      return;
    }
    currentIds = normalizeIds(ui.storage.get(storageKey, []));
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
    window.addEventListener('resize', function () {
      var mobile = window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
      if (!mobile) {
        collapsed = false;
      } else if (tray && !tray.classList.contains('is-collapsed')) {
        collapsed = true;
      }
      renderTray();
    });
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
