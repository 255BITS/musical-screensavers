// Collect every fitted graft into the archive that the player's host serves,
// and what training measured into grafts.json beside it.
//   node tools/graft/pack.mjs [folder of .pgn and .json files]
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { Graft } from '../../src/transport/cast/graft.js';

const from = process.argv[2] ?? 'build/graft/fitted';
const index = {},
  records = {},
  bodies = [];
let at = 0;
for (const file of (await readdir(from)).filter((f) => f.endsWith('.pgn')).sort()) {
  const body = await readFile(from + '/' + file);
  new Graft(new Uint8Array(body));
  index[file.slice(0, -4)] = { at, size: body.length };
  bodies.push(body);
  records[file.slice(0, -4)] = JSON.parse(await readFile(from + '/' + file.replace('.pgn', '.json'), 'utf8'));
  at += body.length;
}
let table = JSON.stringify(index);
table += ' '.repeat(-table.length & 3);
const head = Buffer.alloc(8);
head.write('GRF1');
head.writeUInt32LE(table.length, 4);
await writeFile('models/grafts/grafts.bin', Buffer.concat([head, Buffer.from(table), ...bodies]));
const lines = Object.entries(records).map(([name, record]) => JSON.stringify(name) + ':' + JSON.stringify(record));
await writeFile('models/grafts/grafts.json', '{\n' + lines.join(',\n') + '\n}\n');
console.log(bodies.length, 'grafts', at + table.length + 8, 'bytes');
