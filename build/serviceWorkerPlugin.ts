/**
 * Emits sw.js: an offline cache of every file the app needs. Its version is a hash of the
 * built files, so any change to the app produces a new service worker and an update prompt.
 */

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';

const SOURCE = 'src/sw/service-worker.js';
const OUTPUT = 'sw.js';
const PUBLIC_DIR = 'public';

/** Files in public/, which Vite copies as-is and the cache must include too. */
function publicFiles(dir = PUBLIC_DIR): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(dir, p).split('\\').join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

export function serviceWorker(): Plugin {
  return {
    name: 'fivefold-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle)
        .filter((f) => f !== OUTPUT && !f.endsWith('.map'))
        .sort();
      const statics = publicFiles();
      const hash = createHash('sha256');
      for (const name of built) {
        const item = bundle[name];
        if (!item) continue;
        hash.update(name);
        hash.update(item.type === 'chunk' ? item.code : item.source);
      }
      for (const f of statics) hash.update(f).update(readFileSync(join(PUBLIC_DIR, f)));
      const source = readFileSync(SOURCE, 'utf8');
      hash.update(source);

      const version = `fivefold-${hash.digest('hex').slice(0, 12)}`;
      const assets = ['./', ...[...built, ...statics].map((f) => `./${f}`)];
      const header = `const VERSION = ${JSON.stringify(version)};\nconst ASSETS = ${JSON.stringify(assets)};\n`;
      this.emitFile({ type: 'asset', fileName: OUTPUT, source: header + source.replace('// @ts-check\n', '') });
    },
  };
}
