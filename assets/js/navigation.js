(function () {
  'use strict';

  var announcement = document.querySelector('.pl-announcement');
  var announcementDismiss = document.querySelector('[data-pl-announcement-dismiss]');
  var header = document.querySelector('.pl-header');
  var brand = header?.querySelector('.pl-brand');
  var shopControls = document.querySelector('.pl-shop-mobile-controls');
  var mobileBar = document.querySelector('.pl-mobile-bar');
  var drawer = document.querySelector('.pl-drawer');
  var backdrop = document.querySelector('.pl-drawer-backdrop');
  var menuToggle = document.querySelector('.pl-menu-toggle');
  var desktopNav = window.matchMedia('(min-width: 1024px)');
  var drawerClose = document.querySelector('.pl-drawer-close');
  var toast = document.querySelector('[data-pl-nav-toast]');
  var drawerIsOpen = false;
  var modal = window.PureLeeUI.modal;
  var toastTimeout;

  function measureHeader() {
    document.documentElement.style.setProperty('--pl-header-height', header.getBoundingClientRect().height + 'px');
    if (shopControls) {
      document.documentElement.style.setProperty('--pl-shop-controls-height', shopControls.getBoundingClientRect().height + 'px');
    }
  }

  function revealShopFocus(event) {
    var control = event.target;
    if (!control.matches(':focus-visible')) {
      return;
    }

    window.requestAnimationFrame(function () {
      if (document.activeElement !== control) {
        return;
      }

      var bounds = control.getBoundingClientRect();
      var media = control.closest('.pl-shop-card-media')?.getBoundingClientRect();
      var focusTop = Math.max(bounds.top, media?.top ?? bounds.top);
      var focusBottom = Math.min(bounds.bottom, media?.bottom ?? bounds.bottom);
      var visibleTop = Math.max(header.getBoundingClientRect().bottom, shopControls.getBoundingClientRect().bottom);
      var visibleBottom = mobileBar?.getClientRects().length ? mobileBar.getBoundingClientRect().top : window.innerHeight;
      if (focusTop < visibleTop || (focusBottom > visibleBottom && focusBottom - focusTop > visibleBottom - visibleTop)) {
        control.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' });
      } else if (focusBottom > visibleBottom) {
        control.scrollIntoView({ block: 'end', inline: 'nearest', behavior: 'instant' });
      }
    });
  }

  // Native focus scrolling can run before the sticky buy bar or a notification appears.
  function revealPageFocus(layerChanged) {
    var control = document.activeElement;
    if (!control?.matches(':focus-visible') || !control.closest('main, .pl-footer') ||
        document.body.hasAttribute('data-pl-modal-open') || control.closest('.pl-sticky-buy, .pl-floating-tools')) return;
    var bounds = control.getBoundingClientRect();
    if (layerChanged && (bounds.bottom < 0 || bounds.top > window.innerHeight)) return;
    var padding = getComputedStyle(document.documentElement);
    var top = parseFloat(padding.scrollPaddingTop);
    var bottom = window.innerHeight - parseFloat(padding.scrollPaddingBottom);
    if (bounds.height <= bottom - top && (bounds.top < top || bounds.bottom > bottom)) {
      control.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    }
  }

  function setCountBadge(selector, count, label) {
    document.querySelectorAll(selector).forEach(function (badge) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count === 0;
      var trigger = badge.closest('button');
      if (trigger?.classList.contains('pl-mobile-bar-item')) {
        trigger.setAttribute('aria-description', count + ' ' + label);
      } else if (trigger) {
        var action = badge.hasAttribute('data-pl-cart-count') ? 'Open cart' : 'Open wishlist';
        trigger.setAttribute('aria-label', count ? action + ', ' + count + ' ' + label : action);
      }
    });
  }

  function itemCount(items, includeQuantity) {
    if (!Array.isArray(items)) {
      return 0;
    }

    return items.reduce(function (total, item) {
      if (!includeQuantity || !item || typeof item !== 'object') {
        return total + 1;
      }

      var quantity = Number(item.qty || item.quantity);
      return total + (Number.isFinite(quantity) && quantity > 0 ? quantity : 1);
    }, 0);
  }

  function syncBadges() {
    var storage = window.PureLeeUI && window.PureLeeUI.storage;
    var cart = storage ? storage.get('pl_cart', []) : [];
    var wishlist = window.PureLeeWishlist?.getIds() ?? (storage ? storage.get('pl_wishlist', []) : []);

    setCountBadge('[data-pl-cart-count]', itemCount(cart, true), 'items in cart');
    setCountBadge('[data-pl-wishlist-count]', itemCount(wishlist, false), 'saved items');
  }

  function openDrawer() {
    if (!drawer || drawerIsOpen || desktopNav.matches) {
      return;
    }

    drawerIsOpen = true;
    drawer.inert = false;
    drawer.setAttribute('aria-hidden', 'false');
    drawer.classList.add('is-open');
    drawer.scrollTop = 0;
    if (backdrop) {
      backdrop.classList.add('is-open');
    }
    if (menuToggle) {
      menuToggle.setAttribute('aria-expanded', 'true');
      menuToggle.setAttribute('aria-label', 'Close navigation menu');
    }
    modal.open(drawer, { backdrop, opener: menuToggle, initialFocus: '.pl-drawer-close', dismiss: closeDrawer });
  }

  function closeDrawer(restoreFocus) {
    if (!drawer || !drawerIsOpen) {
      return;
    }

    drawerIsOpen = false;
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    drawer.inert = true;
    if (backdrop) {
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
    }
    if (menuToggle) {
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Open navigation menu');
    }
    modal.close(drawer, restoreFocus);
  }

  function showToast(message, options) {
    if (window.PureLeeToast?.show) {
      return window.PureLeeToast.show(message, options);
    }

    if (!toast) {
      return;
    }

    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 3000);
  }

  function fallbackToProducts(message) {
    var products = document.getElementById('products') ||
      document.querySelector('.products-grid');

    if (products) {
      products.scrollIntoView({
        behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
        block: 'start'
      });
    }
    showToast(message);
  }

  function handleActionTrigger(event) {
    var trigger = event.currentTarget;
    var eventName;
    var message;

    if (trigger.hasAttribute('data-pl-cart-trigger')) {
      eventName = 'purelee:open-cart';
      message = 'Explore PureLee purifiers below';
    } else if (trigger.hasAttribute('data-pl-wishlist-trigger')) {
      eventName = 'purelee:open-wishlist';
      message = 'Explore PureLee purifiers below';
    } else {
      eventName = 'purelee:open-search';
      message = 'Explore PureLee purifiers below';
    }

    var actionEvent = new CustomEvent(eventName, {
      bubbles: true,
      cancelable: true,
      detail: { trigger: trigger }
    });

    if (!window.dispatchEvent(actionEvent)) {
      return;
    }

    if (trigger.hasAttribute('data-pl-search-trigger')) {
      window.location.href = new URL('shop.html#shop-search', document.baseURI).href;
      return;
    }

    fallbackToProducts(message);
  }

  function activeSectionId() {
    var sectionIds = ['top', 'products', 'filtration', 'services', 'amc', 'contact'];
    var position = window.scrollY + (header?.offsetHeight || 0) + 24;
    var activeId = 'top';

    sectionIds.forEach(function (id) {
      var section = document.getElementById(id);
      if (section && section.getBoundingClientRect().top + window.scrollY <= position) {
        activeId = id;
      }
    });

    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
      activeId = 'contact';
    }
    return activeId;
  }

  function updateActiveLinks(preferredHash) {
    var activeId = preferredHash || activeSectionId();
    var links = document.querySelectorAll(
      '.pl-desktop-nav a[href^="#"], .pl-drawer-links a[href^="#"], .pl-mobile-bar a[href^="#"]'
    );

    links.forEach(function (link) {
      var isActive = link.getAttribute('href') === '#' + activeId;
      link.toggleAttribute('data-pl-current-section', isActive);
      if (link.getAttribute('aria-current') === 'page') {
        return;
      }
      if (isActive && !link.closest('nav').querySelector('[aria-current="page"]')) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function initializeNavigation() {
    if (header) {
      measureHeader();
      document.addEventListener('focusin', function () {
        window.requestAnimationFrame(function () { revealPageFocus(false); });
      });
      if (window.ResizeObserver) {
        var headerObserver = new ResizeObserver(measureHeader);
        headerObserver.observe(header, { box: 'border-box' });
        // The overlay manager writes measured heights to the root, including late-created layers.
        var layerObserver = new MutationObserver(function () {
          window.requestAnimationFrame(function () { revealPageFocus(true); });
        });
        layerObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
        if (shopControls) {
          headerObserver.observe(shopControls, { box: 'border-box' });
        }
      } else {
        window.addEventListener('resize', measureHeader);
      }
      if (shopControls) {
        document.querySelector('.pl-shop-results')?.addEventListener('focusin', revealShopFocus);
      }
    }

    if (announcement && announcementDismiss) {
      try {
        if (window.sessionStorage.getItem('pl_announcement_dismissed') === 'true') {
          announcement.hidden = true;
        }
      } catch (error) {
        announcement.hidden = false;
      }

      announcementDismiss.addEventListener('click', function () {
        var wasFocused = document.activeElement === announcementDismiss;
        announcement.hidden = true;
        if (wasFocused) {
          brand?.focus({ preventScroll: true });
        }
        try {
          window.sessionStorage.setItem('pl_announcement_dismissed', 'true');
        } catch (error) {
          announcement.hidden = true;
        }
      });
    }

    if (drawer) {
      drawer.inert = true;
      desktopNav.addEventListener('change', function (event) {
        if (event.matches) {
          closeDrawer();
        }
      });
      if (menuToggle) {
        menuToggle.addEventListener('click', function () {
          if (drawerIsOpen) {
            closeDrawer();
          } else {
            openDrawer();
          }
        });
      }
      if (drawerClose) {
        drawerClose.addEventListener('click', closeDrawer);
      }
      if (backdrop) {
        backdrop.addEventListener('click', closeDrawer);
      }
      drawer.addEventListener('click', function (event) {
        if (event.target.closest('a')) {
          closeDrawer();
        }
      });
    }

    document.querySelector('.pl-skip-link')?.addEventListener('click', function (event) {
      var main = document.getElementById('main-content');
      if (main) {
        event.preventDefault();
        main.focus({ preventScroll: true });
        main.scrollIntoView({ behavior: 'instant' });
      }
    });

    document.querySelectorAll(
      '[data-pl-cart-trigger], [data-pl-wishlist-trigger], [data-pl-search-trigger]'
    ).forEach(function (trigger) {
      trigger.addEventListener('click', handleActionTrigger);
    });

    window.addEventListener('purelee:cart-updated', syncBadges);
    window.addEventListener('purelee:wishlist-updated', syncBadges);
    window.addEventListener('storage', function (event) {
      if (!event.key || event.key === 'pl_wishlist' || event.key === 'pl_cart') {
        syncBadges();
      }
    });
    syncBadges();

    var scrollFramePending = false;
    window.addEventListener('scroll', function () {
      if (header) {
        header.classList.toggle('is-scrolled', window.scrollY > 16);
      }
      if (!scrollFramePending) {
        scrollFramePending = true;
        window.requestAnimationFrame(function () {
          updateActiveLinks();
          scrollFramePending = false;
        });
      }
    }, { passive: true });

    window.addEventListener('hashchange', function () {
      var hash = window.location.hash.slice(1);
      updateActiveLinks(hash || undefined);
    });

    if (header) {
      header.classList.toggle('is-scrolled', window.scrollY > 16);
    }
    updateActiveLinks(window.location.hash.slice(1) || undefined);
  }

  window.PureLeeNav = {
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    syncBadges: syncBadges,
    showToast: showToast
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeNavigation);
  } else {
    initializeNavigation();
  }
}());
