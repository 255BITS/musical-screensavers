import { marchEquinox } from './equinox-date.js';

// Read local fields, then subtract civil dates. Neither 23-hour days nor
// 25-hour days can change the number on a countdown.
const civil = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

export function calendar(date = new Date()) {
  const year = date.getFullYear();
  const today = civil(date);
  function event(name, target, title) {
    const days = (civil(target) - today) / 86400000;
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
  if (today <= Date.UTC(year, 1, 2)) return event('woodchuck', new Date(year, 1, 2), 'Groundhog Day');
  if (today <= Date.UTC(year, 1, 14)) return event('courtship', new Date(year, 1, 14), "Valentine's Day");
  const spring = marchEquinox(year);
  if (today <= civil(spring)) return event('equinox', spring, 'Spring');
  if (today < Date.UTC(year, 10, 1)) {
    // No already-passed celebrations or year-long countdowns.
    const phase = date.getMonth() < 5 ? 'spring' : date.getMonth() < 8 ? 'summer' : 'autumn';
    return { name: 'equinox', phase, days: null, year, key: phase + '-' + year };
  }
  if (today < Date.UTC(year, 11, 25)) return event('christmas', new Date(year, 11, 25), 'Christmas');
  if (today === Date.UTC(year, 11, 25)) return event('musicbox', date, 'Christmas');
  return event('midnight', new Date(year + 1, 0, 1), 'New Year');
}

// Shared by the two renderers. The wall clock is independent of the
// simulation clock, including on the first frame after sleep.
export function almanac() {
  let key, entry;
  return (date = new Date()) => {
    const current = civil(date) + date.getTimezoneOffset();
    if (current !== key) {
      key = current;
      entry = calendar(date);
    }
    return entry;
  };
}

export function countdown(date) {
  if (date.getMonth() !== 11 || date.getDate() !== 31 || date.getHours() !== 23 || date.getMinutes() !== 59)
    return null;
  return 60 - date.getSeconds();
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
