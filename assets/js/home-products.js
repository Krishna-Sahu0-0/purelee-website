(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var selectedSeriesId = 'pl-503-winner-blue';
  var activeCategory = 'all';
  var toastTimeout;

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

  function productUrl(product) {
    return product.slug
      ? 'product.html?slug=' + encodeURIComponent(product.slug)
      : 'product.html?id=' + encodeURIComponent(product.id);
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
      '<div class="pl-series-visual">' +
        '<a class="pl-series-image-link" href="' + escapeHtml(productUrl(product)) + '" aria-label="' + escapeHtml('View details for ' + product.name) + '"><img class="pl-series-image" src="' + escapeHtml(product.images.primary) + '" alt="' + escapeHtml(alt) + '" loading="lazy" decoding="async"/></a>' +
      '</div>' +
      '<div class="pl-series-details">' +
        '<h3><a href="' + escapeHtml(productUrl(product)) + '">' + escapeHtml(product.name) + '</a></h3>' +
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
          '<span class="pl-spec-chip"><i data-lucide="wrench" aria-hidden="true"></i>Ask About Installation</span>' +
        '</div>' +
        '<div class="pl-series-actions">' +
          '<button class="pl-btn pl-btn-primary" type="button" data-add-to-cart="' + escapeHtml(product.id) + '"><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart</button>' +
          '<button class="pl-compare-btn" type="button" data-pl-compare-toggle="' + escapeHtml(product.id) + '" aria-pressed="false"><i data-lucide="scale" aria-hidden="true"></i><span data-pl-compare-label>Compare</span></button>' +
          '<button class="pl-btn pl-btn-outline" type="button" data-quick-specs="' + escapeHtml(product.id) + '"><i data-lucide="scan-search" aria-hidden="true"></i>Quick View</button>' +
          '<a class="pl-btn pl-btn-outline" href="' + escapeHtml(productUrl(product)) + '">View Details <span aria-hidden="true">→</span></a>' +
          '<a class="pl-btn pl-btn-call" href="' + window.PureLeeBusinessContact.tel + '"><i data-lucide="phone" aria-hidden="true"></i>Call About This Product</a>' +
          '<button class="pl-home-wishlist' + (saved ? ' is-active' : '') + '" type="button" data-pl-wishlist-product="' + escapeHtml(product.id) + '" aria-pressed="' + String(saved) + '" aria-label="' + (saved ? 'Remove from wishlist' : 'Add to wishlist') + '"><i data-lucide="heart" aria-hidden="true"></i></button>' +
        '</div>' +
      '</div>';
    if (window.lucide) {
      window.lucide.createIcons();
    }
    syncWishlistButtons();
    if (window.PureLeeCompare) {
      window.PureLeeCompare.syncButtons();
    }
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
      // Lead with model photography, then the series view and specification cards.
      var order = { model: 0, lineup: 1, feature: 2 };
      return combined.sort(function (a, b) {
        return order[artworkType(a)] - order[artworkType(b)];
      }).filter(function (product) {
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

  function artworkType(product) {
    if (!product.images.primary.endsWith('lineup-500-series.png')) return 'model';
    return product.series === '500-series' ? 'lineup' : 'feature';
  }

  function pictureNote(product) {
    return artworkType(product) === 'lineup' ? '500 Series shown' : categoryLabel(product.category);
  }

  function cardVisual(product) {
    if (artworkType(product) === 'feature') {
      var feature = product.category === 'spares' ? product.shortName : product.badges[1] || product.tag;
      return '<span class="pl-product-feature"><i data-lucide="' + escapeHtml(product.visualIcon || 'droplets') +
        '" aria-hidden="true"></i>' + escapeHtml(feature) + '</span>';
    }
    return '<img data-product-image src="' + escapeHtml(product.images.primary) + '" alt="' +
      escapeHtml(product.images.alt || product.name) + '" loading="lazy" decoding="async"/>';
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
    return '<article class="pl-product-card" data-product-card="' + escapeHtml(product.id) + '">' +
      '<div class="pl-product-media">' +
        '<span class="pl-product-picture-note">' + escapeHtml(pictureNote(product)) + '</span>' +
        '<button class="pl-home-wishlist pl-product-heart" type="button" data-pl-wishlist-product="' + escapeHtml(product.id) + '" aria-pressed="false" aria-label="Add to wishlist"><i data-lucide="heart" aria-hidden="true"></i></button>' +
        '<a class="pl-product-image-link" data-product-link href="' + escapeHtml(productUrl(product)) + '" aria-label="' + escapeHtml('View details for ' + product.name) + '">' + cardVisual(product) + '</a>' +
      '</div>' +
      '<div class="pl-product-card-body">' +
        '<h3 data-product-name><a href="' + escapeHtml(productUrl(product)) + '">' + escapeHtml(product.name) + '</a></h3>' +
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
          '<button class="pl-card-quick-specs" type="button" data-quick-specs="' + escapeHtml(product.id) + '"><i data-lucide="scan-search" aria-hidden="true"></i>Quick View</button>' +
          (product.category !== 'spares' ? '<button class="pl-compare-btn" type="button" data-pl-compare-toggle="' + escapeHtml(product.id) + '" aria-pressed="false"><i data-lucide="scale" aria-hidden="true"></i><span data-pl-compare-label>Compare</span></button>' : '') +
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
    if (window.PureLeeCompare) {
      window.PureLeeCompare.syncButtons();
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
    card.querySelector('[data-product-link]').href = productUrl(product);
    card.querySelector('[data-product-link]').setAttribute('aria-label', 'View details for ' + product.name);
    card.querySelector('[data-pl-wishlist-product]').setAttribute('data-pl-wishlist-product', product.id);
    card.querySelector('[data-product-name] a').href = productUrl(product);
    card.querySelector('[data-product-name] a').textContent = product.name;
    card.querySelector('[data-product-price]').textContent = formatPrice(product.price);
    card.querySelector('[data-product-mrp]').textContent = formatPrice(product.mrp);
    card.querySelector('[data-product-discount]').innerHTML = discountBadge(product);
    card.querySelector('[data-add-to-cart]').setAttribute('data-add-to-cart', product.id);
    card.querySelector('[data-quick-specs]').setAttribute('data-quick-specs', product.id);
    var compareButton = card.querySelector('[data-pl-compare-toggle]');
    if (compareButton) {
      compareButton.setAttribute('data-pl-compare-toggle', product.id);
    }
    card.querySelector('.pl-product-picture-note').textContent = pictureNote(product);
    card.querySelectorAll('[data-card-variant="' + productId + '"]').forEach(function (variantButton) {
      variantButton.setAttribute('aria-pressed', String(variantButton.getAttribute('data-variant-id') === product.id));
    });
    card.querySelector('.pl-product-technology').textContent = product.specs.technology || product.shortDesc;
    syncWishlistButtons();
    if (window.PureLeeCompare) {
      window.PureLeeCompare.syncButtons();
    }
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
    var scrollable = track.scrollWidth > track.clientWidth + 2;
    track.tabIndex = scrollable ? 0 : -1;
    if (status) {
      if (!cards.length) {
        status.textContent = 'No products';
      } else if (scrollable) {
        var trackLeft = track.getBoundingClientRect().left;
        var visibleIndex = Array.from(cards).findIndex(function (card) {
          return card.getBoundingClientRect().left >= trackLeft - 2;
        });
        if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 2) visibleIndex = cards.length - 1;
        status.textContent = (Math.max(0, visibleIndex) + 1) + ' / ' + cards.length;
      } else {
        status.textContent = cards.length === 1 ? '1 product' : cards.length + ' products';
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
    var distance = card ? card.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap) : track.clientWidth;
    track.scrollBy({
      left: direction * distance,
      behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    });
    window.setTimeout(updateCarouselControls, 220);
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

    document.addEventListener('click', function (event) {
      var seriesButton = event.target.closest('[data-series-model]');
      var addButton = event.target.closest('[data-add-to-cart]');
      var wishlistButton = event.target.closest('[data-pl-wishlist-product]');
      var categoryButton = event.target.closest('[data-category]');
      var quickSpecsButton = event.target.closest('[data-quick-specs]');
      var variantButton = event.target.closest('[data-card-variant]');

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
        if (window.PureLeeQuickView && typeof window.PureLeeQuickView.open === 'function') {
          window.PureLeeQuickView.open(quickSpecsButton.getAttribute('data-quick-specs'));
        } else {
          toast('Quick View is temporarily unavailable. Please open the product details page.');
        }
      } else if (variantButton) {
        updateVariantCard(variantButton);
      } else if (event.target.closest('[data-pl-carousel-prev]')) {
        scrollCarousel(-1);
      } else if (event.target.closest('[data-pl-carousel-next]')) {
        scrollCarousel(1);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.altKey || event.ctrlKey || event.metaKey ||
          !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      if (event.target === track && track.scrollWidth > track.clientWidth) {
        event.preventDefault();
        if (event.key === 'Home' || event.key === 'End') {
          track.scrollTo({ left: event.key === 'Home' ? 0 : track.scrollWidth, behavior: 'instant' });
        } else {
          scrollCarousel(event.key === 'ArrowRight' ? 1 : -1);
        }
      } else if (event.target instanceof Element && event.target.matches('[data-series-model]')) {
        var index = series.findIndex(function (product) {
          return product.id === event.target.getAttribute('data-series-model');
        });
        var nextIndex = (index + (event.key === 'ArrowRight' ? 1 : series.length - 1)) % series.length;
        event.preventDefault();
        if (event.key === 'Home') nextIndex = 0;
        if (event.key === 'End') nextIndex = series.length - 1;
        selectSeriesModel(series[nextIndex].id, true);
      }
    });

    var track = document.querySelector('[data-pl-product-track]');
    if (track) {
      track.addEventListener('scroll', updateCarouselControls, { passive: true });
      track.addEventListener('focusin', function (event) {
        var card = event.target.closest('.pl-product-card');
        if (!card || track.scrollWidth <= track.clientWidth) return;
        var bounds = track.getBoundingClientRect();
        var item = card.getBoundingClientRect();
        if (item.left < bounds.left || item.right > bounds.right) {
          var inset = parseFloat(getComputedStyle(track).paddingLeft);
          track.scrollBy({ left: item.left - bounds.left - inset, behavior: 'instant' });
        }
      });
    }
    window.addEventListener('resize', updateCarouselControls);
  }

  window.PureLeeHomeProducts = {
    selectSeriesModel: selectSeriesModel,
    addToCart: addToCart,
    toggleWishlist: toggleWishlist
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
