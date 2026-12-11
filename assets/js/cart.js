(function () {
  'use strict';

  var storageKey = 'pl_cart';
  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var items = [];
  var drawer = null;
  var backdrop = null;
  var drawerIsOpen = false;
  var removedSnapshot = null;
  var removedSnapshotTimeout = 0;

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
    var toast = document.querySelector('[data-pl-nav-toast]');
    if (toast) {
      toast.textContent = message;
      toast.classList.add('is-visible');
    }
  }

  function productFor(id) {
    return catalog && typeof catalog.getById === 'function' ? catalog.getById(id) : null;
  }

  function planFor(id) {
    var plans = catalog && Array.isArray(catalog.amcPlans) ? catalog.amcPlans : [];
    return plans.filter(function (plan) {
      return plan.id === id;
    })[0] || null;
  }

  function itemKey(item) {
    return item.type === 'amc' ? 'amc:' + item.id + ':' + item.billing : item.id;
  }

  function validQuantity(entry) {
    var value = Number(entry.qty);
    if (!Number.isFinite(value) || value <= 0) {
      value = Number(entry.quantity);
    }
    if (!Number.isFinite(value) || value <= 0) {
      return 0;
    }
    return Math.min(10, Math.floor(value));
  }

  function normalizeItems(rawItems) {
    if (!Array.isArray(rawItems)) {
      return [];
    }
    var normalized = [];
    rawItems.forEach(function (entry) {
      if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string') {
        return;
      }
      var qty = validQuantity(entry);
      if (!qty) {
        return;
      }
      var normalizedEntry;
      if (entry.type === 'amc') {
        var plan = planFor(entry.id);
        var billing = entry.billing === '2y' ? '2y' : entry.billing === '1y' ? '1y' : '';
        if (!plan || !billing) {
          return;
        }
        normalizedEntry = {
          id: plan.id,
          qty: qty,
          type: 'amc',
          billing: billing,
          addedAt: typeof entry.addedAt === 'string' ? entry.addedAt : new Date().toISOString()
        };
      } else {
        if (entry.type || !productFor(entry.id)) {
          return;
        }
        normalizedEntry = {
          id: entry.id,
          qty: qty,
          addedAt: typeof entry.addedAt === 'string' ? entry.addedAt : new Date().toISOString()
        };
      }
      var key = itemKey(normalizedEntry);
      var existing = normalized.filter(function (item) {
        return itemKey(item) === key;
      })[0];
      if (existing) {
        existing.qty = Math.min(10, existing.qty + qty);
      } else {
        normalized.push(normalizedEntry);
      }
    });
    return normalized;
  }

  function readItems() {
    var raw = ui && ui.storage ? ui.storage.get(storageKey, []) : [];
    var normalized = normalizeItems(raw);
    if (ui && ui.storage && JSON.stringify(raw) !== JSON.stringify(normalized)) {
      ui.storage.set(storageKey, normalized);
    }
    items = normalized;
    return items;
  }

  function itemPrice(item) {
    if (item.type === 'amc') {
      var plan = planFor(item.id);
      var term = plan && plan.terms.filter(function (candidate) {
        return candidate.durationYears === (item.billing === '2y' ? 2 : 1);
      })[0];
      return term ? { price: term.price, mrp: term.mrp } : { price: 0, mrp: 0 };
    }
    var product = productFor(item.id);
    return product ? { price: Number(product.price) || 0, mrp: Number(product.mrp) || 0 } : { price: 0, mrp: 0 };
  }

  function getDetailedItems() {
    return readItems().map(function (item) {
      if (item.type === 'amc') {
        var plan = planFor(item.id);
        var pricing = itemPrice(item);
        return {
          key: itemKey(item),
          id: item.id,
          type: 'amc',
          billing: item.billing,
          qty: item.qty,
          name: plan.name + ' AMC Plan',
          shortName: plan.name + ' AMC',
          sku: 'AMC-' + plan.id.toUpperCase() + '-' + (item.billing === '2y' ? '2Y' : '1Y'),
          price: pricing.price,
          mrp: pricing.mrp,
          lineTotal: pricing.price * item.qty,
          lineMrp: pricing.mrp * item.qty,
          image: '',
          icon: 'shield-check',
          meta: (item.billing === '2y' ? '2-Year' : '1-Year') + ' billing cycle'
        };
      }
      var product = productFor(item.id);
      if (!product) {
        return null;
      }
      var productPricing = itemPrice(item);
      return {
        key: itemKey(item),
        id: item.id,
        type: product.category === 'spares' ? 'spare' : 'product',
        qty: item.qty,
        name: product.name,
        shortName: product.shortName || product.name,
        sku: product.sku || product.id,
        price: productPricing.price,
        mrp: productPricing.mrp,
        lineTotal: productPricing.price * item.qty,
        lineMrp: productPricing.mrp * item.qty,
        image: product.images && product.images.primary ? product.images.primary : '',
        icon: product.visualIcon || 'droplets',
        link: product.slug ? 'product.html?slug=' + encodeURIComponent(product.slug) : 'product.html?id=' + encodeURIComponent(product.id),
        meta: product.colorName || (product.category === 'spares' ? 'Genuine PureLee spare' : 'PureLee purifier')
      };
    }).filter(Boolean);
  }

  function getTotals() {
    var detailed = getDetailedItems();
    return detailed.reduce(function (totals, item) {
      totals.itemCount += item.qty;
      totals.subtotal += item.lineTotal;
      totals.mrpTotal += item.lineMrp;
      totals.totalSavings += Math.max(0, item.lineMrp - item.lineTotal);
      totals.hasAmc = totals.hasAmc || item.type === 'amc';
      totals.hasSpares = totals.hasSpares || item.type === 'spare';
      totals.hasPurifier = totals.hasPurifier || item.type === 'product';
      return totals;
    }, {
      itemCount: 0,
      subtotal: 0,
      mrpTotal: 0,
      totalSavings: 0,
      hasPurifier: false,
      hasSpares: false,
      hasAmc: false
    });
  }

  function productCartItem(id, qty, options) {
    var product = productFor(id);
    if (!product || (options && options.type && options.type !== 'product')) {
      return null;
    }
    return {
      id: product.id,
      qty: qty,
      addedAt: new Date().toISOString()
    };
  }

  function saveAndRender() {
    if (!ui || !ui.storage || !ui.storage.set(storageKey, items)) {
      notify('Your cart could not be saved in this browser. Please enable storage and try again.');
      return false;
    }
    window.dispatchEvent(new CustomEvent('purelee:cart-updated', {
      detail: { items: items.map(function (item) { return Object.assign({}, item); }) }
    }));
    if (window.PureLeeNav && typeof window.PureLeeNav.syncBadges === 'function') {
      window.PureLeeNav.syncBadges();
    }
    render();
    return true;
  }

  function addItem(id, qty, options) {
    var count = Number(qty == null ? 1 : qty);
    if (!Number.isFinite(count) || count <= 0) {
      count = 1;
    }
    count = Math.min(10, Math.floor(count));
    var item = productCartItem(id, count, options || {});
    if (!item) {
      notify('This product is no longer available.');
      return false;
    }
    readItems();
    var existing = items.filter(function (candidate) {
      return candidate.type !== 'amc' && candidate.id === item.id;
    })[0];
    if (existing) {
      existing.qty = Math.min(10, existing.qty + count);
    } else {
      items.push(item);
    }
    return saveAndRender();
  }

  function addAmc(planId, billing) {
    var plan = planFor(planId);
    var cycle = billing === '2y' ? '2y' : billing === '1y' || billing == null ? '1y' : '';
    if (!plan || !cycle) {
      notify('That AMC plan is not available.');
      return false;
    }
    readItems();
    var existing = items.filter(function (item) {
      return item.type === 'amc' && item.id === plan.id && item.billing === cycle;
    })[0];
    if (existing) {
      existing.qty = Math.min(10, existing.qty + 1);
    } else {
      items.push({
        id: plan.id,
        qty: 1,
        type: 'amc',
        billing: cycle,
        addedAt: new Date().toISOString()
      });
    }
    return saveAndRender();
  }

  function updateQty(key, newQty) {
    var count = Number(newQty);
    if (!Number.isFinite(count)) {
      return false;
    }
    if (count <= 0) {
      return removeItem(key);
    }
    readItems();
    var item = items.filter(function (candidate) {
      return itemKey(candidate) === key || (candidate.type !== 'amc' && candidate.id === key);
    })[0];
    if (!item) {
      return false;
    }
    item.qty = Math.max(1, Math.min(10, Math.floor(count)));
    return saveAndRender();
  }

  function removeItem(key) {
    readItems();
    var removed = items.filter(function (item) {
      return itemKey(item) === key || (item.type !== 'amc' && item.id === key);
    })[0];
    if (!removed) {
      return false;
    }
    var detailed = getDetailedItems().filter(function (item) {
      return item.key === itemKey(removed);
    })[0];
    removedSnapshot = detailed || null;
    window.clearTimeout(removedSnapshotTimeout);
    removedSnapshotTimeout = window.setTimeout(function () {
      removedSnapshot = null;
    }, 2500);
    items = items.filter(function (item) {
      return itemKey(item) !== itemKey(removed);
    });
    if (!saveAndRender()) {
      return false;
    }
    if (removedSnapshot) {
      notify(removedSnapshot.shortName + ' removed from your cart.');
    }
    return true;
  }

  function clear() {
    items = [];
    return saveAndRender();
  }

  function pincodeLabel() {
    var pin = ui && ui.storage ? ui.storage.get('pl_pincode', '') : '';
    pin = typeof pin === 'string' ? pin.trim() : '';
    if (!pin) {
      return '';
    }
    var area = /^76000[1-9]$|^760010$/.test(pin)
      ? 'Berhampur'
      : pin.indexOf('761') === 0
        ? 'Ganjam'
        : /^7[5-7][0-9]{4}$/.test(pin)
          ? 'Odisha'
          : 'India';
    return 'Delivering to ' + pin + ' · ' + area;
  }

  function buildWhatsAppOrderUrl() {
    var detailed = getDetailedItems();
    var totals = getTotals();
    var messageLines = ['Hi PureLee, I would like to place this order:'];
    detailed.forEach(function (item, index) {
      messageLines.push(
        (index + 1) + '. ' + item.name +
        ' (SKU: ' + item.sku +
        (item.type === 'amc' ? ', ' + (item.billing === '2y' ? '2-Year' : '1-Year') + ' plan' : '') +
        '), Qty: ' + item.qty +
        ', Unit: ' + formatPrice(item.price) +
        ', Line total: ' + formatPrice(item.lineTotal)
      );
    });
    var savings = Math.max(0, totals.mrpTotal - totals.subtotal);
    messageLines.push('Items subtotal: ' + formatPrice(totals.subtotal));
    messageLines.push('Total savings: ' + formatPrice(savings));
    messageLines.push('Order total: ' + formatPrice(totals.subtotal));
    var pin = ui && ui.storage ? ui.storage.get('pl_pincode', '') : '';
    if (typeof pin === 'string' && pin.trim()) {
      messageLines.push('Delivery pincode: ' + pin.trim());
    }
    messageLines.push('Please confirm availability, delivery and installation.');
    return 'https://wa.me/917008804323?text=' + encodeURIComponent(messageLines.join('\n'));
  }

  function recommendAmcPlan() {
    var products = items.filter(function (item) {
      return item.type !== 'amc';
    }).map(function (item) {
      return productFor(item.id);
    }).filter(Boolean);
    var plans = catalog && Array.isArray(catalog.amcPlans) ? catalog.amcPlans : [];
    var planId = products.some(function (product) { return product.isSmartIoT; })
      ? 'smart-iot-platinum'
      : 'silver';
    return plans.filter(function (plan) {
      return plan.id === planId;
    })[0] || plans[0] || null;
  }

  function upsellItems() {
    var presentIds = items.filter(function (item) {
      return item.type !== 'amc';
    }).map(function (item) {
      return item.id;
    });
    var suggestions = [];
    function addProduct(product, icon) {
      if (product && presentIds.indexOf(product.id) === -1) {
        suggestions.push({
          id: product.id,
          name: product.shortName || product.name,
          price: Number(product.price) || 0,
          icon: icon || product.visualIcon || 'droplets',
          action: 'product'
        });
        presentIds.push(product.id);
      }
    }
    var totals = getTotals();
    if (totals.hasPurifier) {
      addProduct(productFor('pl-spare-pre-filter-candle'), 'filter');
      var plan = recommendAmcPlan();
      if (plan && !items.some(function (item) { return item.type === 'amc' && item.id === plan.id && item.billing === '1y'; })) {
        var term = plan.terms.filter(function (candidate) { return candidate.durationYears === 1; })[0];
        if (term) {
          suggestions.push({
            id: plan.id,
            name: plan.name + ' AMC · 1 Year',
            price: term.price,
            icon: 'shield-check',
            action: 'amc'
          });
        }
      }
    } else if (totals.hasSpares) {
      addProduct(productFor('pl-spare-6-stage-annual-kit'), 'package-check');
      addProduct(productFor('pl-501-mirror-black'), 'droplets');
    }
    return suggestions.slice(0, 2);
  }

  function itemMarkup(item) {
    var imageMarkup = item.type === 'amc'
      ? '<span class="pl-cart-item-visual" aria-hidden="true"><i data-lucide="shield-check"></i></span>'
      : '<a class="pl-cart-item-visual" href="' + escapeHtml(item.link) + '" aria-label="View ' + escapeHtml(item.name) + '">' +
        (item.image ? '<img src="' + escapeHtml(item.image) + '" alt="" loading="lazy" decoding="async">' : '<i data-lucide="' + escapeHtml(item.icon) + '" aria-hidden="true"></i>') +
        '</a>';
    var title = item.type === 'amc'
      ? '<span class="pl-cart-item-title">' + escapeHtml(item.name) + '</span>'
      : '<a class="pl-cart-item-title" href="' + escapeHtml(item.link) + '">' + escapeHtml(item.name) + '</a>';
    return '<article class="pl-cart-item">' +
      imageMarkup +
      '<div class="pl-cart-item-content">' +
        '<div class="pl-cart-item-title-row">' + title +
          '<button class="pl-cart-remove" type="button" data-pl-cart-remove="' + escapeHtml(item.key) + '" aria-label="Remove ' + escapeHtml(item.name) + '"><i data-lucide="trash-2" aria-hidden="true"></i></button>' +
        '</div>' +
        '<span class="pl-cart-item-meta">' + escapeHtml(item.meta) + ' · SKU ' + escapeHtml(item.sku) + '</span>' +
        '<div class="pl-cart-item-prices"><span>' + formatPrice(item.price) + '</span>' +
          (item.mrp > item.price ? '<del>' + formatPrice(item.mrp) + '</del>' : '') +
          '<strong class="pl-cart-item-total">' + formatPrice(item.lineTotal) + '</strong>' +
        '</div>' +
        '<div class="pl-cart-item-controls"><div role="group" class="pl-cart-quantity" aria-label="Quantity for ' + escapeHtml(item.name) + '">' +
          '<button type="button" data-pl-cart-qty="' + escapeHtml(item.key) + '" data-qty-delta="-1" aria-label="Decrease quantity">−</button>' +
          '<output aria-live="polite">' + item.qty + '</output>' +
          '<button type="button" data-pl-cart-qty="' + escapeHtml(item.key) + '" data-qty-delta="1" aria-label="Increase quantity">+</button>' +
        '</div><span class="pl-cart-item-meta">Line total</span></div>' +
      '</div>' +
    '</article>';
  }

  function upsellMarkup(suggestion) {
    return '<article class="pl-cart-upsell">' +
      '<span class="pl-cart-upsell-icon"><i data-lucide="' + escapeHtml(suggestion.icon) + '" aria-hidden="true"></i></span>' +
      '<span class="pl-cart-upsell-copy"><strong>' + escapeHtml(suggestion.name) + '</strong><span>' + formatPrice(suggestion.price) + '</span></span>' +
      '<button type="button" data-pl-cart-upsell="' + escapeHtml(suggestion.id) + '" data-upsell-type="' + suggestion.action + '">' +
        '<span aria-hidden="true">+</span> Add' +
      '</button>' +
    '</article>';
  }

  function emptyMarkup() {
    return '<section class="pl-cart-empty" aria-labelledby="pl-cart-empty-title">' +
      '<span class="pl-cart-empty-emblem"><i data-lucide="shopping-bag" aria-hidden="true"></i></span>' +
      '<h3 id="pl-cart-empty-title">Your PureLee cart is empty</h3>' +
      '<p>Discover trusted purification and genuine service essentials for your home.</p>' +
      '<nav class="pl-cart-browse-links" aria-label="Browse PureLee products">' +
        '<a href="shop.html?category=smart-ro">Shop Smart RO Purifiers<i data-lucide="arrow-up-right" aria-hidden="true"></i></a>' +
        '<a href="product.html?slug=purelee-aqua-4070-copper-zinc-alkaline">Explore Aqua 4070 Copper<i data-lucide="arrow-up-right" aria-hidden="true"></i></a>' +
        '<a href="shop.html?category=spares">Browse 6-Stage Spares<i data-lucide="arrow-up-right" aria-hidden="true"></i></a>' +
      '</nav>' +
    '</section>';
  }

  function createDrawer() {
    var root = document.createElement('div');
    root.innerHTML =
      '<button class="pl-cart-backdrop" type="button" data-pl-cart-backdrop aria-label="Close cart" aria-hidden="true" tabindex="-1"></button>' +
      '<div class="pl-cart-drawer" role="dialog" aria-modal="true" aria-labelledby="pl-cart-title" aria-hidden="true" tabindex="-1" inert>' +
        '<div class="pl-cart-header">' +
          '<div class="pl-cart-heading"><h2 id="pl-cart-title">Your Cart</h2><span class="pl-cart-count" data-pl-cart-items-count>(0 items)</span></div>' +
          '<button class="pl-cart-clear" type="button" data-pl-cart-clear hidden>Clear All</button>' +
          '<button class="pl-cart-close" type="button" data-pl-cart-close aria-label="Close cart">&times;</button>' +
        '</div>' +
        '<div class="pl-cart-scroll">' +
          '<div class="pl-cart-savings-bar" data-pl-cart-savings></div>' +
          '<div class="pl-cart-body" data-pl-cart-body></div>' +
          '<div class="pl-cart-details" data-pl-cart-details></div>' +
        '</div>' +
        '<div class="pl-cart-footer" data-pl-cart-footer></div>' +
      '</div>';
    while (root.firstChild) {
      document.body.appendChild(root.firstChild);
    }
    drawer = document.querySelector('.pl-cart-drawer');
    backdrop = document.querySelector('[data-pl-cart-backdrop]');
  }

  function renderDetails(totals) {
    var pin = pincodeLabel();
    var savings = Math.max(0, totals.mrpTotal - totals.subtotal);
    var installation = totals.hasPurifier ? 'FREE' : totals.itemCount ? 'Standard' : 'Included';
    return '<div role="group" class="pl-cart-summary" aria-label="Price breakdown">' +
        '<div class="pl-cart-summary-row"><span>Items Subtotal</span><strong>' + formatPrice(totals.subtotal) + '</strong></div>' +
        '<div class="pl-cart-summary-row is-saving"><span>Total Savings</span><strong>−' + formatPrice(savings) + '</strong></div>' +
        '<div class="pl-cart-summary-row"><span>Installation</span><strong>' + installation + '</strong></div></div>' +
      (pin ? '<p class="pl-cart-pincode">' + escapeHtml(pin) + '</p>' : '');
  }

  function renderFooter(totals) {
    var continueButton = totals.itemCount
      ? '<button class="pl-btn pl-cart-continue" type="button" data-pl-cart-continue>Continue Shopping</button>'
      : '<a class="pl-btn pl-cart-continue" href="shop.html">Continue Shopping</a>';
    var checkoutAction = totals.itemCount
      ? '<a class="pl-btn pl-btn-primary pl-cart-checkout" href="checkout.html" data-pl-cart-checkout>Proceed to Checkout<i data-lucide="arrow-right" aria-hidden="true"></i></a>'
      : '';
    var whatsappAction = totals.itemCount
      ? '<a class="pl-btn pl-cart-whatsapp" href="' + escapeHtml(buildWhatsAppOrderUrl()) + '" target="_blank" rel="noopener noreferrer" data-pl-cart-whatsapp><i data-lucide="message-circle" aria-hidden="true"></i>Order on WhatsApp</a>'
      : '<button class="pl-btn pl-btn-whatsapp pl-cart-order-disabled" type="button" disabled><i data-lucide="message-circle" aria-hidden="true"></i>Order on WhatsApp</button>';
    return '<div class="pl-cart-summary-row is-total"><span>Order Total</span><strong>' + formatPrice(totals.subtotal) + '</strong></div>' +
      '<div class="pl-cart-actions">' + checkoutAction + whatsappAction + continueButton + '</div>';
  }

  function render() {
    if (!drawer) {
      return;
    }
    var detailed = getDetailedItems();
    var totals = getTotals();
    var count = totals.itemCount;
    drawer.querySelector('[data-pl-cart-items-count]').textContent =
      '(' + count + ' ' + (count === 1 ? 'item' : 'items') + ')';
    drawer.querySelector('[data-pl-cart-clear]').hidden = count === 0;
    drawer.querySelector('[data-pl-cart-savings]').innerHTML =
      '<strong>You’re saving ' + formatPrice(Math.max(0, totals.mrpTotal - totals.subtotal)) + ' on this order</strong>' +
      '<span>' + (totals.hasPurifier
        ? 'Free Doorstep Installation in Odisha'
        : totals.hasSpares
          ? 'Genuine PureLee 6-Stage Spares · Fast Dispatch'
          : 'Savings and delivery details update with your items') + '</span>';
    var body = drawer.querySelector('[data-pl-cart-body]');
    if (!detailed.length) {
      body.innerHTML = emptyMarkup();
    } else {
      var suggestions = upsellItems();
      body.innerHTML = '<div class="pl-cart-items">' + detailed.map(itemMarkup).join('') + '</div>' +
        (suggestions.length
          ? '<section class="pl-cart-upsells" aria-labelledby="pl-cart-upsells-title"><h3 id="pl-cart-upsells-title">Frequently Added Together</h3><div class="pl-cart-upsell-list">' +
            suggestions.map(upsellMarkup).join('') + '</div></section>'
          : '');
    }
    drawer.querySelector('[data-pl-cart-details]').innerHTML = renderDetails(totals);
    drawer.querySelector('[data-pl-cart-footer]').innerHTML = renderFooter(totals);
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function open(triggerEl) {
    if (!drawer || drawerIsOpen) {
      return false;
    }
    drawerIsOpen = true;
    drawer.inert = false;
    drawer.setAttribute('aria-hidden', 'false');
    drawer.classList.add('is-open');
    backdrop.classList.add('is-open');
    render();
    drawer.scrollTop = 0;
    drawer.querySelector('.pl-cart-scroll').scrollTop = 0;
    window.PureLeeUI.modal.open(drawer, {
      backdrop, opener: triggerEl, initialFocus: '[data-pl-cart-close]', dismiss: close
    });
    return true;
  }

  function close(restoreFocus) {
    if (!drawer || !drawerIsOpen) {
      return false;
    }
    drawerIsOpen = false;
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    drawer.inert = true;
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    window.PureLeeUI.modal.close(drawer, restoreFocus);
    return true;
  }

  function toggle(triggerEl) {
    return drawerIsOpen ? close() : open(triggerEl);
  }

  function focusCartItem(key, delta, oldIndex) {
    var controls = Array.from(drawer.querySelectorAll('[data-pl-cart-remove]'));
    var remove = controls.find(function (button) { return button.getAttribute('data-pl-cart-remove') === key; });
    var replacement = remove?.closest('.pl-cart-item').querySelector('[data-qty-delta="' + delta + '"]');
    (replacement || controls[Math.min(oldIndex, controls.length - 1)] ||
      drawer.querySelector('[data-pl-cart-close]')).focus();
  }

  function handleClick(event) {
    var target = event.target instanceof Element ? event.target : null;
    if (!target) {
      return;
    }
    var checkoutLink = target.closest('[data-pl-cart-checkout]');
    if (checkoutLink && /(?:^|\/)checkout\.html$/.test(window.location.pathname)) {
      event.preventDefault();
      close();
      if (window.PureLeeCheckout && typeof window.PureLeeCheckout.scrollToCheckout === 'function') {
        window.PureLeeCheckout.scrollToCheckout();
      }
      return;
    }
    var closeButton = target.closest('[data-pl-cart-close], [data-pl-cart-backdrop], [data-pl-cart-continue]');
    if (closeButton) {
      event.preventDefault();
      close();
      return;
    }
    var clearButton = target.closest('[data-pl-cart-clear]');
    if (clearButton) {
      if (clear()) drawer.querySelector('[data-pl-cart-close]').focus();
      return;
    }
    var removeButton = target.closest('[data-pl-cart-remove]');
    if (removeButton) {
      var removedIndex = Array.from(drawer.querySelectorAll('[data-pl-cart-remove]')).indexOf(removeButton);
      var removedKey = removeButton.getAttribute('data-pl-cart-remove');
      if (removeItem(removedKey)) focusCartItem(removedKey, 0, removedIndex);
      return;
    }
    var quantityButton = target.closest('[data-pl-cart-qty]');
    if (quantityButton) {
      var key = quantityButton.getAttribute('data-pl-cart-qty');
      var delta = Number(quantityButton.getAttribute('data-qty-delta')) || 0;
      var detailed = getDetailedItems();
      var index = detailed.findIndex(function (item) { return item.key === key; });
      if (index >= 0 && updateQty(key, detailed[index].qty + delta)) {
        focusCartItem(key, delta, index);
      }
      return;
    }
    var upsellButton = target.closest('[data-pl-cart-upsell]');
    if (upsellButton) {
      var upsellId = upsellButton.getAttribute('data-pl-cart-upsell');
      if (upsellButton.getAttribute('data-upsell-type') === 'amc') {
        if (addAmc(upsellId, '1y')) focusCartItem(itemKey({ id: upsellId, type: 'amc', billing: '1y' }), 1, -1);
      } else if (addItem(upsellId)) {
        focusCartItem(upsellId, 1, -1);
      }
    }
  }

  function initialize() {
    createDrawer();
    readItems();
    if (window.PureLeeNav && typeof window.PureLeeNav.syncBadges === 'function') {
      window.PureLeeNav.syncBadges();
    }
    render();
    document.addEventListener('click', handleClick);
    window.addEventListener('purelee:open-cart', function (event) {
      event.preventDefault();
      open(event.detail && event.detail.trigger);
    });
    window.addEventListener('purelee:cart-updated', function () {
      readItems();
      render();
      if (window.PureLeeNav && typeof window.PureLeeNav.syncBadges === 'function') {
        window.PureLeeNav.syncBadges();
      }
    });
    window.addEventListener('storage', function (event) {
      if (!event.key || event.key === storageKey) {
        readItems();
        render();
        if (window.PureLeeNav && typeof window.PureLeeNav.syncBadges === 'function') {
          window.PureLeeNav.syncBadges();
        }
      }
    });
  }

  var api = {
    getItems: function () { return readItems().map(function (item) { return Object.assign({}, item); }); },
    getDetailedItems: getDetailedItems,
    getTotals: getTotals,
    addItem: addItem,
    addAmc: addAmc,
    updateQty: updateQty,
    removeItem: removeItem,
    clear: clear,
    open: open,
    close: close,
    toggle: toggle,
    buildWhatsAppOrderUrl: buildWhatsAppOrderUrl
  };
  window.PureLeeCart = api;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
