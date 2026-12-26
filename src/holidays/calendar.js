import { marchEquinox } from './equinox-date.js';

export const music = Object.freeze({ name: 'music', phase: 'default', key: 'music', days: null });
const lead = 21;

// Read local fields, then subtract civil dates. Neither 23-hour days nor
// 25-hour days can change the number on a countdown.
const civil = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

export function calendar(date = new Date()) {
  const year = date.getFullYear();
  const today = civil(date);
  function event(name, target, title) {
    const days = (civil(target) - today) / 86400000;
    if (days > lead) return music;
    const phase = days === 0 ? 'day' : 'lead';
    return {
      name,
      phase,
      days,
      title,
      year: target.getFullYear(),
      key: name + '-' + phase + '-' + target.getFullYear(),
    };
  }
  if (today === Date.UTC(year, 0, 1)) return event('midnight', date, 'New Year');
  // A one-day guest in the Valentine run, with no countdown of its own.
  if (today === Date.UTC(year, 1, 2)) return event('woodchuck', date, 'Groundhog Day');
  if (today <= Date.UTC(year, 1, 14)) return event('courtship', new Date(year, 1, 14), "Valentine's Day");
  const spring = marchEquinox(year);
  if (today <= civil(spring)) return event('equinox', spring, 'Spring');
  if (today < Date.UTC(year, 11, 25)) return event('christmas', new Date(year, 11, 25), 'Christmas');
  if (today === Date.UTC(year, 11, 25)) return event('musicbox', date, 'Christmas');
  return event('midnight', new Date(year + 1, 0, 1), 'New Year');
}

// Shared by the two renderers. The wall clock is independent of the
// simulation clock, including on the first frame after sleep.
export function almanac(mode) {
  let key, entry;
  return (date = new Date()) => {
    if (mode?.musicOnly) return music;
    const current = civil(date) + date.getTimezoneOffset();
    if (current !== key) {
      key = current;
      entry = calendar(date);
      // Once general playback begins the calendar gets another chance on
      // the next launch. The same latch survives WebGL context loss.
      if (mode && entry === music) mode.musicOnly = true;
    }
    return entry;
  };
}

export function countdown(date) {
  if (date.getMonth() !== 11 || date.getDate() !== 31 || date.getHours() !== 23 || date.getMinutes() !== 59)
    return null;
  return 60 - date.getSeconds();
}

// A new January scene can be prepared offscreen before the year turns.
// Admit one launch in the first few seconds of the local year, allow the
// sequence to finish, and discard a stale rehearsal after a wake or clock jump.
export function newYearShow(year) {
  let start, ended = false;
  return (date, t) => {
    if (ended || date.getFullYear() !== year || date.getMonth() !== 0 || date.getDate() !== 1) return null;
    const second = date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
    start ??= t;
    const age = t - start;
    ended = age < 0 || age >= 60 || second >= 60 || second - age >= 5;
    return ended ? null : age;
  };
}

// Clockwise from twelve, in radians. Keep the hour hand moving as
// minutes pass, with the same wall time in Canvas and WebGL.
export function clockHands(date) {
  const turns = Math.PI * 2;
  const sec = (date.getSeconds() + date.getMilliseconds() * 0.001) / 60;
  const minute = (date.getMinutes() + sec) / 60;
  return [(turns * ((date.getHours() % 12) + minute)) / 12, turns * minute, turns * sec];
}

export function greetingFor(entry, seconds = null) {
  if (seconds !== null)
    return { heading: 'Midnight in', script: seconds + (seconds === 1 ? ' second' : ' seconds') };
  const { days, title, name } = entry;
  if (days === null) return null;
  if (days > 0) return { heading: days + (days === 1 ? ' day until' : ' days until'), script: title };
  if (name === 'midnight') return { heading: 'Happy', script: 'New Year' };
  if (name === 'equinox') return { heading: 'First day of', script: 'Spring' };
  return { heading: name === 'musicbox' ? 'Merry' : 'Happy', script: title };
}
