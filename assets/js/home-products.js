(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var selectedSeriesId = 'pl-503-winner-blue';
  var activeCategory = 'all';
  var previousFocus = null;
  var bodyOverflowBeforeModal = '';
  var toastTimeout;
  var modalCloseTimeout;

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

  function getProduct(productId) {
    return catalog && catalog.getById(productId);
  }

  function formatPrice(amount) {
    return ui && ui.formatINR ? ui.formatINR(amount) : '₹' + Number(amount).toLocaleString('en-IN');
  }

  function discountMarkup(product) {
    var discount = catalog.getDiscountPercent(product);
    return discount > 0
      ? '<span class="pl-discount-badge">' + discount + '% OFF</span>'
      : '';
  }

  function categoryLabel(categoryId) {
    var category = catalog.categories.filter(function (item) {
      return item.id === categoryId;
    })[0];
    return category ? category.label : 'PureLee';
  }

  function whatsappUrl(product) {
    var message = 'Hi PureLee, I would like to order ' + product.name +
      ' (SKU: ' + product.sku + ') at ' + formatPrice(product.price) + '.';
    return 'https://wa.me/917008804323?text=' + encodeURIComponent(message);
  }

  function toast(message) {
    var element = document.querySelector('[data-pl-nav-toast]');
    if (!element) {
      element = document.createElement('div');
      element.className = 'pl-nav-toast';
      element.setAttribute('data-pl-nav-toast', '');
      element.setAttribute('role', 'status');
      element.setAttribute('aria-live', 'polite');
      element.setAttribute('aria-atomic', 'true');
      document.body.appendChild(element);
    }
    element.textContent = message;
    element.classList.add('is-visible');
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(function () {
      element.classList.remove('is-visible');
    }, 2800);
  }

  function storage() {
    return ui && ui.storage;
  }

  function readStorage(key, fallback) {
    var store = storage();
    return store ? store.get(key, fallback) : fallback;
  }

  function writeStorage(key, value) {
    var store = storage();
    return store ? store.set(key, value) : false;
  }

  function addToCart(productId, button) {
    var product = getProduct(productId);
    if (!product) {
      return false;
    }

    var cart = readStorage('pl_cart', []);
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

    if (!writeStorage('pl_cart', cart)) {
      toast('Cart could not be saved. Please enable browser storage and try again.');
      return false;
    }

    window.dispatchEvent(new CustomEvent('purelee:cart-updated', {
      detail: { productId: productId }
    }));
    toast(product.shortName + ' added to your cart.');
    buttonFeedback(button, 'Added ✓');
    return true;
  }

  function wishlistIds() {
    var wishlist = readStorage('pl_wishlist', []);
    if (!Array.isArray(wishlist)) {
      return [];
    }
    return wishlist.map(function (item) {
      return typeof item === 'string' ? item : item && item.id;
    }).filter(Boolean);
  }

  function syncWishlistButtons() {
    var saved = wishlistIds();
    document.querySelectorAll('[data-pl-wishlist-product]').forEach(function (button) {
      var active = saved.indexOf(button.getAttribute('data-pl-wishlist-product')) !== -1;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-label', active ? 'Remove from wishlist' : 'Add to wishlist');
    });
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function toggleWishlist(productId) {
    var product = getProduct(productId);
    if (!product) {
      return false;
    }
    var wishlist = wishlistIds();
    var index = wishlist.indexOf(productId);
    var added = index === -1;
    if (added) {
      wishlist.push(productId);
    } else {
      wishlist.splice(index, 1);
    }
    if (!writeStorage('pl_wishlist', wishlist)) {
      toast('Wishlist could not be saved. Please enable browser storage and try again.');
      return false;
    }
    syncWishlistButtons();
    window.dispatchEvent(new CustomEvent('purelee:wishlist-updated', {
      detail: { productId: productId }
    }));
    toast(added ? product.shortName + ' saved to your wishlist.' : product.shortName + ' removed from your wishlist.');
    return true;
  }

  function buttonFeedback(button, text) {
    if (!button) {
      return;
    }
    var original = button.innerHTML;
    button.textContent = text;
    button.disabled = true;
    window.setTimeout(function () {
      if (button.isConnected) {
        button.innerHTML = original;
        button.disabled = false;
        if (window.lucide) {
          window.lucide.createIcons();
        }
      }
    }, 1400);
  }

  function modelNumber(product) {
    var match = product.sku.match(/(\d{3,4})/);
    return match ? match[1] : product.shortName;
  }

  function renderExplorer() {
    var root = document.querySelector('[data-pl-series-explorer]');
    var product = getProduct(selectedSeriesId);
    if (!root || !product) {
      return;
    }

    var variants = catalog.getSeries('500-series');
    var saved = wishlistIds().indexOf(product.id) !== -1;
    var alt = product.images.alt || product.name;
    root.innerHTML =
      '<div class="pl-series-visual" style="--swatch-accent:' + escapeHtml(product.swatchHex || '#60B6E5') + '">' +
        '<span class="pl-series-model-pill">MODEL ' + escapeHtml(modelNumber(product)) + ' · SMART IoT</span>' +
        '<img class="pl-series-image" src="' + escapeHtml(product.images.primary) + '" alt="' + escapeHtml(alt) + '" loading="eager"/>' +
      '</div>' +
      '<div class="pl-series-details">' +
        '<span class="pl-series-eyebrow">PureLee 500-Series · 4 Signature Finishes</span>' +
        '<h3>' + escapeHtml(product.name) + '</h3>' +
        '<p class="pl-series-description">' + escapeHtml(product.shortDesc) + '</p>' +
        '<div class="pl-series-price-row">' +
          '<span class="pl-series-price">' + escapeHtml(formatPrice(product.price)) + '</span>' +
          '<span class="pl-series-mrp">' + escapeHtml(formatPrice(product.mrp)) + '</span>' +
          discountMarkup(product) +
        '</div>' +
        '<div class="pl-swatch-group" role="radiogroup" aria-label="Choose a 500-Series finish">' +
          variants.map(function (variant) {
            var label = variant.colorName.replace('Candy White Blue', 'Candy White');
            return '<button class="pl-swatch-choice" type="button" role="radio" data-series-model="' + escapeHtml(variant.id) + '" aria-checked="' + String(variant.id === product.id) + '" aria-label="' + escapeHtml('Choose ' + label) + '">' +
              '<span class="pl-swatch-dot" style="--swatch-color:' + escapeHtml(variant.swatchHex) + '" aria-hidden="true"></span>' +
              '<span>' + escapeHtml(label) + '</span>' +
            '</button>';
          }).join('') +
        '</div>' +
        '<div class="pl-series-specs">' +
          '<span class="pl-spec-chip"><i data-lucide="droplets" aria-hidden="true"></i>RO + UV + UF</span>' +
          '<span class="pl-spec-chip"><i data-lucide="database" aria-hidden="true"></i>' + escapeHtml(product.specs.tankCapacity || '9 Ltr') + ' Heavy ABS</span>' +
          '<span class="pl-spec-chip"><i data-lucide="layers" aria-hidden="true"></i>6-Stage Smart Life</span>' +
          '<span class="pl-spec-chip"><i data-lucide="wrench" aria-hidden="true"></i>Free Installation</span>' +
        '</div>' +
        '<div class="pl-series-actions">' +
          '<button class="pl-btn pl-btn-primary" type="button" data-add-to-cart="' + escapeHtml(product.id) + '"><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart</button>' +
          '<a class="pl-btn pl-btn-whatsapp" href="' + escapeHtml(whatsappUrl(product)) + '" target="_blank" rel="noopener noreferrer"><i data-lucide="message-circle" aria-hidden="true"></i>Order on WhatsApp</a>' +
          '<button class="pl-home-wishlist' + (saved ? ' is-active' : '') + '" type="button" data-pl-wishlist-product="' + escapeHtml(product.id) + '" aria-pressed="' + String(saved) + '" aria-label="' + (saved ? 'Remove from wishlist' : 'Add to wishlist') + '"><i data-lucide="heart" aria-hidden="true"></i></button>' +
        '</div>' +
      '</div>';
    if (window.lucide) {
      window.lucide.createIcons();
    }
    syncWishlistButtons();
  }

  function selectSeriesModel(productId, restoreFocus) {
    var product = getProduct(productId);
    if (!product || product.series !== '500-series') {
      return;
    }
    selectedSeriesId = productId;
    renderExplorer();
    if (restoreFocus) {
      var selected = document.querySelector('[data-series-model="' + productId + '"]');
      if (selected) {
        selected.focus();
      }
    }
  }

  function displayedProducts() {
    if (activeCategory === 'all') {
      var combined = catalog.getFeatured().concat(catalog.getBestsellers());
      var ids = [];
      return combined.filter(function (product) {
        if (ids.indexOf(product.id) !== -1) {
          return false;
        }
        ids.push(product.id);
        return true;
      });
    }
    if (activeCategory === 'uv-commercial') {
      return catalog.getByCategory('uv').concat(catalog.getByCategory('commercial'));
    }
    return catalog.getByCategory(activeCategory);
  }

  var categoryPills = [
    { id: 'all', label: 'All Featured', icon: 'sparkles' },
    { id: 'smart-ro', label: 'Smart RO', icon: 'droplets' },
    { id: 'copper-alkaline', label: 'Copper Alkaline', icon: 'sparkles' },
    { id: 'classic-ro', label: 'Classic RO', icon: 'filter' },
    { id: 'uv-commercial', label: 'UV & Commercial', icon: 'factory' },
    { id: 'spares', label: 'Filter Spares', icon: 'wrench' }
  ];

  function renderCategoryPills() {
    var root = document.querySelector('[data-pl-category-pills]');
    if (!root) {
      return;
    }
    root.innerHTML = categoryPills.map(function (pill) {
      return '<button class="pl-filter-pill" type="button" data-category="' + escapeHtml(pill.id) + '" aria-pressed="' + String(activeCategory === pill.id) + '">' +
        '<i data-lucide="' + escapeHtml(pill.icon) + '" aria-hidden="true"></i>' + escapeHtml(pill.label) +
      '</button>';
    }).join('');
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function discountBadge(product) {
    var discount = catalog.getDiscountPercent(product);
    return discount > 0 ? '<span class="pl-card-discount">' + discount + '% OFF</span>' : '';
  }

  function ratingOrFeature(product) {
    if (typeof product.rating === 'number' && product.rating > 0) {
      return '<span>' + escapeHtml(product.rating.toFixed(1)) + ' ★</span>';
    }
    var feature = product.isSmartIoT ? 'Smart IoT' : '1-Yr Warranty';
    return '<span>' + escapeHtml(feature) + '</span>';
  }

  function specChips(product) {
    var values = [];
    if (product.category === 'spares') {
      if (product.specs.ratedLifeLabel) {
        values.push(product.specs.ratedLifeLabel + ' rated life');
      }
      if (product.specs.filterStage) {
        values.push('Stage ' + product.specs.filterStage);
      }
    } else {
      if (product.specs.tankCapacity) {
        values.push(product.specs.tankCapacity + ' tank');
      }
      if (product.specs.stages) {
        values.push(product.specs.stages + ' stages');
      }
      if (product.hasCopperAlkaline) {
        values.push('Copper + Zinc');
      }
    }
    return values.slice(0, 3).map(function (value) {
      return '<span class="pl-spec-chip">' + escapeHtml(value) + '</span>';
    }).join('');
  }

  function miniVariants(product) {
    if (!product.variantIds || !product.variantIds.length) {
      return '';
    }
    return '<div class="pl-mini-variants" role="group" aria-label="Available color variants">' +
      catalog.getVariants(product.id).map(function (variant) {
        return '<button class="pl-mini-variant" type="button" data-card-variant="' + escapeHtml(product.id) + '" data-variant-id="' + escapeHtml(variant.id) + '" aria-pressed="' + String(variant.id === product.id) + '" aria-label="' + escapeHtml('Show ' + (variant.colorName || variant.shortName)) + '">' +
          '<span class="pl-mini-swatch" style="--swatch-color:' + escapeHtml(variant.swatchHex) + '" aria-hidden="true"></span>' +
        '</button>';
      }).join('') +
    '</div>';
  }

  function renderProductCard(product) {
    var alt = product.images.alt || product.name;
    var visualAccent = product.visualAccent || 'linear-gradient(135deg, #F4F9FD, #FFFFFF)';
    return '<article class="pl-product-card" data-product-card="' + escapeHtml(product.id) + '">' +
      '<div class="pl-product-media" style="--product-accent:' + escapeHtml(visualAccent) + '">' +
        '<div class="pl-product-top-badges">' + discountBadge(product) + ratingOrFeature(product) + '</div>' +
        '<button class="pl-home-wishlist pl-product-heart" type="button" data-pl-wishlist-product="' + escapeHtml(product.id) + '" aria-pressed="false" aria-label="Add to wishlist"><i data-lucide="heart" aria-hidden="true"></i></button>' +
        '<img data-product-image src="' + escapeHtml(product.images.primary) + '" alt="' + escapeHtml(alt) + '" loading="lazy"/>' +
      '</div>' +
      '<div class="pl-product-card-body">' +
        '<span class="pl-product-meta">' + escapeHtml(categoryLabel(product.category) + ' · ' + product.series) + '</span>' +
        '<h3 data-product-name>' + escapeHtml(product.name) + '</h3>' +
        '<p class="pl-product-technology">' + escapeHtml(product.specs.technology || product.shortDesc) + '</p>' +
        '<div class="pl-product-specs">' + specChips(product) + '</div>' +
        miniVariants(product) +
        '<div class="pl-product-price-row">' +
          '<strong class="pl-product-price" data-product-price>' + escapeHtml(formatPrice(product.price)) + '</strong>' +
          '<span class="pl-product-mrp" data-product-mrp>' + escapeHtml(formatPrice(product.mrp)) + '</span>' +
          '<span data-product-discount>' + discountBadge(product) + '</span>' +
          (product.emiPerMonth > 0 ? '<span class="pl-product-emi">EMI from ' + escapeHtml(formatPrice(product.emiPerMonth)) + '/month</span>' : '') +
        '</div>' +
        '<div class="pl-product-actions">' +
          '<button class="pl-btn pl-btn-primary" type="button" data-add-to-cart="' + escapeHtml(product.id) + '"><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart</button>' +
          '<button class="pl-card-quick-specs" type="button" data-quick-specs="' + escapeHtml(product.id) + '"><i data-lucide="scan-search" aria-hidden="true"></i>Quick Specs</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderCards() {
    var track = document.querySelector('[data-pl-product-track]');
    if (!track) {
      return;
    }
    var products = displayedProducts();
    track.innerHTML = products.length
      ? products.map(renderProductCard).join('')
      : '<p class="pl-products-empty">No products are available in this category right now.</p>';
    track.scrollLeft = 0;
    updateCarouselControls();
    syncWishlistButtons();
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function updateVariantCard(button) {
    var productId = button.getAttribute('data-card-variant');
    var variantId = button.getAttribute('data-variant-id');
    var product = getProduct(variantId);
    var card = button.closest('[data-product-card]');
    if (!product || !card) {
      return;
    }
    card.setAttribute('data-product-card', product.id);
    card.querySelector('[data-product-image]').src = product.images.primary;
    card.querySelector('[data-product-image]').alt = product.images.alt || product.name;
    card.querySelector('[data-pl-wishlist-product]').setAttribute('data-pl-wishlist-product', product.id);
    card.querySelector('[data-product-name]').textContent = product.name;
    card.querySelector('[data-product-price]').textContent = formatPrice(product.price);
    card.querySelector('[data-product-mrp]').textContent = formatPrice(product.mrp);
    card.querySelector('[data-product-discount]').innerHTML = discountBadge(product);
    card.querySelector('[data-add-to-cart]').setAttribute('data-add-to-cart', product.id);
    card.querySelector('[data-quick-specs]').setAttribute('data-quick-specs', product.id);
    card.querySelector('[data-product-image]').parentElement.style.setProperty('--product-accent', product.visualAccent);
    card.querySelectorAll('[data-card-variant="' + productId + '"]').forEach(function (variantButton) {
      variantButton.setAttribute('aria-pressed', String(variantButton.getAttribute('data-variant-id') === product.id));
    });
    card.querySelector('.pl-product-meta').textContent = categoryLabel(product.category) + ' · ' + product.series;
    card.querySelector('.pl-product-technology').textContent = product.specs.technology || product.shortDesc;
    syncWishlistButtons();
  }

  function updateCarouselControls() {
    var track = document.querySelector('[data-pl-product-track]');
    var status = document.querySelector('[data-pl-carousel-status]');
    var previous = document.querySelector('[data-pl-carousel-prev]');
    var next = document.querySelector('[data-pl-carousel-next]');
    if (!track) {
      return;
    }
    var cards = track.querySelectorAll('.pl-product-card');
    if (status) {
      if (!cards.length) {
        status.textContent = 'No products';
      } else if (window.matchMedia && window.matchMedia('(max-width: 899px)').matches) {
        var trackLeft = track.getBoundingClientRect().left;
        var visibleIndex = 0;
        for (var index = 0; index < cards.length; index += 1) {
          if (cards[index].getBoundingClientRect().right > trackLeft + 4) {
            visibleIndex = index;
            break;
          }
        }
        status.textContent = (visibleIndex + 1) + ' / ' + cards.length;
      } else {
        status.textContent = cards.length + ' products';
      }
    }
    if (previous) {
      previous.disabled = track.scrollLeft <= 2;
    }
    if (next) {
      next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
    }
  }

  function scrollCarousel(direction) {
    var track = document.querySelector('[data-pl-product-track]');
    if (!track) {
      return;
    }
    var card = track.querySelector('.pl-product-card');
    var distance = card ? card.getBoundingClientRect().width + 16 : track.clientWidth * 0.85;
    track.scrollBy({
      left: direction * distance,
      behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    });
    window.setTimeout(updateCarouselControls, 220);
  }

  function labelForSpec(key) {
    var labels = {
      stages: 'Purification stages',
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
      ratedLifeLabel: 'Rated filter life',
      warningBehavior: 'Lifecycle alert',
      pumpContinues: 'Pump operation after warning',
      autoServiceLock: 'Automatic service lock',
      firmwareVersion: 'Firmware lifecycle version',
      includedFilters: 'Included filters'
    };
    return labels[key] || key.replace(/([A-Z])/g, ' $1').replace(/^./, function (letter) {
      return letter.toUpperCase();
    });
  }

  function specValue(value) {
    if (Array.isArray(value)) {
      return value.join(', ');
    }
    if (typeof value === 'boolean') {
      return value ? 'Yes' : 'No';
    }
    if (value === null || value === undefined || value === '') {
      return '';
    }
    return String(value);
  }

  function ensureModal() {
    var modal = document.querySelector('[data-pl-quick-specs-modal]');
    if (modal) {
      return modal;
    }
    modal = document.createElement('div');
    modal.className = 'pl-quick-specs-modal';
    modal.setAttribute('data-pl-quick-specs-modal', '');
    modal.setAttribute('hidden', '');
    modal.innerHTML = '<section class="pl-quick-specs-dialog" role="dialog" aria-modal="true" aria-labelledby="pl-quick-specs-title" tabindex="-1">' +
      '<div data-pl-quick-specs-content></div>' +
    '</section>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (event) {
      if (event.target === modal) {
        closeQuickSpecs();
      }
    });
    return modal;
  }

  function openQuickSpecs(productId) {
    var product = getProduct(productId);
    if (!product) {
      return;
    }
    var modal = ensureModal();
    var dialog = modal.querySelector('.pl-quick-specs-dialog');
    var content = modal.querySelector('[data-pl-quick-specs-content]');
    var specs = Object.keys(product.specs).map(function (key) {
      return { label: labelForSpec(key), value: specValue(product.specs[key]) };
    }).filter(function (item) {
      return item.value !== '';
    });
    content.innerHTML =
      '<div class="pl-quick-specs-header">' +
        '<div><span class="pl-products-eyebrow">' + escapeHtml(categoryLabel(product.category)) + '</span>' +
        '<h2 id="pl-quick-specs-title">' + escapeHtml(product.name) + '</h2>' +
        '<p>' + escapeHtml(product.shortDesc) + '</p></div>' +
        '<button class="pl-quick-specs-close" type="button" data-pl-modal-close aria-label="Close specifications"><i data-lucide="x" aria-hidden="true"></i></button>' +
      '</div>' +
      '<dl class="pl-quick-specs-grid">' + specs.map(function (item) {
        return '<div class="pl-quick-specs-row"><dt>' + escapeHtml(item.label) + '</dt><dd>' + escapeHtml(item.value) + '</dd></div>';
      }).join('') + '</dl>' +
      '<ul class="pl-quick-specs-highlights">' + product.highlights.map(function (highlight) {
        return '<li>' + escapeHtml(highlight) + '</li>';
      }).join('') + '</ul>' +
      '<div class="pl-quick-specs-actions">' +
        '<button class="pl-btn pl-btn-primary" type="button" data-add-to-cart="' + escapeHtml(product.id) + '"><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart · ' + escapeHtml(formatPrice(product.price)) + '</button>' +
        '<a class="pl-btn pl-btn-whatsapp" href="' + escapeHtml(whatsappUrl(product)) + '" target="_blank" rel="noopener noreferrer"><i data-lucide="message-circle" aria-hidden="true"></i>Order via WhatsApp</a>' +
      '</div>';
    modal.hidden = false;
    window.clearTimeout(modalCloseTimeout);
    previousFocus = document.activeElement;
    bodyOverflowBeforeModal = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.requestAnimationFrame(function () {
      modal.classList.add('is-open');
      dialog.focus();
    });
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function closeQuickSpecs() {
    var modal = document.querySelector('[data-pl-quick-specs-modal]');
    if (!modal || modal.hidden) {
      return;
    }
    modal.classList.remove('is-open');
    document.body.style.overflow = bodyOverflowBeforeModal;
    modalCloseTimeout = window.setTimeout(function () {
      modal.hidden = true;
    }, 190);
    if (previousFocus && previousFocus.isConnected) {
      previousFocus.focus();
    }
  }

  function handleKeydown(event) {
    var modal = document.querySelector('[data-pl-quick-specs-modal]');
    if (!modal || modal.hidden) {
      return;
    }
    if (event.key === 'Escape') {
      closeQuickSpecs();
      return;
    }
    if (event.key === 'Tab') {
      var focusable = Array.prototype.slice.call(modal.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'));
      if (!focusable.length) {
        event.preventDefault();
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
  }

  function initialize() {
    if (!catalog || !ui) {
      toast('Product catalog is unavailable. Please refresh the page.');
      return;
    }
    var series = catalog.getSeries('500-series');
    if (!series.some(function (product) { return product.id === selectedSeriesId; })) {
      selectedSeriesId = series.length ? series[0].id : '';
    }
    renderExplorer();
    renderCategoryPills();
    renderCards();
    ensureModal();

    document.addEventListener('click', function (event) {
      var seriesButton = event.target.closest('[data-series-model]');
      var addButton = event.target.closest('[data-add-to-cart]');
      var wishlistButton = event.target.closest('[data-pl-wishlist-product]');
      var categoryButton = event.target.closest('[data-category]');
      var quickSpecsButton = event.target.closest('[data-quick-specs]');
      var variantButton = event.target.closest('[data-card-variant]');
      var closeButton = event.target.closest('[data-pl-modal-close]');

      if (seriesButton) {
        selectSeriesModel(seriesButton.getAttribute('data-series-model'), true);
      } else if (addButton) {
        addToCart(addButton.getAttribute('data-add-to-cart'), addButton);
      } else if (wishlistButton) {
        toggleWishlist(wishlistButton.getAttribute('data-pl-wishlist-product'));
      } else if (categoryButton) {
        activeCategory = categoryButton.getAttribute('data-category');
        renderCategoryPills();
        renderCards();
        var activePill = document.querySelector('[data-category="' + activeCategory + '"]');
        if (activePill) {
          activePill.focus();
        }
      } else if (quickSpecsButton) {
        openQuickSpecs(quickSpecsButton.getAttribute('data-quick-specs'));
      } else if (variantButton) {
        updateVariantCard(variantButton);
      } else if (closeButton) {
        closeQuickSpecs();
      } else if (event.target.closest('[data-pl-carousel-prev]')) {
        scrollCarousel(-1);
      } else if (event.target.closest('[data-pl-carousel-next]')) {
        scrollCarousel(1);
      }
    });

    document.addEventListener('keydown', function (event) {
      if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && event.target.matches('[data-series-model]')) {
        var index = series.findIndex(function (product) {
          return product.id === event.target.getAttribute('data-series-model');
        });
        var nextIndex = (index + (event.key === 'ArrowRight' ? 1 : series.length - 1)) % series.length;
        event.preventDefault();
        selectSeriesModel(series[nextIndex].id, true);
      }
      handleKeydown(event);
    });

    var track = document.querySelector('[data-pl-product-track]');
    if (track) {
      track.addEventListener('scroll', updateCarouselControls, { passive: true });
    }
    window.addEventListener('resize', updateCarouselControls);
  }

  window.PureLeeHomeProducts = {
    selectSeriesModel: selectSeriesModel,
    addToCart: addToCart,
    toggleWishlist: toggleWishlist,
    openQuickSpecs: openQuickSpecs,
    closeQuickSpecs: closeQuickSpecs
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
