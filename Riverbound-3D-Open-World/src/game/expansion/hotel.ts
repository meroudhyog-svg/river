import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { Builder } from './builder';
import * as F from './props';
import { sign } from './materials';
import type { World } from '../world';
import { spawn } from '../assets';
import { ground } from '../terrain';

export interface HotelParts {
  floor: THREE.MeshStandardMaterial;
  mirror: Reflector;
  /** room keys held: 'std' and/or 'suite' */
  keys: Set<string>;
  cart: { group: THREE.Group; collider: { x: number; z: number; y1: number }; home: THREE.Vector3; pushing: boolean };
  lampsOn: boolean;
}

const H = 11; // lobby ceiling
const G = 5; // gallery floor

export function buildHotel(b: Builder, world: World): HotelParts {
  const keys = new Set<string>();
  const parts = { keys, lampsOn: true } as HotelParts;
  const lamps = () => parts.lampsOn;

  /* ------------------------------ floor & shell ----------------------------- */
  b.box('stone', 0, -0.8, 0, 26.8, 0.76, 30.8);
  b.floor(0, 0, 26.4, 30.4, 0);
  const floorDef = b.mats.marbleFloor;
  const floorMat = floorDef.mat.clone();
  const map = floorDef.mat.map!.clone();
  map.repeat.set(26 / floorDef.tile, 30 / floorDef.tile);
  floorMat.map = floorMat.emissiveMap = map;
  floorMat.transparent = true;
  const fm = b.mesh(new THREE.PlaneGeometry(26, 30).rotateX(-Math.PI / 2), floorMat, 0, 0.012, 0);
  fm.renderOrder = 1;
  parts.floor = floorMat;
  const mirror = new Reflector(new THREE.PlaneGeometry(26, 30), { textureWidth: 768, textureHeight: 768, color: 0x8a8580, clipBias: 0.003 });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(...b.world(0, 0.004, 0));
  mirror.visible = false;
  b.scene.add(mirror);
  parts.mirror = mirror;

  // north and south walls
  b.wall('cream', 0, 0, -15.25, 26.8, H, 0.5);
  b.wall('cream', 0, 0, 15.25, 26.8, H, 0.5);
  for (const z of [-15.55, 15.55]) {
    b.box('stucco', 0, 0, z, 26.8, H, 0.12);
    for (let x = -10; x <= 10; x += 5)
      for (const y of [1.2, 6.2]) {
        b.box('gold', x, y - 0.08, z + Math.sign(z) * 0.06, 2.16, 2.96, 0.04);
        b.box('glassDark', x, y, z + Math.sign(z) * 0.09, 2, 2.8, 0.04);
        b.box('walnut', x, y, z + Math.sign(z) * 0.12, 0.07, 2.8, 0.04);
      }
  }

  // west window wall facing the river and the falls
  const pane = (z0: number, z1: number) => {
    const w = z1 - z0, zc = (z0 + z1) / 2;
    b.box('glassWin', -13.1, 0, zc, 0.05, 10, w);
    b.solid(-13.1, zc, 0.3, w, 0, 10);
  };
  pane(-15, -1.8);
  pane(1.8, 15);
  b.box('glassWin', -13.1, 3.4, 0, 0.05, 6.6, 3.6);
  for (let z = -15; z <= 15; z += 3) {
    const low = Math.abs(z) < 1.5;
    b.box('black', -13.1, low ? 3.4 : 0, z, 0.22, low ? 6.6 : 10, 0.14);
  }
  for (const y of [0, 3.4, 6.7, 9.9]) {
    if (y === 0) { b.box('black', -13.1, 0, -8.4, 0.24, 0.12, 13.2); b.box('black', -13.1, 0, 8.4, 0.24, 0.12, 13.2); }
    else b.box('black', -13.1, y, 0, 0.24, 0.14, 30);
  }
  for (const z of [-1.8, 1.8]) b.box('gold', -13.1, 0, z, 0.3, 3.4, 0.14);
  b.box('walnut', -13.2, 10, 0, 0.6, 1.2, 30.9);
  b.door(-13.1, 0, -0.9, 1.8, 3.35, 'glassWin', { kind: 'slide', auto: true, dir: 1, ry: 0 + Math.PI / 2 });
  b.door(-13.1, 0, 0.9, 1.8, 3.35, 'glassWin', { kind: 'slide', auto: true, dir: -1, ry: Math.PI / 2 });

  // east wall: entrance below, two guest-room doors on the gallery above
  b.wall('slats', 13.2, 0, -8.5, 0.4, G - 0.3, 13);
  b.wall('slats', 13.2, 0, 8.5, 0.4, G - 0.3, 13);
  b.wall('walnut', 13.2, 3.6, 0, 0.4, 1.1, 4);
  for (const [z0, z1] of [[-15, -6.7], [-5.3, 5.3], [6.7, 15]]) b.wall('cream', 13.2, G - 0.3, (z0 + z1) / 2, 0.4, H - G + 0.3, z1 - z0);
  for (const z of [-6, 6]) b.wall('cream', 13.2, G + 2.6, z, 0.4, H - G - 2.6, 1.4);
  b.door(13.2, 0, -1, 2, 3.55, 'glassWin', { kind: 'slide', auto: true, dir: 1, ry: Math.PI / 2 });
  b.door(13.2, 0, 1, 2, 3.55, 'glassWin', { kind: 'slide', auto: true, dir: -1, ry: Math.PI / 2 });
  for (const z of [-2.15, 2.15]) b.box('gold', 13.2, 0, z, 0.55, 3.7, 0.22);

  // roof, ceiling coffers and parapet
  b.box('white', 0, H, 0, 27.2, 0.35, 31.4);
  b.box('walnut', 0, H + 0.35, 0, 27.8, 0.35, 32);
  b.box('stucco', 0, H + 0.7, 0, 26.6, 0.4, 30.8);
  for (let x = -12; x <= 12; x += 6) b.box('walnut', x, H - 0.25, 0, 0.3, 0.25, 30);
  for (let z = -12; z <= 12; z += 6) b.box('walnut', 0, H - 0.2, z, 26, 0.2, 0.3);
  for (let x = -9; x <= 9; x += 6) for (let z = -9; z <= 9; z += 6) {
    b.box('led', x, H - 0.03, z - 2.4, 3.2, 0.02, 0.07);
    b.cyl('warm', x, H - 0.05, z, 0.14, 0.14, 0.05);
  }
  b.solid(0, 0, 27, 31, H, H + 1).camOnly = true;

  const gold = (text: string, size: number, y: number) => ({ text, size, y });
  const logo = sign([gold('Riverview', 172, 335), gold('—  HOTEL  —', 104, 455), gold('★★★★★', 62, 560)], 1024, 620, '#f4c65a', '', true);
  b.box('marbleDark', 20.72, 5.1, 0, 0.16, 3.5, 5.4);
  b.signboard(logo, 20.82, 6.85, 0, 5.2, 3.15, Math.PI / 2, 0.8);
  b.signboard(logo, -13.55, 10.5, 0, 3.8, 2.3, -Math.PI / 2, 0.9);

  // warm timber panelling and art along the staircase wall
  for (let x = -11.5; x <= 11.5; x += 4.6) {
    b.box('slats', x, 0, -14.93, 1.5, H - 0.3, 0.14);
    for (const dx of [-0.82, 0.82]) b.box('gold', x + dx, 0, -14.9, 0.06, H - 0.3, 0.1);
    b.box('led', x + 2.3, 9.4, -14.9, 0.9, 0.05, 0.08);
  }
  F.painting(b, -4.6, 5.6, -14.9, 0, 0, 2.4, 1.6);
  F.painting(b, 0, 7, -14.9, 0, 1, 2.4, 1.6);
  b.light(-3, 6, -11, '#ffc27c', 24, 14, lamps);
  b.light(-7, 5, 9, '#ffc27c', 18, 13, lamps);

  /* ------------------------------- galleries -------------------------------- */
  const slab = (x: number, z: number, w: number, d: number) => {
    b.box('white', x, G - 0.3, z, w, 0.29, d);
    b.box('planks', x, G - 0.015, z, w, 0.015, d);
    b.floor(x, z, w, d, G);
    b.solid(x, z, w, d, G - 0.35, G - 0.05).camOnly = true;
  };
  slab(10.5, 0, 5, 30);
  slab(-0.5, 13.8, 17, 2.4);
  b.box('walnut', 7.98, G - 0.45, 0.6, 0.1, 0.42, 24.6);
  b.box('led', 7.94, G - 0.5, 0.6, 0.06, 0.05, 24.2);
  b.box('walnut', -0.5, G - 0.45, 12.58, 17, 0.42, 0.1);
  b.box('led', -0.5, G - 0.5, 12.54, 16.6, 0.05, 0.06);
  F.railing(b, 8.08, -11.5, 8.08, 12.6, G);
  F.railing(b, -8.9, 12.68, 8.1, 12.68, G);
  F.railing(b, -8.95, 12.7, -8.95, 14.9, G);
  for (let z = -10; z <= 13; z += 4.6) { b.cyl('warm', 10.5, G - 0.33, z, 0.16, 0.16, 0.04); }
  for (let x = -7; x <= 5; x += 3) b.cyl('warm', x, G - 0.33, 13.9, 0.12, 0.12, 0.04);
  b.light(10, 3.9, -8, '#ffca88', 14, 13, lamps);
  b.light(10, 3.9, 8, '#ffca88', 14, 13, lamps);
  b.light(10, 8.5, 0, '#ffca88', 18, 16, lamps);
  b.light(-1, 8.5, 12, '#ffca88', 10, 12, lamps);

  // slat-clad columns
  for (const [x, z] of [[8.3, -4.2], [8.3, 4.2], [-9.3, 12.9], [8.3, 12.9]]) {
    b.wall('slats', x, 0, z, 0.8, H, 0.8);
    b.box('marbleDark', x, 0, z, 0.95, 0.5, 0.95);
    for (const y of [G - 0.5, H - 0.5]) b.box('gold', x, y, z, 0.9, 0.08, 0.9);
  }

  /* -------------------------------- staircase ------------------------------- */
  const steps = 30, sx0 = -8, sx1 = 8, run = (sx1 - sx0) / steps;
  for (let i = 0; i < steps; i++) {
    const x = sx0 + (i + 0.5) * run, top = ((i + 1) / steps) * G;
    b.box('marbleTable', x, top - 0.2, -13.3, run + 0.03, 0.2, 3.1);
    b.box('redCloth', x, top - 0.015, -13.5, run + 0.02, 0.022, 1.7);
    b.box('white', x, Math.max(0, top - 0.62), -13.3, run + 0.02, Math.min(0.45, top), 3.1);
    b.box('led', x - run / 2 + 0.01, top - 0.16, -11.74, 0.03, 0.03, 0.08);
  }
  for (let i = 0; i < 8; i++) {
    const x = sx0 + (i + 0.5) * 2, h = Math.max(0.05, (i / 8) * G - 0.15);
    b.box('slats', x, 0, -11.85, 2, h, 0.2);
    if (i > 0) b.solid(x, -11.85, 2, 0.2, -0.5, h);
  }
  b.ramp(sx0, -13.25, sx1, -13.25, 3.4, 0, G);
  F.railing(b, sx0, -11.72, sx1, -11.72, 0, G);

  /* -------------------------------- reception ------------------------------- */
  b.box('marbleDark', -3, 0, 14.88, 10.4, G - 0.3, 0.25);
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) b.box('slats', -3 + s * (5.45 + i * 0.26), 0, 14.86, 0.17, G - 0.3, 0.24);
  for (let x = -7; x <= 1; x += 2.65) { b.cyl('warm', x, G - 0.34, 14.5, 0.08, 0.08, 0.04); }
  b.signboard(logo, -3, 2.85, 14.72, 5.4, 3.27, Math.PI, 0.65);
  // curved desk with warm under-lighting
  b.box('marbleDark', -3, 0.1, 11.9, 7, 1.04, 0.75);
  for (const x of [-6.5, 0.5]) {
    b.cyl('marbleDark', x, 0.1, 11.9, 0.375, 0.375, 1.04, 24);
    b.cyl('black', x, 1.14, 11.9, 0.52, 0.52, 0.09, 24);
    b.cyl('led', x, 0.06, 11.9, 0.36, 0.36, 0.05, 24);
    b.cyl('gold', x, 1.09, 11.9, 0.4, 0.4, 0.035, 24);
  }
  b.box('black', -3, 1.14, 11.86, 7, 0.09, 1.04);
  b.box('led', -3, 0.06, 11.55, 7, 0.05, 0.08);
  b.box('led', -3, 1.08, 11.51, 7, 0.035, 0.03);
  b.box('gold', -3, 0, 11.9, 7, 0.06, 0.6);
  b.solid(-3, 11.9, 8.1, 1.05, 0, 1.25);
  b.signboard(sign([{ text: 'RECEPTION', size: 74, y: 66 }], 512, 128, '#f4c65a', '#17130f'), -4, 1.4, 11.45, 1.3, 0.33, Math.PI, 0.7);
  F.tableLamp(b, -6, 1.23, 12, lamps);
  F.lilies(b, 0, 1.23, 12, 0.75, 'pink');
  b.box('black', -2.4, 1.23, 12.05, 0.8, 0.5, 0.04);
  b.box('black', -2.4, 1.23, 12.1, 0.3, 0.03, 0.2);
  b.box('gold', -5, 1.23, 11.8, 0.32, 0.24, 0.04);
  b.cyl('gold', -1.2, 1.23, 11.65, 0.03, 0.11, 0.09, 16);
  b.ball('gold', -1.2, 1.34, 11.65, 0.025);
  b.light(-3, 3.8, 10.8, '#ffc781', 22, 13);
  b.light(-3, 0.5, 10.9, '#ffa736', 5, 5);
  b.spot(-3, 0, 10.7, 1.7, 'Speak at reception', (a) => a.receptionMenu());
  b.spot(-1.2, 0, 10.8, 0.9, 'Ring the bell', (a) => { a.sound.note(1568, 1.2, 'sine', 0.2); a.sound.note(2093, 0.9, 'sine', 0.08); a.say('Receptionist', 'One moment, please — welcome to the Riverview!'); });

  // wall clock showing the real in-game time
  b.geo('gold', new THREE.TorusGeometry(0.56, 0.07, 10, 40), 4.6, 3.3, 14.93);
  b.geo('clock', new THREE.CircleGeometry(0.55, 40), 4.6, 3.3, 14.94, 0, Math.PI);
  const hand = (len: number, wdt: number) => {
    const m = b.mesh(new THREE.BoxGeometry(wdt, len, 0.02).translate(0, len * 0.4, 0), b.mats.black.mat, 4.6, 3.3, 14.9);
    return m;
  };
  const hr = hand(0.34, 0.05), mn = hand(0.46, 0.03);
  b.reg.anim.push((_d, _t, hour) => {
    hr.rotation.z = ((hour % 12) / 12) * Math.PI * 2;
    mn.rotation.z = (hour % 1) * Math.PI * 2;
  });
  b.spot(4.6, 0, 13.6, 1.4, 'Read the clock', (a) => a.readClock());

  /* -------------------------------- furniture ------------------------------- */
  b.interior(() => {
    // front lounge
    b.box('rug', 3.9, 0.005, 3.6, 7.2, 0.025, 6.4);
    F.coffeeTable(b, 3.9, 3.6, 0, 0, 2, 1.3);
    F.lilies(b, 3.55, 0.54, 3.65, 1.1);
    F.lantern(b, 4.35, 0.54, 3.5, 1.1);
    F.books(b, 4.4, 0.54, 3.95);
    F.armchair(b, 3.9, 6.05, Math.PI);
    F.armchair(b, 6.55, 3.6, -Math.PI / 2);
    F.sofa(b, 1.1, 3.6, Math.PI / 2);
    // window lounge
    b.box('rugRed', -9.2, 0.005, 5.6, 5, 0.025, 4.4);
    F.armchair(b, -10.6, 5.6, Math.PI / 2, 0, 'sofa', 'cushion');
    F.armchair(b, -7.8, 5.6, -Math.PI / 2, 0, 'sofa', 'cushion');
    F.roundTable(b, -9.2, 5.6, 0, 0.55, 'marbleTable', 0.55);
    F.lantern(b, -9.2, 0.62, 5.6, 1.2);
    F.floorLamp(b, -9.2, 7.6, 0, lamps);
    // seating under the gallery
    F.sofa(b, 11.9, -8, -Math.PI / 2);
    F.coffeeTable(b, 10.3, -8, Math.PI / 2, 0, 1.4, 0.8);
    F.sofa(b, 11.9, 8, -Math.PI / 2);
    F.coffeeTable(b, 10.3, 8, Math.PI / 2, 0, 1.4, 0.8);
    F.floorLamp(b, 12.4, -10, 0, lamps);
    F.floorLamp(b, 12.4, 10, 0, lamps);
    F.painting(b, 12.95, 2.5, -8, -Math.PI / 2, 0, 1.9, 1.3);
    F.painting(b, 12.95, 2.5, 8, -Math.PI / 2, 2, 1.9, 1.3);
    F.painting(b, 12.95, G + 1.8, 0, -Math.PI / 2, 1, 2.4, 1.6);
    F.painting(b, -3, G + 2, 14.95, Math.PI, 0, 2.2, 1.5);
    F.painting(b, 2.5, G + 2, 14.95, Math.PI, 2, 2.2, 1.5);
    F.piano(b, -9.6, -6.4, 0);
    F.lantern(b, -10.1, 1.02, -6.4);
    for (const [x, z, s] of [[-8.6, 14, 1.25], [2.9, 13.9, 1.2], [-12, -10.5, 1.4], [-12, -3, 1.1], [-12, 3, 1.1], [-12, 13.6, 1.5], [12.2, -4, 1], [12.2, 4, 1], [6.6, -10.4, 1.1]]) F.palm(b, x, z, 0, s);
    for (const [x, z] of [[12.2, -12], [12.2, 12], [9.4, -1.6]]) F.palm(b, x, z, G, 0.65);
    F.sofa(b, 12, -11.5 + 2.6, -Math.PI / 2, G);
  });
  F.chandelier(b, -2, 7.9, 0, H);
  b.light(-9, 4, -6, '#ffcf95', 14, 12, lamps);
  b.light(3.9, 3.4, 3.6, '#ffc27c', 12, 10, lamps);
  b.spot(12.6, 0, 3.2, 1.2, () => (parts.lampsOn ? 'Dim the lobby lamps' : 'Turn the lobby lamps up'), (a) => { parts.lampsOn = !parts.lampsOn; a.sound.click(); });
  b.box('gold', 12.97, 1.2, 3.2, 0.04, 0.3, 0.2);

  /* -------------------------------- luggage cart ---------------------------- */
  const cartB = new Builder(b.scene, b.mats, b.reg, 0, 0, 0, 5);
  F.luggageCart(cartB);
  cartB.finish();
  const group = cartB.group;
  const home = new THREE.Vector3(...b.world(-9.4, 0, 10.4));
  group.position.copy(home);
  group.rotation.y = 0.5;
  const collider = b.solid(-9.4, 10.4, 1.7, 1.1, 0, 2.4);
  parts.cart = { group, collider, home, pushing: false };

  /* -------------------------------- guest rooms ----------------------------- */
  for (const s of [-1, 1]) {
    const zc = s * 6.1, key = s < 0 ? 'std' : 'suite';
    b.box('white', 17, G - 0.3, zc, 7.2, 0.29, 12.2);
    b.box('planks', 17, G - 0.015, zc, 7.2, 0.015, 12.2);
    b.floor(16.8, zc, 7.6, 11.8, G);
    b.solid(17, zc, 7.2, 12.2, G - 0.35, G - 0.05).camOnly = true;
    b.wall('cream', 17, G, s * 12.05, 7.4, 3.6, 0.3);
    // window wall with balcony glazing
    b.wall('stucco', 20.55, G, s * 1.4, 0.3, 3.6, 2.8);
    b.wall('stucco', 20.55, G, s * 10.8, 0.3, 3.6, 2.8);
    b.wall('stucco', 20.55, G, s * 6.1, 0.3, 0.5, 6.6);
    b.wall('stucco', 20.55, G + 3, s * 6.1, 0.3, 0.6, 6.6);
    b.box('glassWin', 20.55, G + 0.5, s * 6.1, 0.05, 2.5, 6.6);
    b.solid(20.55, s * 6.1, 0.3, 6.6, G, G + 3);
    for (const z of [2.8, 5, 7.2, 9.4]) b.box('black', 20.55, G + 0.5, s * z, 0.1, 2.5, 0.08);
    for (const z of [3.1, 9.1]) b.soft(s < 0 ? 'duvet' : 'redCloth', 20.25, G, s * z, 0.18, 3.2, 0.7, 0.08);
    b.box('white', 17, G + 3.6, zc, 7.6, 0.25, 12.4);
    b.box('walnut', 17, G + 3.85, zc, 8, 0.25, 12.8);
    b.solid(17, zc, 7.4, 12.2, G + 3.55, G + 4).camOnly = true;
    b.cyl('warm', 17, G + 3.56, zc, 0.3, 0.3, 0.05, 20);
    b.door(13.2, G, s * 6, 1.4, 2.6, 'walnut', { ry: Math.PI / 2, dir: s, locked: () => (keys.has(key) ? null : s < 0 ? 'Ask for a key at reception.' : 'The Riverview Suite key is sold at reception.') });
    b.signboard(sign([{ text: s < 0 ? '101' : 'SUITE', size: 80, y: 66 }], 256, 128, '#f4c65a', '#1b1410'), 12.96, G + 2.85, s * 6, 0.6, 0.3, -Math.PI / 2);
    b.zone(13.4, 20.4, s * 0.2, s * 11.9, G, G + 3.6);
    b.interior(() => {
      b.box(s < 0 ? 'rug' : 'rugRed', 16.8, G + 0.005, s * 6, 4.6, 0.025, 5);
      F.bed(b, 16.8, s * 10.4, s < 0 ? 0 : Math.PI, G, () => {});
      b.spot(16.8, G, s * 8.6, 1.4, 'Sleep', (a) => a.sleepMenu());
      let on = true;
      for (const x of [15.1, 18.5]) {
        b.box('walnut', x, G, s * 11.4, 0.7, 0.6, 0.6);
        F.tableLamp(b, x, G + 0.6, s * 11.4, () => on);
      }
      b.spot(15.1, G, s * 10.6, 1, () => (on ? 'Switch lamps off' : 'Switch lamps on'), (a) => { on = !on; a.sound.click(); });
      // wardrobe
      b.box('walnut', 14.5, G, s * 0.75, 1.9, 2.5, 0.65);
      for (const dx of [-0.47, 0.47]) { b.box('slats', 14.5 + dx, G + 0.15, s * 1.1, 0.86, 2.2, 0.04); b.box('gold', 14.5 + dx * 0.15, G + 1.1, s * 1.14, 0.03, 0.3, 0.03); }
      b.solid(14.5, s * 0.75, 1.9, 0.7, G, G + 2.5);
      b.spot(14.5, G, s * 1.8, 1.2, 'Open wardrobe', (a) => a.wardrobeMenu());
      F.armchair(b, 19.2, s * 3.6, -Math.PI / 2 - s * 0.4, G, s < 0 ? 'sofa' : 'leather');
      b.box('walnut', 19.8, G + 0.72, s * 8, 0.75, 0.07, 1.5);
      for (const dz of [-0.65, 0.65]) b.box('black', 19.8, G, s * 8 + dz, 0.6, 0.72, 0.05);
      F.diningChair(b, 19, s * 8, Math.PI / 2, G);
      F.books(b, 19.8, G + 0.79, s * 7.6);
      F.lilies(b, 19.8, G + 0.79, s * 8.4, 0.6);
      F.painting(b, 16.8, G + 2.3, s * 11.85, s < 0 ? 0 : Math.PI, s < 0 ? 2 : 1, 1.8, 1.1);
    });
    b.light(17, G + 2.8, zc, '#ffd2a0', 11, 9);
  }
  b.wall('cream', 17, G, 0, 7.2, 3.6, 0.3);

  /* ------------------------------ porte-cochère ----------------------------- */
  for (const z of [-11.5, -3.4, 3.4, 11.5]) {
    b.wall('slats', 19.9, 0, z, 0.6, G - 0.3, 0.6);
    b.box('stone', 19.9, 0, z, 0.85, 0.7, 0.85);
    F.lantern(b, 20.25, 2.6, z, 1.5);
  }
  b.box('stone', 22.5, -0.55, 0, 19, 0.48, 28);
  b.box('marbleDark', 17, -0.07, 0, 7.2, 0.02, 5);
  b.box('redCloth', 17, -0.05, 0, 7, 0.02, 2.4);
  b.floor(16.5, 0, 7, 28, 0);
  b.light(16.5, 3.8, 0, '#ffc98a', 18, 14);

  /* ------------------------------ forecourt --------------------------------- */
  const fx = 26.5;
  b.cyl('stone', fx, -0.1, 0, 3, 3.2, 0.65, 32);
  b.cyl('water', fx, 0.4, 0, 2.7, 2.7, 0.17, 32);
  b.cyl('ceramic', fx, 0.4, 0, 0.25, 0.45, 1.3, 16);
  b.cyl('ceramic', fx, 1.7, 0, 0.95, 0.4, 0.22, 24);
  b.cyl('water', fx, 1.88, 0, 0.88, 0.88, 0.06, 24);
  b.cyl('ceramic', fx, 1.9, 0, 0.1, 0.2, 0.7, 12);
  b.ball('gold', fx, 2.7, 0, 0.16);
  b.post(fx, 0, 3.1, 0.75);
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 4), b.mats.water.mat, 120);
  drops.frustumCulled = false;
  drops.position.set(...b.world(fx, 0, 0));
  b.group.add(drops);
  const m = new THREE.Matrix4();
  b.reg.anim.push((_d, t) => {
    for (let i = 0; i < 120; i++) {
      const k = (t * 0.9 + i * 0.137) % 1, a = (i % 12) * 0.5236;
      const top = i < 60;
      const r = top ? k * 0.8 : 0.9 + k * 1.2;
      const y = top ? 2.55 + Math.sin(k * Math.PI) * 0.55 - k * 0.65 : 1.9 + Math.sin(k * Math.PI) * 0.25 - k * 1.35;
      m.makeScale(1, 2, 1).setPosition(Math.cos(a) * r, y, Math.sin(a) * r);
      drops.setMatrixAt(i, m);
    }
    drops.instanceMatrix.needsUpdate = true;
  });
  b.spot(fx - 3.6, 0, 0, 1.4, 'Toss a coin and wish (1 gold)', (a) => a.wish());
  for (const s of [-1, 1]) {
    F.flowerBed(b, 26.5, s * 9, 7, 1.6);
    F.streetLamp(b, 22, s * 6);
    F.streetLamp(b, 31, s * 6);
    F.palm(b, 21, s * 13.2, 0, 1.4);
  }

  /* ------------------------------ river terrace ----------------------------- */
  b.box('deck', -17.4, -0.6, 0, 8.2, 0.59, 24);
  b.floor(-17.4, 0, 8.4, 24, 0);
  F.railing(b, -21.4, -12, -21.4, -2, 0);
  F.railing(b, -21.4, 2, -21.4, 12, 0);
  F.railing(b, -21.4, -12, -13.4, -12, 0);
  F.railing(b, -21.4, 12, -13.4, 12, 0);
  for (const z of [-6.5, 6.5]) {
    F.roundTable(b, -17.5, z, 0, 0.65, 'marbleTable');
    for (const s of [-1, 1]) F.diningChair(b, -17.5, z + s * 1.05, s > 0 ? Math.PI : 0);
    b.cyl('black', -17.5, 0.74, z, 0.035, 0.035, 1.9, 8);
    b.cyl('linen', -17.5, 2.5, z, 0.06, 1.7, 0.5, 12);
    F.lantern(b, -17.2, 0.8, z);
  }
  for (const z of [-10, 10]) { F.palm(b, -14.2, z, 0, 1); F.streetLamp(b, -20.8, z * 0.32); }
  // brass telescope aimed at Whisper Falls
  b.cyl('walnut', -20.5, 0, -9.5, 0.06, 0.25, 1.2, 3);
  b.rod('gold', [-20, 1.28, -9.35], [-21.2, 1.55, -9.7], 0.09, 14);
  b.post(-20.5, -9.5, 0.3, 1.5);
  b.spot(-19.8, 0, -9.3, 1.3, 'Look through the telescope', (a) => a.telescope());

  /* ------------------------------ landscaping ------------------------------- */
  const tree = (model: string, x: number, z: number, h: number) => {
    const t = spawn(model, { h });
    const [wx, , wz] = b.world(x, 0, z);
    t.position.set(wx, ground(wx, wz) - 0.1, wz);
    t.rotation.y = x * 3 + z;
    b.bake(t);
    b.post(x, z, 0.45, 3, -2);
  };
  for (let x = -12; x <= 24; x += 9) for (const s of [-1, 1]) {
    tree(x % 2 ? 'Pine_2' : 'CommonTree_2', x, s * (23 + (x % 5)), 8 + (Math.abs(x) % 4));
    F.flowerBed(b, x + 4, s * 17.2, 4.5, 1.1);
  }
  for (const z of [-17, -6, 6, 17]) tree('Birch_4', 37, z, 7.5);

  /* ---------------------------------- people -------------------------------- */
  const at = (x: number, y: number, z: number) => b.world(x, y, z);
  const person = (model: string, name: string, x: number, z: number, lines: string[], face: number, roam = 0, pose = 'idle', y = 0) => {
    const [wx, wy, wz] = at(x, y, z);
    world.npc(model, name, 'villager', wx, wz, lines, { roam, face, pose, sight: 70 }, wy);
  };
  person('Casual2', 'Arjun (Reception)', -3, 13.2, ['Welcome to the Riverview Hotel. Room 101 is free for travellers — just ask at the desk.', 'The west windows look straight across to Whisper Falls.', 'Bicycles wait outside the main entrance. Do take one.'], Math.PI);
  person('Worker_m', 'Dev (Porter)', -10.9, 10.4, ['You can push the luggage cart around. I will pretend not to notice.', 'The piano is yours to play.'], Math.PI / 2);
  person('Casual_f', 'Mira', 12.1, 7.45, ['The stew at the Copper Kettle, down by the lake, is worth the walk.'], -Math.PI / 2, 0, 'sit', 0.1);
  person('Worker_f', 'Lena', 0, -5, ['Have you been upstairs? The gallery view of the chandelier is lovely.'], 0, 5, 'look');

  b.zone(-13, 13, -15, 15, 0, H, 'lobby');
  return parts;
}
