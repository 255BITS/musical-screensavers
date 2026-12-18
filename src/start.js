/* global MIDWINTER_SOURCE, MIDWINTER_TABLES */
import { inflateSync } from 'three/addons/libs/fflate.module.js';
import { decodePairs } from './digits.js';

// Both scripts are authorized by their exact CSP digests. Load synchronously
// so a player adapter immediately following this code can call connect().
// Hand the tables to the viewer by reference, never as executable text.
const entry = document.currentScript;
const application = document.createElement('script');
if (entry.dataset.playerOrigin) application.dataset.playerOrigin = entry.dataset.playerOrigin;
application.textContent = new TextDecoder().decode(inflateSync(decodePairs(MIDWINTER_SOURCE)));
application.tables = MIDWINTER_TABLES;
document.head.appendChild(application);
application.remove();
