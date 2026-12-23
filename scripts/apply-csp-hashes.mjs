// Replaces 'unsafe-inline' in the built Content Security Policy with hashes of
// the inline scripts and styles in dist/.
//
// Runs after `astro build` (see the build script). Every page, including the
// standalone chart page copied from public/, is scanned, so a new or changed
// inline block gets its hash on the next build. `npm run check:site` fails if
// a block is left uncovered or 'unsafe-inline' remains.
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { applyHashes, collectInlineBlocks } from "./lib/csp-hashes.mjs";

const dist = path.join(process.cwd(), "dist");
const configPath = path.join(dist, "staticwebapp.config.json");

async function htmlFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await htmlFiles(entryPath)));
    else if (entry.name.endsWith(".html")) files.push(entryPath);
  }
  return files;
}

const config = JSON.parse(await readFile(configPath, "utf8"));
const policy = config.globalHeaders?.["Content-Security-Policy"];
if (!policy) {
  throw new Error(
    "dist/staticwebapp.config.json has no Content-Security-Policy header"
  );
}

const scripts = [];
const styles = [];
for (const file of await htmlFiles(dist)) {
  const blocks = collectInlineBlocks(await readFile(file, "utf8"));
  scripts.push(...blocks.scripts);
  styles.push(...blocks.styles);
}

config.globalHeaders["Content-Security-Policy"] = applyHashes(policy, {
  scripts,
  styles,
});
await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);

console.log(
  `Content Security Policy: ${new Set(scripts).size} script and ${new Set(styles).size} style hashes added.`
);
