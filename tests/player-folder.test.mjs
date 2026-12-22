import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

// Framework Home serves a copy of src/transport and nothing else. An import
// that leaves the folder works here, and takes the titles and controls away there.
test("the player loads nothing from outside its own folder", () => {
  const root = resolve("src/transport");
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    assert.ok(
      !relative(root, file).startsWith(".."),
      relative(process.cwd(), file) + " is outside src/transport",
    );
    const source = readFileSync(file, "utf8");
    for (const [, path] of source.matchAll(
      /(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g,
    ))
      visit(resolve(dirname(file), path));
  };
  for (const name of ["controls.js", "press.js", "nibs.js", "cast/archive.js"])
    visit(resolve(root, name));
  assert.ok(seen.size > 40);
});
