(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var checkPincode = ui.checkPincode;
  var modal = null;
  var content = null;
  var activeProduct = null;
  var activeImages = [];
  var activeImageIndex = 0;
  var quantity = 1;
  var checkedPincode = null;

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

  function notify(message, options) {
    if (window.PureLeeNav && typeof window.PureLeeNav.showToast === 'function') {
      window.PureLeeNav.showToast(message, options);
      return;
    }
    var toast = document.querySelector('[data-pl-nav-toast]');
    if (toast) {
      toast.textContent = message;
      toast.classList.add('is-visible');
    }
  }

  function categoryLabel(categoryId) {
    var categories = catalog && Array.isArray(catalog.categories) ? catalog.categories : [];
    var category = categories.filter(function (item) {
      return item.id === categoryId;
    })[0];
    return category ? category.label : 'PureLee';
  }

  function productUrl(product) {
    return product.slug
      ? 'product.html?slug=' + encodeURIComponent(product.slug)
      : 'product.html?id=' + encodeURIComponent(product.id);
  }

  function getImages(product) {
    var images = [];
    var source = product.images || {};
    [source.primary].concat(Array.isArray(source.gallery) ? source.gallery : []).forEach(function (image) {
      if (image && images.indexOf(image) === -1) {
        images.push(image);
      }
    });
    return images;
  }

  function specChips(product) {
    var specs = product.specs || {};
    var values = [];
    if (specs.tankCapacity) {
      values.push(specs.tankCapacity + ' tank');
    }
    if (Number.isFinite(Number(specs.stages)) && specs.stages !== null && specs.stages !== '') {
      values.push(specs.stages + '-Stage');
    }
    if (specs.ratedLifeLabel) {
      values.push(specs.ratedLifeLabel + ' life');
    }
    if (specs.technology && !values.length) {
      values.push(specs.technology);
    }
    return values.slice(0, 3).map(function (value) {
      return '<span class="pl-qv-spec">' + escapeHtml(value) + '</span>';
    }).join('');
  }

  function renderBadges(product) {
    var badges = [];
    if (product.isSmartIoT) {
      badges.push('<span class="pl-qv-badge pl-qv-badge-smart">Smart IoT</span>');
    }
    if (product.hasCopperAlkaline) {
      badges.push('<span class="pl-qv-badge pl-qv-badge-copper">Copper + Zinc + Alkaline</span>');
    }
    return badges.join('');
  }

  // Both purchase surfaces use the same selectable finishes, stock and quantity pricing.
  function canBuy(item) {
    return item.inStock === true && Number.isFinite(Number(item.price)) && Number(item.price) > 0;
  }

  function availability(item) {
    return canBuy(item) ? 'Listed in stock' : item.inStock === false ? 'Out of stock' : 'Call to confirm availability';
  }

  function purchaseLabel(item, count) {
    return canBuy(item) ? 'Add to Cart · ' + formatPrice(item.price * count) : availability(item);
  }

  function renderPrice(item, surface) {
    var price = Number(item.price);
    var mrp = Number(item.mrp);
    var discount = catalog.getDiscountPercent(item);
    var hasPrice = Number.isFinite(price) && price > 0;
    var className = surface === 'pdp' ? 'pl-pdp-price-row' : 'pl-qv-price';
    return '<div class="' + className + '"><strong>' +
      (hasPrice ? escapeHtml(formatPrice(price)) : 'Call for price') + '</strong>' +
      (hasPrice && mrp > price ? '<del>' + escapeHtml(formatPrice(mrp)) + '</del>' : '') +
      (hasPrice && discount > 0 ? '<span class="pl-pdp-saving-pill">' + discount + '% OFF</span>' : '') +
      '</div><p class="pl-product-stock' + (canBuy(item) ? '' : ' is-unavailable') + '">' +
      availability(item) + '</p>';
  }

  function renderVariantPicker(product, surface) {
    var variants = catalog.getVariants(product.id);
    if (variants.length < 2) return '';
    var prefix = 'pl-' + surface + '-variant';
    return '<fieldset class="pl-product-finishes ' + prefix + 's"><legend>Model &amp; finish</legend><div>' +
      variants.map(function (variant) {
        var color = variant.colorName || variant.shortName || variant.name;
        var model = String(variant.sku || '').match(/\d{3,4}/);
        var selected = variant.id === product.id;
        var note = canBuy(variant) ? '' : ' · ' + availability(variant);
        return '<button class="' + prefix + (selected ? ' is-active' : '') +
          '" type="button" data-' + surface + '-variant="' + escapeHtml(variant.id) +
          '" aria-pressed="' + selected + '">' +
          '<span class="pl-product-swatch" style="--pl-finish:' +
          escapeHtml(variant.swatchHex || '#E2E8F0') + '" aria-hidden="true"></span>' +
          '<strong>' + escapeHtml(color) + '</strong><small>' +
          escapeHtml((model ? 'Model ' + model[0] : variant.sku) + note) + '</small></button>';
      }).join('') + '</div></fieldset>';
  }

  function deliveryResultMarkup(result, surface) {
    if (!result) return '';
    var className = surface === 'pdp' ? 'pl-pdp-pin-result' : 'pl-qv-delivery-result';
    if (!result.valid) {
      return '<p class="' + className + ' is-error" role="alert">' + escapeHtml(result.error) + '</p>';
    }
    return '<div class="' + className + '" role="status" tabindex="-1"><strong>' +
      escapeHtml(result.region) + '</strong><span>' + escapeHtml(result.detail) +
      '</span><a class="pl-product-confirm" href="' + window.PureLeeBusinessContact.tel + '">Call ' +
      escapeHtml(window.PureLeeBusinessContact.display) + '</a></div>';
  }

  function imageCaption(src) {
    return src?.endsWith('lineup-500-series.png') ? 'Representative image · 500 Series' : '';
  }

  function moveThumbnail(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    var buttons = Array.from(event.target.parentElement.querySelectorAll('button'));
    var index = buttons.indexOf(event.target);
    var steps = { Home: 0, End: buttons.length - 1, ArrowLeft: index - 1, ArrowRight: index + 1 };
    if (!Number.isInteger(steps[event.key])) return;
    event.preventDefault();
    var next = buttons[(steps[event.key] + buttons.length) % buttons.length];
    next.focus();
    next.click();
  }

  function showCoverage(input, container, result, surface) {
    container.innerHTML = deliveryResultMarkup(result, surface);
    input.setAttribute('aria-invalid', String(!result.valid));
    var target = result.valid ? container.firstElementChild : input;
    // Keep the newly focused status in the dialog's Tab sequence before the call link.
    if (result.valid && surface === 'qv') target.tabIndex = 0;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  }

  function ensureModal() {
    if (modal) {
      return;
    }
    modal = document.createElement('div');
    modal.className = 'pl-qv-modal';
    modal.setAttribute('data-pl-qv-modal', '');
    modal.hidden = true;
    modal.innerHTML =
      '<button class="pl-qv-backdrop" type="button" data-qv-backdrop aria-label="Close quick view"></button>' +
      '<section class="pl-qv-dialog" role="dialog" aria-modal="true" aria-labelledby="pl-qv-title" tabindex="-1" data-qv-dialog>' +
      '<div class="pl-qv-toolbar"><button class="pl-qv-close" type="button" data-qv-close aria-label="Close quick view"><i data-lucide="x" aria-hidden="true"></i></button></div>' +
      '<div class="pl-qv-content" data-qv-content></div></section>';
    document.body.appendChild(modal);
    content = modal.querySelector('[data-qv-content]');
    // A notification shares the dialog and can shrink the scrollable area after a click.
    if (window.ResizeObserver) {
      var previousHeight = 0;
      new ResizeObserver(function (entries) {
        var height = entries[0].contentRect.height;
        var shrank = height < previousHeight;
        previousHeight = height;
        var focused = document.activeElement;
        if (shrank && !modal.hidden && content.contains(focused)) {
          focused.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        }
      }).observe(content);
    }
  }

  function render() {
    if (!activeProduct || !content) {
      return;
    }
    var product = activeProduct;
    var images = activeImages;
    var image = images[activeImageIndex] || product.images && product.images.primary || '';
    var alt = product.images && product.images.alt || product.name;
    var disabled = canBuy(product) ? '' : ' disabled';
    checkedPincode = checkedPincode || ui.savedCoverage();
    var pinValue = checkedPincode ? checkedPincode.pincode : '';
    var gallery = images.length > 1
      ? '<div role="group" class="pl-qv-thumbnails" aria-label="Product images">' +
        images.map(function (src, index) {
          return '<button type="button" class="pl-qv-thumb' +
            (index === activeImageIndex ? ' is-active' : '') +
            '" data-qv-image="' + index + '" aria-label="Show product image ' +
            (index + 1) + '" aria-pressed="' + String(index === activeImageIndex) +
            '"><img src="' + escapeHtml(src) + '" alt="" loading="lazy" decoding="async"/></button>';
        }).join('') + '</div>'
      : '';
    var wishlist = ui && ui.storage ? ui.storage.get('pl_wishlist', []) : [];
    var wishlisted = Array.isArray(wishlist) && wishlist.some(function (item) {
      return (typeof item === 'string' ? item : item && item.id) === product.id;
    });
    content.innerHTML =
      '<div class="pl-qv-product">' +
        '<header class="pl-qv-summary">' +
          '<p class="pl-qv-category">' + escapeHtml(categoryLabel(product.category)) +
            (product.sku ? ' · SKU ' + escapeHtml(product.sku) : '') + '</p>' +
          '<h2 id="pl-qv-title">' + escapeHtml(product.name || 'PureLee product') + '</h2>' +
          renderPrice(product, 'qv') +
        '</header>' +
        '<div class="pl-qv-gallery">' +
          '<div class="pl-qv-image-stage">' +
            (image
              ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(alt) + '" data-qv-main-image loading="lazy" decoding="async"/>'
              : '<i data-lucide="' + escapeHtml(product.visualIcon || 'droplets') + '" aria-hidden="true"></i>') +
          '</div>' + gallery +
          '<p class="pl-product-caption" data-qv-caption>' + imageCaption(image) + '</p>' +
        '</div>' +
        '<div class="pl-qv-copy">' +
          renderVariantPicker(product, 'qv') +
          '<div class="pl-qv-quantity"><span>Quantity</span><div>' +
            '<button type="button" data-qv-qty="-1" aria-label="Decrease quantity"' + disabled + '>−</button>' +
            '<output aria-live="polite" data-qv-qty-value>' + quantity + '</output>' +
            '<button type="button" data-qv-qty="1" aria-label="Increase quantity"' + disabled + '>+</button>' +
          '</div></div>' +
          '<div class="pl-qv-actions">' +
            '<button class="pl-btn pl-btn-primary" type="button" data-qv-add' +
              disabled + '>' + escapeHtml(purchaseLabel(product, quantity)) + '</button>' +
            '<button class="pl-btn pl-btn-outline pl-qv-wishlist' + (wishlisted ? ' is-active' : '') +
              '" type="button" data-qv-wishlist="' + escapeHtml(product.id) + '" aria-pressed="' + String(wishlisted) +
              '"><i data-lucide="heart" aria-hidden="true"></i>' + (wishlisted ? 'Saved' : 'Wishlist') + '</button>' +
            (product.category !== 'spares'
              ? '<button class="pl-compare-btn" type="button" data-pl-compare-toggle="' + escapeHtml(product.id) +
                '" aria-pressed="false"><i data-lucide="scale" aria-hidden="true"></i><span data-pl-compare-label>Compare</span></button>'
              : '') +
            '<a class="pl-btn pl-btn-outline" href="' + escapeHtml(productUrl(product)) +
              '">View Full Details <span aria-hidden="true">→</span></a>' +
            '<a class="pl-btn pl-btn-call" href="' + window.PureLeeBusinessContact.tel +
              '"><i data-lucide="phone" aria-hidden="true"></i>' +
              (canBuy(product) ? 'Call about product' : 'Call for availability') + '</a>' +
          '</div>' +
          '<div role="group" class="pl-qv-specs" aria-label="Key specifications">' + renderBadges(product) + specChips(product) + '</div>' +
          (product.shortDesc
            ? '<p class="pl-qv-description">' + escapeHtml(product.shortDesc) + '</p>'
            : '') +
          '<section class="pl-qv-delivery" aria-label="Delivery and installation availability">' +
            '<label for="pl-qv-pincode">Enter pincode for delivery &amp; installation</label>' +
            '<div class="pl-qv-pin-controls"><input id="pl-qv-pincode" aria-describedby="pl-qv-coverage" type="text" inputmode="numeric" autocomplete="postal-code" pattern="[1-9][0-9]{5}" value="' + escapeHtml(pinValue) + '" placeholder="6-digit pincode"' +
              (checkedPincode && !checkedPincode.valid ? ' aria-invalid="true"' : '') + '/>' +
              '<button type="button" data-qv-check-pin>Check</button></div>' +
            '<div id="pl-qv-coverage" data-qv-delivery-result>' + deliveryResultMarkup(checkedPincode, 'qv') + '</div>' +
          '</section>' +
          '<button class="pl-qv-done" type="button" data-qv-done>Close Quick View</button>' +
        '</div>' +
      '</div>';
    if (window.lucide) {
      window.lucide.createIcons();
    }
    if (window.PureLeeCompare) {
      window.PureLeeCompare.syncButtons();
    }
  }

  function updateImage(index) {
    activeImageIndex = (index + activeImages.length) % activeImages.length;
    var image = content.querySelector('[data-qv-main-image]');
    if (image) {
      image.src = activeImages[activeImageIndex];
      var caption = imageCaption(activeImages[activeImageIndex]);
      image.alt = caption || activeProduct.images.alt || activeProduct.name;
      content.querySelector('[data-qv-caption]').textContent = caption;
    }
    content.querySelectorAll('[data-qv-image]').forEach(function (button) {
      var selected = Number(button.getAttribute('data-qv-image')) === activeImageIndex;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  function showDelivery(result) {
    checkedPincode = result;
    showCoverage(content.querySelector('#pl-qv-pincode'), content.querySelector('[data-qv-delivery-result]'), result, 'qv');
  }

  function addToCart(button) {
    if (!activeProduct || !ui || !ui.storage) {
      notify('Cart storage is unavailable. Please try again or contact PureLee.');
      return false;
    }
    if (!canBuy(activeProduct) || button.getAttribute('aria-disabled') === 'true') return false;
    var cart = ui.storage.get('pl_cart', []);
    if (!Array.isArray(cart)) {
      cart = [];
    }
    var existing = cart.filter(function (item) {
      return item && item.id === activeProduct.id;
    })[0];
    if (existing) {
      existing.qty = (Number(existing.qty || existing.quantity) || 0) + quantity;
      existing.quantity = existing.qty;
    } else {
      cart.push({
        id: activeProduct.id,
        qty: quantity,
        quantity: quantity,
        addedAt: new Date().toISOString()
      });
    }
    if (!ui.storage.set('pl_cart', cart)) {
      notify('Cart could not be saved. Please enable browser storage and try again.');
      return false;
    }
    window.dispatchEvent(new CustomEvent('purelee:cart-updated', {
      detail: { productId: activeProduct.id }
    }));
    notify(activeProduct.shortName + ' added to your cart.', window.PureLeeCart ? {
      actionLabel: 'View Cart',
      onAction: function () { window.PureLeeCart.open(button); }
    } : undefined);
    if (button) {
      button.textContent = 'Added to Cart ✓';
      button.setAttribute('aria-disabled', 'true');
      window.setTimeout(function () {
        if (button.isConnected && activeProduct) {
          button.removeAttribute('aria-disabled');
          button.textContent = purchaseLabel(activeProduct, quantity);
        }
      }, 1200);
    }
    return true;
  }

  function toggleWishlist() {
    if (!activeProduct || !ui || !ui.storage) {
      notify('Wishlist storage is unavailable. Please try again.');
      return false;
    }
    var wishlist = ui.storage.get('pl_wishlist', []);
    if (!Array.isArray(wishlist)) {
      wishlist = [];
    }
    var ids = wishlist.map(function (item) {
      return typeof item === 'string' ? item : item && item.id;
    });
    var index = ids.indexOf(activeProduct.id);
    var added = index === -1;
    if (added) {
      wishlist.push(activeProduct.id);
    } else {
      wishlist.splice(index, 1);
    }
    if (!ui.storage.set('pl_wishlist', wishlist)) {
      notify('Wishlist could not be saved. Please enable browser storage and try again.');
      return false;
    }
    document.querySelectorAll('[data-pl-wishlist-product]').forEach(function (button) {
      var saved = button.getAttribute('data-pl-wishlist-product') === activeProduct.id
        ? added
        : button.getAttribute('aria-pressed') === 'true';
      if (button.getAttribute('data-pl-wishlist-product') === activeProduct.id) {
        button.classList.toggle('is-active', saved);
        button.setAttribute('aria-pressed', String(saved));
        button.setAttribute('aria-label', saved ? 'Remove from wishlist' : 'Add to wishlist');
      }
    });
    var qvButton = content.querySelector('[data-qv-wishlist]');
    if (qvButton) {
      qvButton.classList.toggle('is-active', added);
      qvButton.setAttribute('aria-pressed', String(added));
      qvButton.innerHTML = '<i data-lucide="heart" aria-hidden="true"></i>' +
        (added ? 'Saved' : 'Wishlist');
      if (window.lucide) {
        window.lucide.createIcons();
      }
    }
    window.dispatchEvent(new CustomEvent('purelee:wishlist-updated', {
      detail: { productId: activeProduct.id }
    }));
    notify(added
      ? activeProduct.shortName + ' saved to your wishlist.'
      : activeProduct.shortName + ' removed from your wishlist.');
    return true;
  }

  function open(productId, opener = document.activeElement) {
    var product = catalog && catalog.getById(productId);
    if (!product) {
      notify('Product details are temporarily unavailable.');
      return false;
    }
    ensureModal();
    activeProduct = product;
    activeImages = getImages(product);
    activeImageIndex = 0;
    quantity = 1;
    checkedPincode = null;
    render();
    modal.hidden = false;
    content.scrollTop = 0;
    window.PureLeeWishlist?.recordView(product.id);
    ui.modal.open(modal, {
      panel: modal.querySelector('[data-qv-dialog]'),
      backdrop: modal.querySelector('[data-qv-backdrop]'),
      opener,
      initialFocus: '[data-qv-close]',
      dismiss: close
    });
    return true;
  }

  function close(restoreFocus) {
    if (!modal || modal.hidden) {
      return false;
    }
    modal.hidden = true;
    activeProduct = null;
    checkedPincode = null;
    ui.modal.close(modal, restoreFocus);
    return true;
  }

  function handleClick(event) {
    if (!modal || modal.hidden) {
      return;
    }
    var target = event.target instanceof Element ? event.target : event.target.parentElement;
    if (!target) {
      return;
    }
    var closeButton = target.closest('[data-qv-close], [data-qv-done], [data-qv-backdrop]');
    var variantButton = target.closest('[data-qv-variant]');
    var imageButton = target.closest('[data-qv-image]');
    var quantityButton = target.closest('[data-qv-qty]');
    var pinButton = target.closest('[data-qv-check-pin]');
    var addButton = target.closest('[data-qv-add]');
    var wishlistButton = target.closest('[data-qv-wishlist]');
    if (closeButton) {
      close(true);
    } else if (variantButton) {
      var selected = catalog.getById(variantButton.getAttribute('data-qv-variant'));
      if (selected && selected.id !== activeProduct.id) {
        activeProduct = selected;
        activeImages = getImages(selected);
        activeImageIndex = 0;
        render();
        var activeVariantButton = content.querySelector('[data-qv-variant="' + selected.id + '"]');
        if (activeVariantButton) {
          activeVariantButton.focus();
        }
      }
    } else if (imageButton) {
      updateImage(Number(imageButton.getAttribute('data-qv-image')));
    } else if (quantityButton) {
      quantity = Math.min(10, Math.max(1, quantity + Number(quantityButton.getAttribute('data-qv-qty'))));
      var output = content.querySelector('[data-qv-qty-value]');
      if (output) {
        output.textContent = String(quantity);
        var add = content.querySelector('[data-qv-add]');
        if (!add.hasAttribute('aria-disabled')) add.textContent = purchaseLabel(activeProduct, quantity);
      }
    } else if (pinButton) {
      var input = content.querySelector('#pl-qv-pincode');
      showDelivery(checkPincode(input ? input.value : ''));
    } else if (addButton) {
      addToCart(addButton);
    } else if (wishlistButton) {
      toggleWishlist();
    }
  }

  document.addEventListener('click', handleClick);
  document.addEventListener('keydown', function (event) {
    if (!modal || modal.hidden) {
      return;
    }
    if (event.target.matches?.('[data-qv-image]')) {
      moveThumbnail(event);
      return;
    }
    if (event.key === 'Enter' && event.target instanceof Element &&
      event.target.id === 'pl-qv-pincode') {
      event.preventDefault();
      showDelivery(checkPincode(event.target.value));
    }
  });
  document.addEventListener('input', function (event) {
    if (event.target && event.target.id === 'pl-qv-pincode') {
      checkedPincode = null;
      var result = content.querySelector('[data-qv-delivery-result]');
      if (result) {
        result.innerHTML = '';
      }
      event.target.removeAttribute('aria-invalid');
    }
  });

  window.PureLeeQuickView = {
    open: open,
    close: close,
    checkPincode: checkPincode,
    canBuy: canBuy,
    purchaseLabel: purchaseLabel,
    renderPrice: renderPrice,
    renderVariantPicker: renderVariantPicker,
    deliveryResultMarkup: deliveryResultMarkup,
    imageCaption: imageCaption,
    moveThumbnail: moveThumbnail,
    showCoverage: showCoverage
  };
}());
