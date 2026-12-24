/* global MIDWINTER_DARK */
import { decodePairs } from './digits.js';

// Large networks that belong to one scene (models/dark). They travel with the other
// weights and are unpacked by the scene that asks for them. Null outside of a build.
export function darkBody(name) {
  const all = typeof MIDWINTER_DARK === 'undefined' ? null : MIDWINTER_DARK;
  return all?.[name] ? decodePairs(all[name]) : null;
}
