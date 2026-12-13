'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const window = {};
vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/scheduling.js'), 'utf8'), { window });
const { indiaTime, days, remaining } = window.PureLeeSchedule;
const at = value => indiaTime(new Date(value + 'Z'));

test('both audit instants use the business day in India', () => {
  const late = at('2026-12-12T15:30:00');
  const next = at('2026-12-12T19:30:00');
  assert.equal(days(late)[0].key, '2026-12-12');
  assert.equal(days(late)[0].ended, true);
  assert.equal(days(next)[0].key, '2026-12-13');
  assert.equal(days(next)[6].key, '2026-12-19');
  assert.equal(remaining('2026-12-12', next).length, 0);
});

test('time preferences expire at the exact end of each window', () => {
  for (const [time, count] of [
    ['06:29:59', 3], ['06:30:00', 2], ['10:29:59', 2], ['10:30:00', 1],
    ['14:29:59', 1], ['14:30:00', 0], ['18:29:59', 0]
  ]) {
    const now = at('2026-12-12T' + time);
    assert.equal(remaining(now.today, now).length, count);
    assert.equal(remaining('2026-12-13', now).length, 3);
    assert.equal(days(now)[0].ended, count === 0);
  }
});

test('Indian midnight, month and year boundaries, including leap day', () => {
  for (const [instant, first, last] of [
    ['2026-12-31T18:29:59', '2026-12-31', '2027-01-06'],
    ['2026-12-31T18:30:00', '2027-01-01', '2027-01-07'],
    ['2027-02-28T18:30:00', '2027-03-01', '2027-03-07'],
    ['2028-02-28T18:30:00', '2028-02-29', '2028-03-06']
  ]) {
    const options = days(at(instant));
    assert.equal(options.length, 7);
    assert.equal(options[0].key, first);
    assert.equal(options[6].key, last);
    assert.equal(new Set(options.map(option => option.key)).size, 7);
  }
});
