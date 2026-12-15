(function () {
  'use strict';

  var modalIsOpen = false;

  function openServiceModal(defaultService) {
    var modal = document.querySelector('[data-pl-service-modal]');
    if (!modal) {
      console.error('The service request dialog is missing from the page.');
      return false;
    }
    var serviceSelect = modal.querySelector('[name="serviceType"]');
    if (serviceSelect) {
      var requestedService = typeof defaultService === 'string' ? defaultService : '';
      var hasMatchingOption = Array.prototype.some.call(serviceSelect.options, function (option) {
        return option.value === requestedService;
      });
      serviceSelect.value = hasMatchingOption ? requestedService : '';
    }
    modal.querySelector('[data-pl-service-status]').textContent = '';
    modal.hidden = false;
    modalIsOpen = true;
    window.PureLeeUI.modal.open(modal, {
      panel: modal.querySelector('[role="dialog"]'),
      backdrop: modal.querySelector('.pl-service-backdrop'),
      initialFocus: '[name="serviceType"]',
      dismiss: closeServiceModal
    });
    return true;
  }

  var serviceRevision = 0;

  function closeServiceModal(restoreFocus) {
    var modal = document.querySelector('[data-pl-service-modal]');
    if (!modal || !modalIsOpen) {
      return false;
    }
    modal.hidden = true;
    modalIsOpen = false;
    serviceRevision++;
    modal.querySelector('form').reset();
    modal.querySelector('[type="submit"]').removeAttribute('aria-disabled');
    window.PureLeeUI.modal.close(modal, restoreFocus);
    return true;
  }

  function serviceDraft(form) {
    var fields = new FormData(form);
    var service = String(fields.get('serviceType') || '').trim();
    var purifier = String(fields.get('purifier') || '').trim();
    var area = String(fields.get('area') || '').trim() || 'Not specified';
    var preferredTime = String(fields.get('preferredTime') || '').trim();
    return [
      'PURELEE SERVICE REQUEST DRAFT',
      'Service: ' + service,
      'Purifier brand/model: ' + (purifier || 'Not specified'),
      'Area/Pincode: ' + area,
      'Preferred time (IST): ' + (preferredTime || 'Flexible')
    ].join('\n');
  }

  async function handleServiceSubmit(event) {
    event.preventDefault();
    var form = event.currentTarget;
    var status = form.querySelector('[data-pl-service-status]');
    var button = form.querySelector('[type="submit"]');
    if (!modalIsOpen || button.hasAttribute('aria-disabled')) return;
    var revision = serviceRevision;
    button.setAttribute('aria-disabled', 'true');
    var copied = await window.PureLeeBusinessContact.copyText(serviceDraft(form));
    if (revision !== serviceRevision) return;
    status.textContent = (copied ? 'Draft copied. ' : 'Copy unavailable. ') +
      'No request sent or visit booked. Call PureLee to arrange service.';
    setTimeout(() => {
      if (revision === serviceRevision) button.removeAttribute('aria-disabled');
    }, 700);
  }

  function initialize() {
    document.addEventListener('click', function (event) {
      var openButton = event.target.closest('[data-pl-open-service]');
      var closeButton = event.target.closest('[data-pl-close-service]');
      if (openButton) {
        openServiceModal(openButton.getAttribute('data-pl-open-service'));
      } else if (closeButton) {
        closeServiceModal();
      }
    });

    var form = document.querySelector('[data-pl-service-form]');
    if (form) {
      form.addEventListener('submit', handleServiceSubmit);
      form.addEventListener('input', function () {
        serviceRevision++;
        form.querySelector('[type="submit"]').removeAttribute('aria-disabled');
        form.querySelector('[data-pl-service-status]').textContent = '';
      });
      form.querySelector('button[type="submit"]').disabled = false;
    }

    var modal = document.querySelector('[data-pl-service-modal]');
    if (modal) {
      modal.addEventListener('click', function (event) {
        if (event.target === modal) {
          closeServiceModal();
        }
      });
    }
  }

  window.PureLeeHomeTrust = {
    openServiceModal: openServiceModal,
    closeServiceModal: closeServiceModal
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
