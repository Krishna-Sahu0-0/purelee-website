(function () {
  'use strict';

  const catalog = window.PureLeeCatalog;
  const ui = window.PureLeeUI;
  const wishlistKey = 'pl_wishlist';
  const historyKey = 'pl_recently_viewed';
  const historyLimit = 8;
  const toastEntries = [];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const rail = document.getElementById('recently-viewed');
  let toastStack;
  let drawer;
  let backdrop;
  let drawerTrigger;
  let previousOverflow = '';

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const icon = name => `<i data-lucide="${name}" aria-hidden="true"></i>`;
  const hydrate = () => window.lucide?.createIcons();
  const price = value => ui.formatINR(value);
  const urlFor = product => `product.html?slug=${encodeURIComponent(product.slug)}`;

  function dismissToast(entry, immediate = false) {
    const index = toastEntries.indexOf(entry);
    if (index === -1) return;
    toastEntries.splice(index, 1);
    clearTimeout(entry.timer);
    if (entry.card.contains(document.activeElement)) {
      const target = drawer?.classList.contains('is-open') ? drawer.querySelector('[data-wl-close]') : entry.returnFocus;
      target?.focus({ preventScroll: true });
    }
    entry.card.inert = true;
    if (immediate || reduceMotion.matches) entry.card.remove();
    else {
      entry.card.classList.add('is-leaving');
      setTimeout(() => entry.card.remove(), 160);
    }
  }

  function scheduleToast(entry) {
    if (entry.timer !== null || entry.hovered || entry.card.contains(document.activeElement) || !toastEntries.includes(entry)) return;
    entry.started = performance.now();
    entry.timer = setTimeout(() => dismissToast(entry), Math.max(0, entry.remaining));
  }

  function pauseToast(entry) {
    if (entry.timer === null) return;
    clearTimeout(entry.timer);
    entry.timer = null;
    entry.remaining -= performance.now() - entry.started;
  }

  function inferVariant(message) {
    if (/\b(could not|unavailable|failed|invalid|error)\b/i.test(message)) return 'warning';
    if (/\b(added|saved|copied|confirmed|restored)\b/i.test(message)) return 'success';
    return 'info';
  }

  function showToast(message, options = {}) {
    if (typeof message !== 'string' || !message.trim()) return;
    if (!toastStack) {
      toastStack = document.createElement('div');
      toastStack.id = 'pl-toast-stack';
      toastStack.className = 'pl-toast-stack';
      toastStack.setAttribute('aria-label', 'Notifications');
      document.body.append(toastStack);
      drawer.setAttribute('aria-owns', toastStack.id);
    }

    const key = options.id ?? message;
    const existing = toastEntries.find(entry => entry.key === key);
    const hasAction = Boolean(options.actionLabel && typeof options.onAction === 'function');
    const duration = Number.isFinite(options.duration) && options.duration >= 0
      ? options.duration : hasAction ? 5000 : 3600;
    if (existing && existing.message === message && existing.actionLabel === options.actionLabel) {
      pauseToast(existing);
      existing.remaining = duration;
      existing.onAction = options.onAction;
      scheduleToast(existing);
      return;
    }
    if (existing) dismissToast(existing, true);
    if (toastEntries.length === 3) dismissToast(toastEntries[0], true);

    const icons = { info: 'info', success: 'circle-check', warning: 'triangle-alert' };
    const variant = ['info', 'success', 'warning'].includes(options.variant) ? options.variant : inferVariant(message);
    const card = document.createElement('div');
    card.className = `pl-toast pl-toast-${variant}`;
    card.innerHTML = `${icon(icons[variant])}<span class="pl-toast-message" role="status" aria-live="polite"></span>
      <div class="pl-toast-actions">
        ${hasAction ? '<button type="button" data-toast-action></button>' : ''}
        <button type="button" data-toast-dismiss aria-label="Dismiss notification">×</button>
      </div>`;
    const entry = { key, message, card, remaining: duration, timer: null, hovered: false,
      actionLabel: options.actionLabel, onAction: options.onAction, returnFocus: document.activeElement };
    const action = card.querySelector('[data-toast-action]');
    if (action) {
      action.textContent = options.actionLabel;
      action.addEventListener('click', () => {
        dismissToast(entry);
        entry.onAction?.();
      });
    }
    card.querySelector('[data-toast-dismiss]').addEventListener('click', () => dismissToast(entry));
    card.addEventListener('pointerenter', () => { entry.hovered = true; pauseToast(entry); });
    card.addEventListener('pointerleave', () => { entry.hovered = false; scheduleToast(entry); });
    card.addEventListener('focusin', () => pauseToast(entry));
    card.addEventListener('focusout', () => queueMicrotask(() => scheduleToast(entry)));
    toastEntries.push(entry);
    toastStack.append(card);
    card.querySelector('[role="status"]').textContent = message;
    hydrate();
    scheduleToast(entry);
  }

  function readIds(key) {
    const saved = ui?.storage.get(key, []);
    if (!Array.isArray(saved)) return [];
    // Earlier wishlist callers also accept records with an id property.
    return [...new Set(saved.map(item => typeof item === 'string' ? item : item?.id)
      .filter(id => typeof id === 'string' && catalog?.getById(id)))];
  }

  const getIds = () => readIds(wishlistKey);
  const has = id => getIds().includes(id);

  function saveWishlist(ids) {
    if (!ui?.storage.set(wishlistKey, ids)) {
      showToast('Wishlist could not be saved in this browser.', { variant: 'warning' });
      return false;
    }
    window.dispatchEvent(new CustomEvent('purelee:wishlist-updated', { detail: { ids } }));
    return true;
  }

  function add(id) {
    return Boolean(catalog?.getById(id)) && (has(id) || saveWishlist([...getIds(), id]));
  }

  function remove(id) {
    return has(id) && saveWishlist(getIds().filter(savedId => savedId !== id));
  }

  const toggle = id => has(id) ? remove(id) : add(id);
  const clear = () => saveWishlist([]);

  function syncHeartButtons() {
    const saved = new Set(getIds());
    document.querySelectorAll('[data-pl-wishlist-product], [data-rv-save], [data-qv-wishlist], [data-pdp-wishlist]').forEach(button => {
      const pdp = button.hasAttribute('data-pdp-wishlist');
      const qv = button.hasAttribute('data-qv-wishlist');
      const id = button.dataset.plWishlistProduct || button.dataset.rvSave || button.dataset.qvWishlist ||
        button.closest('[data-pdp-product-id]')?.dataset.pdpProductId;
      if (!id) return;
      const active = saved.has(id);
      const changed = button.getAttribute('aria-pressed') !== String(active);
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      if (!qv && !pdp) {
        button.setAttribute('aria-label', active ? 'Remove from wishlist' : 'Add to wishlist');
      }
      if (changed && (qv || pdp)) {
        button.innerHTML = icon('heart') + (active ? 'Saved to Wishlist' : pdp ? 'Save to Wishlist' : 'Wishlist');
      }
    });
    hydrate();
  }

  function renderPrice(product) {
    const discount = catalog.getDiscountPercent(product);
    return `<div class="pl-eng-price"><strong>${escapeHtml(price(product.price))}</strong>
      ${discount > 0 ? `<del>${escapeHtml(price(product.mrp))}</del><span class="pl-eng-badge">${discount}% OFF</span>` : ''}
    </div>`;
  }

  function renderImage(product, className) {
    const src = product.images?.primary;
    return src
      ? `<img class="${className}" src="${escapeHtml(src)}" alt="${escapeHtml(product.images.alt || product.name)}" loading="lazy" decoding="async">`
      : `<span class="${className} pl-eng-image-placeholder">${icon('droplets')}</span>`;
  }

  function renderWishlist() {
    const items = getIds().map(id => catalog.getById(id));
    const count = items.length;
    const clearButton = drawer.querySelector('[data-wl-clear]');
    const content = drawer.querySelector('.pl-wl-body');
    const footer = drawer.querySelector('.pl-wl-footer');
    const focused = document.activeElement;
    const focusLost = content.contains(focused) || footer.contains(focused) || (!count && focused === clearButton);
    drawer.querySelector('.pl-wl-count').textContent = `(${count})`;
    clearButton.hidden = !count;
    footer.hidden = !count;
    if (!count) {
      content.innerHTML = `<div class="pl-wl-empty">
        <span>${icon('heart')}</span><h3>No saved purifiers yet</h3>
        <p>Tap the heart icon on any purifier to save it for later.</p>
        <a class="pl-btn pl-btn-primary" href="shop.html">Explore Storefront</a>
        <a href="quiz.html">Take 3-Step Purifier Quiz</a>
        <a href="shop.html?category=smart-ro">Browse 500-Series Smart RO</a>
      </div>`;
      footer.replaceChildren();
    } else {
      content.innerHTML = items.map(product => {
        const id = escapeHtml(product.id);
        const url = escapeHtml(urlFor(product));
        const name = escapeHtml(product.name);
        const tag = product.colorName || product.series;
        return `<article class="pl-wl-item">
          <a class="pl-wl-image" href="${url}" aria-label="${name}">${renderImage(product, '')}</a>
          <div class="pl-wl-info">
            <a class="pl-wl-name" href="${url}">${name}</a>
            ${tag ? `<span class="pl-eng-meta">${escapeHtml(tag)}</span>` : ''}
            ${renderPrice(product)}
          </div>
          <div class="pl-wl-actions">
            <button type="button" class="pl-btn pl-btn-primary" data-wl-add="${id}">Add to Cart</button>
            <a class="pl-btn pl-btn-outline" href="${url}" data-wl-quick="${id}">Quick View</a>
            <button type="button" class="pl-eng-icon" data-wl-remove="${id}" aria-label="Remove ${name} from wishlist">${icon('trash-2')}</button>
          </div>
        </article>`;
      }).join('');
      const compareIds = items.filter(product => product.category !== 'spares').slice(0, 3).map(product => product.id);
      const share = 'https://wa.me/917008804323?text=' + encodeURIComponent(
        'My PureLee wishlist\n' + items.map(product => `${product.name} — ${price(product.price)}`).join('\n'));
      const total = items.reduce((sum, product) => sum + Number(product.price), 0);
      footer.innerHTML = `<div class="pl-wl-summary"><span>${count} saved ${count === 1 ? 'item' : 'items'}</span><strong>${escapeHtml(price(total))}</strong></div>
        <button class="pl-btn pl-btn-primary" type="button" data-wl-add-all>Add All to Cart</button>
        ${compareIds.length >= 2 ? `<a class="pl-btn pl-btn-outline" data-wl-compare="${escapeHtml(compareIds.join(','))}" href="compare.html?ids=${encodeURIComponent(compareIds.join(','))}">Compare Saved (up to 3)</a>` : ''}
        <a class="pl-btn pl-btn-outline" href="${escapeHtml(share)}" target="_blank" rel="noopener noreferrer">Share Wishlist on WhatsApp</a>`;
    }
    hydrate();
    if (focusLost) drawer.querySelector('[data-wl-close]').focus({ preventScroll: true });
  }

  function open(trigger = document.activeElement) {
    if (drawer.classList.contains('is-open')) return;
    window.PureLeeCart?.close();
    window.PureLeeNav?.closeDrawer();
    window.PureLeeQuickView?.close(false);
    drawerTrigger = trigger;
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('pl-wl-open');
    drawer.inert = false;
    drawer.setAttribute('aria-hidden', 'false');
    document.querySelectorAll('[data-pl-wishlist-trigger]').forEach(button => button.setAttribute('aria-expanded', 'true'));
    drawer.classList.add('is-open');
    backdrop.classList.add('is-open');
    renderWishlist();
    drawer.querySelector('[data-wl-close]').focus();
  }

  function close() {
    if (!drawer?.classList.contains('is-open')) return false;
    drawer.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    drawer.inert = true;
    drawer.setAttribute('aria-hidden', 'true');
    document.querySelectorAll('[data-pl-wishlist-trigger]').forEach(button => button.setAttribute('aria-expanded', 'false'));
    document.body.classList.remove('pl-wl-open');
    document.body.style.overflow = previousOverflow;
    if (drawerTrigger?.isConnected) drawerTrigger.focus({ preventScroll: true });
    drawerTrigger = null;
    return true;
  }

  function toggleDrawer() {
    if (!close()) open();
  }

  function addToCart(ids, trigger) {
    const cart = window.PureLeeCart;
    if (!cart) {
      showToast('The cart is currently unavailable.', { variant: 'warning' });
      return;
    }
    const added = ids.filter(id => cart.addItem(id, 1));
    if (!added.length) return;
    const allAdded = added.length === ids.length;
    showToast(allAdded ? `${added.length === 1 ? catalog.getById(added[0]).name : `${added.length} saved items`} added to your cart.`
      : `${added.length} of ${ids.length} saved items added to your cart.`, {
      variant: allAdded ? 'success' : 'warning',
      actionLabel: 'View Cart',
      onAction: () => cart.open(trigger)
    });
  }

  function restoreWishlist(ids) {
    if (saveWishlist([...new Set([...ids, ...getIds()])])) showToast('Saved items restored.', { variant: 'success' });
  }

  function handleDrawerClick(event) {
    const control = event.target.closest('button, a');
    if (!control) return;
    const { wlAdd, wlQuick, wlRemove, wlCompare } = control.dataset;
    if (control.hasAttribute('data-wl-close')) close();
    else if (control.hasAttribute('data-wl-clear')) {
      const snapshot = getIds();
      if (clear()) showToast('Wishlist cleared.', { actionLabel: 'Undo', onAction: () => restoreWishlist(snapshot) });
    } else if (wlRemove && remove(wlRemove)) {
      showToast(`${catalog.getById(wlRemove).name} removed from your wishlist.`, {
        actionLabel: 'Undo', onAction: () => restoreWishlist([wlRemove])
      });
    } else if (wlAdd) addToCart([wlAdd], drawerTrigger);
    else if (control.hasAttribute('data-wl-add-all')) {
      const trigger = drawerTrigger;
      close();
      addToCart(getIds(), trigger);
    } else if (wlQuick && window.PureLeeQuickView?.open && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      close();
      window.PureLeeQuickView.open(wlQuick);
    } else if (wlCompare) {
      const ids = wlCompare.split(',');
      if (window.PureLeeCompare?.setIds) window.PureLeeCompare.setIds(ids);
      else ui.storage.set('pl_compare', ids);
    }
  }

  const getRecentlyViewed = () => readIds(historyKey).slice(0, historyLimit);

  function saveHistory(ids) {
    if (!ui?.storage.set(historyKey, ids.slice(0, historyLimit))) return false;
    renderRecentlyViewed();
    return true;
  }

  function recordView(id) {
    if (!catalog?.getById(id)) return false;
    return saveHistory([id, ...getRecentlyViewed().filter(item => item !== id)]);
  }

  const clearRecentlyViewed = () => saveHistory([]);

  function currentProductId() {
    const current = document.querySelector('[data-pdp-product-id]')?.dataset.pdpProductId;
    if (current || !document.querySelector('[data-pdp-root]')) return current;
    const params = new URLSearchParams(location.search);
    return catalog?.getBySlug(params.get('slug'))?.id || params.get('id');
  }

  function renderRecentlyViewed() {
    if (!rail) return;
    const current = currentProductId();
    const items = getRecentlyViewed().filter(id => id !== current).map(id => catalog.getById(id));
    rail.hidden = !items.length;
    if (!items.length) {
      rail.replaceChildren();
      return;
    }
    rail.innerHTML = `<div class="pl-container">
      <header class="pl-rv-header"><div><h2 id="rv-heading">Recently Viewed</h2><p>Pick up right where you left off</p></div>
        <div class="pl-rv-tools">
          <button type="button" class="pl-eng-text" data-rv-clear>Clear History</button>
          ${items.length > 4 ? `<button type="button" class="pl-eng-icon pl-rv-arrow" data-rv-step="-1" aria-label="Previous products">${icon('chevron-left')}</button>
          <button type="button" class="pl-eng-icon pl-rv-arrow" data-rv-step="1" aria-label="Next products">${icon('chevron-right')}</button>` : ''}
        </div>
      </header>
      <div class="pl-rv-track" tabindex="0" role="group" aria-label="Recently viewed products">
        ${items.map(product => {
          const id = escapeHtml(product.id);
          const url = escapeHtml(urlFor(product));
          return `<article class="pl-rv-card">
            <div class="pl-rv-visual">
              <a href="${url}" aria-label="${escapeHtml(product.name)}">${renderImage(product, 'pl-rv-image')}</a>
              ${product.isSmartIoT ? '<span class="pl-eng-badge pl-rv-iot">Smart IoT</span>' : ''}
              <button type="button" class="pl-eng-icon pl-rv-heart" data-rv-save="${id}" aria-pressed="false" aria-label="Add to wishlist">${icon('heart')}</button>
            </div>
            <div class="pl-rv-info">
              <a class="pl-rv-name" href="${url}">${escapeHtml(product.name)}</a>
              ${renderPrice(product)}
              <button type="button" class="pl-btn pl-btn-outline" data-rv-add="${id}">${icon('shopping-bag')}Add to Cart</button>
            </div>
          </article>`;
        }).join('')}
      </div></div>`;
    syncHeartButtons();
  }

  function handleRailClick(event) {
    const control = event.target.closest('button');
    if (!control) return;
    const { rvSave, rvAdd, rvStep } = control.dataset;
    if (rvSave) {
      const removing = has(rvSave);
      if (toggle(rvSave)) showToast(removing ? 'Removed from your wishlist.' : 'Saved to your wishlist.', removing ? {} : {
        actionLabel: 'View Saved', onAction: () => open(control)
      });
    } else if (rvAdd) addToCart([rvAdd], control);
    else if (rvStep) {
      const track = rail.querySelector('.pl-rv-track');
      track.scrollBy({ left: track.clientWidth * Number(rvStep), behavior: reduceMotion.matches ? 'instant' : 'smooth' });
    } else if (control.hasAttribute('data-rv-clear')) {
      const snapshot = getRecentlyViewed();
      if (clearRecentlyViewed()) {
        showToast('Recently viewed history cleared.', {
          actionLabel: 'Undo',
          onAction: () => saveHistory([...new Set([...getRecentlyViewed(), ...snapshot])])
        });
      } else showToast('History could not be cleared in this browser.', { variant: 'warning' });
    }
  }

  function handleDrawerKeys(event) {
    if (!drawer.classList.contains('is-open')) return;
    if (event.key === 'Escape') close();
    if (event.key !== 'Tab') return;
    const selector = 'a[href], button:not(:disabled)';
    const controls = [...drawer.querySelectorAll(selector), ...(toastStack?.querySelectorAll(selector) || [])]
      .filter(element => element.getClientRects().length && !element.closest('[inert]'));
    const index = controls.indexOf(document.activeElement);
    if (!controls.length) return;
    event.preventDefault();
    const next = index < 0 ? (event.shiftKey ? controls.length - 1 : 0)
      : (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
    controls[next].focus();
  }

  function mount() {
    backdrop = document.createElement('div');
    backdrop.className = 'pl-wl-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    drawer = document.createElement('div');
    drawer.id = 'pl-wishlist-drawer';
    drawer.className = 'pl-wl-drawer';
    drawer.inert = true;
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-hidden', 'true');
    drawer.setAttribute('aria-labelledby', 'pl-wl-title');
    drawer.innerHTML = `<div class="pl-wl-header">
      <div class="pl-wl-heading">${icon('heart')}<h2 id="pl-wl-title">Saved Items</h2><span class="pl-wl-count" aria-live="polite"></span></div>
      <button type="button" class="pl-eng-text" data-wl-clear hidden>Clear All</button>
      <button type="button" class="pl-eng-icon pl-wl-close" data-wl-close aria-label="Close saved items">×</button>
    </div><div class="pl-wl-body"></div><div class="pl-wl-footer" hidden></div>`;
    document.body.append(backdrop, drawer);
    document.querySelectorAll('[data-pl-wishlist-trigger]').forEach(button => {
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-controls', drawer.id);
      button.setAttribute('aria-expanded', 'false');
    });
    window.PureLeeNav?.syncBadges();
    backdrop.addEventListener('click', close);
    drawer.addEventListener('click', handleDrawerClick);
    document.addEventListener('keydown', handleDrawerKeys);
    rail?.addEventListener('click', handleRailClick);

    window.addEventListener('purelee:open-wishlist', event => {
      event.preventDefault();
      open(event.detail?.trigger);
    });
    const cart = window.PureLeeCart;
    if (cart) {
      const openCart = cart.open;
      const toggleCart = cart.toggle;
      cart.open = trigger => { close(); return openCart(trigger); };
      cart.toggle = trigger => { close(); return toggleCart(trigger); };
    }
    window.addEventListener('purelee:wishlist-updated', () => {
      if (drawer.classList.contains('is-open')) renderWishlist();
      syncHeartButtons();
    });
    window.addEventListener('storage', event => {
      if (!event.key || event.key === wishlistKey) {
        window.dispatchEvent(new CustomEvent('purelee:wishlist-updated', { detail: { ids: getIds() } }));
      }
      if (!event.key || event.key === historyKey) renderRecentlyViewed();
    });
    renderRecentlyViewed();

    const stickyBuy = document.querySelector('.pl-sticky-buy');
    if ('ResizeObserver' in window) {
      const footer = drawer.querySelector('.pl-wl-footer');
      const observer = new ResizeObserver(() => {
        document.body.style.setProperty('--pl-toast-buy-height', `${stickyBuy?.offsetHeight || 0}px`);
        document.body.style.setProperty('--pl-toast-wl-footer', `${footer.offsetHeight}px`);
      });
      observer.observe(footer);
      if (stickyBuy) observer.observe(stickyBuy);
    }

    // Home modules still write directly to the original toast element.
    const fallback = document.querySelector('[data-pl-nav-toast]');
    if (fallback) {
      new MutationObserver(() => {
        if (!fallback.classList.contains('is-visible')) return;
        showToast(fallback.textContent);
        fallback.classList.remove('is-visible');
      }).observe(fallback, { attributes: true, attributeFilter: ['class'], childList: true });
    }
  }

  window.PureLeeToast = { show: showToast };
  window.PureLeeWishlist = { getIds, has, add, remove, toggle, clear, open, close, toggleDrawer,
    syncHeartButtons, getRecentlyViewed, recordView, clearRecentlyViewed, renderRecentlyViewed };
  mount();
})();
