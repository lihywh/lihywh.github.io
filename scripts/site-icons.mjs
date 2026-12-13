// Maintainer tool for macOS. Deploy the committed exports on every platform.
// Use the same native vector for small tabs, launcher tiles and an opaque Apple touch icon.
import {execFileSync} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const work = process.argv[2] && resolve(process.argv[2]);
if (!work || work !== realpathSync(work)) throw new Error('Pass an existing local scratch directory');
const dest = name => join(root, name);
const vector = readFileSync(dest('favicon.svg'), 'utf8');
const square = vector.replace('width="64" height="64" rx="15"', 'width="64" height="64"');
if (square === vector) throw new Error('Check the full-bleed touch icon background');
const tmp = mkdtempSync(join(work, 'icons-'));
try {
  writeFileSync(join(tmp, 'square.svg'), square);
  function render(size, touch = false) {
    const file = join(tmp, size + '.png');
    execFileSync('/usr/bin/sips', ['-s', 'format', 'png', '-z', String(size), String(size),
        touch ? join(tmp, 'square.svg') : dest('favicon.svg'), '--out', file]);
    const png = readFileSync(file);
    if (png.readUInt32BE(16) !== size || png.readUInt32BE(20) !== size) throw new Error(file);
    return png;
  }

  const sizes = [16, 32, 48];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  const images = sizes.map((size, index) => {
    const png = render(size);
    const entry = 6 + 16 * index;
    header[entry] = header[entry + 1] = size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
    return png;
  });
  const files = {
    'favicon.ico': Buffer.concat([header, ...images]),
    'apple-touch-icon.png': render(180, true),
    'icon-192.png': render(192),
    'icon-512.png': render(512),
  };
  for (const [name, data] of Object.entries(files)) {
    const path = dest(name);
    if (existsSync(path) && path !== realpathSync(path)) throw new Error(path);
    writeFileSync(path, data);
  }
} finally {
  rmSync(tmp, {recursive: true});
}
