import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [southSource, northSource] = process.argv.slice(2);
if (!southSource || !northSource) throw new Error('Usage: node tools/build-everest-dem.mjs /path/to/N27E086.hgt /path/to/N28E086.hgt');

const grid = 3601;
const step = 0.75;
const minX = 350;
const maxX = 700;
const minZ = -700;
const maxZ = -350;
const width = Math.round((maxX - minX) / step) + 1;
const height = Math.round((maxZ - minZ) / step) + 1;
const origin = { lat: 27.9881, lon: 86.925, x: 650, z: -650 };
const rotation = -0.625;
const scale = 40;
const southBytes = await readFile(southSource);
const northBytes = await readFile(northSource);
if (southBytes.length !== grid * grid * 2 || northBytes.length !== grid * grid * 2)
  throw new Error('Unexpected SRTM tile size.');

const sample = (lat, lon) => {
  const tileLat = lat >= 28 ? 28 : 27;
  const sourceBytes = tileLat === 28 ? northBytes : southBytes;
  const row = (tileLat + 1 - lat) * (grid - 1);
  const col = (lon - 86) * (grid - 1);
  if (row < 0 || col < 0 || row > grid - 1 || col > grid - 1) throw new Error(`SRTM crop leaves source tile at ${lat}, ${lon}`);
  const r0 = Math.floor(row), c0 = Math.floor(col);
  const r1 = Math.min(r0 + 1, grid - 1), c1 = Math.min(c0 + 1, grid - 1);
  const fy = row - r0, fx = col - c0;
  const read = (r, c) => sourceBytes.readInt16BE((r * grid + c) * 2);
  const a = read(r0, c0), b = read(r0, c1), c = read(r1, c0), d = read(r1, c1);
  if ([a, b, c, d].some((v) => v < 0)) throw new Error(`Missing SRTM sample at ${lat}, ${lon}`);
  return Math.round((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy);
};

const radians = Math.PI / 180;
const bytes = Buffer.alloc(width * height * 2);
for (let j = 0; j < height; j++) {
  const z = minZ + j * step;
  for (let i = 0; i < width; i++) {
    const x = minX + i * step;
    const dx = x - origin.x;
    const dz = z - origin.z;
    const east = dx * Math.cos(rotation) + dz * Math.sin(rotation);
    const north = -dx * Math.sin(rotation) + dz * Math.cos(rotation);
    const lon = origin.lon + east * scale / (111320 * Math.cos(origin.lat * radians));
    const lat = origin.lat + north * scale / 111132;
    bytes.writeUInt16LE(sample(lat, lon), (j * width + i) * 2);
  }
}

await writeFile(resolve(root, 'src/assets/everest-dem.bin'), bytes);
console.log(`Wrote ${width} × ${height} SRTM samples (${bytes.byteLength} bytes).`);
