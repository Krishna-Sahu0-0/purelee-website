'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadUI() {
  const saved = new Map();
  const window = { localStorage: { setItem: (key, value) => saved.set(key, value) } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/ui-core.js'), 'utf8'), {
    window, document: { readyState: 'loading', addEventListener() {} }, MutationObserver: class {}
  });
  return { ...window.PureLeeUI, saved };
}

test('malformed PINs are never saved or treated as pending', () => {
  const { checkPincode, saved } = loadUI();
  for (const pin of [null, '', '12345', '012345', '1234567', '12x456', ['123456']]) {
    const result = checkPincode(pin);
    assert.equal(result.state, 'invalid');
    assert.equal(result.valid, false);
    assert.ok(result.error);
  }
  assert.equal(saved.size, 0);
});

test('no prefix, city or six-digit input implies coverage', () => {
  const { evaluatePincode, saved } = loadUI();
  for (const pin of ['750001', '760001', '760010', '761234', '770001', '532001', '999999']) {
    const result = evaluatePincode(pin);
    assert.equal(result.state, 'pending');
    assert.ok(Object.values(result.services).every(s => s === 'pending'));
    assert.match(result.detail, /Call PureLee/);
    assert.doesNotMatch(result.detail, /free|courier|days|₹/i);
  }
  assert.equal(saved.size, 0);
});

test('only exact, explicit service decisions count (synthetic policy)', () => {
  const { evaluatePincode } = loadUI();
  const fixture = {
    '123456': { delivery: true, service: false, installation: 'yes' },
    '654321': { delivery: false, installation: false, service: false, amc: false }
  };
  const result = evaluatePincode('123456', fixture);
  assert.equal(result.state, 'covered');
  assert.equal(result.services.delivery, 'covered');
  assert.equal(result.services.service, 'unavailable');
  assert.equal(result.services.amc, 'pending');
  assert.equal(result.services.installation, 'pending');
  assert.equal(result.region, 'Covered: delivery');
  assert.match(result.detail, /Unavailable: technician visits/);
  assert.equal(evaluatePincode('123457', fixture).state, 'pending');
  assert.equal(evaluatePincode('654321', fixture).state, 'unavailable');
});

test('restoration is read-only and an explicit check saves only the PIN', () => {
  const { checkPincode, evaluatePincode, saved } = loadUI();
  checkPincode(' 123456 ');
  evaluatePincode('760001');
  assert.deepEqual([...saved], [['pl_pincode', '"123456"']]);
});

test('explicit denials apply only to the services requested in a draft', () => {
  const { evaluatePincode, coverageError } = loadUI();
  const fixture = { '123456': { delivery: true, service: false, amc: false } };
  const result = evaluatePincode('123456', fixture);
  assert.equal(coverageError(result, ['delivery']), '');
  assert.equal(coverageError(result, ['installation']), '');
  assert.match(coverageError(result, ['delivery', 'amc']), /AMC/);
  assert.match(coverageError(result, ['service']), /technician visits/);
  assert.match(coverageError(evaluatePincode('12345'), ['service']), /6-digit/);
});
