import { ground } from './terrain';

/** Solid obstacle: circle, or oriented box when hx is set */
export interface Collider {
  x: number; z: number; r: number;
  y0: number; y1: number;
  hx?: number; hz?: number; rot?: number;
  boat?: boolean; // also blocks boats
  camOnly?: boolean; // floor slabs: block the camera, never the player
}
/** Walkable oriented rectangle whose height may vary along its length (bridges, docks) */
export interface Platform {
  x: number; z: number; rot: number; hx: number; hz: number;
  h: (along: number) => number;
}

const CELL = 16;
const grid = new Map<number, Collider[]>();
const key = (i: number, j: number) => (i + 512) * 2048 + (j + 512);
export const platforms: Platform[] = [];

export function addCollider(c: Collider) {
  const ext = c.hx != null ? Math.hypot(c.hx, c.hz!) : c.r;
  c.r = ext;
  for (let i = Math.floor((c.x - ext) / CELL); i <= Math.floor((c.x + ext) / CELL); i++)
    for (let j = Math.floor((c.z - ext) / CELL); j <= Math.floor((c.z + ext) / CELL); j++) {
      const k = key(i, j);
      let a = grid.get(k);
      if (!a) grid.set(k, (a = []));
      a.push(c);
    }
}

export function clearColliders() {
  grid.clear();
  platforms.length = 0;
}

/** Push a circle out of obstacles. Returns the push vector (zero when free). */
export function resolve(p: { x: number; z: number }, radius: number, y: number, boatsOnly = false) {
  let px = 0, pz = 0;
  const ci = Math.floor(p.x / CELL), cj = Math.floor(p.z / CELL);
  for (let i = ci - 1; i <= ci + 1; i++)
    for (let j = cj - 1; j <= cj + 1; j++) {
      const a = grid.get(key(i, j));
      if (!a) continue;
      for (const c of a) {
        if (c.camOnly || y > c.y1 || y + 1.6 < c.y0) continue;
        if (boatsOnly && !c.boat) continue;
        const dx = p.x - c.x, dz = p.z - c.z;
        if (c.hx == null) {
          const d = Math.hypot(dx, dz), m = c.r + radius;
          if (d < m && d > 1e-4) {
            const k = (m - d) / d;
            p.x += dx * k; p.z += dz * k; px += dx * k; pz += dz * k;
          }
        } else {
          const cos = Math.cos(c.rot!), sin = Math.sin(c.rot!);
          // world -> local (rotation about +y)
          const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
          const ox = c.hx + radius - Math.abs(lx), oz = c.hz! + radius - Math.abs(lz);
          if (ox > 0 && oz > 0) {
            const mx = ox < oz ? Math.sign(lx || 1) * ox : 0;
            const mz = ox < oz ? 0 : Math.sign(lz || 1) * oz;
            const wx = mx * cos + mz * sin, wz = -mx * sin + mz * cos;
            p.x += wx; p.z += wz; px += wx; pz += wz;
          }
        }
      }
    }
  return { x: px, z: pz };
}

/** Height of the walkable surface under a point, considering platforms reachable from y */
export function floorAt(x: number, z: number, y: number) {
  let h = ground(x, z);
  for (const p of platforms) {
    const dx = x - p.x, dz = z - p.z;
    if (Math.abs(dx) > 40 && Math.abs(dz) > 40) continue;
    const cos = Math.cos(p.rot), sin = Math.sin(p.rot);
    const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    if (Math.abs(lx) <= p.hx && Math.abs(lz) <= p.hz) {
      const ph = p.h(lz / p.hz);
      if (ph > h && ph - y < 0.9) h = ph;
    }
  }
  return h;
}

/** True when the segment point is inside a solid (used for camera collision) */
export function solidAt(x: number, y: number, z: number) {
  if (y < ground(x, z) + 0.35) return true;
  const a = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (!a) return false;
  for (const c of a) {
    if (y > c.y1 || y < c.y0) continue;
    const dx = x - c.x, dz = z - c.z;
    if (c.hx == null) {
      if (c.r > 0.9 && dx * dx + dz * dz < c.r * c.r) return true;
    } else {
      const cos = Math.cos(c.rot!), sin = Math.sin(c.rot!);
      if (Math.abs(dx * cos - dz * sin) < c.hx + 0.2 && Math.abs(dx * sin + dz * cos) < c.hz! + 0.2) return true;
    }
  }
  return false;
}
