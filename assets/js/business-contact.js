(() => {
  'use strict';

  // Keep the static HTML and JSON-LD phone fallbacks in sync with this number.
  const mobile = '9040643642';
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    throw new Error('Invalid PureLee support number');
  }
  const phone = '+91' + mobile;
  const display = '+91 ' + mobile.slice(0, 5) + ' ' + mobile.slice(5);
  const tel = 'tel:' + phone;

  function whatsappUrl(message) {
    return 'https://wa.me/' + phone.slice(1) + '?text=' + encodeURIComponent(message);
  }

  function openWhatsApp(message) {
    window.open(whatsappUrl(message), '_blank', 'noopener,noreferrer');
  }

  function productContact(name) {
    const url = whatsappUrl('Hi PureLee, could you tell me the price and availability of ' + name + '?');
    return '<div class="pl-product-contact">' +
      '<a href="' + tel + '"><i data-lucide="phone" aria-hidden="true"></i>Call</a>' +
      '<a class="pl-whatsapp" href="' + url + '" target="_blank" rel="noopener noreferrer">' +
        '<span class="pl-wa-icon" aria-hidden="true"></span>WhatsApp</a></div>';
  }

  function copyWithSelection(text) {
    const previousFocus = document.activeElement;
    const textarea = document.createElement('textarea');
    textarea.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none';
    textarea.value = text;
    textarea.readOnly = true;
    textarea.tabIndex = -1;
    (previousFocus?.closest('[role="dialog"]') || document.body).append(textarea);

    try {
      textarea.select();
      textarea.setSelectionRange(0, textarea.value.length);
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      textarea.remove();
      previousFocus?.focus({ preventScroll: true });
    }
  }

  async function copyText(text) {
    if (!text) return false;

    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      // Clipboard permissions can be blocked even when the API is available.
    }
    if (!copied) copied = copyWithSelection(text);
    return copied;
  }

  window.PureLeeBusinessContact = Object.freeze({ phone, display, tel, whatsappUrl, openWhatsApp, productContact, copyText });
})();
