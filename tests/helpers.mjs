import { buildSync } from 'esbuild';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export function bundleTs(source, sourceUrl) {
  const filename = fileURLToPath(sourceUrl);
  return buildSync({
    stdin: { contents: source, sourcefile: filename, resolveDir: dirname(filename), loader: 'ts' },
    bundle: true, format: 'cjs', platform: 'node', target: 'node22', write: false,
  }).outputFiles[0].text;
}
