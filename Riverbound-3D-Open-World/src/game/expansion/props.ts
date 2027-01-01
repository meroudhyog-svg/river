import * as THREE from 'three';
import type { Builder } from './builder';
import { hash } from '../terrain';
import type { MatName } from './materials';

/* Furniture and decoration. Each piece faces +z unless rotated with `ry`. */

export function armchair(b: Builder, x: number, z: number, ry: number, y = 0, fabric: MatName = 'sofa', cushion: MatName | null = 'cushion') {
  b.at(x, y, z, ry, () => {
    b.soft(fabric, 0, 0.2, 0, 1.15, 0.28, 1.0, 0.07);
    b.soft(fabric, 0, 0.42, 0.06, 0.88, 0.16, 0.86, 0.07);
    b.soft(fabric, 0, 0.45, -0.4, 1.05, 0.68, 0.26, 0.12);
    for (const s of [-1, 1]) {
      b.soft(fabric, s * 0.56, 0.2, 0.02, 0.2, 0.52, 1.02, 0.06);
      b.soft('walnut', s * 0.56, 0.71, 0.04, 0.24, 0.07, 1.08, 0.03);
      b.box('walnut', s * 0.56, 0, 0.5, 0.1, 0.72, 0.09);
      b.box('walnut', s * 0.56, 0, -0.46, 0.1, 0.72, 0.09);
    }
    if (cushion) b.soft(cushion, 0.1, 0.57, -0.22, 0.52, 0.48, 0.18, 0.09, 0.08, -0.2);
    b.seat(0, 0, 0.12, 0, 0.58);
    b.solid(0, 0, 1.3, 1.05, 0, 0.85);
  });
}

export function sofa(b: Builder, x: number, z: number, ry: number, y = 0, fabric: MatName = 'sofa') {
  b.at(x, y, z, ry, () => {
    b.soft(fabric, 0, 0.16, 0, 2.5, 0.3, 1.0, 0.07);
    b.soft(fabric, 0, 0.5, -0.42, 2.5, 0.55, 0.24, 0.1);
    for (const s of [-1, 1]) {
      b.soft(fabric, s * 0.55, 0.42, 0.06, 1.06, 0.18, 0.86, 0.08);
      b.soft(fabric, s * 1.25, 0.16, 0, 0.22, 0.6, 1.04, 0.08);
      b.soft('cushion', s * 0.82, 0.58, -0.2, 0.55, 0.46, 0.18, 0.09, s * -0.18, -0.2);
      b.cyl('walnut', s * 1.15, 0, 0.4, 0.05, 0.035, 0.17, 8);
      b.cyl('walnut', s * 1.15, 0, -0.4, 0.05, 0.035, 0.17, 8);
      b.seat(s * 0.55, 0, 0.14, 0, 0.58, 'Sit down', 1.1);
    }
    b.solid(0, 0, 2.7, 1.05, 0, 0.9);
  });
}

export function diningChair(b: Builder, x: number, z: number, ry: number, y = 0, seatMat: MatName = 'leather') {
  b.at(x, y, z, ry, () => {
    for (const sx of [-0.23, 0.23]) {
      b.box('walnut', sx, 0, 0.2, 0.06, 0.46, 0.06);
      b.box('walnut', sx, 0, -0.22, 0.06, 1.05, 0.06);
    }
    b.soft(seatMat, 0, 0.45, 0, 0.56, 0.1, 0.52, 0.04);
    b.soft('walnut', 0, 0.9, -0.22, 0.52, 0.16, 0.05, 0.02);
    b.soft('walnut', 0, 0.68, -0.22, 0.52, 0.06, 0.04, 0.02);
    b.seat(0, 0, 0.02, 0, 0.55, 'Sit down', 0.9);
    b.post(0, 0, 0.26, 0.8);
  });
}

export function coffeeTable(b: Builder, x: number, z: number, ry = 0, y = 0, w = 1.9, d = 1.15) {
  b.at(x, y, z, ry, () => {
    b.soft('marbleTable', 0, 0.44, 0, w, 0.09, d, 0.015);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('black', sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 0.07, 0.44, 0.07);
    b.box('black', 0, 0.38, 0, w - 0.1, 0.05, d - 0.1);
    b.solid(0, 0, w, d, 0, 0.55);
  });
}

export function roundTable(b: Builder, x: number, z: number, y = 0, r = 0.6, top: MatName = 'walnut', h = 0.74) {
  b.cyl(top, x, y + h, z, r, r, 0.06, 28);
  b.cyl('black', x, y, z, 0.05, 0.08, h, 10);
  b.cyl('black', x, y, z, r * 0.6, r * 0.65, 0.04, 20);
  b.post(x, z, r * 0.8, y + h + 0.1, y);
}

export function lantern(b: Builder, x: number, y: number, z: number, s = 1) {
  b.box('gold', x, y, z, 0.22 * s, 0.04 * s, 0.22 * s);
  b.box('warm', x, y + 0.05 * s, z, 0.13 * s, 0.22 * s, 0.13 * s);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('black', x + sx * 0.085 * s, y + 0.03 * s, z + sz * 0.085 * s, 0.022 * s, 0.27 * s, 0.022 * s);
  b.cyl('gold', x, y + 0.3 * s, z, 0.02 * s, 0.17 * s, 0.09 * s, 4);
}

export function books(b: Builder, x: number, y: number, z: number) {
  b.soft('black', x, y, z, 0.5, 0.08, 0.34, 0.01, 0.25);
  b.box('linen', x, y + 0.015, z + 0.012, 0.49, 0.05, 0.33, 0.25);
  b.soft('linen', x - 0.02, y + 0.08, z, 0.38, 0.06, 0.27, 0.01, -0.15);
}

/** glass vase of lilies */
export function lilies(b: Builder, x: number, y: number, z: number, s = 1, bloom: MatName = 'petal') {
  b.cyl('water', x, y, z, 0.11 * s, 0.09 * s, 0.24 * s, 16);
  b.cyl('glassRail', x, y, z, 0.13 * s, 0.1 * s, 0.38 * s, 16);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, r = (0.08 + (i % 4) * 0.07) * s, hy = (0.62 + hash(i, 3) * 0.22 - r * 0.5) * s;
    const hx = x + Math.cos(a) * r * 1.3, hz = z + Math.sin(a) * r * 1.3;
    b.rod('leaf', [x, y + 0.04, z], [hx, y + hy, hz], 0.008 * s, 5);
    for (let p = 0; p < 6; p++) {
      const g = new THREE.SphereGeometry(0.06 * s, 6, 4);
      g.scale(0.5, 0.2, 1.5);
      g.translate(0, 0, 0.07 * s);
      g.rotateX(-0.45);
      b.geo(bloom, g, hx, y + hy, hz, 0, p * 1.047 + i);
    }
    b.ball('orange', hx, y + hy + 0.015 * s, hz, 0.014 * s, 1, 6);
    if (i % 2) {
      const leaf = new THREE.SphereGeometry(0.09 * s, 6, 4);
      leaf.scale(0.4, 0.12, 1.4);
      b.geo('leaf', leaf, x + Math.cos(a) * 0.12 * s, y + 0.46 * s, z + Math.sin(a) * 0.12 * s, -0.5, -a + 1.57);
    }
  }
}

/** arching palm in a ceramic pot */
export function palm(b: Builder, x: number, z: number, y = 0, s = 1) {
  b.cyl('ceramic', x, y, z, 0.38 * s, 0.26 * s, 0.7 * s, 20);
  b.cyl('soil', x, y + 0.68 * s, z, 0.34 * s, 0.34 * s, 0.04, 16);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.399, lift = 0.9 + hash(i, 12) * 1.0, reach = (0.55 + hash(i, 13) * 0.45) * s;
    const pts: [number, number, number][] = [];
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      pts.push([x + Math.cos(a) * reach * t, y + (0.7 + lift * Math.sin(t * 2.1) + 0.3 * t) * s, z + Math.sin(a) * reach * t]);
    }
    for (let k = 0; k < 5; k++) {
      b.rod('leaf', pts[k], pts[k + 1], 0.014 * s, 4);
      if (k < 1) continue;
      const [px, py, pz] = pts[k];
      for (const side of [-1, 1]) {
        const blade = new THREE.ConeGeometry(0.045 * s, (0.55 - k * 0.04) * s, 4);
        blade.scale(1, 1, 0.18);
        blade.rotateX(Math.PI / 2);
        blade.translate(0, 0, (0.26 - k * 0.02) * s);
        b.geo(i % 3 ? 'leaf' : 'leafLight', blade, px, py, pz, 0.25 + k * 0.07, -a + Math.PI / 2 + side * 0.75);
      }
    }
  }
  b.post(x, z, 0.42 * s, y + 1.4, y);
}

/** lamp with glowing shade; also registers a warm light */
export function tableLamp(b: Builder, x: number, y: number, z: number, on?: () => boolean) {
  b.cyl('gold', x, y, z, 0.13, 0.16, 0.05, 16);
  b.ball('gold', x, y + 0.2, z, 0.12, 1.4);
  b.cyl('gold', x, y + 0.34, z, 0.025, 0.025, 0.18, 8);
  if (on) {
    const mat = new THREE.MeshStandardMaterial({ color: '#f3dcae', emissive: '#ffbe62', emissiveIntensity: 1.5, side: THREE.DoubleSide });
    const m = b.mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.34, 22, 1, true), mat, x, y + 0.66, z);
    b.reg.anim.push(() => (mat.emissiveIntensity = on() ? 1.5 : 0.04));
    m.castShadow = false;
  } else b.geo('warm', new THREE.CylinderGeometry(0.2, 0.3, 0.34, 22, 1, true), x, y + 0.66, z);
  b.light(x, y + 0.75, z, '#ffbf75', 5, 7, on);
}

export function floorLamp(b: Builder, x: number, z: number, y = 0, on?: () => boolean) {
  b.cyl('gold', x, y, z, 0.18, 0.22, 0.05, 18);
  b.cyl('gold', x, y, z, 0.022, 0.022, 1.1, 8);
  tableLamp(b, x, y + 1.05, z, on);
  b.post(x, z, 0.22, y + 1.9, y);
}

export function painting(b: Builder, x: number, y: number, z: number, ry: number, variant: number, w = 1.5, h = 1.1) {
  b.at(x, y, z, ry, () => {
    b.box('gold', 0, -h / 2 - 0.09, 0, w + 0.18, h + 0.18, 0.06);
    b.plane((['art0', 'art1', 'art2'] as const)[variant % 3], 0, 0, 0.045, w, h);
  });
}

export function bed(b: Builder, x: number, z: number, ry: number, y: number, onSleep: (b: Builder) => void) {
  b.at(x, y, z, ry, () => {
    b.soft('walnut', 0, 0.12, 0, 2.2, 0.28, 2.5, 0.04);
    b.soft('linen', 0, 0.38, 0.02, 2.05, 0.28, 2.35, 0.1);
    b.soft('duvet', 0, 0.55, 0.42, 2.12, 0.16, 1.62, 0.08);
    b.soft('cushion', 0, 0.68, 0.82, 2.15, 0.06, 0.45, 0.03);
    for (const s of [-0.52, 0.52]) b.soft('linen', s, 0.66, -0.82, 0.82, 0.2, 0.5, 0.1);
    b.soft('leather', 0, 0.12, -1.3, 2.35, 1.35, 0.14, 0.06);
    b.solid(0, 0, 2.3, 2.6, 0, 0.75);
    onSleep(b);
  });
}

export function chandelier(b: Builder, x: number, y: number, z: number, ceiling: number) {
  b.rod('gold', [x, y + 1.9, z], [x, ceiling, z], 0.035);
  b.cyl('gold', x, ceiling - 0.12, z, 0.35, 0.35, 0.12, 20);
  const tiers = [[1.55, 1.1, 40], [1.15, 0.55, 30], [0.75, 0.05, 20], [0.35, -0.4, 10]] as const;
  const drop = new THREE.OctahedronGeometry(0.06, 0);
  drop.scale(0.8, 2.6, 0.8);
  for (const [r, h, n] of tiers) {
    b.geo('gold', new THREE.TorusGeometry(r, 0.035, 6, 48), x, y + h, z, Math.PI / 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      b.geo('crystal', drop, x + Math.cos(a) * r, y + h - 0.22, z + Math.sin(a) * r, 0, a);
      b.geo('crystal', drop, x + Math.cos(a) * (r - 0.09), y + h - 0.45, z + Math.sin(a) * (r - 0.09), 0, a);
      if (i % 2 === 0) {
        b.cyl('crystal', x + Math.cos(a) * r, y + h, z + Math.sin(a) * r, 0.018, 0.018, 0.2, 5);
        b.ball('warm', x + Math.cos(a) * r, y + h + 0.24, z + Math.sin(a) * r, 0.035, 1.6, 6);
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      b.rod('gold', [x, y + 1.9, z], [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r], 0.01, 4);
    }
  }
  b.ball('crystal', x, y - 0.75, z, 0.18);
  b.light(x, y, z, '#ffd9a0', 70, 28);
}

export function luggageCart(b: Builder) {
  for (const sx of [-0.75, 0.75]) {
    for (const sz of [-0.4, 0.4]) {
      b.cyl('gold', sx, 0.24, sz, 0.035, 0.035, 1.75, 10);
      b.geo('rubber', new THREE.TorusGeometry(0.11, 0.05, 8, 16), sx, 0.16, sz, 0, Math.PI / 2);
    }
    b.geo('gold', new THREE.TorusGeometry(0.4, 0.035, 8, 20, Math.PI), sx, 1.98, 0, 0, Math.PI / 2);
  }
  b.rod('gold', [-0.75, 2.38, 0], [0.75, 2.38, 0], 0.035);
  b.ball('gold', 0, 2.46, 0, 0.08);
  b.soft('redCloth', 0, 0.24, 0, 1.6, 0.12, 0.95, 0.03);
  b.soft('black', -0.35, 0.36, 0, 0.55, 0.85, 0.36, 0.09);
  b.soft('steel', 0.3, 0.36, 0.05, 0.6, 0.65, 0.38, 0.09);
  b.soft('leather', 0.3, 1.01, 0, 0.5, 0.3, 0.34, 0.08);
}

export function piano(b: Builder, x: number, z: number, ry: number) {
  b.at(x, 0, z, ry, () => {
    b.soft('black', 0, 0.72, -0.5, 1.6, 0.3, 1.5, 0.12);
    b.soft('black', -0.28, 0.72, -1.25, 1.05, 0.3, 1.1, 0.4);
    b.soft('black', -0.05, 1.28, -0.75, 1.45, 0.04, 1.6, 0.02, 0, 0.32);
    b.box('black', 0, 0.72, 0.38, 1.6, 0.08, 0.3);
    for (let i = 0; i < 30; i++) b.box('ceramic', -0.72 + i * 0.05, 0.8, 0.41, 0.044, 0.025, 0.2);
    for (let i = 0; i < 29; i++) if (i % 7 !== 2 && i % 7 !== 6) b.box('black', -0.695 + i * 0.05, 0.82, 0.36, 0.026, 0.025, 0.12);
    for (const [px, pz] of [[-0.7, 0.2], [0.7, 0.2], [-0.4, -1.6]]) b.cyl('black', px, 0, pz, 0.08, 0.05, 0.72, 10);
    b.soft('leather', 0, 0.42, 1.0, 0.9, 0.12, 0.42, 0.04);
    for (const s of [-0.36, 0.36]) b.box('black', s, 0, 1.0, 0.07, 0.43, 0.3);
    b.solid(0, -0.5, 1.7, 2.1, 0, 1.4);
    b.spot(0, 0, 1.2, 1.3, 'Play the piano', (a) => { a.sit({ ...toSeat(b, 0, 0, 1.0), heading: b.heading + Math.PI, top: 0.54 }); a.pianoMenu(); });
  });
}
const toSeat = (b: Builder, x: number, y: number, z: number) => {
  const [wx, wy, wz] = b.world(x, y, z);
  return { x: wx, y: wy, z: wz };
};

export function fireplace(b: Builder, x: number, z: number, ry: number, y = 0) {
  b.at(x, y, z, ry, () => {
    let lit = true;
    b.box('stone', -0.95, 0, 0, 0.45, 1.3, 0.6);
    b.box('stone', 0.95, 0, 0, 0.45, 1.3, 0.6);
    b.box('stone', 0, 1.15, 0, 2.35, 0.35, 0.6);
    b.soft('walnut', 0, 1.5, 0.08, 2.6, 0.1, 0.8, 0.02);
    b.box('stone', 0, 1.6, -0.08, 1.4, 1.5, 0.4);
    b.box('black', 0, 0, -0.22, 1.5, 1.15, 0.1);
    b.box('stone', 0, 0, 0.18, 2.4, 0.08, 0.95);
    for (const [lx, a] of [[-0.25, 0.5], [0.25, -0.5], [0, 0]]) b.geo('timber', new THREE.CylinderGeometry(0.08, 0.09, 0.8, 8), lx, 0.18 + Math.abs(a) * 0.05, 0, 0, a, Math.PI / 2);
    const flames = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.45, 0.06), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 7; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.1 + (i % 3) * 0.03, 0.55 + (i % 2) * 0.2, 7), mat);
      cone.position.set((i - 3) * 0.14, 0.45, (i % 2) * 0.1 - 0.03);
      flames.add(cone);
    }
    flames.position.set(...b.world(0, 0, 0));
    flames.rotation.y = b.heading;
    b.group.add(flames);
    b.reg.anim.push((_dt, t) => {
      flames.visible = lit;
      flames.children.forEach((c, i) => { c.scale.set(1, 0.7 + 0.35 * Math.sin(t * 9 + i * 2.3) + 0.15 * Math.sin(t * 17 + i), 1); });
    });
    b.light(0, 0.7, 0.5, '#ff8a3a', 14, 10, () => lit);
    b.solid(0, 0, 2.4, 0.7, 0, 3);
    b.spot(0, 0, 0.9, 1.4, () => (lit ? 'Bank the fire' : 'Light the fire'), (a) => { lit = !lit; a.sound.note(lit ? 110 : 80, 0.5, 'sawtooth', 0.08); });
  });
}

/** railing with posts, a glass infill and a wooden handrail between two points */
export function railing(b: Builder, x0: number, z0: number, x1: number, z1: number, y0: number, y1 = y0, infill: MatName = 'glassRail', collide = true) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / 1.4));
  const ry = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    b.cyl('gold', x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, 0.03, 0.03, 1.05, 8);
  }
  b.rod('walnut', [x0, y0 + 1.08, z0], [x1, y1 + 1.08, z1], 0.055);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
    const slope = Math.atan2(y1 - y0, len);
    b.geo(infill, new THREE.BoxGeometry(len / n - 0.12, 0.72, 0.03), x, y + 0.55, z, 0, ry, slope);
    if (collide) b.solid(x, z, len / n + 0.06, 0.16, y - 0.4, y + 1.15, ry);
  }
}

export function bottles(b: Builder, x0: number, y: number, z: number, n: number, step = 0.16) {
  for (let i = 0; i < n; i++) {
    const m = (['bottleG', 'bottleA', 'bottleB'] as const)[Math.floor(hash(i, x0 * 7 + y * 13 | 0) * 3)];
    const h = 0.22 + hash(i, 5) * 0.14;
    b.cyl(m, x0 + i * step, y, z, 0.055, 0.055, h, 10);
    b.cyl(m, x0 + i * step, y + h, z, 0.018, 0.04, 0.1, 8);
    b.cyl('gold', x0 + i * step, y + h + 0.1, z, 0.022, 0.022, 0.025, 8);
  }
}

/** flower bed with mixed blooms */
export function flowerBed(b: Builder, x: number, z: number, w: number, d: number) {
  b.box('stone', x, -0.2, z, w, 0.42, d);
  b.box('soil', x, 0.2, z, w - 0.2, 0.06, d - 0.2);
  const n = Math.floor(w * d * 10);
  for (let i = 0; i < n; i++) {
    const px = x + (hash(i, 41) - 0.5) * (w - 0.35), pz = z + (hash(i, 42) - 0.5) * (d - 0.35), h = 0.35 + hash(i, 43) * 0.25;
    const leaf = new THREE.ConeGeometry(0.09, h - 0.24, 5);
    b.geo('leaf', leaf, px, 0.26 + (h - 0.24) / 2, pz);
    b.ball((['pink', 'petal', 'orange'] as const)[i % 3], px, h + 0.04, pz, 0.065, 0.6, 7);
  }
  b.solid(x, z, w, d, -0.5, 0.4);
}

/** cast-iron street lamp that glows after dusk */
export function streetLamp(b: Builder, x: number, z: number, y = 0) {
  b.cyl('black', x, y, z, 0.14, 0.18, 0.3, 10);
  b.cyl('black', x, y, z, 0.05, 0.08, 2.9, 10);
  lantern(b, x, y + 2.9, z, 1.7);
  b.post(x, z, 0.18, y + 3, y);
  b.light(x, y + 3.2, z, '#ffbe70', 16, 15);
}
