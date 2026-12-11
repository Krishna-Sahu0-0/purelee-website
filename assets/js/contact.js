(() => {
  'use strict';

  const storage = window.PureLeeUI?.storage;
  const inquiryKey = 'pl_contact_inquiries';
  const pincodeKey = 'pl_pincode';
  const whatsappBase = 'https://wa.me/917008804323';
  const timeZone = 'Asia/Kolkata';
  const pincodePattern = /^[1-9]\d{5}$/;
  const referencePattern = /^PL-INQ-\d{8}-[A-HJ-NP-Z2-9]{4}$/;
  const referenceAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arrowSteps = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

  function escapeHtml(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
  }

  function createIcons() {
    window.lucide?.createIcons();
  }

  function notify(message) {
    window.PureLeeNav?.showToast(message);
  }

  function shiftToIst(date) {
    return new Date(date.getTime() + 330 * 60 * 1000);
  }

  function updateIstStatus(now = new Date()) {
    const pill = document.querySelector('.pl-ist-status');
    if (!pill) return;

    let hour;
    try {
      const clock = new Intl.DateTimeFormat('en-IN', {
        timeZone, hour: '2-digit', minute: '2-digit', hour12: false
      });
      hour = Number(clock.formatToParts(now).find(part => part.type === 'hour')?.value);
    } catch {
      hour = NaN;
    }
    if (!Number.isFinite(hour)) hour = shiftToIst(now).getUTCHours();

    const state = hour >= 9 && hour < 20 ? 'open' : 'closed';
    if (pill.dataset.state === state) return;
    pill.dataset.state = state;
    pill.querySelector('[data-contact-hours]').textContent = state === 'open'
      ? 'Open Today • 9:00 AM – 8:00 PM IST'
      : 'Closed Now • Opens at 9:00 AM IST • WhatsApp Accepted 24/7';
    createIcons();
  }

  function formatRecallDate(date) {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone, dateStyle: 'medium', timeStyle: 'short'
      }).format(date) + ' IST';
    } catch {
      const localTime = shiftToIst(date).toISOString().slice(0, 16).replace('T', ' ');
      return localTime + ' IST';
    }
  }

  function readInquiries() {
    const saved = storage?.get(inquiryKey, []);
    const fields = ['id', 'topic', 'timestamp', 'name', 'mobile', 'email', 'pincode', 'region', 'model', 'mode', 'message'];
    return Array.isArray(saved) ? saved.filter(inquiry =>
      inquiry && fields.every(field => typeof inquiry[field] === 'string') &&
      referencePattern.test(inquiry.id) && Number.isFinite(Date.parse(inquiry.timestamp))
    ) : [];
  }

  function generateReference(now, saved) {
    const date = shiftToIst(now).toISOString().slice(0, 10).replaceAll('-', '');
    const used = new Set(saved.map(inquiry => inquiry.id));
    const bytes = new Uint8Array(4);
    let id;
    do {
      window.crypto.getRandomValues(bytes);
      const suffix = Array.from(bytes, byte => referenceAlphabet[byte % referenceAlphabet.length]).join('');
      id = 'PL-INQ-' + date + '-' + suffix;
    } while (used.has(id));
    return id;
  }

  function inquiryDetails(inquiry) {
    return [
      ['Topic', inquiry.topic],
      ['Name', inquiry.name],
      ['Mobile', inquiry.mobile],
      ['Email', inquiry.email],
      ['Pincode & Zone', inquiry.pincode + ' · ' + inquiry.region],
      ['Model / Device ID', inquiry.model],
      ['Preferred Mode', inquiry.mode],
      ['Message', inquiry.message]
    ].filter(([, value]) => value);
  }

  function whatsappUrl(inquiry) {
    const details = inquiryDetails(inquiry).map(([label, value]) => label + ': ' + value);
    const url = new URL(whatsappBase);
    url.searchParams.set('text', [
      'Hi PureLee, I would like to send an inquiry.',
      'Reference ID: ' + inquiry.id,
      ...details
    ].join('\n'));
    return url.href;
  }

  function copyWithSelection(text) {
    const previousFocus = document.activeElement;
    const textarea = document.createElement('textarea');
    textarea.className = 'pl-contact-clipboard';
    textarea.value = text;
    textarea.readOnly = true;
    textarea.tabIndex = -1;
    document.body.append(textarea);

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

  function activateRadio(radio) {
    radio.parentElement.querySelectorAll('[role="radio"]').forEach(option => {
      const selected = option === radio;
      option.setAttribute('aria-checked', String(selected));
      option.tabIndex = selected ? 0 : -1;
    });
  }

  function checkCoverage(pin) {
    const result = window.PureLeeQuickView?.checkPincode(pin);
    if (result) return result;

    if (!pincodePattern.test(pin)) {
      return { valid: false, error: 'Enter a valid 6-digit Indian pincode.' };
    }
    storage?.set(pincodeKey, pin);
    return {
      valid: true,
      region: 'Coverage to be confirmed',
      installation: 'Call the helpline or message us to check delivery and installation for this pincode.'
    };
  }

  function normalizeMobile(value) {
    const compact = value.replace(/\s/g, '').replace(/^\+91/, '');
    return compact.replace(/^0(?=\d{10}$)/, '');
  }

  function setFieldError(field, message) {
    const error = document.getElementById(field.id + '-error');
    if (message) {
      field.setAttribute('aria-invalid', 'true');
    } else {
      field.removeAttribute('aria-invalid');
    }
    if (error) error.textContent = message;
  }

  function initialize() {
    const main = document.querySelector('.pl-contact-main');
    const form = main?.querySelector('[data-contact-form]');
    if (!form) return;

    const { name, mobile, email, pincode, model, message } = Object.fromEntries(
      ['name', 'mobile', 'email', 'pincode', 'model', 'message'].map(field => [field, form.elements.namedItem(field)])
    );
    const topicGroup = form.querySelector('[data-contact-group="topic"]');
    const modeGroup = form.querySelector('[data-contact-group="mode"]');
    const coverage = form.querySelector('.pl-contact-coverage');
    const recent = main.querySelector('.pl-recent-inquiry');
    const receipt = main.querySelector('.pl-inquiry-confirm');
    let checkedPin = '';
    let checkedCoverage;

    function renderCoverage() {
      const pin = pincode.value.trim();
      if (pin !== checkedPin) {
        checkedPin = pin;
        checkedCoverage = pin ? checkCoverage(pin) : undefined;
      }
      coverage.hidden = !checkedCoverage;
      if (checkedCoverage) {
        const result = checkedCoverage;
        coverage.dataset.state = result.valid ? 'valid' : 'invalid';
        coverage.querySelector('[data-contact-coverage-title]').textContent = result.valid ? result.region : result.error;
        coverage.querySelector('[data-contact-coverage-detail]').textContent = result.valid
          ? [result.delivery, result.installation, result.freeTdsTest && 'Free home water TDS test'].filter(Boolean).join(' · ')
          : '';
      }
      createIcons();
      return checkedCoverage;
    }

    function renderRecent(inquiry) {
      recent.hidden = !inquiry;
      if (!inquiry) return;

      recent.querySelector('[data-contact-recent-id]').textContent = inquiry.id;
      recent.querySelector('[data-contact-recent-topic]').textContent = '· ' + inquiry.topic;
      const date = recent.querySelector('[data-contact-recent-date]');
      date.dateTime = inquiry.timestamp;
      date.textContent = formatRecallDate(new Date(inquiry.timestamp));
      recent.querySelector('[data-pl-copy]').dataset.plCopy = inquiry.id;
      recent.querySelector('.pl-contact-copy-status')?.replaceChildren();
      recent.querySelector('[data-contact-recent-link]').href = whatsappUrl(inquiry);
      createIcons();
    }

    function renderReceipt(inquiry) {
      receipt.querySelector('[data-contact-confirm-id]').textContent = inquiry.id;
      receipt.querySelector('[data-pl-copy]').dataset.plCopy = inquiry.id;
      receipt.querySelector('.pl-contact-copy-status')?.replaceChildren();
      receipt.querySelector('[data-contact-send]').href = whatsappUrl(inquiry);
      receipt.querySelector('[data-contact-summary]').innerHTML = inquiryDetails(inquiry)
        .map(([label, value]) => '<div><dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(value) + '</dd></div>')
        .join('');
      form.hidden = true;
      receipt.hidden = false;
      createIcons();

      receipt.querySelector('h3').focus({ preventScroll: true });
      receipt.scrollIntoView({ block: 'start' });
    }

    function resetInquiry() {
      form.reset();
      for (const field of form.querySelectorAll('[aria-invalid]')) setFieldError(field, '');
      activateRadio(topicGroup.querySelector('[role="radio"]'));
      activateRadio(modeGroup.querySelector('[role="radio"]'));
      renderCoverage();
      receipt.hidden = true;
      form.hidden = false;
      name.focus();
    }

    function submitInquiry(event) {
      event.preventDefault();
      const normalizedName = name.value.trim();
      const normalizedMobile = normalizeMobile(mobile.value);
      const normalizedEmail = email.value.trim();
      const normalizedMessage = message.value.trim();
      const result = renderCoverage();
      const errors = [
        [name, Array.from(normalizedName.replace(/\s/g, '')).length < 2 ? 'Enter at least two non-space characters.' : ''],
        [mobile, /^[6-9]\d{9}$/.test(normalizedMobile) ? '' : 'Enter a valid 10-digit Indian mobile number.'],
        [email, normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ? 'Enter a valid email address.' : ''],
        [pincode, result?.valid ? '' : 'Enter a valid 6-digit Indian pincode.'],
        [message, normalizedMessage.length < 8 ? 'Enter at least 8 characters about your inquiry.' : '']
      ];
      errors.forEach(([field, error]) => setFieldError(field, error));
      const firstInvalid = errors.find(([, error]) => error);
      if (firstInvalid) {
        firstInvalid[0].focus({ preventScroll: true });
        firstInvalid[0].scrollIntoView({ block: 'center' });
        return;
      }

      const saved = readInquiries();
      const now = new Date();
      const inquiry = {
        id: generateReference(now, saved),
        timestamp: now.toISOString(),
        topic: topicGroup.querySelector('[aria-checked="true"]').textContent.trim(),
        name: normalizedName,
        mobile: normalizedMobile,
        email: normalizedEmail,
        pincode: pincode.value.trim(),
        region: result.region === 'India' ? 'Pan-India' : result.region,
        model: model.value.trim(),
        mode: modeGroup.querySelector('[aria-checked="true"]').textContent.trim(),
        message: normalizedMessage
      };
      const persisted = storage?.set(inquiryKey, [inquiry, ...saved].slice(0, 5));
      if (persisted) renderRecent(inquiry);
      renderReceipt(inquiry);
      notify(persisted ? 'Inquiry reference saved on this device.' : 'Inquiry ready. Browser storage is unavailable.');
    }

    main.addEventListener('click', event => {
      const copyButton = event.target.closest('button[data-pl-copy]');
      if (copyButton) {
        const label = copyButton.dataset.contactCopyLabel || 'Text';
        copyText(copyButton.dataset.plCopy).then(copied => {
          copyButton.nextElementSibling.textContent =
            copied ? label + ' copied.' : 'Could not copy ' + label.toLowerCase() + '.';
        });
        return;
      }
      const radio = event.target.closest('[role="radio"]');
      if (radio) activateRadio(radio);

      const quickPin = event.target.closest('[data-contact-pin]');
      if (quickPin) {
        pincode.value = quickPin.dataset.contactPin;
        setFieldError(pincode, '');
        renderCoverage();
      }

      if (event.target.closest('[data-contact-reset]')) resetInquiry();
    });

    form.addEventListener('keydown', event => {
      const radio = event.target.closest('[role="radio"]');
      const step = arrowSteps[event.key];
      if (!radio || !step) return;

      event.preventDefault();
      const options = Array.from(radio.parentElement.querySelectorAll('[role="radio"]'));
      const next = options[(options.indexOf(radio) + step + options.length) % options.length];
      activateRadio(next);
      next.focus();
    });

    form.addEventListener('input', event => {
      const field = event.target;
      if (field.hasAttribute('aria-invalid')) setFieldError(field, '');
      if (field === pincode) renderCoverage();
    });
    form.addEventListener('submit', submitInquiry);

    const topic = new URLSearchParams(window.location.search).get('topic');
    const initialTopic = Array.from(topicGroup.querySelectorAll('[role="radio"]')).find(radio => radio.value === topic);
    if (initialTopic) activateRadio(initialTopic);

    const savedPin = storage?.get(pincodeKey, '');
    if (typeof savedPin === 'string' && pincodePattern.test(savedPin)) {
      pincode.value = savedPin;
      renderCoverage();
    }
    renderRecent(readInquiries()[0]);
    updateIstStatus();
    window.setInterval(updateIstStatus, 15000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) updateIstStatus();
    });

    form.hidden = false;
    main.querySelectorAll('button[data-pl-copy]').forEach(button => {
      const status = document.createElement('span');
      status.className = 'pl-contact-copy-status';
      status.setAttribute('role', 'status');
      button.after(status);
    });
    main.querySelectorAll('.pl-contact-channel [data-pl-copy]').forEach(button => { button.hidden = false; });
    createIcons();
  }

  window.PureLeeContact = { updateIstStatus, copyText };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
})();
