(function () {
  'use strict';

  var catalog = window.PureLeeCatalog;
  var ui = window.PureLeeUI;
  var stages = catalog && Array.isArray(catalog.sixStageFilters)
    ? catalog.sixStageFilters
    : [];
  var activeStageId = stages.length ? stages[0].id : '';
  var simulatedLitres = 1200;
  var highTds = false;
  var toastTimeout;

  var stageDescriptions = {
    'pre-filter': {
      removes: 'Catches larger particles such as sand, rust and visible sediment before water enters the purification stages.',
      matters: 'Reduces the load on downstream filters and helps keep the system’s first line of protection working effectively.'
    },
    'sediment-filter': {
      removes: 'Captures finer suspended particles and remaining sediment that pass the initial pre-filter.',
      matters: 'Helps protect the membrane and supports clear, consistent water flow through the purifier.'
    },
    'pre-carbon-filter': {
      removes: 'Reduces chlorine, organic tastes and odours before membrane treatment.',
      matters: 'Prepares the water for the membrane and helps preserve a cleaner taste.'
    },
    'post-carbon-filter': {
      removes: 'Polishes residual tastes and odours after the main purification process.',
      matters: 'Adds a final taste-conditioning step before purified water reaches the storage tank.'
    },
    'uf-membrane': {
      removes: 'Provides a fine physical barrier for suspended particles as part of the multi-stage treatment path.',
      matters: 'Adds another filtration layer alongside RO and UV for the complete purification sequence.'
    },
    'uv-filter': {
      removes: 'Uses ultraviolet treatment to inactivate microorganisms; it does not remove dissolved substances.',
      matters: 'Provides the final UV treatment stage. At its 7,000 L lifecycle limit, the system applies the automatic service lock.'
    }
  };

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
    return ui && ui.formatINR
      ? ui.formatINR(amount)
      : '₹' + Number(amount).toLocaleString('en-IN');
  }

  function findSpare(stage) {
    if (!catalog || !Array.isArray(catalog.products)) {
      return null;
    }
    var products = catalog.products.filter(function (product) {
      return product.category === 'spares';
    });
    var match = products.filter(function (product) {
      return product.specs && Number(product.specs.filterStage) === Number(stage.stage);
    })[0];
    if (match) {
      return match;
    }
    var stageName = String(stage.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return products.filter(function (product) {
      var id = String(product.id || '').toLowerCase();
      var name = String(product.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return id.indexOf(stage.id) !== -1 || name.indexOf(stageName) !== -1;
    })[0] || null;
  }

  function stageById(stageId) {
    return stages.filter(function (stage) {
      return stage.id === stageId || Number(stage.stage) === Number(stageId);
    })[0] || null;
  }

  function shortCapacity(stage) {
    var litres = Number(stage.ratedLifeLitres);
    var thousandths = litres / 1000;
    return Number.isInteger(thousandths) ? thousandths + 'k L' : thousandths.toFixed(1) + 'k L';
  }

  function warningCopy(stage) {
    if (Number(stage.stage) === 6) {
      return 'Red LED Solid ON • Pump Auto-Stops at 7,000 L';
    }
    return 'Red LED Blinks (500ms) • Pump Continues Running';
  }

  function renderStageRail() {
    var root = document.querySelector('[data-pl-stage-rail]');
    if (!root) {
      return;
    }
    root.innerHTML = stages.map(function (stage) {
      var selected = stage.id === activeStageId;
      return '<button class="pl-stage-tab" id="pl-stage-tab-' + escapeHtml(stage.stage) + '" type="button" role="tab" data-pl-stage-tab="' + escapeHtml(stage.id) + '" aria-controls="pl-stage-inspector" aria-selected="' + String(selected) + '" tabindex="' + (selected ? '0' : '-1') + '" aria-label="' + escapeHtml('Stage ' + stage.stage + ', ' + stage.name + ', rated life ' + stage.ratedLifeLabel) + '">' +
        '<span class="pl-stage-number">0' + escapeHtml(stage.stage) + '</span>' +
        '<span class="pl-stage-tab-copy"><span class="pl-stage-tab-name">' + escapeHtml(stage.name) + '</span><span class="pl-stage-tab-capacity">' + escapeHtml(shortCapacity(stage)) + '</span></span>' +
      '</button>';
    }).join('');
  }

  function renderInspector() {
    var root = document.querySelector('[data-pl-stage-inspector]');
    var stage = stageById(activeStageId);
    if (!root || !stage) {
      return;
    }
    var spare = findSpare(stage);
    var description = stageDescriptions[stage.id] || {
      removes: 'This cartridge contributes to the purifier’s multi-stage treatment process.',
      matters: 'Its individual lifecycle is monitored independently by the Smart IoT system.'
    };
    var isFinal = Number(stage.stage) === 6;

    root.setAttribute('aria-labelledby', 'pl-stage-tab-' + stage.stage);
    root.innerHTML =
      '<div class="pl-stage-inspector-top">' +
        '<span class="pl-stage-count">Stage ' + escapeHtml(stage.stage) + ' of ' + stages.length + '</span>' +
        '<span class="pl-stage-life">' + escapeHtml(stage.ratedLifeLabel) + ' rated life</span>' +
      '</div>' +
      '<h3>' + escapeHtml(stage.name) + '</h3>' +
      '<p class="pl-stage-inspector-description">Tracked independently by the PureLee Smart IoT filter lifecycle system.</p>' +
      '<div class="pl-stage-explainer">' +
        '<article class="pl-stage-explainer-item"><h4>What It Removes / Enhances</h4><p>' + escapeHtml(description.removes) + '</p></article>' +
        '<article class="pl-stage-explainer-item"><h4>Why It Matters</h4><p>' + escapeHtml(description.matters) + '</p></article>' +
        '<article class="pl-stage-explainer-item"><h4>Smart Alert Behavior</h4><span class="pl-stage-alert-chip' + (isFinal ? ' is-lock' : '') + '"><i data-lucide="' + (isFinal ? 'shield-alert' : 'activity') + '" aria-hidden="true"></i>' + escapeHtml(warningCopy(stage)) + '</span></article>' +
      '</div>' +
      '<p class="pl-copper-note"><i data-lucide="sparkles" aria-hidden="true"></i><span><strong>3-in-1 Copper + Zinc + Alkaline:</strong> PureLee Copper models add mineral care after purification while the Smart IoT portal continues tracking each filter lifecycle independently.</span></p>' +
      '<div class="pl-spare-strip">' +
        '<div class="pl-spare-copy"><small>Matching replacement filter</small><strong>' + escapeHtml(spare ? spare.name : 'Replacement Filter') + '</strong>' +
          (spare ? '<span>' + escapeHtml(formatPrice(spare.price)) + '</span>' : '<span class="pl-spare-unavailable">Contact PureLee for replacement details.</span>') +
        '</div>' +
        '<div class="pl-spare-actions">' +
          (spare ? '<button class="pl-btn pl-btn-primary" type="button" data-pl-filter-cart="' + escapeHtml(spare.id) + '"><i data-lucide="shopping-bag" aria-hidden="true"></i>Add Filter to Cart</button>' : '') +
          '<button class="pl-stage-next" type="button" data-pl-next-stage' + (Number(stage.stage) === stages.length ? ' disabled' : '') + '>Next Stage <i data-lucide="arrow-right" aria-hidden="true"></i></button>' +
        '</div>' +
      '</div>';
    renderStageSelection();
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function renderStageSelection() {
    document.querySelectorAll('[data-pl-stage-tab]').forEach(function (button) {
      var selected = button.getAttribute('data-pl-stage-tab') === activeStageId;
      button.setAttribute('aria-selected', String(selected));
      button.setAttribute('tabindex', selected ? '0' : '-1');
    });
    document.querySelectorAll('[data-pl-lifecycle-stage]').forEach(function (button) {
      var selected = button.getAttribute('data-pl-lifecycle-stage') === activeStageId;
      button.setAttribute('aria-current', selected ? 'true' : 'false');
    });
  }

  function getSimulatorState() {
    var uvStage = stages.filter(function (stage) {
      return Number(stage.stage) === 6;
    })[0];
    var uvLimit = uvStage ? Number(uvStage.ratedLifeLitres) : 7000;
    var uvExpired = simulatedLitres >= uvLimit;
    var warningActive = !uvExpired && (highTds || simulatedLitres >= 3500);
    var ledMode = uvExpired ? 'solid' : warningActive ? 'blink' : 'off';

    return {
      simulatedLitres: simulatedLitres,
      highTds: highTds,
      tdsPpm: highTds ? 560 : 85,
      uvExpired: uvExpired,
      warningActive: warningActive,
      pumpRunning: !uvExpired,
      ledMode: ledMode,
      filters: stages.map(function (stage) {
        var limit = Number(stage.ratedLifeLitres) || 0;
        var remaining = Math.max(0, limit - simulatedLitres);
        var usedPercent = limit > 0
          ? Math.min(100, Math.round((simulatedLitres / limit) * 100))
          : 100;
        return {
          stage: stage,
          remaining: remaining,
          usedPercent: usedPercent,
          expired: remaining === 0,
          lifeState: remaining === 0 ? 'expired' : usedPercent >= 70 ? 'warning' : 'healthy'
        };
      })
    };
  }

  function updateSimulator() {
    var state = getSimulatorState();
    var output = document.querySelector('[data-pl-water-output]');
    var slider = document.querySelector('[data-pl-water-slider]');
    var led = document.querySelector('[data-pl-led]');
    var ledText = document.querySelector('[data-pl-led-text]');
    var pump = document.querySelector('[data-pl-pump-status]');
    var rows = document.querySelector('[data-pl-lifecycle-bars]');
    var note = document.querySelector('[data-pl-simulator-note]');

    if (output) {
      output.textContent = simulatedLitres.toLocaleString('en-IN') + ' L';
    }
    if (slider) {
      slider.value = String(simulatedLitres);
      slider.setAttribute('aria-valuetext', simulatedLitres.toLocaleString('en-IN') + ' litres consumed');
    }
    if (led) {
      led.setAttribute('data-led-mode', state.ledMode);
    }
    if (ledText) {
      ledText.textContent = state.ledMode === 'solid'
        ? 'Red LED Solid ON'
        : state.ledMode === 'blink'
          ? 'Red LED Blinking (500ms)'
          : 'LED Off';
    }
    if (pump) {
      pump.textContent = state.pumpRunning ? 'Pump Running' : 'Pump Auto-Stopped (UV 7,000 L Lock)';
      pump.setAttribute('data-pump-state', state.pumpRunning ? 'running' : 'stopped');
    }
    if (note) {
      note.textContent = state.uvExpired
        ? 'UV filter has reached 7,000 L: the red LED is solid and the pump is auto-stopped until service.'
        : highTds
          ? 'High TDS (560 ppm) exceeds 500 ppm: the red warning LED blinks while the pump keeps running.'
          : state.warningActive
            ? 'A filter lifecycle warning is active: red LED blinks at 500 ms; the pump continues running.'
            : 'Safe TDS (85 ppm) and all lifecycle thresholds are within the normal operating range.';
    }
    if (rows) {
      rows.innerHTML = state.filters.map(function (filter) {
        var stage = filter.stage;
        return '<button class="pl-lifecycle-row" type="button" data-pl-lifecycle-stage="' + escapeHtml(stage.id) + '" data-stage-select="' + escapeHtml(stage.id) + '" data-life-state="' + filter.lifeState + '" aria-current="' + String(stage.id === activeStageId) + '" aria-label="' + escapeHtml('Select ' + stage.name + ', ' + filter.remaining.toLocaleString('en-IN') + ' litres remaining, ' + filter.usedPercent + ' percent used') + '">' +
          '<span class="pl-lifecycle-filter"><strong>' + escapeHtml(stage.name) + '</strong><small>' + escapeHtml(stage.ratedLifeLabel) + '</small></span>' +
          '<span class="pl-lifecycle-meter" role="progressbar" aria-label="' + escapeHtml(stage.name + ' life used') + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + filter.usedPercent + '"><span class="pl-lifecycle-meter-fill" style="width:' + filter.usedPercent + '%"></span></span>' +
          '<span class="pl-lifecycle-remaining">' + escapeHtml(filter.remaining.toLocaleString('en-IN')) + ' L<small>' + filter.usedPercent + '% used</small></span>' +
        '</button>';
      }).join('');
    }
    document.querySelectorAll('[data-pl-simulator-preset]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(Number(button.getAttribute('data-pl-simulator-preset')) === simulatedLitres));
    });
    document.querySelectorAll('[data-pl-tds-mode]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-pl-tds-mode') === (highTds ? 'high' : 'safe')));
    });
    renderStageSelection();
  }

  function selectStage(stageId, focusTab) {
    var stage = stageById(stageId);
    if (!stage) {
      return false;
    }
    activeStageId = stage.id;
    renderInspector();
    updateSimulator();
    if (focusTab) {
      var tab = document.querySelector('[data-pl-stage-tab="' + stage.id + '"]');
      if (tab) {
        tab.focus();
      }
    }
    return true;
  }

  function setWaterConsumed(litres) {
    var value = Number(litres);
    if (!Number.isFinite(value)) {
      return;
    }
    simulatedLitres = Math.max(0, Math.min(7200, Math.round(value / 100) * 100));
    updateSimulator();
  }

  function setTdsMode(mode) {
    if (mode !== 'safe' && mode !== 'high') {
      return;
    }
    highTds = mode === 'high';
    updateSimulator();
  }

  function showToast(message) {
    var toast = document.querySelector('[data-pl-nav-toast]');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'pl-nav-toast';
      toast.setAttribute('data-pl-nav-toast', '');
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      toast.setAttribute('aria-atomic', 'true');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 2800);
  }

  function addFilterToCart(spareId, button) {
    var homeProducts = window.PureLeeHomeProducts;
    if (homeProducts && typeof homeProducts.addToCart === 'function') {
      return homeProducts.addToCart(spareId, button);
    }
    var spare = catalog && catalog.getById(spareId);
    if (!spare) {
      showToast('This replacement filter could not be found.');
      return false;
    }
    var storage = ui && ui.storage;
    var cart = storage ? storage.get('pl_cart', []) : [];
    if (!Array.isArray(cart)) {
      cart = [];
    }
    var existing = cart.filter(function (item) {
      return item && item.id === spareId;
    })[0];
    if (existing) {
      existing.qty = (Number(existing.qty || existing.quantity) || 0) + 1;
      existing.quantity = existing.qty;
    } else {
      cart.push({ id: spareId, qty: 1, quantity: 1, addedAt: new Date().toISOString() });
    }
    if (!storage || !storage.set('pl_cart', cart)) {
      showToast('Cart could not be saved. Please enable browser storage and try again.');
      return false;
    }
    window.dispatchEvent(new CustomEvent('purelee:cart-updated', {
      detail: { productId: spareId }
    }));
    showToast(spare.shortName + ' added to your cart.');
    if (button) {
      var original = button.innerHTML;
      button.textContent = 'Added ✓';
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
    return true;
  }

  function initialize() {
    if (!stages.length) {
      console.error('PureLee filtration stages are unavailable; the section cannot be initialized.');
      return;
    }
    renderStageRail();
    renderInspector();
    updateSimulator();

    var root = document.querySelector('[data-pl-filtration-root]');
    if (!root) {
      return;
    }
    root.addEventListener('click', function (event) {
      var stageTab = event.target.closest('[data-pl-stage-tab]');
      var stageSelect = event.target.closest('[data-stage-select]');
      var preset = event.target.closest('[data-pl-simulator-preset]');
      var tds = event.target.closest('[data-pl-tds-mode]');
      var cartButton = event.target.closest('[data-pl-filter-cart]');
      var next = event.target.closest('[data-pl-next-stage]');

      if (stageTab) {
        selectStage(stageTab.getAttribute('data-pl-stage-tab'));
      } else if (stageSelect) {
        selectStage(stageSelect.getAttribute('data-stage-select'));
      } else if (preset) {
        setWaterConsumed(preset.getAttribute('data-pl-simulator-preset'));
      } else if (tds) {
        setTdsMode(tds.getAttribute('data-pl-tds-mode'));
      } else if (cartButton) {
        addFilterToCart(cartButton.getAttribute('data-pl-filter-cart'), cartButton);
      } else if (next && !next.disabled) {
        var current = stageById(activeStageId);
        var nextStage = current && stages.filter(function (stage) {
          return Number(stage.stage) === Number(current.stage) + 1;
        })[0];
        if (nextStage) {
          selectStage(nextStage.id, true);
        }
      }
    });

    root.addEventListener('input', function (event) {
      if (event.target.matches('[data-pl-water-slider]')) {
        setWaterConsumed(event.target.value);
      }
    });
    root.addEventListener('keydown', function (event) {
      if (!event.target.matches('[data-pl-stage-tab]')) {
        return;
      }
      var current = stages.findIndex(function (stage) {
        return stage.id === event.target.getAttribute('data-pl-stage-tab');
      });
      var nextIndex = current;
      if (event.key === 'ArrowRight') {
        nextIndex = (current + 1) % stages.length;
      } else if (event.key === 'ArrowLeft') {
        nextIndex = (current + stages.length - 1) % stages.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = stages.length - 1;
      } else {
        return;
      }
      event.preventDefault();
      selectStage(stages[nextIndex].id, true);
    });
  }

  window.PureLeeFiltration = {
    selectStage: selectStage,
    setWaterConsumed: setWaterConsumed,
    setTdsMode: setTdsMode,
    getSimulatorState: getSimulatorState
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
}());
