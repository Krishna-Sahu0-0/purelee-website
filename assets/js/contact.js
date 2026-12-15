(() => {
  'use strict';

  const { savedCoverage, evaluatePincode } = window.PureLeeUI;
  const arrowSteps = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

  function activateRadio(radio) {
    radio.parentElement.querySelectorAll('[role="radio"]').forEach(option => {
      const selected = option === radio;
      option.setAttribute('aria-checked', String(selected));
      option.tabIndex = selected ? 0 : -1;
    });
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
    const coverage = form.querySelector('.pl-contact-coverage');
    let checkedPin = '';
    let checkedCoverage;

    function renderCoverage(restored) {
      const pin = pincode.value.trim();
      if (pin !== checkedPin) {
        checkedPin = pin;
        checkedCoverage = pin ? restored || evaluatePincode(pin) : undefined;
      }
      coverage.hidden = !checkedCoverage;
      if (checkedCoverage) {
        const result = checkedCoverage;
        coverage.dataset.state = result.state;
        coverage.querySelector('[data-contact-coverage-title]').textContent = result.valid ? result.region : result.error;
        coverage.querySelector('[data-contact-coverage-detail]').textContent = result.valid
          ? result.detail
          : '';
      }
      return checkedCoverage;
    }

    function submitInquiry(event) {
      event.preventDefault();
      if (form.hidden) return;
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

      const topic = topicGroup.querySelector('[aria-checked="true"]').textContent.trim();
      window.PureLeeBusinessContact.openWhatsApp([
        'Hi PureLee, I need help with the following:',
        'Topic: ' + topic,
        'Name: ' + normalizedName,
        'Mobile: ' + normalizedMobile,
        normalizedEmail && 'Email: ' + normalizedEmail,
        'Pincode: ' + pincode.value.trim(),
        model.value.trim() && 'Model: ' + model.value.trim(),
        normalizedMessage
      ].filter(Boolean).join('\n'));
    }

    topicGroup.addEventListener('click', event => {
      const radio = event.target.closest('[role="radio"]');
      if (radio) activateRadio(radio);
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

    const previous = savedCoverage();
    if (previous) {
      pincode.value = previous.pincode;
      renderCoverage(previous);
    }

    form.hidden = false;
  }

  initialize();
})();
