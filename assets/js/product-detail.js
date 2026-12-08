(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var quickView = window.PureLeeQuickView;
  var product = null;
  var images = [];
  var imageIndex = 0;
  var quantity = 1;
  var activeTab = 'specifications';
  var checkedPincode = null;
  var lightbox = null;
  var lightboxImage = null;
  var lightboxPreviousFocus = null;
  var bodyOverflowBeforeLightbox = '';
  var buyboxObserver = null;
  var footerObserver = null;
  var buyboxPassed = false;
  var footerVisible = false;
  var unknownProductRequested = false;
  var scrollHandler = null;
  var touchStart = null;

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
    return ui && typeof ui.formatINR === 'function'
      ? ui.formatINR(amount)
      : '₹' + Number(amount || 0).toLocaleString('en-IN');
  }

  function categoryLabel(categoryId) {
    var categories = catalog && Array.isArray(catalog.categories) ? catalog.categories : [];
    var category = categories.filter(function (item) {
      return item.id === categoryId;
    })[0];
    return category ? category.label : 'PureLee';
  }

  function productUrl(item) {
    return item.slug
      ? 'product.html?slug=' + encodeURIComponent(item.slug)
      : 'product.html?id=' + encodeURIComponent(item.id);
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

  function readPincode() {
    return ui && ui.storage ? ui.storage.get('pl_pincode', '') : '';
  }

  function getImages(item) {
    var source = item.images || {};
    var result = [];
    [source.primary].concat(Array.isArray(source.gallery) ? source.gallery : []).forEach(function (image) {
      if (image && result.indexOf(image) === -1) {
        result.push(image);
      }
    });
    return result;
  }

  function specsValue(value) {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    if (Array.isArray(value)) {
      return value.map(function (item) {
        return String(item == null ? '' : item).trim();
      }).filter(Boolean).join(', ');
    }
    if (typeof value === 'boolean') {
      return value ? 'Yes' : 'No';
    }
    return String(value);
  }

  function specLabel(key) {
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
      includedFilters: 'Included filters',
      warningBehavior: 'Lifecycle alert',
      pumpContinues: 'Pump operation after warning',
      autoServiceLock: 'Automatic service lock',
      firmwareVersion: 'Firmware lifecycle version'
    };
    return labels[key] || key.replace(/([A-Z])/g, ' $1').replace(/^./, function (letter) {
      return letter.toUpperCase();
    });
  }

  function specRows(item) {
    var specs = item.specs || {};
    return Object.keys(specs).map(function (key) {
      var value = specsValue(specs[key]);
      return value
        ? '<tr><th scope="row">' + escapeHtml(specLabel(key)) +
          '</th><td>' + escapeHtml(value) + '</td></tr>'
        : '';
    }).filter(Boolean).join('');
  }

  function badgesMarkup(item) {
    var badges = [];
    if (item.isSmartIoT) {
      badges.push('<span class="pl-pdp-badge pl-pdp-badge-smart"><i data-lucide="wifi" aria-hidden="true"></i>Smart IoT Cloud</span>');
    }
    if (item.hasCopperAlkaline) {
      badges.push('<span class="pl-pdp-badge pl-pdp-badge-copper"><i data-lucide="sparkles" aria-hidden="true"></i>3-in-1 Copper</span>');
    }
    badges.push('<span class="pl-pdp-badge pl-pdp-badge-stock"><i data-lucide="badge-check" aria-hidden="true"></i>' +
      (item.inStock ? 'In Stock' : 'Contact for availability') + '</span>');
    return badges.join('');
  }

  function renderGallery() {
    var image = images[imageIndex] || product.images && product.images.primary || '';
    var alt = product.images && product.images.alt || product.name;
    var thumbnails = images.length > 1
      ? '<div class="pl-pdp-thumbnails" role="group" aria-label="Product image thumbnails">' +
        images.map(function (src, index) {
          return '<button class="pl-pdp-thumb' + (index === imageIndex ? ' is-active' : '') +
            '" type="button" data-pdp-image="' + index +
            '" aria-pressed="' + String(index === imageIndex) +
            '" aria-label="Show image ' + (index + 1) + '">' +
            '<img src="' + escapeHtml(src) + '" alt="" loading="lazy" decoding="async"/></button>';
        }).join('') + '</div>'
      : '';
    return '<section class="pl-pdp-gallery" aria-label="Product images">' +
      '<div class="pl-pdp-stage" data-pdp-stage style="--pl-pdp-accent:' +
        escapeHtml(product.visualAccent || '#F4F9FD') + '">' +
        '<div class="pl-pdp-stage-badges">' + badgesMarkup(product) + '</div>' +
        (images.length > 1
          ? '<button class="pl-pdp-gallery-arrow pl-pdp-gallery-prev" type="button" data-pdp-image-step="-1" aria-label="Previous image"><i data-lucide="chevron-left" aria-hidden="true"></i></button>' +
            '<button class="pl-pdp-gallery-arrow pl-pdp-gallery-next" type="button" data-pdp-image-step="1" aria-label="Next image"><i data-lucide="chevron-right" aria-hidden="true"></i></button>'
          : '') +
        (image
          ? '<img class="pl-pdp-main-image" src="' + escapeHtml(image) +
            '" alt="' + escapeHtml(alt) + '" data-pdp-main-image loading="eager" fetchpriority="high" decoding="async"/>' +
            '<button class="pl-pdp-zoom" type="button" data-pdp-zoom aria-label="Expand product image"><i data-lucide="expand" aria-hidden="true"></i></button>'
          : '<i class="pl-pdp-image-fallback" data-lucide="' + escapeHtml(product.visualIcon || 'droplets') + '" aria-hidden="true"></i>') +
      '</div>' + thumbnails + '</section>';
  }

  function variantsMarkup() {
    var variants = catalog.getVariants(product.id);
    if (variants.length < 2) {
      return '';
    }
    return '<fieldset class="pl-pdp-variants"><legend>Choose color / finish</legend><div>' +
      variants.map(function (variant) {
        var color = variant.colorName || variant.shortName || variant.name;
        var modelMatch = variant.sku.match(/(\d{3,4})/);
        var model = modelMatch ? modelMatch[1] : variant.sku;
        return '<button class="pl-pdp-variant' + (variant.id === product.id ? ' is-active' : '') +
          '" type="button" data-pdp-variant="' + escapeHtml(variant.id) +
          '" aria-pressed="' + String(variant.id === product.id) +
          '" aria-label="' + escapeHtml('Choose ' + color) + '">' +
          '<span class="pl-pdp-variant-swatch" style="--pl-variant-swatch:' +
          escapeHtml(variant.swatchHex || '#E2E8F0') + '" aria-hidden="true"></span>' +
          '<span class="pl-pdp-variant-copy"><strong>' + escapeHtml(color) +
          '</strong><small>Model ' + escapeHtml(model) + '</small></span></button>';
      }).join('') + '</div></fieldset>';
  }

  function pinResultMarkup(result) {
    if (!result) {
      return '';
    }
    if (!result.valid) {
      return '<p class="pl-pdp-pin-result is-error" role="alert">' + escapeHtml(result.error) + '</p>';
    }
    return '<div class="pl-pdp-pin-result is-' + escapeHtml(result.tone) +
      '" role="status"><strong>' + escapeHtml(result.region) + ' · ' +
      escapeHtml(result.delivery) + '</strong><span>' +
      escapeHtml(result.installation) +
      (result.freeTdsTest ? ' · Free Home Water TDS Test' : '') +
      '</span>' + (result.localities
        ? '<small>Ganjam service towns: ' + escapeHtml(result.localities.join(', ')) + '</small>'
        : '') + '</div>';
  }

  function pincodeMarkup() {
    var pin = checkedPincode ? checkedPincode.pincode : readPincode();
    return '<section class="pl-pdp-delivery" aria-labelledby="pl-pdp-delivery-title">' +
      '<div class="pl-pdp-delivery-heading"><i data-lucide="map-pin" aria-hidden="true"></i>' +
      '<h2 id="pl-pdp-delivery-title">Delivery &amp; free installation</h2></div>' +
      '<p>Check delivery timing and local service for your pincode.</p>' +
      '<div class="pl-pdp-pin-controls"><label class="pl-sr-only" for="pl-pdp-pincode">6-digit delivery pincode</label>' +
      '<input id="pl-pdp-pincode" type="text" inputmode="numeric" autocomplete="postal-code" maxlength="6" pattern="[1-9][0-9]{5}" placeholder="Enter 6-digit pincode" value="' + escapeHtml(pin) + '"/>' +
      '<button type="button" data-pdp-check-pin>Check</button></div>' +
      '<div role="group" class="pl-pdp-pin-chips" aria-label="Popular service pincodes">' +
      '<button type="button" data-pdp-pin="760001">760001 Berhampur</button>' +
      '<button type="button" data-pdp-pin="761001">761001 Chhatrapur</button>' +
      '<button type="button" data-pdp-pin="751001">751001 Bhubaneswar</button></div>' +
      '<div data-pdp-pin-result>' + pinResultMarkup(checkedPincode) + '</div></section>';
  }

  function renderBuybox() {
    var discount = catalog.getDiscountPercent(product);
    var price = Number(product.price);
    var mrp = Number(product.mrp);
    var saving = mrp > price ? mrp - price : 0;
    var emi = Number(product.emiPerMonth);
    return '<section class="pl-pdp-buybox" data-pdp-buybox aria-labelledby="pl-pdp-title">' +
      '<p class="pl-pdp-eyebrow">' + escapeHtml(categoryLabel(product.category)) +
        (product.series ? ' · ' + escapeHtml(product.series.replace(/-/g, ' ')) : '') + '</p>' +
      '<div class="pl-pdp-badges">' + badgesMarkup(product) + '</div>' +
      '<h1 id="pl-pdp-title">' + escapeHtml(product.name || 'PureLee purifier') + '</h1>' +
      '<p class="pl-pdp-sku">SKU: ' + escapeHtml(product.sku || 'Available on request') + '</p>' +
      '<p class="pl-pdp-tagline">' + escapeHtml(product.shortDesc || product.description || '') + '</p>' +
      '<div class="pl-pdp-price-card"><div class="pl-pdp-price-row">' +
        '<strong>' + escapeHtml(formatPrice(price)) + '</strong>' +
        (mrp > price ? '<del>' + escapeHtml(formatPrice(mrp)) + '</del>' : '') +
        (discount > 0 ? '<span class="pl-pdp-saving-pill">' + discount + '% OFF</span>' : '') +
      '</div>' +
      (saving > 0 ? '<p class="pl-pdp-saving">You save ' + escapeHtml(formatPrice(saving)) + '</p>' : '') +
      (Number.isFinite(emi) && emi > 0 ? '<p class="pl-pdp-emi">EMI from ' + escapeHtml(formatPrice(emi)) + '/month</p>' : '') +
      '<small>Inclusive of applicable taxes</small></div>' +
      variantsMarkup() +
      pincodeMarkup() +
      '<div class="pl-pdp-quantity"><span>Quantity</span><div>' +
        '<button type="button" data-pdp-qty="-1" aria-label="Decrease quantity">−</button>' +
        '<output data-pdp-quantity aria-live="polite">' + quantity + '</output>' +
        '<button type="button" data-pdp-qty="1" aria-label="Increase quantity">+</button>' +
      '</div></div>' +
      '<div class="pl-pdp-actions">' +
        '<button class="pl-btn pl-btn-primary pl-pdp-add" type="button" data-pdp-add><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart</button>' +
        '<a class="pl-btn pl-btn-whatsapp" href="' + escapeHtml(whatsappUrl()) +
          '" data-pdp-whatsapp target="_blank" rel="noopener noreferrer"><i data-lucide="message-circle" aria-hidden="true"></i>Order on WhatsApp</a>' +
        '<button class="pl-btn pl-btn-outline pl-pdp-wishlist' + (isWishlisted(product.id) ? ' is-active' : '') +
          '" type="button" data-pdp-wishlist aria-pressed="' + String(isWishlisted(product.id)) +
          '"><i data-lucide="heart" aria-hidden="true"></i>Save to Wishlist</button>' +
        (product.category !== 'spares'
          ? '<button class="pl-compare-btn" type="button" data-pl-compare-toggle="' + escapeHtml(product.id) +
            '" aria-pressed="false"><i data-lucide="scale" aria-hidden="true"></i><span data-pl-compare-label>Compare</span></button>'
          : '') +
      '</div>' +
      '<div role="group" class="pl-pdp-assurances" aria-label="PureLee purchase assurances">' +
        '<div><i data-lucide="shield-check" aria-hidden="true"></i><span>1-Yr Warranty</span></div>' +
        '<div><i data-lucide="wrench" aria-hidden="true"></i><span>Free Installation (Odisha)</span></div>' +
        '<div><i data-lucide="droplets" aria-hidden="true"></i><span>Genuine 6-Stage Spares</span></div>' +
        '<div><i data-lucide="phone" aria-hidden="true"></i><span>Direct Local Helpline</span></div>' +
      '</div></section>';
  }

  function detailsPanel() {
    if (activeTab === 'specifications') {
      return '<div class="pl-pdp-spec-panel"><table><tbody>' + specRows(product) +
        '</tbody></table></div>';
    }
    if (activeTab === 'highlights') {
      var highlights = Array.isArray(product.highlights) ? product.highlights : [];
      return '<div class="pl-pdp-highlights"><p>' + escapeHtml(product.description || product.shortDesc || '') +
        '</p><ul>' + highlights.map(function (highlight) {
          return '<li><i data-lucide="check" aria-hidden="true"></i><span>' +
            escapeHtml(highlight) + '</span></li>';
        }).join('') + '</ul>' +
        (product.isSmartIoT
          ? '<aside class="pl-pdp-iot-card"><i data-lucide="activity" aria-hidden="true"></i><div><h3>Smart IoT cloud monitoring</h3><p>View live TDS and individual filter health for the six-stage system, with rated filter life from 3,500 L to 7,000 L depending on stage.</p><a href="smart-purifier.html">Explore the Smart Purifier Portal <span aria-hidden="true">→</span></a></div></aside>'
          : '') + '</div>';
    }
    return '<div class="pl-pdp-installation"><h3>Local support, clearly explained</h3>' +
      '<p>PureLee coordinates doorstep installation across Berhampur and Odisha service areas. Berhampur customers can request a free home water TDS test; coverage and timing are confirmed for your pincode before dispatch.</p>' +
      '<p>Includes the listed 1-year product warranty. Ask our local technicians about annual maintenance plans and compatible replacement filters.</p>' +
      '<a class="pl-btn pl-btn-outline" href="index.html#amc">Explore AMC Plans</a></div>';
  }

  function renderDetails() {
    var root = document.querySelector('[data-pdp-details]');
    if (!root) {
      return;
    }
    var tabs = [
      { id: 'specifications', label: 'Specifications' },
      { id: 'highlights', label: 'Highlights & Smart IoT' },
      { id: 'installation', label: 'Installation, Warranty & AMC' }
    ];
    root.innerHTML =
      '<div class="pl-pdp-tabs" role="tablist" aria-label="Product information">' +
      tabs.map(function (tab) {
        var selected = activeTab === tab.id;
        return '<button id="pl-pdp-tab-' + tab.id +
          '" type="button" role="tab" data-pdp-tab="' + tab.id +
          '" aria-selected="' + String(selected) +
          '" aria-controls="pl-pdp-panel" tabindex="' + (selected ? '0' : '-1') +
          '">' + escapeHtml(tab.label) + '</button>';
      }).join('') + '</div>' +
      '<section class="pl-pdp-tab-panel" id="pl-pdp-panel" role="tabpanel" tabindex="0" aria-labelledby="pl-pdp-tab-' +
      activeTab + '">' + detailsPanel() + '</section>';
    createIcons();
  }

  function relatedProducts() {
    if (unknownProductRequested) {
      return catalog.getFeatured(6).filter(function (item) {
        return item.id !== product.id;
      }).slice(0, 4);
    }
    var isDomesticRo = ['smart-ro', 'classic-ro', 'copper-alkaline'].indexOf(product.category) !== -1;
    if (isDomesticRo) {
      return catalog.getByCategory('spares').slice(0, 4);
    }
    return catalog.getFeatured(6).filter(function (item) {
      return item.id !== product.id;
    }).slice(0, 4);
  }

  function relatedMarkup(item) {
    var price = Number(item.price);
    var image = item.images && item.images.primary;
    var media = image
      ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(item.images.alt || item.name) + '" loading="lazy" decoding="async"/>'
      : '<i data-lucide="' + escapeHtml(item.visualIcon || 'droplets') + '" aria-hidden="true"></i>';
    return '<article class="pl-pdp-related-card">' +
      '<a class="pl-pdp-related-media" href="' + escapeHtml(productUrl(item)) +
        '" aria-label="View ' + escapeHtml(item.name) + '">' + media + '</a>' +
      '<div class="pl-pdp-related-copy"><p>' + escapeHtml(categoryLabel(item.category)) + '</p>' +
        '<h3><a href="' + escapeHtml(productUrl(item)) + '">' + escapeHtml(item.name) + '</a></h3>' +
        '<strong>' + escapeHtml(formatPrice(price)) + '</strong>' +
        '<div>' +
        (item.category !== 'spares'
          ? '<button class="pl-compare-btn" type="button" data-pl-compare-toggle="' + escapeHtml(item.id) +
            '" aria-pressed="false"><i data-lucide="scale" aria-hidden="true"></i><span data-pl-compare-label>Compare</span></button>'
          : '') +
        '<button type="button" data-related-qv="' + escapeHtml(item.id) +
          '">Quick View</button><button type="button" data-related-add="' +
          escapeHtml(item.id) + '">Add to Cart</button></div></div></article>';
  }

  function renderRelated() {
    var rail = document.querySelector('[data-pdp-related]');
    if (!rail) {
      return;
    }
    var related = relatedProducts();
    rail.innerHTML = related.length
      ? related.map(relatedMarkup).join('')
      : '<p class="pl-pdp-related-empty">More compatible products are coming soon. Contact PureLee for help choosing.</p>';
    createIcons();
    if (window.PureLeeCompare) {
      window.PureLeeCompare.syncButtons();
    }
  }

  function updateBreadcrumb() {
    var breadcrumb = document.querySelector('[data-pdp-breadcrumb]');
    if (breadcrumb) {
      breadcrumb.innerHTML = '<a href="index.html#top">Home</a><i data-lucide="chevron-right" aria-hidden="true"></i>' +
        '<a href="shop.html#products">Shop</a><i data-lucide="chevron-right" aria-hidden="true"></i>' +
        '<span>' + escapeHtml(categoryLabel(product.category)) + '</span><i data-lucide="chevron-right" aria-hidden="true"></i>' +
        '<span aria-current="page">' + escapeHtml(product.name) + '</span>';
    }
    document.title = product.name + ' | PureLee Smart Water Purifier';
  }

  function updateMetadata() {
    var pageUrl = 'https://purelee.in/product.html';
    var offerUrl = pageUrl + '?slug=' + encodeURIComponent(product.slug);
    var params = new URLSearchParams(window.location.search);
    var canonical = params.has('slug') || params.has('id') ? offerUrl : pageUrl;
    var description = (product.description || product.shortDesc || '').trim();
    var summary = description.length > 160
      ? description.slice(0, 159).replace(/\s+\S*$/, '').trimEnd() + '…'
      : description;

    document.querySelector('link[rel="canonical"]').href = canonical;
    document.querySelector('meta[property="og:url"]').content = canonical;
    document.querySelectorAll('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]')
      .forEach(function (meta) { meta.content = summary; });
    document.querySelectorAll('meta[property="og:title"], meta[name="twitter:title"]')
      .forEach(function (meta) { meta.content = document.title; });

    var productSchema = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      sku: product.sku,
      description: description,
      brand: { '@type': 'Brand', name: 'PureLee' },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'INR',
        price: String(product.price),
        availability: 'https://schema.org/' + (product.inStock ? 'InStock' : 'OutOfStock'),
        url: offerUrl
      }
    };
    if (images.length) {
      productSchema.image = images.map(function (src) {
        return new URL(src, pageUrl).href;
      });
    }
    document.getElementById('productJsonLd').textContent = JSON.stringify(productSchema);
  }

  function updateUrl() {
    var params = new URLSearchParams(window.location.search);
    params.delete('id');
    params.set('slug', product.slug);
    var query = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash);
  }

  function updateStickyContent() {
    var sticky = document.querySelector('[data-pdp-sticky]');
    if (!sticky || !product) {
      return;
    }
    var price = Number(product.price);
    var discount = catalog.getDiscountPercent(product);
    sticky.querySelector('[data-sticky-price]').textContent = formatPrice(price);
    sticky.querySelector('[data-sticky-discount]').textContent = discount > 0 ? discount + '% OFF' : '';
    sticky.querySelector('[data-sticky-whatsapp]').href = whatsappUrl();
  }

  function renderPage() {
    if (!product) {
      return;
    }
    var root = document.querySelector('[data-pdp-root]');
    if (!root) {
      return;
    }
    images = getImages(product);
    imageIndex = Math.min(imageIndex, Math.max(images.length - 1, 0));
    updateBreadcrumb();
    updateMetadata();
    root.innerHTML =
      '<article class="pl-pdp-hero">' + renderGallery() + renderBuybox() + '</article>' +
      '<section class="pl-pdp-details-section" aria-label="Product details" data-pdp-details></section>' +
      '<section class="pl-pdp-related-section" aria-labelledby="pl-pdp-related-title">' +
        '<div class="pl-pdp-related-heading"><div><p>Complete your water care</p><h2 id="pl-pdp-related-title">Compatible Spares &amp; Related Purifiers</h2></div>' +
        '<a href="shop.html#products">Browse the full storefront <span aria-hidden="true">→</span></a></div>' +
        '<div class="pl-pdp-related" data-pdp-related></div></section>';
    renderDetails();
    renderRelated();
    updateStickyContent();
    observeBuybox();
    attachGalleryGestures();
    root.dataset.pdpProductId = product.id;
    window.PureLeeWishlist?.recordView(product.id);
    if (window.lucide) {
      window.lucide.createIcons();
    }
    if (window.PureLeeCompare) {
      window.PureLeeCompare.syncButtons();
    }
  }

  function attachGalleryGestures() {
    var stage = document.querySelector('[data-pdp-stage]');
    if (!stage) {
      return;
    }
    stage.addEventListener('touchstart', function (event) {
      if (event.touches.length === 1) {
        touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      }
    }, { passive: true });
    stage.addEventListener('touchend', function (event) {
      if (!touchStart || !event.changedTouches.length) {
        touchStart = null;
        return;
      }
      var dx = event.changedTouches[0].clientX - touchStart.x;
      var dy = event.changedTouches[0].clientY - touchStart.y;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) && images.length > 1) {
        changeImage(imageIndex + (dx < 0 ? 1 : -1));
      }
      touchStart = null;
    }, { passive: true });
  }

  function createIcons() {
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function isWishlisted(productId) {
    if (!ui || !ui.storage) {
      return false;
    }
    var saved = ui.storage.get('pl_wishlist', []);
    return Array.isArray(saved) && saved.some(function (item) {
      return (typeof item === 'string' ? item : item && item.id) === productId;
    });
  }

  function whatsappUrl() {
    var total = Number(product.price || 0) * quantity;
    var pin = checkedPincode && checkedPincode.valid ? checkedPincode.pincode : '';
    var message = 'Hi PureLee, I would like to order ' + product.name +
      ' (SKU: ' + product.sku + ', finish: ' + (product.colorName || 'standard') +
      '), quantity ' + quantity + ', total ' + formatPrice(total) + '.' +
      (pin ? ' Delivery pincode: ' + pin + '.' : '');
    return 'https://wa.me/917008804323?text=' + encodeURIComponent(message);
  }

  function updateWhatsappLinks() {
    var url = whatsappUrl();
    document.querySelectorAll('[data-pdp-whatsapp], [data-sticky-whatsapp]').forEach(function (link) {
      link.href = url;
    });
  }

  function changeImage(nextIndex) {
    if (!images.length) {
      return;
    }
    imageIndex = (nextIndex + images.length) % images.length;
    var main = document.querySelector('[data-pdp-main-image]');
    if (main) {
      main.src = images[imageIndex];
    }
    document.querySelectorAll('[data-pdp-image]').forEach(function (button) {
      var selected = Number(button.getAttribute('data-pdp-image')) === imageIndex;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    if (lightbox && !lightbox.hidden && lightboxImage) {
      lightboxImage.src = images[imageIndex];
    }
  }

  function showPinResult(result) {
    checkedPincode = result;
    var resultNode = document.querySelector('[data-pdp-pin-result]');
    if (resultNode) {
      resultNode.innerHTML = pinResultMarkup(result);
    }
    var input = document.getElementById('pl-pdp-pincode');
    if (input) {
      input.setAttribute('aria-invalid', String(!result.valid));
    }
    updateWhatsappLinks();
  }

  function addToCart(button, item, count) {
    var selected = item || product;
    var amount = Math.max(1, Math.min(10, Number(count || quantity) || 1));
    if (!selected || !ui || !ui.storage) {
      notify('Cart storage is unavailable. Please try again or contact PureLee.');
      return false;
    }
    var cart = ui.storage.get('pl_cart', []);
    if (!Array.isArray(cart)) {
      cart = [];
    }
    var existing = cart.filter(function (entry) {
      return entry && entry.id === selected.id;
    })[0];
    if (existing) {
      existing.qty = (Number(existing.qty || existing.quantity) || 0) + amount;
      existing.quantity = existing.qty;
    } else {
      cart.push({
        id: selected.id,
        qty: amount,
        quantity: amount,
        addedAt: new Date().toISOString()
      });
    }
    if (!ui.storage.set('pl_cart', cart)) {
      notify('Cart could not be saved. Please enable browser storage and try again.');
      return false;
    }
    window.dispatchEvent(new CustomEvent('purelee:cart-updated', {
      detail: { productId: selected.id }
    }));
    notify(selected.shortName + ' added to your cart.');
    if (button) {
      button.textContent = 'Added to Cart ✓';
      button.disabled = true;
      window.setTimeout(function () {
        if (button.isConnected) {
          button.disabled = false;
          button.innerHTML = '<i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart';
          createIcons();
        }
      }, 1200);
    }
    return true;
  }

  function toggleWishlist() {
    if (!ui || !ui.storage) {
      notify('Wishlist storage is unavailable. Please try again.');
      return false;
    }
    var saved = ui.storage.get('pl_wishlist', []);
    if (!Array.isArray(saved)) {
      saved = [];
    }
    var ids = saved.map(function (item) {
      return typeof item === 'string' ? item : item && item.id;
    });
    var index = ids.indexOf(product.id);
    var added = index === -1;
    if (added) {
      saved.push(product.id);
    } else {
      saved.splice(index, 1);
    }
    if (!ui.storage.set('pl_wishlist', saved)) {
      notify('Wishlist could not be saved. Please enable browser storage and try again.');
      return false;
    }
    var button = document.querySelector('[data-pdp-wishlist]');
    if (button) {
      button.classList.toggle('is-active', added);
      button.setAttribute('aria-pressed', String(added));
      button.innerHTML = '<i data-lucide="heart" aria-hidden="true"></i>' +
        (added ? 'Saved to Wishlist' : 'Save to Wishlist');
      createIcons();
    }
    window.dispatchEvent(new CustomEvent('purelee:wishlist-updated', {
      detail: { productId: product.id }
    }));
    notify(added
      ? product.shortName + ' saved to your wishlist.'
      : product.shortName + ' removed from your wishlist.');
    return true;
  }

  function ensureLightbox() {
    if (lightbox) {
      return;
    }
    lightbox = document.createElement('div');
    lightbox.className = 'pl-pdp-lightbox';
    lightbox.setAttribute('data-pdp-lightbox', '');
    lightbox.hidden = true;
    lightbox.innerHTML =
      '<button class="pl-pdp-lightbox-backdrop" type="button" data-pdp-lightbox-close aria-label="Close image zoom"></button>' +
      '<div class="pl-pdp-lightbox-panel" role="dialog" aria-modal="true" aria-label="Product image zoom">' +
      '<button class="pl-pdp-lightbox-close" type="button" data-pdp-lightbox-close aria-label="Close image zoom"><i data-lucide="x" aria-hidden="true"></i></button>' +
      '<button type="button" class="pl-pdp-lightbox-arrow pl-pdp-lightbox-prev" data-pdp-lightbox-step="-1" aria-label="Previous image"><i data-lucide="chevron-left" aria-hidden="true"></i></button>' +
      '<img data-pdp-lightbox-image alt="" decoding="async"/>' +
      '<button type="button" class="pl-pdp-lightbox-arrow pl-pdp-lightbox-next" data-pdp-lightbox-step="1" aria-label="Next image"><i data-lucide="chevron-right" aria-hidden="true"></i></button></div>';
    document.body.appendChild(lightbox);
    lightboxImage = lightbox.querySelector('[data-pdp-lightbox-image]');
  }

  function openLightbox() {
    if (!images.length) {
      return;
    }
    ensureLightbox();
    lightbox.hidden = false;
    lightboxImage.src = images[imageIndex];
    lightboxImage.alt = product.images && product.images.alt || product.name;
    lightbox.querySelectorAll('[data-pdp-lightbox-step]').forEach(function (button) {
      button.hidden = images.length < 2;
    });
    lightboxPreviousFocus = document.activeElement;
    bodyOverflowBeforeLightbox = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    createIcons();
    var closeButton = lightbox.querySelector('.pl-pdp-lightbox-close');
    if (closeButton) {
      closeButton.focus();
    }
  }

  function closeLightbox() {
    if (!lightbox || lightbox.hidden) {
      return;
    }
    lightbox.hidden = true;
    document.body.style.overflow = bodyOverflowBeforeLightbox;
    if (lightboxPreviousFocus && lightboxPreviousFocus.isConnected) {
      lightboxPreviousFocus.focus();
    }
  }

  function updateStickyVisibility() {
    var sticky = document.querySelector('[data-pdp-sticky]');
    if (!sticky) {
      return;
    }
    var mobile = window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
    sticky.hidden = !mobile || !buyboxPassed || footerVisible;
  }

  function observeBuybox() {
    if (buyboxObserver) {
      buyboxObserver.disconnect();
    }
    if (footerObserver) {
      footerObserver.disconnect();
    }
    var buybox = document.querySelector('[data-pdp-add]');
    var footer = document.querySelector('.pl-footer');
    buyboxPassed = false;
    footerVisible = false;
    if (window.IntersectionObserver && buybox && footer) {
      buyboxObserver = new IntersectionObserver(function (entries) {
        buyboxPassed = !entries[0].isIntersecting &&
          entries[0].boundingClientRect.bottom < 0;
        updateStickyVisibility();
      }, { threshold: 0.05 });
      footerObserver = new IntersectionObserver(function (entries) {
        footerVisible = entries[0].isIntersecting;
        updateStickyVisibility();
      }, { threshold: 0.01 });
      buyboxObserver.observe(buybox);
      footerObserver.observe(footer);
    } else {
      if (!scrollHandler) {
        scrollHandler = function () {
          var button = document.querySelector('[data-pdp-add]');
          var pageFooter = document.querySelector('.pl-footer');
          buyboxPassed = button ? button.getBoundingClientRect().bottom < 0 : false;
          footerVisible = pageFooter ? pageFooter.getBoundingClientRect().top < window.innerHeight : false;
          updateStickyVisibility();
        };
        window.addEventListener('scroll', scrollHandler, { passive: true });
        window.addEventListener('resize', scrollHandler);
      }
      scrollHandler();
    }
  }

  function updatePageProduct(item) {
    if (!item) {
      return;
    }
    product = item;
    imageIndex = 0;
    checkedPincode = null;
    updateUrl();
    renderPage();
  }

  function renderNotice(message) {
    var notice = document.querySelector('[data-pdp-notice]');
    if (!notice) {
      return;
    }
    notice.hidden = !message;
    notice.innerHTML = message
      ? '<p>' + escapeHtml(message) + ' <a href="shop.html#products">Return to the full storefront <span aria-hidden="true">→</span></a></p>'
      : '';
  }

  function handleClick(event) {
    var target = event.target instanceof Element ? event.target : event.target.parentElement;
    if (!target) {
      return;
    }
    var variantButton = target.closest('[data-pdp-variant]');
    var imageButton = target.closest('[data-pdp-image]');
    var imageStep = target.closest('[data-pdp-image-step]');
    var zoomButton = target.closest('[data-pdp-zoom]');
    var qtyButton = target.closest('[data-pdp-qty]');
    var pinCheck = target.closest('[data-pdp-check-pin]');
    var pinChip = target.closest('[data-pdp-pin]');
    var addButton = target.closest('[data-pdp-add], [data-sticky-add]');
    var wishlistButton = target.closest('[data-pdp-wishlist]');
    var tabButton = target.closest('[data-pdp-tab]');
    var relatedQuickView = target.closest('[data-related-qv]');
    var relatedAdd = target.closest('[data-related-add]');
    var lightboxCloseButton = target.closest('[data-pdp-lightbox-close]');
    var lightboxStep = target.closest('[data-pdp-lightbox-step]');

    if (variantButton) {
      updatePageProduct(catalog.getById(variantButton.getAttribute('data-pdp-variant')));
    } else if (imageButton) {
      changeImage(Number(imageButton.getAttribute('data-pdp-image')));
    } else if (imageStep) {
      changeImage(imageIndex + Number(imageStep.getAttribute('data-pdp-image-step')));
    } else if (zoomButton) {
      openLightbox();
    } else if (qtyButton) {
      quantity = Math.min(10, Math.max(1, quantity + Number(qtyButton.getAttribute('data-pdp-qty'))));
      var output = document.querySelector('[data-pdp-quantity]');
      if (output) {
        output.textContent = String(quantity);
      }
      updateWhatsappLinks();
    } else if (pinChip) {
      var pinInput = document.getElementById('pl-pdp-pincode');
      pinInput.value = pinChip.getAttribute('data-pdp-pin');
      showPinResult(quickView.checkPincode(pinInput.value));
    } else if (pinCheck) {
      var input = document.getElementById('pl-pdp-pincode');
      showPinResult(quickView.checkPincode(input ? input.value : ''));
    } else if (addButton) {
      addToCart(addButton, product, quantity);
    } else if (wishlistButton) {
      toggleWishlist();
    } else if (tabButton) {
      activeTab = tabButton.getAttribute('data-pdp-tab');
      renderDetails();
      var selectedTab = document.querySelector('[data-pdp-tab="' + activeTab + '"]');
      if (selectedTab) {
        selectedTab.focus();
      }
    } else if (relatedQuickView) {
      quickView.open(relatedQuickView.getAttribute('data-related-qv'));
    } else if (relatedAdd) {
      var relatedProduct = catalog.getById(relatedAdd.getAttribute('data-related-add'));
      if (relatedProduct) {
        addToCart(relatedAdd, relatedProduct, 1);
      }
    } else if (lightboxCloseButton) {
      closeLightbox();
    } else if (lightboxStep) {
      changeImage(imageIndex + Number(lightboxStep.getAttribute('data-pdp-lightbox-step')));
    }
  }

  function initialize() {
    var root = document.querySelector('[data-pdp-root]');
    if (!catalog || !root || !quickView || typeof quickView.checkPincode !== 'function') {
      renderNotice('Product details are temporarily unavailable.');
      return;
    }
    var params = new URLSearchParams(window.location.search);
    var slug = params.get('slug');
    var id = params.get('id');
    var unknown = false;
    product = slug ? catalog.getBySlug(slug) : id ? catalog.getById(id) : null;
    if (!product && (slug || id)) {
      unknown = true;
    }
    unknownProductRequested = unknown;
    if (!product) {
      product = catalog.getBySlug('purelee-aqua-4070-copper-zinc-alkaline') ||
        (catalog.getFeatured(1)[0] || catalog.products[0]);
    }
    if (!product) {
      renderNotice('No products are available right now.');
      return;
    }
    if (unknown) {
      renderNotice('We could not find that product. Here is a featured PureLee product while you browse alternatives.');
    }
    renderPage();
    document.addEventListener('click', handleClick);
    document.addEventListener('input', function (event) {
      if (event.target && event.target.id === 'pl-pdp-pincode') {
        checkedPincode = null;
        event.target.removeAttribute('aria-invalid');
        var resultNode = document.querySelector('[data-pdp-pin-result]');
        if (resultNode) {
          resultNode.innerHTML = '';
        }
        updateWhatsappLinks();
      }
    });
    document.addEventListener('keydown', function (event) {
      if (lightbox && !lightbox.hidden) {
        if (event.key === 'Escape') {
          closeLightbox();
        } else if (event.key === 'ArrowLeft') {
          changeImage(imageIndex - 1);
        } else if (event.key === 'ArrowRight') {
          changeImage(imageIndex + 1);
        } else if (event.key === 'Tab') {
          var focusable = lightbox.querySelectorAll('button:not([disabled]):not([hidden])');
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
        return;
      }
      if (event.key === 'Enter' && event.target instanceof Element &&
        event.target.id === 'pl-pdp-pincode') {
        event.preventDefault();
        showPinResult(quickView.checkPincode(event.target.value));
        return;
      }
      if (event.target instanceof Element && event.target.matches('[data-pdp-tab]') &&
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        var tabs = Array.prototype.slice.call(document.querySelectorAll('[data-pdp-tab]'));
        var current = tabs.indexOf(event.target);
        var next = (current + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
        event.preventDefault();
        tabs[next].focus();
        tabs[next].click();
      }
    });
    window.addEventListener('purelee:wishlist-updated', function () {
      var button = document.querySelector('[data-pdp-wishlist]');
      if (!button) {
        return;
      }
      var saved = isWishlisted(product.id);
      button.classList.toggle('is-active', saved);
      button.setAttribute('aria-pressed', String(saved));
      button.innerHTML = '<i data-lucide="heart" aria-hidden="true"></i>' +
        (saved ? 'Saved to Wishlist' : 'Save to Wishlist');
      createIcons();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
