import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const extensions = ["", ".ts", ".tsx", ".mts", ".js", ".mjs", ".json", ".css", ".html"];
const exists = (path) => extensions.some(ext => existsSync(path + ext)) ||
  extensions.filter(Boolean).some(ext => existsSync(resolve(path, `index${ext}`)));

test("local static and literal dynamic imports resolve; explicit test entries exist", () => {
  const missing = [];
  for (const folder of ["src", "server", "scripts"]) {
    for (const filename of readdirSync(resolve(root, folder), {recursive:true})) {
      if (!/\.(?:tsx?|mts|mjs|js)$/.test(filename) || filename.endsWith(".test.mjs")) continue;
      const file = resolve(root, folder, filename);
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*)["']((?:@\/|\.{1,2}\/)[^"'\n]+)["']/g)) {
        const specifier = match[1].split("?")[0];
        const path = specifier.startsWith("@/") ? resolve(root, "src", specifier.slice(2)) : resolve(dirname(file), specifier);
        if (!exists(path)) missing.push(`${folder}/${filename}: ${match[1]}`);
      }
    }
  }
  const pkg = JSON.parse(readFileSync(resolve(root,"package.json"),"utf8"));
  for (const [entry] of pkg.scripts.test.matchAll(/(?:src|scripts)\/[\w/.-]+\.test\.(?:ts|mjs)/g)) {
    if (!existsSync(resolve(root,entry))) missing.push(`package.json test: ${entry}`);
  }
  assert.deepEqual(missing, [], `Missing local files:\n${missing.join("\n")}`);
});
