import { test } from 'node:test';
import assert from 'node:assert/strict';
import { almanac, calendar, countdown, greetingFor } from '../src/holidays/calendar.js';
import { marchEquinox } from '../src/holidays/equinox-date.js';

process.env.TZ = 'America/Denver';
test('calendar rolls into and out of every celebration on the local date', () => {
  const current = almanac();
  for (const [iso, expected, phase, days] of [
    ['2026-11-01', 'music', 'default', null],
    ['2026-12-03', 'music', 'default', null],
    ['2026-12-04', 'christmas', 'lead', 21],
    ['2026-12-24', 'christmas', 'lead', 1],
    ['2026-12-25', 'musicbox', 'day', 0],
    ['2026-12-26', 'midnight', 'lead', 6],
    ['2026-12-31', 'midnight', 'lead', 1],
    ['2027-01-01', 'midnight', 'day', 0],
    ['2027-01-02', 'music', 'default', null],
    ['2027-01-23', 'music', 'default', null],
    ['2027-01-24', 'courtship', 'lead', 21],
    ['2027-02-01', 'courtship', 'lead', 13],
    ['2027-02-02', 'woodchuck', 'day', 0],
    ['2027-02-03', 'courtship', 'lead', 11],
    ['2027-02-13', 'courtship', 'lead', 1],
    ['2027-02-14', 'courtship', 'day', 0],
    ['2027-02-15', 'music', 'default', null],
    ['2027-02-26', 'music', 'default', null],
    ['2027-02-27', 'equinox', 'lead', 21],
    ['2027-03-14', 'equinox', 'lead', 6],
    ['2027-03-19', 'equinox', 'lead', 1],
    ['2027-03-20', 'equinox', 'day', 0],
    ['2027-03-21', 'music', 'default', null],
    ['2027-06-01', 'music', 'default', null],
    ['2027-10-31', 'music', 'default', null],
    ['2028-02-29', 'equinox', 'lead', 19],
    ['2028-03-19', 'equinox', 'day', 0],
    ['2028-03-20', 'music', 'default', null],
  ]) {
    for (const time of ['00:00:00', '23:59:59.999']) {
      const d = new Date(iso + 'T' + time);
      const stamp = current(d);
      assert.deepEqual(stamp, calendar(d));
      assert.deepEqual([stamp.name, stamp.phase, stamp.days], [expected, phase, days], d.toString());
      if (days === null) assert.equal(greetingFor(stamp), null);
      else if (days > 0)
        assert.equal(greetingFor(stamp).heading, days + (days === 1 ? ' day until' : ' days until'));
      else assert.doesNotMatch(greetingFor(stamp).heading, /until/);
    }
  }
  assert.equal(current(new Date(2026, 11, 31)).year, 2027);
  assert.deepEqual(greetingFor(current(new Date(2027, 0, 1))), { heading: 'Happy', script: 'New Year' });
  assert.equal(current(new Date(2027, 0, 1)).year, 2027);
});

test('one launch can enter music early and stay there through midnight', () => {
  const manual = { musicOnly: false };
  const current = almanac(manual);
  const eve = new Date(2026, 11, 24, 23, 59, 59);
  const noon = new Date(2026, 11, 25, 12);
  assert.equal(current(eve).name, 'christmas');
  manual.musicOnly = true;
  assert.equal(current(eve).name, 'music');
  assert.equal(current(noon).name, 'music');
  assert.equal(almanac()(noon).name, 'musicbox');
});

test('automatic music survives calendar changes until the next viewer', () => {
  const mode = {};
  const show = almanac(mode);
  const first = new Date(2027, 0, 1);
  const summer = new Date(2027, 6, 1);
  const winter = new Date(2027, 11, 4);
  assert.equal(show(first).name, 'midnight');
  assert.equal(show(summer).name, 'music');
  assert.equal(show(winter).name, 'music');
  assert.equal(almanac(mode)(winter).name, 'music');
  assert.equal(almanac({})(winter).name, 'christmas');
});

test('the last minute stays in sync with wall time, even after a pause', () => {
  assert.equal(countdown(new Date(2026, 11, 30, 23, 59, 30)), null);
  assert.equal(countdown(new Date(2026, 11, 31, 23, 58, 59)), null);
  for (const s of [0, 16, 50, 58, 59])
    assert.equal(countdown(new Date(2026, 11, 31, 23, 59, s, 999)), 60 - s);
  assert.equal(countdown(new Date(2027, 0, 1)), null);
});

test('each civil year has exactly five special dates', { timeout: 5000 }, () => {
  for (const zone of ['America/Denver', 'UTC', 'Asia/Tokyo', 'Pacific/Auckland']) {
    process.env.TZ = zone;
    for (let y = 2020; y <= 2100; y++) {
      const found = [];
      const last = new Date(y + 1, 0, 1, 12);
      for (let d = new Date(y, 0, 1, 12); d < last; d.setDate(d.getDate() + 1)) {
        const event = calendar(d);
        if (event.days === 0) found.push(event.name);
        if (event.name === 'woodchuck') assert.equal(event.days, 0);
        assert.equal(event.name === 'music', event.days === null);
        assert.ok(event.days === null || (event.days >= 0 && event.days <= 21));
      }
      assert.deepEqual(found, ['midnight', 'woodchuck', 'courtship', 'equinox', 'musicbox']);
    }
  }
  process.env.TZ = 'America/Denver';
});

test('equinox instant becomes the correct local day on either side of UTC midnight', () => {
  assert.equal(marchEquinox(2027).toISOString(), '2027-03-20T20:25:00.000Z');
  assert.equal(marchEquinox(2028).toISOString(), '2028-03-20T02:17:00.000Z');
  for (const [zone, days] of [
    ['America/Denver', [20, 19]],
    ['UTC', [20, 20]],
    ['Asia/Tokyo', [21, 20]],
  ]) {
    process.env.TZ = zone;
    assert.deepEqual(
      [2027, 2028].map((y) => marchEquinox(y).getDate()),
      days
    );
  }
  process.env.TZ = 'America/Denver';
});
