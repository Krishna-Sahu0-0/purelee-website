(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var modal = null;
  var content = null;
  var activeProduct = null;
  var activeImages = [];
  var activeImageIndex = 0;
  var quantity = 1;
  var checkedPincode = null;
  var previousFocus = null;
  var bodyOverflowBeforeModal = '';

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

  function checkPincode(pin) {
    var value = String(pin == null ? '' : pin).trim();
    if (!/^[1-9][0-9]{5}$/.test(value)) {
      return {
        valid: false,
        pincode: value,
        error: 'Enter a valid 6-digit Indian pincode.'
      };
    }

    var numericPin = Number(value);
    var result = {
      valid: true,
      pincode: value,
      region: 'India',
      delivery: '4–7 Business Days Courier Dispatch',
      installation: 'Guided Video & WhatsApp Setup',
      freeTdsTest: false,
      tone: 'regional'
    };

    if (numericPin >= 760001 && numericPin <= 760010) {
      result.region = 'Berhampur City';
      result.delivery = 'Same-Day / Next-Day Delivery';
      result.installation = 'Free Technician Installation';
      result.freeTdsTest = true;
      result.tone = 'local';
    } else if (value.slice(0, 3) === '761') {
      result.region = 'Ganjam District';
      result.delivery = '1–2 Business Days Delivery';
      result.installation = 'Free Doorstep Installation';
      result.localities = ['Chhatrapur', 'Gopalpur', 'Hinjilicut', 'Aska'];
      result.tone = 'district';
    } else if (/^7[5-7][0-9]{4}$/.test(value)) {
      result.region = 'Odisha';
      result.delivery = '2–4 Business Days Delivery';
      result.installation = 'Regional Installation Support';
      result.tone = 'odisha';
    }

    var saved = Boolean(ui && ui.storage && ui.storage.set('pl_pincode', value));
    result.persisted = saved;
    if (!saved) {
      notify('Delivery is available, but this pincode could not be saved in browser storage.');
    }
    return result;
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

  function whatsappUrl(product, count, pin) {
    var total = Number(product.price || 0) * count;
    var message = 'Hi PureLee, I would like to order ' + product.name +
      ' (SKU: ' + product.sku + '), quantity ' + count +
      ', total ' + formatPrice(total) + '.' +
      (pin ? ' Delivery pincode: ' + pin + '.' : '');
    return 'https://wa.me/917008804323?text=' + encodeURIComponent(message);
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
    var discount = catalog && catalog.getDiscountPercent
      ? catalog.getDiscountPercent(product)
      : 0;
    if (discount > 0) {
      badges.push('<span class="pl-qv-badge pl-qv-badge-discount">' + discount + '% OFF</span>');
    }
    return badges.join('');
  }

  function renderVariantPicker(product) {
    var variants = catalog && typeof catalog.getVariants === 'function'
      ? catalog.getVariants(product.id)
      : [];
    if (variants.length < 2) {
      return '';
    }
    return '<fieldset class="pl-qv-variants"><legend>Color / finish</legend><div>' +
      variants.map(function (variant) {
        var label = variant.colorName || variant.shortName || variant.name;
        return '<button class="pl-qv-variant' + (variant.id === product.id ? ' is-active' : '') +
          '" type="button" data-qv-variant="' + escapeHtml(variant.id) +
          '" aria-pressed="' + String(variant.id === product.id) +
          '" aria-label="' + escapeHtml('Choose ' + label) + '">' +
          '<span class="pl-qv-swatch" style="--pl-qv-swatch:' +
          escapeHtml(variant.swatchHex || '#E2E8F0') + '" aria-hidden="true"></span>' +
          '<span>' + escapeHtml(label) + '</span><small>' + escapeHtml(variant.sku) + '</small></button>';
      }).join('') + '</div></fieldset>';
  }

  function deliveryResultMarkup(result) {
    if (!result) {
      return '';
    }
    if (!result.valid) {
      return '<p class="pl-qv-delivery-result is-error" role="alert">' +
        escapeHtml(result.error) + '</p>';
    }
    return '<div class="pl-qv-delivery-result is-' + escapeHtml(result.tone) +
      '" role="status"><strong>' + escapeHtml(result.region) + ' · ' +
      escapeHtml(result.delivery) + '</strong><span>' +
      escapeHtml(result.installation) +
      (result.freeTdsTest ? ' · Free Home Water TDS Test' : '') +
      '</span>' + (result.localities
        ? '<small>Ganjam service towns: ' + escapeHtml(result.localities.join(', ')) + '</small>'
        : '') + '</div>';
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
      '<div class="pl-qv-content" data-qv-content></div></section>';
    document.body.appendChild(modal);
    content = modal.querySelector('[data-qv-content]');
  }

  function render() {
    if (!activeProduct || !content) {
      return;
    }
    var product = activeProduct;
    var images = activeImages;
    var image = images[activeImageIndex] || product.images && product.images.primary || '';
    var alt = product.images && product.images.alt || product.name;
    var mrp = Number(product.mrp);
    var price = Number(product.price);
    var discount = catalog.getDiscountPercent(product);
    var pinValue = checkedPincode ? checkedPincode.pincode :
      ui && ui.storage ? ui.storage.get('pl_pincode', '') : '';
    var gallery = images.length > 1
      ? '<div class="pl-qv-thumbnails" aria-label="Product images">' +
        images.map(function (src, index) {
          return '<button type="button" class="pl-qv-thumb' +
            (index === activeImageIndex ? ' is-active' : '') +
            '" data-qv-image="' + index + '" aria-label="Show product image ' +
            (index + 1) + '" aria-pressed="' + String(index === activeImageIndex) +
            '"><img src="' + escapeHtml(src) + '" alt="" loading="lazy" decoding="async"/></button>';
        }).join('') + '</div>'
      : '';
    var whatsappPin = checkedPincode && checkedPincode.valid ? checkedPincode.pincode : '';
    var wishlist = ui && ui.storage ? ui.storage.get('pl_wishlist', []) : [];
    var wishlisted = Array.isArray(wishlist) && wishlist.some(function (item) {
      return (typeof item === 'string' ? item : item && item.id) === product.id;
    });
    var dialog = modal.querySelector('[data-qv-dialog]');
    if (dialog) {
      dialog.setAttribute('aria-labelledby', 'pl-qv-title');
    }
    content.innerHTML =
      '<button class="pl-qv-close" type="button" data-qv-close aria-label="Close quick view"><i data-lucide="x" aria-hidden="true"></i></button>' +
      '<div class="pl-qv-product">' +
        '<div class="pl-qv-gallery">' +
          '<div class="pl-qv-image-stage" style="--pl-qv-accent:' +
            escapeHtml(product.visualAccent || '#F4F9FD') + '">' +
            '<div class="pl-qv-badges">' + renderBadges(product) + '</div>' +
            (image
              ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(alt) + '" data-qv-main-image loading="lazy" decoding="async"/>'
              : '<i data-lucide="' + escapeHtml(product.visualIcon || 'droplets') + '" aria-hidden="true"></i>') +
          '</div>' + gallery +
        '</div>' +
        '<div class="pl-qv-copy">' +
          '<p class="pl-qv-category">' + escapeHtml(categoryLabel(product.category)) +
            (product.sku ? ' · SKU ' + escapeHtml(product.sku) : '') + '</p>' +
          '<h2 id="pl-qv-title">' + escapeHtml(product.name || 'PureLee product') + '</h2>' +
          (product.shortDesc
            ? '<p class="pl-qv-description">' + escapeHtml(product.shortDesc) + '</p>'
            : '') +
          '<p class="pl-qv-price"><strong>' + escapeHtml(formatPrice(price)) + '</strong>' +
            (Number.isFinite(mrp) && mrp > price ? '<del>' + escapeHtml(formatPrice(mrp)) + '</del>' : '') +
            (discount > 0 ? '<span>' + discount + '% OFF</span>' : '') + '</p>' +
          renderVariantPicker(product) +
          '<div class="pl-qv-specs" aria-label="Key specifications">' + specChips(product) + '</div>' +
          '<section class="pl-qv-delivery" aria-label="Delivery and installation checker">' +
            '<label for="pl-qv-pincode">Check delivery &amp; installation</label>' +
            '<div class="pl-qv-pin-controls"><input id="pl-qv-pincode" type="text" inputmode="numeric" autocomplete="postal-code" maxlength="6" pattern="[1-9][0-9]{5}" value="' + escapeHtml(pinValue) + '" placeholder="6-digit pincode"/>' +
              '<button type="button" data-qv-check-pin>Check</button></div>' +
            '<button class="pl-qv-pin-chip" type="button" data-qv-pin-chip>760001 · Berhampur</button>' +
            '<div data-qv-delivery-result>' + deliveryResultMarkup(checkedPincode) + '</div>' +
          '</section>' +
          '<div class="pl-qv-quantity"><span>Quantity</span><div>' +
            '<button type="button" data-qv-qty="-1" aria-label="Decrease quantity">−</button>' +
            '<output aria-live="polite" data-qv-qty-value>' + quantity + '</output>' +
            '<button type="button" data-qv-qty="1" aria-label="Increase quantity">+</button>' +
          '</div></div>' +
          '<div class="pl-qv-actions">' +
            '<button class="pl-btn pl-btn-primary" type="button" data-qv-add><i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart</button>' +
            '<button class="pl-btn pl-btn-outline pl-qv-wishlist' + (wishlisted ? ' is-active' : '') +
              '" type="button" data-qv-wishlist="' + escapeHtml(product.id) + '" aria-pressed="' + String(wishlisted) +
              '"><i data-lucide="heart" aria-hidden="true"></i>Wishlist</button>' +
            (product.category !== 'spares'
              ? '<button class="pl-compare-btn" type="button" data-pl-compare-toggle="' + escapeHtml(product.id) +
                '" aria-pressed="false"><i data-lucide="scale" aria-hidden="true"></i><span data-pl-compare-label>Compare</span></button>'
              : '') +
            '<a class="pl-btn pl-btn-outline" href="' + escapeHtml(productUrl(product)) +
              '">View Full Details <span aria-hidden="true">→</span></a>' +
            '<a class="pl-btn pl-btn-whatsapp" href="' + escapeHtml(whatsappUrl(product, quantity, whatsappPin)) +
              '" data-qv-whatsapp target="_blank" rel="noopener noreferrer"><i data-lucide="message-circle" aria-hidden="true"></i>Order on WhatsApp</a>' +
          '</div>' +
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
    }
    content.querySelectorAll('[data-qv-image]').forEach(function (button) {
      var selected = Number(button.getAttribute('data-qv-image')) === activeImageIndex;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  function showDelivery(result) {
    checkedPincode = result;
    var resultContainer = content.querySelector('[data-qv-delivery-result]');
    if (resultContainer) {
      resultContainer.innerHTML = deliveryResultMarkup(result);
    }
    var input = content.querySelector('#pl-qv-pincode');
    if (input) {
      input.setAttribute('aria-invalid', String(!result.valid));
    }
    var link = content.querySelector('[data-qv-whatsapp]');
    if (link) {
      link.href = whatsappUrl(activeProduct, quantity, result.valid ? result.pincode : '');
    }
  }

  function addToCart(button) {
    if (!activeProduct || !ui || !ui.storage) {
      notify('Cart storage is unavailable. Please try again or contact PureLee.');
      return false;
    }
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
    notify(activeProduct.shortName + ' added to your cart.');
    if (button) {
      button.textContent = 'Added to Cart ✓';
      button.disabled = true;
      window.setTimeout(function () {
        if (button.isConnected) {
          button.disabled = false;
          button.innerHTML = '<i data-lucide="shopping-bag" aria-hidden="true"></i>Add to Cart';
          if (window.lucide) {
            window.lucide.createIcons();
          }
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
        (added ? 'Saved to Wishlist' : 'Wishlist');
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

  function open(productId) {
    var product = catalog && catalog.getById(productId);
    if (!product) {
      notify('Product details are temporarily unavailable.');
      return false;
    }
    ensureModal();
    previousFocus = document.activeElement;
    bodyOverflowBeforeModal = document.body.style.overflow;
    activeProduct = product;
    activeImages = getImages(product);
    activeImageIndex = 0;
    quantity = 1;
    checkedPincode = null;
    render();
    modal.hidden = false;
    window.PureLeeWishlist?.recordView(product.id);
    document.body.style.overflow = 'hidden';
    var dialog = modal.querySelector('[data-qv-dialog]');
    window.requestAnimationFrame(function () {
      if (dialog) {
        dialog.querySelector('[data-qv-close]').focus();
      }
    });
    return true;
  }

  function close(restoreFocus) {
    if (!modal || modal.hidden) {
      return false;
    }
    modal.hidden = true;
    document.body.style.overflow = bodyOverflowBeforeModal;
    activeProduct = null;
    checkedPincode = null;
    if (restoreFocus !== false && previousFocus && previousFocus.isConnected) {
      previousFocus.focus();
    }
    return true;
  }

  function focusTrap(event) {
    if (event.key !== 'Tab' || !modal || modal.hidden) {
      return;
    }
    var focusable = modal.querySelectorAll(
      'a[href], button:not([disabled]):not([data-qv-backdrop]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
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

  function handleClick(event) {
    if (!modal || modal.hidden) {
      return;
    }
    var target = event.target instanceof Element ? event.target : event.target.parentElement;
    if (!target) {
      return;
    }
    var closeButton = target.closest('[data-qv-close], [data-qv-backdrop]');
    var variantButton = target.closest('[data-qv-variant]');
    var imageButton = target.closest('[data-qv-image]');
    var quantityButton = target.closest('[data-qv-qty]');
    var pinButton = target.closest('[data-qv-check-pin]');
    var pinChip = target.closest('[data-qv-pin-chip]');
    var addButton = target.closest('[data-qv-add]');
    var wishlistButton = target.closest('[data-qv-wishlist]');
    if (closeButton) {
      close(true);
    } else if (variantButton) {
      var selected = catalog.getById(variantButton.getAttribute('data-qv-variant'));
      if (selected) {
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
      }
      var whatsapp = content.querySelector('[data-qv-whatsapp]');
      if (whatsapp) {
        whatsapp.href = whatsappUrl(activeProduct, quantity,
          checkedPincode && checkedPincode.valid ? checkedPincode.pincode : '');
      }
    } else if (pinChip) {
      var pinInput = content.querySelector('#pl-qv-pincode');
      pinInput.value = '760001';
      showDelivery(checkPincode(pinInput.value));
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
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'Enter' && event.target instanceof Element &&
      event.target.id === 'pl-qv-pincode') {
      event.preventDefault();
      showDelivery(checkPincode(event.target.value));
    } else {
      focusTrap(event);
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
      var whatsapp = content.querySelector('[data-qv-whatsapp]');
      if (whatsapp) {
        whatsapp.href = whatsappUrl(activeProduct, quantity, '');
      }
    }
  });

  window.PureLeeQuickView = {
    open: open,
    close: close,
    checkPincode: checkPincode
  };
}());
