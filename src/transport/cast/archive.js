import { decode } from '../press.js';

// Two files installed by the trusted player: the typefaces and the grafts.
// Both are an index followed by bodies: magic, uint32 length, JSON, bytes.
export function openArchive(source, magic) {
  const data = decode(source);
  if (!(data instanceof Uint8Array) || data.length < 8) throw Error('Invalid ' + magic);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (String.fromCharCode(...data.subarray(0, 4)) !== magic) throw Error('Invalid ' + magic);
  const start = 8 + view.getUint32(4, true);
  if (start > data.length) throw Error('Invalid ' + magic);
  const index = JSON.parse(new TextDecoder().decode(data.subarray(8, start)));
  const entries = new Map();
  for (const [name, entry] of Object.entries(index)) {
    const { at, size } = entry;
    if (!/^[a-z]+$/.test(name) || !(at >= 0 && size > 0 && start + at + size <= data.length))
      throw Error('Invalid ' + magic + ' entry');
    entries.set(name, { ...entry, body: data.subarray(start + at, start + at + size) });
  }
  return entries;
}

let faces = new Map();
const loaded = new Map();
export function installFaces(source) {
  faces = openArchive(source, 'FAC1');
  loaded.clear();
}
export const hasFaces = () => faces.size > 0;

// True when a face can draw the text, false when a fallback must, and
// undefined while the browser is still parsing it.
export function face(name, text) {
  const entry = faces.get(name);
  if (!entry) return false;
  for (const c of text) {
    const code = c.codePointAt(0);
    if (/\s/.test(c)) continue;
    let covered = false;
    for (let i = 0; i < entry.ranges.length && !covered; i += 2)
      covered = code >= entry.ranges[i] && code <= entry.ranges[i + 1];
    if (!covered) return false;
  }
  if (!loaded.has(name)) {
    loaded.set(name, undefined);
    // A copy: the parser may take the buffer to another thread.
    const font = new FontFace('Midwinter ' + name, entry.body.slice().buffer);
    font.load().then(
      () => {
        document.fonts.add(font);
        loaded.set(name, true);
      },
      () => loaded.set(name, false)
    );
  }
  return loaded.get(name);
}

let grafts = new Map();
export function installGrafts(source) {
  grafts = openArchive(source, 'GRF1');
}
export const graftBody = (name) => grafts.get(name)?.body;
