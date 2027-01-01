import * as THREE from 'three';
import { Builder } from './builder';
import * as F from './props';
import { sign, type MatName } from './materials';
import { spawn } from '../assets';
import { addCollider } from '../collision';
import { hash, ground } from '../terrain';
import type { World } from '../world';

type Person = (model: string, name: string, x: number, z: number, lines: string[], face: number, roam?: number, pose?: string) => void;
const people = (b: Builder, world: World): Person => (model, name, x, z, lines, face, roam = 0, pose = 'idle') => {
  const [wx, wy, wz] = b.world(x, 0, z);
  world.npc(model, name, 'villager', wx, wz, lines, { roam, face: face + b.heading, pose, sight: 80 }, wy);
};

/** two sloped roof planes and gable ends; ridge runs along x */
function gable(b: Builder, x: number, y: number, z: number, w: number, d: number, rise: number, roof: MatName, wall: MatName) {
  const half = d / 2 + 0.5, len = Math.hypot(half, rise), a = Math.atan2(rise, half);
  for (const s of [-1, 1]) b.geo(roof, new THREE.BoxGeometry(w + 0.9, 0.16, len), x, y + rise / 2, z + (s * half) / 2, s * a);
  b.box('walnut', x, y + rise - 0.04, z, w + 1, 0.16, 0.22);
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, d / 2, 0, 0, -d / 2, 0, rise - 0.1, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, d / 3, 0, d / 6, rise / 3], 2));
  tri.computeVertexNormals();
  b.geo(wall, tri, x + w / 2, y, z);
  b.geo(wall, tri, x - w / 2, y, z, 0, Math.PI);
}

/** framed window fixed to a wall that faces +z after rotation */
function windowPane(b: Builder, x: number, y: number, z: number, ry: number, w = 1.3, h = 1.2) {
  b.at(x, y, z, ry, () => {
    b.box('walnut', 0, -0.09, 0, w + 0.18, h + 0.18, 0.06);
    b.box('glassDark', 0, 0, 0.03, w, h, 0.03);
    b.box('white', 0, 0, 0.055, 0.05, h, 0.02);
    b.box('white', 0, h / 2, 0.055, w, 0.05, 0.02);
    b.box('stone', 0, -0.16, 0.08, w + 0.3, 0.08, 0.2);
    for (let i = 0; i < 7; i++) {
      b.ball((['pink', 'petal', 'leafLight'] as const)[i % 3], -w / 2 + 0.1 + (i * (w - 0.2)) / 6, -0.02, 0.14, 0.09, 0.8, 6);
    }
  });
}

/* ------------------------------- cottages --------------------------------- */
function cottage(b: Builder, x: number, z: number, ry: number, wallM: MatName, roofM: MatName, furnish: 'home' | 'shop' | 'study') {
  b.at(x, 0, z, ry, () => {
    const W = 7.4, D = 6.4, H = 3.1;
    b.box('stone', 0, -0.6, 0, W + 0.4, 0.59, D + 0.4);
    b.box('planks', 0, -0.015, 0, W, 0.02, D);
    b.floor(0, 0, W + 0.4, D + 0.4, 0.01);
    b.wall(wallM, 0, 0, -D / 2, W, H, 0.24);
    for (const s of [-1, 1]) {
      b.wall(wallM, (s * W) / 2, 0, 0, 0.24, H, D);
      b.wall(wallM, s * 2.2, 0, D / 2, 3, H, 0.24);
      for (const sz of [-1, 1]) b.box('timber', (s * W) / 2, 0, (sz * D) / 2, 0.34, H, 0.34);
      windowPane(b, s * 2.3, 1, D / 2 + 0.13, 0);
      windowPane(b, s * (W / 2 + 0.13), 1, 0, (s * Math.PI) / 2);
      windowPane(b, s * (W / 2 - 0.13), 1, 0, (-s * Math.PI) / 2);
    }
    b.box(wallM, 0, 2.45, D / 2, 1.4, H - 2.45, 0.24);
    b.box('timber', 0, H - 0.08, D / 2, W + 0.1, 0.2, 0.3);
    b.box('white', 0, H, 0, W, 0.1, D);
    b.solid(0, 0, W, D, H - 0.05, H + 0.15).camOnly = true;
    for (let bx = -2.4; bx <= 2.4; bx += 1.6) b.box('timber', bx, H - 0.16, 0, 0.18, 0.16, D - 0.2);
    gable(b, 0, H + 0.1, 0, W, D, 2, roofM, wallM);
    b.box('stone', -2.2, H, -2, 0.7, 2.4, 0.7);
    b.door(0, 0, D / 2, 1.4, 2.4, 'walnut');
    b.box('stone', 0, -0.2, D / 2 + 0.7, 1.9, 0.2, 0.9);
    F.lantern(b, 1.05, 1.9, D / 2 + 0.28, 1.2);
    b.light(1.05, 2.1, D / 2 + 0.6, '#ffbd70', 5, 7);
    b.zone(-W / 2, W / 2, -D / 2, D / 2, 0, H);
    let on = true;
    b.light(0, 2.4, 0, '#ffc88a', 11, 9, () => on);
    b.interior(() => {
      b.box('rugRed', 0, 0.006, 0.4, 2.8, 0.015, 2.6);
      b.spot(-1.1, 0, D / 2 - 0.7, 0.9, () => (on ? 'Blow out the lamps' : 'Light the lamps'), (a) => { on = !on; a.sound.click(); });
      F.tableLamp(b, 3.1, 0.75, 1.9, () => on);
      b.box('walnut', 3.15, 0, 1.9, 0.8, 0.75, 0.8);
      b.solid(3.15, 1.9, 0.8, 0.8, 0, 0.8);
      F.painting(b, 1.7, 2, -D / 2 + 0.16, 0, x > 0 ? 0 : 2, 1.2, 0.85);
      if (furnish === 'shop') {
        b.wall('walnut', 0, 0, -0.9, 4.6, 1, 0.7);
        b.box('marbleTable', 0, 1, -0.9, 4.8, 0.08, 0.85);
        for (const y of [0.7, 1.45, 2.2]) {
          b.box('walnut', 0, y, -2.9, 5.6, 0.07, 0.4);
          F.bottles(b, -2.6, y + 0.07, -2.9, 10, 0.2);
          for (let i = 0; i < 8; i++) b.soft((['redCloth', 'linen', 'leather', 'duvet'] as const)[(i + (y * 3 | 0)) % 4], 0 + i * 0.34, y + 0.07, -2.9, 0.26, 0.24 + hash(i, y * 10 | 0) * 0.2, 0.26, 0.05);
        }
        for (let i = 0; i < 12; i++) b.ball(i % 2 ? 'apple' : 'orange', -1.6 + (i % 6) * 0.16, 1.17, -1.05 + Math.floor(i / 6) * 0.18, 0.085, 1, 10);
        F.lantern(b, 1.6, 1.08, -0.9);
        b.spot(0, 0, 0.2, 1.4, 'Browse the general store', (a) => a.shopMenu());
      } else {
        F.bed(b, 2.35, -1.75, 0, 0, () => {});
        b.spot(0.8, 0, -1.5, 1.1, 'Rest on the bed', (a) => a.sleepMenu());
        F.fireplace(b, -1.7, -D / 2 + 0.5, 0);
        F.roundTable(b, -2, 1.1, 0, 0.6);
        F.diningChair(b, -2.95, 1.1, Math.PI / 2, 0, 'redCloth');
        F.diningChair(b, -1.05, 1.1, -Math.PI / 2, 0, 'redCloth');
        F.lilies(b, -2, 0.8, 1.1, 0.5, 'pink');
        if (furnish === 'study') {
          b.box('walnut', 3.45, 0, -0.9, 0.35, 2.4, 1.6);
          for (let s = 0; s < 4; s++) for (let i = 0; i < 9; i++) b.box((['redCloth', 'duvet', 'leather', 'sage'] as const)[(i + s) % 4], 3.25, 0.15 + s * 0.55, -1.55 + i * 0.16, 0.1, 0.32 + hash(i, s) * 0.12, 0.12);
          b.spot(2.5, 0, -0.9, 1.2, 'Read a book', (a) => a.readBook());
        }
      }
    });
  });
}

/* -------------------------- The Copper Kettle ----------------------------- */
export function buildRestaurant(b: Builder, world: World) {
  const person = people(b, world);
  const H = 4.2;
  b.box('stone', 0, -0.7, 0, 15, 0.69, 21);
  b.box('planks', 0, -0.015, 0, 14.6, 0.02, 20.6);
  b.floor(0, 0, 15, 21, 0.01);
  for (const s of [-1, 1]) {
    b.wall('terracotta', 0, 0, s * 10.3, 14.6, H, 0.35);
    b.wall('terracotta', 7.15, 0, s * 5.6, 0.35, H, 9.4);
    for (const x of [-3.6, 2.4]) { windowPane(b, x, 1.2, s * 10.5, s > 0 ? 0 : Math.PI, 2, 1.7); windowPane(b, x, 1.2, s * 10.1, s > 0 ? Math.PI : 0, 2, 1.7); }
    b.wall('timber', -7.15, 0, s * 10, 0.4, H, 0.4);
    b.wall('timber', -7.15, 0, s * 3.4, 0.4, H, 0.4);
  }
  // the river side stays open; the road side has a door
  b.box('terracotta', 7.15, 2.8, 0, 0.35, H - 2.8, 1.8);
  b.door(7.15, 0, 0, 1.8, 2.75, 'walnut', { ry: Math.PI / 2 });
  b.box('timber', -7.15, H - 0.45, 0, 0.45, 0.45, 21);
  b.box('white', 0, H, 0, 14.6, 0.15, 21);
  b.solid(0, 0, 14.6, 21, H - 0.05, H + 0.3).camOnly = true;
  for (let z = -8; z <= 8; z += 4) b.box('timber', 0, H - 0.28, z, 14.4, 0.28, 0.3);
  b.at(0, 0, 0, Math.PI / 2, () => gable(b, 0, H + 0.15, 0, 21, 14.6, 3, 'roofRed', 'terracotta'));
  b.box('stone', 2, H, -8.5, 0.9, 4, 0.9);
  const name = sign([{ text: 'The Copper Kettle', size: 104, y: 92 }, { text: 'RIVERSIDE KITCHEN', size: 44, y: 184 }], 1024, 240, '#f4c65a', '#241610');
  b.signboard(name, 7.38, 3.5, 0, 4.6, 1.08, Math.PI / 2);
  b.signboard(name, -7.4, H + 0.25, 0, 5.4, 1.27, -Math.PI / 2);
  b.zone(-7, 7, -10, 10, 0, H, 'dining');

  b.interior(() => {
    // open kitchen
    b.wall('slats', 4.3, 0, -5.4, 0.7, 1.05, 6);
    b.box('marbleTable', 4.3, 1.05, -5.4, 0.95, 0.08, 6.2);
    b.box('steel', 6.4, 0, -5.5, 1, 0.95, 5);
    b.solid(6.4, -5.5, 1, 5, 0, 1);
    b.box('black', 6.4, 0.95, -6.5, 0.8, 0.04, 1.6);
    for (let i = 0; i < 4; i++) {
      b.cyl(i % 2 ? 'steel' : 'gold', 6.4, 0.99, -7.1 + i * 0.4, 0.17, 0.15, 0.2, 18);
      b.ball('warm', 6.4, 0.97, -7.1 + i * 0.4, 0.05, 0.3, 6);
    }
    for (let i = 0; i < 7; i++) {
      b.cyl('gold', 6.85, 2.3, -8 + i * 0.75, 0.22, 0.2, 0.09, 18);
      b.cyl('black', 6.85, 2.38, -8 + i * 0.75, 0.012, 0.012, 0.25, 5);
    }
    b.box('walnut', 6.85, 2.62, -5.5, 0.3, 0.07, 5.4);
    F.bottles(b, 6.85, 2.69, -7.8, 1);
    for (let i = 0; i < 6; i++) {
      b.cyl('ceramic', 4.25, 1.13, -7.8 + i * 0.42, 0.18, 0.15, 0.025, 20);
      if (i % 2) { b.ball('orange', 4.25, 1.18, -7.8 + i * 0.42, 0.08); b.ball('leafLight', 4.35, 1.17, -7.8 + i * 0.42 + 0.06, 0.05); }
    }
    for (const z of [-3.6, -7]) F.lantern(b, 4.3, 2.55, z, 1.5), b.rod('black', [4.3, 2.98, z], [4.3, H, z], 0.015);
    // dining tables
    for (const [x, z] of [[-3.8, -6], [-3.8, 0], [-3.8, 6], [1.2, 5.8], [1.2, 1]]) {
      F.roundTable(b, x, z, 0, 0.75);
      b.cyl('linen', x, 0.8, z, 0.5, 0.5, 0.01, 28);
      F.lantern(b, x, 0.81, z, 0.8);
      for (const s of [-1, 1]) {
        F.diningChair(b, x, z + s * 1.15, s > 0 ? Math.PI : 0);
        b.cyl('ceramic', x, 0.81, z + s * 0.43, 0.17, 0.13, 0.025, 20);
        b.cyl('glassRail', x + 0.24, 0.8, z + s * 0.36, 0.045, 0.035, 0.16, 10);
      }
    }
    F.fireplace(b, 1.5, -9.75, 0);
    F.painting(b, -3.5, 2.6, -10.1, 0, 1, 2, 1.3);
    F.painting(b, 0, 2.6, 10.1, Math.PI, 0, 2, 1.3);
    F.palm(b, 6, 9, 0, 1.1);
    F.palm(b, 6, 2.6, 0, 0.8);
  });
  b.light(-3, 3.2, -4, '#ffbd78', 20, 14);
  b.light(-3, 3.2, 5, '#ffbd78', 20, 14);
  b.light(4.5, 3, -5, '#ffd49c', 16, 11);
  b.spot(3.2, 0, -4.2, 1.6, 'Order a meal', (a) => a.diningMenu());
  person('Worker_f', 'Chef Rosa', 5.35, -4.6, ['Order at the counter, then take any seat you like.', 'A good meal puts a spring in your step.'], -Math.PI / 2);
  person('Casual2', 'Nico', -3.8, -2.6, ['Best table in the valley: right here, facing the water.'], 0, 2.5);

  // deck over the lake
  b.box('deck', -13.6, -0.22, 0, 12.4, 0.21, 20);
  b.floor(-13.5, 0, 12.8, 20, 0.005);
  for (let x = -19.4; x <= -9; x += 5.1) for (let z = -9.5; z <= 9.5; z += 4.75) b.cyl('timber', x, -5.5, z, 0.18, 0.2, 5.4, 9);
  F.railing(b, -19.8, -10, -19.8, 10, 0, 0, 'walnut');
  F.railing(b, -19.8, -10, -7.6, -10, 0, 0, 'walnut');
  F.railing(b, -19.8, 10, -7.6, 10, 0, 0, 'walnut');
  for (const z of [-6, 1, 7]) {
    F.roundTable(b, -15, z, 0, 0.65);
    for (const s of [-1, 1]) F.diningChair(b, -15 + s * 1.05, z, (-s * Math.PI) / 2, 0, 'redCloth');
    F.lantern(b, -15, 0.8, z);
  }
  // string lights over the deck
  for (const z of [-9.8, 9.8]) for (const x of [-19.6, -8]) b.cyl('timber', x, 0, z, 0.07, 0.09, 3.2, 8);
  for (const z of [-9.8, 0, 9.8])
    for (let i = 0; i <= 18; i++) {
      const t = i / 18, x = -19.6 + t * 11.6, y = 3.15 - Math.sin(t * Math.PI) * 0.45;
      b.ball('warm', x, y - 0.06, z, 0.055, 1.3, 6);
      if (i < 18) b.rod('black', [x, y, z], [x + 11.6 / 18, 3.15 - Math.sin(((i + 1) / 18) * Math.PI) * 0.45, z], 0.008, 3);
    }
  b.light(-13.5, 2.8, 0, '#ffc27a', 22, 16);
}

/* ------------------------------ The Driftwood ----------------------------- */
export function buildBar(b: Builder, world: World) {
  const person = people(b, world);
  const H = 3.9;
  b.box('stone', 0, -0.7, 0, 13, 0.69, 15);
  b.box('deck', 0, -0.015, 0, 12.6, 0.02, 14.6);
  b.floor(0, 0, 13, 15, 0.01);
  b.wall('timber', 6.15, 0, 0, 0.35, H, 14.6);
  b.wall('timber', 0, 0, 7.3, 12.6, H, 0.35);
  b.wall('timber', 0, 0, -7.3, 12.6, H, 0.35);
  b.wall('timber', -6.15, 0, -4.3, 0.35, H, 6.2);
  b.wall('timber', -6.15, 0, 4.3, 0.35, H, 6.2);
  b.box('timber', -6.15, 2.75, 0, 0.35, H - 2.75, 2.4);
  b.door(-6.15, 0, 0, 2.4, 2.7, 'walnut', { ry: -Math.PI / 2 });
  for (const s of [-1, 1]) { windowPane(b, -6.35, 1.1, s * 4.3, -Math.PI / 2, 2.4, 1.5); windowPane(b, -5.95, 1.1, s * 4.3, Math.PI / 2, 2.4, 1.5); }
  b.box('white', 0, H, 0, 12.6, 0.12, 14.8);
  b.solid(0, 0, 12.6, 14.8, H - 0.05, H + 0.3).camOnly = true;
  for (let x = -4.5; x <= 4.5; x += 3) b.box('walnut', x, H - 0.22, 0, 0.24, 0.22, 14.4);
  b.at(0, 0, 0, Math.PI / 2, () => gable(b, 0, H + 0.12, 0, 15, 12.6, 2.4, 'roofSlate', 'timber'));
  const neon = sign([{ text: 'THE DRIFTWOOD', size: 104, y: 92 }, { text: '~  bar & darts  ~', size: 52, y: 186 }], 1024, 240, '#ffb45e', '#14202a');
  b.signboard(neon, -6.4, 3.35, 0, 4.4, 1.03, -Math.PI / 2, 1.1);
  b.signboard(neon, 6.4, 3.1, 0, 4.4, 1.03, Math.PI / 2, 1.1);
  b.zone(-6, 6, -7.2, 7.2, 0, H, 'bar');
  F.streetLamp(b, -7.6, 3);

  b.interior(() => {
    b.wall('slats', 3, 0, 0, 0.75, 1.08, 8.4);
    b.box('marbleTable', 2.95, 1.08, 0, 1.05, 0.09, 8.7);
    b.box('led', 2.6, 0.08, 0, 0.04, 0.05, 8.2);
    b.rod('gold', [2.5, 0.28, -4], [2.5, 0.28, 4], 0.035);
    // back bar
    b.box('walnut', 5.75, 0, 0, 0.45, 0.95, 8);
    b.box('marbleDark', 5.9, 1.1, 0, 0.08, 2.2, 8);
    for (const y of [1.35, 1.95, 2.55]) {
      b.box('walnut', 5.68, y, 0, 0.42, 0.06, 7.6);
      b.box('led', 5.8, y - 0.04, 0, 0.05, 0.035, 7.4);
      b.at(5.62, 0, 0, Math.PI / 2, () => F.bottles(b, -3.55, y + 0.06, 0, 34, 0.215));
    }
    for (let i = 0; i < 9; i++) b.cyl('glassRail', 3.1, 1.17, -3.6 + i * 0.9, 0.055, 0.045, 0.17, 12);
    for (const z of [-2.8, -0.9, 1, 2.9]) {
      b.cyl('leather', 1.9, 0.74, z, 0.3, 0.3, 0.12, 20);
      b.cyl('steel', 1.9, 0, z, 0.04, 0.04, 0.75, 10);
      b.cyl('steel', 1.9, 0, z, 0.26, 0.3, 0.04, 20);
      b.geo('gold', new THREE.TorusGeometry(0.2, 0.02, 6, 20), 1.9, 0.3, z, Math.PI / 2);
      b.seat(1.9, 0, z, Math.PI / 2, 0.86, 'Take a stool', 0.9);
      b.post(1.9, z, 0.25, 0.9);
    }
    for (const [x, z] of [[-2.6, -4], [-2.6, 4]]) {
      F.roundTable(b, x, z, 0, 0.65);
      F.lantern(b, x, 0.8, z, 0.9);
      for (const s of [-1, 1]) F.diningChair(b, x + s * 1.05, z, (-s * Math.PI) / 2);
    }
    // dartboard
    b.box('walnut', -1, 0.95, -7.08, 1.5, 1.5, 0.08);
    b.geo('darts', new THREE.CircleGeometry(0.52, 40), -1, 1.72, -7.02);
    b.spot(-1, 0, -5, 1.5, 'Play darts', (a) => a.startDarts());
    // jukebox
    b.soft('walnut', 1.6, 0, 6.75, 1.3, 1.5, 0.65, 0.18);
    b.soft('led', 1.6, 1.05, 6.42, 0.9, 0.32, 0.03, 0.01);
    for (let i = 0; i < 7; i++) b.box('gold', 1.25 + i * 0.12, 0.2, 6.41, 0.04, 0.7, 0.02);
    for (const s of [-1, 1]) b.cyl('warm', 1.6 + s * 0.56, 0.15, 6.44, 0.04, 0.04, 1.2, 8);
    b.solid(1.6, 6.75, 1.3, 0.7, 0, 1.6);
    b.spot(1.6, 0, 5.6, 1.4, 'Use the jukebox', (a) => a.jukeboxMenu());
    F.painting(b, -3.6, 2.4, -7.1, 0, 2, 1.6, 1.1);
    F.painting(b, -3, 2.4, 7.1, Math.PI, 1, 2, 1.2);
    F.palm(b, -5.2, 6.4, 0, 0.9);
    F.palm(b, -5.2, -6.4, 0, 0.9);
  });
  b.light(3, 3, 0, '#ffa55a', 22, 11);
  b.light(-2.5, 3, -3, '#ffbb80', 13, 10);
  b.light(-2.5, 3, 4, '#c9a0ff', 9, 10);
  b.spot(1.2, 0, 0, 1.2, 'Order a drink', (a) => a.barMenu());
  person('Worker_m', 'Barkeep Hollis', 4.4, 0, ['What will it be? The river spring water is on the house.', 'Beat sixty on the dartboard and you drink for free... in spirit.'], -Math.PI / 2);
  person('Farmer', 'Sailor Quinn', -3.8, 1.2, ['I once raced the Derby in a raft. Once.'], 0, 2.2);
}

/* ------------------------------ Orchard Hollow ---------------------------- */
export function buildOrchard(b: Builder, world: World, picked: (apple: THREE.Object3D, x: number, y: number, z: number) => void) {
  const person = people(b, world);
  const face = (x: number, z: number) => Math.atan2(-x, -z);
  cottage(b, -12, -9, Math.PI / 2, 'cream', 'roofRed', 'home');
  cottage(b, -12, 9, Math.PI / 2, 'sage', 'roofSlate', 'study');
  cottage(b, 1, -15, 0, 'terracotta', 'roofSlate', 'shop');
  b.signboard(sign([{ text: 'GENERAL STORE', size: 70, y: 66 }], 768, 128, '#f4c65a', '#2a1a10'), 1, 2.75, -11.6, 2.8, 0.47, 0);
  // village green
  b.cyl('stone', 0, 0, 0, 1.25, 1.35, 0.8, 20);
  b.cyl('water', 0, 0.75, 0, 1.05, 1.05, 0.06, 20);
  for (const s of [-1, 1]) b.box('timber', s * 1.05, 0.7, 0, 0.14, 1.7, 0.14);
  b.box('roofRed', 0, 2.4, 0, 2.7, 0.14, 1.6);
  b.post(0, 0, 1.35, 1);
  b.spot(0, 0, 2, 1.3, 'Toss a coin and wish (1 gold)', (a) => a.wish());
  for (const [x, z] of [[-3.5, 5], [3.5, 5]]) {
    b.at(x, 0, z, face(x, z), () => {
      b.soft('planks', 0, 0.42, 0, 2, 0.1, 0.6, 0.03);
      b.soft('planks', 0, 0.66, -0.3, 2, 0.4, 0.08, 0.03);
      for (const s of [-0.85, 0.85]) b.box('black', s, 0, 0, 0.08, 0.45, 0.55);
      b.seat(0, 0, 0.05, 0, 0.52);
      b.solid(0, 0, 2, 0.6, 0, 0.9);
    });
  }
  for (const [x, z] of [[-4, -6], [5, -6], [-5, 13]]) F.streetLamp(b, x, z);
  F.flowerBed(b, -7, 0, 1.4, 5);
  F.flowerBed(b, 1, 16, 8, 1.3);

  // apple orchard with fruit that can be picked
  const appleGeo = new THREE.SphereGeometry(0.12, 12, 9);
  let n = 0;
  for (const x of [8, 14, 20])
    for (const z of [-12, -4, 4, 12]) {
      const [wx, , wz] = b.world(x, 0, z);
      const t = spawn('CommonTree_1', { h: 5.2 + hash(x, z + 40) });
      const y = ground(wx, wz);
      t.position.set(wx, y - 0.1, wz);
      t.rotation.y = hash(x, z + 20) * 6;
      b.bake(t);
      addCollider({ x: wx, z: wz, r: 0.45, y0: y - 1, y1: y + 3 });
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26 + n, ax = wx + Math.cos(a) * 1.25, az = wz + Math.sin(a) * 1.25, ay = y + 1.75 + hash(i, n) * 0.5;
        const apple = new THREE.Mesh(appleGeo, b.mats.apple.mat);
        apple.position.set(ax, ay, az);
        if (i) b.bake(apple);
        else b.group.add(apple);
        if (i === 0) picked(apple, wx + Math.cos(a) * 1.4, y, wz + Math.sin(a) * 1.4);
      }
      n++;
    }
  for (let z = -16; z <= 16; z += 4.6) { const [wx, , wz] = b.world(24, 0, z); const f = spawn('Fence', { h: 1.2 }); f.position.set(wx, ground(wx, wz), wz); f.rotation.y = Math.PI / 2; b.bake(f); b.solid(24, z, 0.3, 4.6, -1, 1.2); }
  person('Farmer', 'Orchard Keeper Bea', 6, 0, ['Help yourself to the apples. The deer love them, and so do the ducks... oddly.', 'The store sells lanterns. Handy after dark.'], -Math.PI / 2, 6);
  person('Worker_m', 'Shopkeeper Idris', 1, -17.2, ['Lanterns, bait, duck feed. Everything an explorer needs.'], 0);
  person('Casual_f', 'Poppy', -4, 8, ['Our doors are always open. Well — closed, but not locked.'], 1.5, 7);
}

/* ----------------------------- Bluebell Meadow ---------------------------- */
export function buildMeadow(b: Builder, world: World) {
  // carpet of bluebells
  const bell = new THREE.ConeGeometry(0.07, 0.13, 6, 1, true);
  const stem = new THREE.CylinderGeometry(0.008, 0.012, 0.34, 3);
  const n = 2200;
  const bells = new THREE.InstancedMesh(bell, new THREE.MeshStandardMaterial({ color: '#5b6fe0', emissive: '#161d55', side: THREE.DoubleSide }), n);
  const stems = new THREE.InstancedMesh(stem, b.mats.leafLight.mat, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const a = hash(i, 301) * 6.283, r = 5 + Math.sqrt(hash(i, 302)) * 17;
    const [wx, , wz] = b.world(Math.cos(a) * r, 0, Math.sin(a) * r);
    const y = ground(wx, wz);
    bells.setMatrixAt(i, m.makeTranslation(wx, y + 0.36, wz));
    stems.setMatrixAt(i, m.makeTranslation(wx, y + 0.17, wz));
  }
  b.group.add(bells, stems);
  // picnic
  b.box('redCloth', -3, 0.015, 2, 3, 0.02, 2.6);
  for (let i = 0; i < 5; i++) b.box('linen', -4.2 + i * 0.6, 0.032, 2, 0.14, 0.008, 2.6);
  b.soft('timber', -3.6, 0.04, 2.6, 0.8, 0.4, 0.55, 0.12);
  b.geo('timber', new THREE.TorusGeometry(0.3, 0.035, 6, 16, Math.PI), -3.6, 0.44, 2.6);
  for (let i = 0; i < 4; i++) b.ball('apple', -2.6 + i * 0.2, 0.13, 1.6 + (i % 2) * 0.15, 0.1);
  F.lantern(b, -2.2, 0.04, 2.7);
  b.spot(-3, 0, 2, 1.7, 'Enjoy a picnic', (a) => a.picnic());
  // standing stones
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283;
    const x = 8 + Math.cos(a) * 3.6, z = -6 + Math.sin(a) * 3.6;
    b.soft('stone', x, -0.2, z, 0.9, 2.2 + hash(i, 9), 0.5, 0.22, -a + 1.57);
    b.box('led', x - Math.cos(a) * 0.27, 1.1, z - Math.sin(a) * 0.27, 0.03, 0.35, 0.16, -a);
    b.post(x, z, 0.5, 2.5);
  }
  b.cyl('stone', 8, -0.1, -6, 0.8, 1, 0.55, 12);
  b.ball('crystal', 8, 0.85, -6, 0.28, 1.4, 8);
  b.light(8, 1.6, -6, '#8fc8ff', 16, 12);
  b.spot(8, 0, -6, 2, 'Touch the old stone', (a) => a.touchStone());
  // rope swing
  const [sx, sy, sz] = b.world(5, 0, 8);
  for (const s of [-1.4, 1.4]) for (const dz of [-0.9, 0.9]) b.rod('timber', [5 + s, 0, 8 + dz], [5 + s, 3.4, 8], 0.11);
  b.rod('timber', [3.4, 3.4, 8], [6.6, 3.4, 8], 0.13);
  for (const s of [-1.4, 1.4]) b.solid(5 + s, 8, 0.4, 2, -1, 3);
  const swing = new THREE.Group();
  swing.position.set(sx, sy + 3.35, sz);
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.09, 0.45), b.mats.planks.mat);
  board.position.y = -2.75;
  board.castShadow = true;
  swing.add(board);
  for (const s of [-0.48, 0.48]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.75, 5), b.mats.timber.mat);
    rope.position.set(s, -1.37, 0);
    swing.add(rope);
  }
  b.group.add(swing);
  const state = { on: false, amp: 0, phase: 0, group: swing };
  b.reg.anim.push((dt) => {
    state.amp += ((state.on ? 0.65 : 0) - state.amp) * Math.min(1, dt * (state.on ? 0.35 : 0.8));
    state.phase += dt * 2.1;
    swing.rotation.x = Math.sin(state.phase) * state.amp;
  });
  b.spot(5, 0, 9.2, 1.7, 'Ride the swing', (a) => a.swing(state));
  for (const [x, z] of [[-9, -6], [-11, 9], [12, 6], [0, -15]]) {
    const [wx, , wz] = b.world(x, 0, z);
    const t = spawn('Birch_2', { h: 7 });
    const y = ground(wx, wz);
    t.position.set(wx, y - 0.1, wz);
    t.rotation.y = x;
    b.bake(t);
    addCollider({ x: wx, z: wz, r: 0.35, y0: y - 1, y1: y + 3 });
  }
  const person = people(b, world);
  person('Medieval_f', 'Sister Willa', 6, -1, ['The old stones hum when you touch them. They remember the river.', 'Come at night. The fireflies make it worth the walk.'], Math.PI, 5);
  return state;
}
