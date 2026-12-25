// Packs extension/ into a zip for the Chrome Web Store:
//
//   npm run extension:zip      → build-extension/skinroi-sync-{version}.zip
//
// The store version leaves out what only development needs: the localhost and
// old Vercel addresses in the manifest (so the extension asks for no more than
// it uses), the README and the lint config. No dependencies: the zip is
// written here, so it works the same on Windows.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SRC = path.join(__dirname, '..', 'extension');
const OUT = path.join(__dirname, '..', 'build-extension');
const SKIP = new Set(['README.md', '.eslintrc.json']);
const isDevHost = (pattern) => /localhost|\.vercel\.app/.test(pattern);

function storeManifest() {
  const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
  manifest.host_permissions = manifest.host_permissions.filter((h) => !isDevHost(h));
  for (const script of manifest.content_scripts) script.matches = script.matches.filter((h) => !isDevHost(h));
  return manifest;
}

function listFiles(dir, prefix = '') {
  return fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((e) => {
      if (SKIP.has(e.name)) return [];
      const name = prefix + e.name;
      return e.isDirectory() ? listFiles(path.join(dir, e.name), `${name}/`) : [name];
    });
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => (buf.reduce((c, b) => CRC[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

// files: [name, Buffer]. Local headers + data, then the central directory.
function zip(files) {
  const body = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nameBuf = Buffer.from(name);
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const head = Buffer.alloc(26); // everything both headers share
    head.writeUInt16LE(20, 0); // version needed
    head.writeUInt16LE(8, 4); // deflate
    head.writeUInt16LE(0x21, 8); // 1 Jan 1980: the same files give the same zip
    head.writeUInt32LE(crc32(data), 10);
    head.writeUInt32LE(packed.length, 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt16LE(nameBuf.length, 22);
    body.push(Buffer.from('PK\x03\x04', 'latin1'), head, nameBuf, packed);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    central.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), head, tail, nameBuf);
    offset += 4 + head.length + nameBuf.length + packed.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...body, dir, end]);
}

const manifest = storeManifest();
const files = listFiles(SRC).map((name) => [
  name,
  name === 'manifest.json' ? Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`) : fs.readFileSync(path.join(SRC, name)),
]);
fs.mkdirSync(OUT, { recursive: true });
const out = path.join(OUT, `skinroi-sync-${manifest.version}.zip`);
fs.writeFileSync(out, zip(files));
console.log(`${path.relative(process.cwd(), out)}: ${files.length} files, ${Math.round(fs.statSync(out).size / 1024)} KB`);
console.log(`Asks for: ${[...manifest.permissions, ...manifest.host_permissions].join(', ')}`);
