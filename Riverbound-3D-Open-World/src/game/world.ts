import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { spawn, proto, Character, animal, animated, loadPremium } from './assets';
import { ground, riverX, riverDX, riverHalf, SITES, FALLS, ISLANDS, hash, clamp, HOTEL, RESTAURANT, BAR, ORCHARD, MEADOW, EVEREST_BASE, EVEREST_CAMPS, EVEREST_SUMMIT, roadPoint, ROAD_HALF_WIDTH, ROAD_SHOULDER_EDGE } from './terrain';
import { addCollider, platforms, floorAt, resolve } from './collision';

export interface Place { id: string; name: string; x: number; z: number; r: number; secret?: boolean; icon: string; reward: number; extra?: boolean }
export interface Pickup { id: string; kind: 'coin' | 'crystal' | 'chest'; obj: THREE.Object3D; x: number; y: number; z: number; taken: boolean }
export interface Npc {
  ch: Character; name: string; role: string; lines: string[]; home: THREE.Vector2; target: THREE.Vector2;
  wait: number; roam: number; pose: string; face: number; talking: number;
  /** draw distance */
  sight?: number;
}
export interface Animal { a: ReturnType<typeof animal>; x: number; z: number; home: THREE.Vector2; tx: number; tz: number; wait: number; flee: number; species: string }
export interface Mooring { spec: string; x: number; z: number; heading: number; key: string }

const bank = (z: number, side: number, off = 0) => riverX(z) + side * (riverHalf(z) + off);
const ROAD_VEHICLE_BAYS = [
  { model: 'fuel_truck', z: -300, side: 1, height: 5.8 },
  { model: 'jeep_cherokee_overland_2026', z: -80, side: 1, height: 2.8 },
  { model: 'jeep_compass_limited_altitude_2026', z: 180, side: 1, height: 2.7 },
  { model: 'jeep_wrangler_sport_s_1941_2025', z: 420, side: 1, height: 2.9 },
  { model: '2023_jeep_wrangler_rubicon_392_20th_anniversary', z: -420, side: 1, height: 2.9 },
] as const;
const ROAD_POTHOLE_ZS = [-330, -210, 90, 310].map((z) => roadPoint(z, -1.25).z);
const ROAD_SPEED_BUMP_ZS = [-140, 260].map((z) => roadPoint(z, -1.25).z);

export const PLACES: Place[] = [
  { id: 'village', name: 'Willowmere Village', x: SITES[0].x, z: SITES[0].z, r: 38, icon: '⌂', reward: 0 },
  { id: 'hamlet', name: "Fisher's Hamlet", x: SITES[1].x, z: SITES[1].z, r: 30, icon: '⌂', reward: 40 },
  { id: 'harbour', name: 'Southwind Harbour', x: SITES[2].x, z: SITES[2].z, r: 40, icon: '⚓', reward: 40 },
  { id: 'mill', name: 'Old Mill Crossing', x: riverX(-60), z: -62, r: 48, icon: '⚙', reward: 30 },
  { id: 'falls', name: 'Whisper Falls', x: FALLS.poolX, z: FALLS.z, r: 30, icon: '≋', reward: 75 },
  { id: 'camp', name: "Ranger's Camp", x: SITES[3].x, z: SITES[3].z, r: 20, icon: '▲', reward: 50 },
  { id: 'tower', name: 'Eagle Watch', x: SITES[4].x, z: SITES[4].z, r: 22, icon: '♜', reward: 60 },
  { id: 'isle', name: 'Lantern Isle', x: ISLANDS[0].x, z: ISLANDS[0].z, r: 24, icon: '◆', reward: 60, secret: true },
  { id: 'head', name: 'Thunder Headwaters', x: riverX(-575), z: -570, r: 40, icon: '≋', reward: 100, secret: true },
  { id: 'cove', name: "Smuggler's Cove", x: bank(530, -1, 4), z: 530, r: 34, icon: '☠', reward: 100, secret: true },
  { id: 'hotel', name: 'Riverview Hotel', x: HOTEL.x, z: HOTEL.z, r: 34, icon: '★', reward: 30, extra: true },
  { id: 'kettle', name: 'The Copper Kettle', x: RESTAURANT.x, z: RESTAURANT.z, r: 24, icon: '♨', reward: 30, extra: true },
  { id: 'driftwood', name: 'The Driftwood', x: BAR.x, z: BAR.z, r: 18, icon: '♪', reward: 30, extra: true },
  { id: 'orchard', name: 'Orchard Hollow', x: ORCHARD.x, z: ORCHARD.z, r: 32, icon: '♣', reward: 30, extra: true },
  { id: 'meadow', name: 'Bluebell Meadow', x: MEADOW.x, z: MEADOW.z, r: 24, icon: '❀', reward: 30, extra: true },
  { id: EVEREST_BASE.id, name: EVEREST_BASE.name, x: EVEREST_BASE.x, z: EVEREST_BASE.z, r: 24, icon: '▲', reward: 0, extra: true },
  ...EVEREST_CAMPS.map((c) => ({ id: c.id, name: c.name, x: c.x, z: c.z, r: c.r, icon: '▲', reward: 0, extra: true })),
  { id: EVEREST_SUMMIT.id, name: EVEREST_SUMMIT.name, x: EVEREST_SUMMIT.x, z: EVEREST_SUMMIT.z, r: 15, icon: '◇', reward: 0, extra: true },
];

export class World {
  npcs: Npc[] = [];
  animals: Animal[] = [];
  pickups: Pickup[] = [];
  moorings: Mooring[] = [];
  fires: THREE.Vector3[] = [];
  chimneys: THREE.Vector3[] = [];
  lamps: THREE.PointLight[] = [];
  wolfThreat = false;
  floaters: { o: THREE.Object3D; x: number; z: number; drift: boolean; y: number }[] = [];
  private roadBus: THREE.Group | null = null;
  private roadBusT = -480;
  private roadBusDirection = 1;
  private roadBusTurnTimer = 0;
  private roadDust: THREE.Points | null = null;
  private roadBusSpeed = 0;
  private roadBusStopUntil = 0;
  private roadBusStopIndex = -1;
  private roadBusWheels: THREE.Mesh[] = [];
  private roadBusHeadlight: THREE.SpotLight | null = null;
  private roadBusBrakeLights: THREE.Mesh[] = [];
  private roadStops = [-300, -80, 180, 420];
  private animatedFires: { root: THREE.Object3D; mixer: THREE.AnimationMixer | null }[] = [];
  private premiumLoadQueue: Promise<void> = Promise.resolve();
  private premiumLoadBusy = false;
  private pendingPremium: { name: string; x: number; z: number; rotation: number; height: number }[] = [];
  private premiumLoadTimer = 0;
  private cullTimer = 0;
  private statics = new THREE.Group();
  private cullList: { o: THREE.Object3D; x: number; z: number; r: number }[] = [];

  constructor(private scene: THREE.Scene) {
    scene.add(this.statics);
  }

  /** place a building/prop on the ground with an oriented box collider */
  private place(model: string, x: number, z: number, rot: number, h: number, solid: number | 'circle' | 'none' = 0.88, yOff = 0) {
    const o = spawn(model, { h });
    const y = ground(x, z) + yOff;
    o.position.set(x, y - 0.06, z);
    o.rotation.y = rot;
    o.updateMatrixWorld(true);
    (this.statics.parent ? this.statics : this.scene).add(o);
    const size = o.userData.size as THREE.Vector3;
    if (solid === 'circle') addCollider({ x, z, r: Math.max(size.x, size.z) * 0.4, y0: y - 1, y1: y + h });
    else if (solid !== 'none') addCollider({ x, z, r: 0, hx: (size.x / 2) * solid, hz: (size.z / 2) * solid, rot, y0: y - 1, y1: y + h });
    this.cullList.push({ o, x, z, r: Math.max(size.x, size.y, size.z) });
    return o;
  }

  private roadsideBay(z: number, side: number) {
    const longitudinalHalf = 8;
    const inner = ROAD_SHOULDER_EDGE - 0.25;
    const outer = 20;
    const lateral = side > 0 ? [inner, outer] : [-outer, -inner];
    const segments = 16;
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segments; i++) {
      const sampleZ = z - longitudinalHalf + (2 * longitudinalHalf * i) / segments;
      for (const offset of lateral) {
        const point = roadPoint(sampleZ, offset);
        positions.push(point.x, ground(point.x, point.z) + 0.035, point.z);
      }
      if (i < segments) {
        const a = i * 2, next = a + 2;
        indices.push(a, next, next + 1, a, next + 1, a + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const pad = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#383b3c', roughness: 0.94, metalness: 0 }));
    pad.receiveShadow = true;
    this.scene.add(pad);

    const marks: number[] = [];
    for (const endZ of [z - 6, z + 6]) {
      const a = roadPoint(endZ, side * (inner + 0.6));
      const b = roadPoint(endZ, side * (outer - 0.6));
      marks.push(a.x, ground(a.x, a.z) + 0.08, a.z, b.x, ground(b.x, b.z) + 0.08, b.z);
    }
    const markingGeometry = new THREE.BufferGeometry();
    markingGeometry.setAttribute('position', new THREE.Float32BufferAttribute(marks, 3));
    const markings = new THREE.LineSegments(markingGeometry, new THREE.LineBasicMaterial({ color: '#eee8d4' }));
    this.scene.add(markings);
  }

  private accessRoad(points: THREE.Vector3[], halfWidth = 3.2) {
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.18);
    const segments = 64;
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();
      const nx = tangent.z, nz = -tangent.x;
      for (const side of [-1, 1]) {
        const x = p.x + nx * halfWidth * side;
        const z = p.z + nz * halfWidth * side;
        positions.push(x, ground(x, z) + 0.09, z);
      }
      if (i < segments) {
        const a = i * 2, next = a + 2;
        indices.push(a, next, next + 1, a, next + 1, a + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#292d30', roughness: 0.9, metalness: 0 }));
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  /** wooden walkway made of dock models, from a (x0,z0) to (x1,z1) with a height profile */
  private deck(x0: number, z0: number, x1: number, z1: number, width: number, height: (t: number) => number, wide = false) {
    const p = proto(wide ? 'Dock_Wide' : 'Dock_Long');
    const len = Math.hypot(x1 - x0, z1 - z0);
    const rot = Math.atan2(x1 - x0, z1 - z0);
    const seg = Math.max(1, Math.round(len / 6));
    const sl = len / seg;
    // deck boards sit below the tall mooring posts of the model
    const deckFrac = 0.6;
    const sx = width / p.size.x, sz = (sl * 1.04) / p.size.z, sy = 0.3;
    for (let i = 0; i < seg; i++) {
      const t = (i + 0.5) / seg;
      const o = spawn(wide ? 'Dock_Wide' : 'Dock_Long', { s: 1 });
      o.children[0].scale.set(sx, sy, sz);
      const hy = height(t);
      o.position.set(x0 + (x1 - x0) * t, hy - p.size.y * sy * deckFrac, z0 + (z1 - z0) * t);
      o.rotation.order = 'YXZ';
      o.rotation.set(-Math.atan2(height(Math.min(1, (i + 1) / seg)) - height(i / seg), sl), rot, 0);
      this.statics.add(o);
      this.cullList.push({ o, x: o.position.x, z: o.position.z, r: sl * 2 });
    }
    platforms.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, rot, hx: width / 2 - 0.1, hz: len / 2 + 0.4, h: (a) => height(clamp((a + 1) / 2)) });
  }

  npc(model: string, name: string, role: string, x: number, z: number, lines: string[], opts: Partial<Npc> = {}, y?: number) {
    const ch = new Character(model, 1.75);
    ch.root.position.set(x, y ?? floorAt(x, z, 20), z);
    this.scene.add(ch.root);
    const n: Npc = { ch, name, role, lines, home: new THREE.Vector2(x, z), target: new THREE.Vector2(x, z), wait: Math.random() * 4, roam: 9, pose: 'idle', face: Math.random() * 6, talking: 0, ...opts };
    ch.root.rotation.y = n.face;
    ch.play(n.pose);
    this.npcs.push(n);
    return n;
  }

  private pickup(id: string, kind: Pickup['kind'], x: number, z: number, y?: number) {
    const model = kind === 'coin' ? 'Coin_Star' : kind === 'crystal' ? 'Crystal2' : 'Chest_Closed';
    const o = spawn(model, { h: kind === 'coin' ? 0.75 : kind === 'crystal' ? 1.1 : 0.9, shadow: kind === 'chest' });
    const py = y ?? Math.max(floorAt(x, z, 50), 0) + (kind === 'chest' ? 0 : 0.7);
    o.position.set(x, py, z);
    if (kind === 'crystal') o.traverse((c) => {
      const mat = (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mat) { mat.emissive.set('#ff3fb0'); mat.emissiveIntensity = 1.4; }
    });
    this.scene.add(o);
    this.pickups.push({ id, kind, obj: o, x, y: py, z, taken: false });
    if (kind === 'chest') addCollider({ x, z, r: 0.55, y0: py - 0.5, y1: py + 0.8 });
  }

  build() {
    this.village();
    this.hamlet();
    this.harbour();
    this.bridge();
    this.roadNetwork();
    this.premiumRoadVehicles();
    this.landmarks();
    this.collectibles();
    this.wildlife();
    this.mergeStatics();
  }

  /** batch buildings, docks and props by material and 130 m cell to cut draw calls */
  private mergeStatics() {
    this.statics.updateMatrixWorld(true);
    const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cell: string; shadow: boolean }>();
    const pos = new THREE.Vector3();
    this.statics.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      pos.setFromMatrixPosition(m.matrixWorld);
      const cell = `${Math.floor(pos.x / 130)},${Math.floor(pos.z / 130)}`;
      const mat = m.material as THREE.Material;
      const k = `${cell}:${mat.uuid}`;
      if (!groups.has(k)) groups.set(k, { mat, geos: [], cell, shadow: m.castShadow });
      groups.get(k)!.geos.push(m.geometry.clone().applyMatrix4(m.matrixWorld));
    });
    this.scene.remove(this.statics);
    this.cullList.length = 0;
    for (const g of groups.values()) {
      const geo = mergeGeometries(g.geos);
      if (!geo) continue;
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, g.mat);
      mesh.castShadow = g.shadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
      const s = geo.boundingSphere!;
      this.cullList.push({ o: mesh, x: s.center.x, z: s.center.z, r: s.radius });
    }
  }

  private village() {
    const s = SITES[0];
    const at = (dx: number, dz: number) => [s.x + dx, s.z + dz] as const;
    const face = (dx: number, dz: number) => Math.atan2(-dx, -dz);
    const houses: [string, number, number, number][] = [
      ['House_1', 14, -20, 8.2], ['House_2', 24, 0, 8], ['Inn', 14, 22, 8.5], ['House_3', -6, -27, 5.2],
      ['Blacksmith', -8, 27, 6.5], ['House_4', 31, 18, 3.4], ['Bell_Tower', 28, -18, 13],
    ];
    for (const [m, dx, dz, h] of houses) {
      this.place(m, ...at(dx, dz), face(dx, dz), h);
      if (m.startsWith('House_') || m === 'Inn') this.chimneys.push(new THREE.Vector3(s.x + dx, ground(s.x + dx, s.z + dz) + h, s.z + dz));
    }
    this.place('Well', ...at(0, 0), 0.3, 3, 'circle');
    this.place('MarketStand_1', ...at(-6, -10), 0.4, 3);
    this.place('MarketStand_2', ...at(4, -11), -0.5, 3);
    this.place('Cart', ...at(9, 9), 1.9, 1.8);
    this.place('Gazebo', ...at(-13, 12), 0, 4.6, 'none');
    for (const [dx, dz] of [[-15, 10], [-11, 10], [-15, 14], [-11, 14]]) addCollider({ x: s.x + dx, z: s.z + dz, r: 0.25, y0: 0, y1: 6 });
    this.place('Bench_1', ...at(-5, 6), 2.4, 0.9);
    this.place('Bench_1', ...at(6, 5), -2.4, 0.9);
    for (let i = 0; i < 7; i++) this.place(i % 2 ? 'Barrel' : 'Crate', ...at(8 + (i % 3) * 1.2, -15 + Math.floor(i / 3) * 1.2), i, i % 2 ? 1.1 : 0.9, 'circle');
    this.place('Hay', ...at(-13, -20), 0.2, 1.3, 'circle');
    for (let i = 0; i < 12; i++) this.place('Fence', s.x + 38, s.z - 27 + i * 4.6, Math.PI / 2, 1.3, 0.9);
    this.fire(s.x + 3, s.z + 13);

    // village dock reaching into the river
    const z = 70;
    this.deck(bank(z, 1, 3.5), z, bank(z, 1, -9), z, 3.6, () => 0.85);
    this.deck(bank(z, 1, -9), z - 6, bank(z, 1, -9), z + 6, 3.4, () => 0.85);
    this.moorings.push({ spec: 'row', x: bank(z, 1, -8), z: z + 9, heading: 0, key: 'row1' });
    this.moorings.push({ spec: 'motor', x: bank(z, 1, -8), z: z - 10, heading: Math.PI, key: 'motor1' });
    this.moorings.push({ spec: 'row', x: bank(z + 30, 1, -5), z: z + 30, heading: 0.4, key: 'row2' });

    this.npc('Farmer', 'Elder Rowan', 'elder', s.x - 11, s.z - 3, [
      'Welcome to Willowmere, traveller! The river is the heart of this valley.',
      'Take a boat from the dock — walk up to it and press E.',
      'Old stories speak of crystals hidden where the water sings and the gulls sleep.',
    ], { roam: 3 });
    this.npc('Medieval_f', 'Captain Isolde', 'race', bank(z, 1, 2), z + 3, [
      'The River Derby! Four boats, downstream to the harbour buoy and back.',
      'Bring any boat near me or the start flags, and I will call the race.',
    ], { roam: 0, face: -Math.PI / 2 });
    this.npc('Casual_f', 'Wren', 'villager', s.x + 3, s.z + 6, ['The inn makes the best fish stew. If someone would only catch the fish...', 'Have you seen the watchtower? You can spot the whole river from up there.']);
    this.npc('Worker_m', 'Bram the Smith', 'smith', s.x - 7, s.z + 20, ['Dented your hull? Moor near any dock and press R to repair it.', 'A red speedboat outruns anything — if you can steer it.'], { roam: 5, pose: 'idle' });
    this.npc('Casual2', 'Tobin', 'villager', s.x + 8, s.z - 6, ["They say a longboat from the old raiders still floats in Smuggler's Cove, far to the south.", 'Deer come down to drink at dawn.'], { roam: 16 });
    this.npc('Worker_f', 'Mara', 'villager', s.x - 2, s.z - 13, ['Fresh apples! Well... painted ones. Business is slow.', 'Follow the riverside trail north and you will reach the old mill bridge.'], { roam: 2 });
  }

  private hamlet() {
    const s = SITES[1];
    this.place('House_1', s.x - 14, s.z - 8, 1.1, 7.5);
    this.place('House_3', s.x - 6, s.z + 16, 2.5, 5);
    this.place('Sawmill', s.x - 12, s.z + 4, Math.PI / 2, 6.5);
    this.place('House_4', s.x + 2, s.z - 17, 0.4, 3.2);
    for (let i = 0; i < 6; i++) this.place(i % 2 ? 'Barrel' : 'Crate', s.x + 8 + (i % 2) * 1.3, s.z + 4 + i * 1.1, i * 0.7, 1, 'circle');
    this.chimneys.push(new THREE.Vector3(s.x - 14, ground(s.x - 14, s.z - 8) + 7.5, s.z - 8));
    this.fire(s.x + 3, s.z - 2);
    const z = 196;
    this.deck(bank(z, -1, 3.5), z, bank(z, -1, -11), z, 3.4, () => 0.8);
    this.moorings.push({ spec: 'fishing', x: bank(z, -1, -9), z: z + 5, heading: 0, key: 'fish1' });
    this.moorings.push({ spec: 'row', x: bank(z, -1, -6), z: z - 7, heading: 2.5, key: 'row3' });
    const marla = this.npc('Worker_f', 'Fisher Marla', 'fisher', bank(z, -1, -9.5), z - 0.6, [
      'Catch me two fish and I will pay you well. Stand at the water or sit in a boat, then press F.',
      'Big ones hide in the deep lake near Lantern Isle.',
    ], { roam: 0, face: Math.PI / 2, pose: 'fishidle' });
    const rod = spawn('FishingRod_Lvl2', { h: 2.4 });
    rod.position.set(0.18, 0.75, 0.25);
    rod.rotation.x = 0.9;
    marla.ch.root.add(rod);
    this.npc('Farmer', 'Old Pip', 'villager', s.x + 1, s.z + 7, ['I saw something glinting behind Whisper Falls, upriver on this side.', 'Storms make the sailboat fly. Foolish, but fun.'], { roam: 8 });
    this.npc('Beach', 'Sunny', 'villager', s.x - 2, s.z - 6, ['The water is lovely. Hold Shift to swim faster.'], { roam: 10 });
  }

  private harbour() {
    const s = SITES[2];
    this.place('Inn', s.x + 16, s.z - 12, -Math.PI / 2, 9);
    this.place('House_2', s.x + 18, s.z + 10, -Math.PI / 2 - 0.2, 7.6);
    this.place('Mill', s.x + 6, s.z + 28, -2.4, 11);
    this.place('MarketStand_1', s.x - 2, s.z - 18, -0.2, 3);
    this.chimneys.push(new THREE.Vector3(s.x + 16, ground(s.x + 16, s.z - 12) + 9, s.z - 12));
    for (let i = 0; i < 14; i++) this.place(i % 3 ? 'Crate' : 'Barrel', s.x - 8 + (i % 5) * 1.4, s.z + 8 + Math.floor(i / 5) * 1.4, i, i % 3 ? 1.2 : 1.3, 'circle');
    for (const z of [396, 420, 448]) {
      this.deck(bank(z, 1, 4), z, bank(z, 1, -13), z, 3.6, () => 0.9);
    }
    this.deck(bank(404, 1, 3), 396, bank(444, 1, 3), 448, 4, () => 0.9, true);
    this.moorings.push({ spec: 'sail', x: bank(408, 1, -10), z: 408, heading: -Math.PI / 2, key: 'sail1' });
    this.moorings.push({ spec: 'fishing', x: bank(433, 1, -9), z: 433, heading: -Math.PI / 2, key: 'fish2' });
    this.moorings.push({ spec: 'motor', x: bank(389, 1, -8), z: 388, heading: Math.PI, key: 'motor2' });
    const ship = spawn('Sail_ship', { len: 22 });
    const sx = bank(475, 1, -12), sz = 478;
    ship.position.set(sx, -1.2, sz);
    this.scene.add(ship);
    this.floaters.push({ o: ship, x: sx, z: sz, drift: false, y: -1.2 });
    addCollider({ x: sx, z: sz, r: 0, hx: 3.2, hz: 9.5, rot: 0, y0: -3, y1: 6, boat: true });
    this.fire(s.x + 2, s.z - 2);
    this.npc('Worker_m', 'Harbourmaster Finn', 'villager', s.x - 4, s.z + 2, ['Ships from everywhere dock at Southwind.', "South of here, across the water, lies a cove smugglers once used."], { roam: 6 });
    this.npc('Casual2', 'Jo', 'villager', bank(420, 1, -9), 420, ['Quiet. You will scare the fish.'], { roam: 0, pose: 'fishidle', face: -Math.PI / 2 });
    this.npc('Casual_f', 'Nell', 'villager', s.x + 6, s.z - 8, ['The map (M) lets you drop a waypoint anywhere. Very handy.'], { roam: 12 });
    this.npc('Beach', 'Rafa', 'villager', s.x, s.z + 16, ['I swim to Lantern Isle every morning.'], { roam: 10 });
  }

  /** arched timber bridge at the old mill, with navigable centre span */
  private roadNetwork() {
    // Crowned, continuous road ribbon. The terrain itself is leveled around this
    // corridor, so the roadway follows a smoothed grade instead of local bumps.
    const roadSegments = 500;
    const roadPositions: number[] = [];
    const roadColors: number[] = [];
    const roadIndices: number[] = [];
    const roadGeometry = new THREE.BufferGeometry();
    for (let i = 0; i <= roadSegments; i++) {
      const z = -500 + i * (1000 / roadSegments);
      const gravel = z < -390 || (z > 240 && z < 410);
      for (const lateral of [-ROAD_SHOULDER_EDGE, -ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, ROAD_SHOULDER_EDGE]) {
        const point = roadPoint(z, lateral);
        const shoulder = Math.abs(lateral) > ROAD_HALF_WIDTH;
        roadPositions.push(point.x, ground(point.x, point.z) + (shoulder ? 0.02 : 0.10), point.z);
        const color = shoulder ? new THREE.Color(gravel ? '#77705f' : '#8b7d68') : new THREE.Color(gravel ? '#8b806d' : '#20252a');
        roadColors.push(color.r, color.g, color.b);
      }
      if (i < roadSegments) {
        const a = i * 4;
        for (let band = 0; band < 3; band++) {
          const next = a + 4;
          roadIndices.push(a + band, next + band, next + band + 1, a + band, next + band + 1, a + band + 1);
        }
      }
    }
    roadGeometry.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeometry.setAttribute('color', new THREE.Float32BufferAttribute(roadColors, 3));
    roadGeometry.setIndex(roadIndices);
    roadGeometry.computeVertexNormals();
    const roadMesh = new THREE.Mesh(roadGeometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }));
    roadMesh.receiveShadow = true;
    this.scene.add(roadMesh);
    for (const bay of ROAD_VEHICLE_BAYS) this.roadsideBay(bay.z, bay.side);

    const point3 = (x: number, z: number) => new THREE.Vector3(x, 0, z);
    const hotelStart = roadPoint(HOTEL.z, -ROAD_HALF_WIDTH);
    this.accessRoad([
      point3(hotelStart.x, hotelStart.z),
      point3(roadPoint(HOTEL.z, -16).x, roadPoint(HOTEL.z, -16).z),
      point3(HOTEL.x + 27, HOTEL.z + 8),
      point3(HOTEL.x + 17, HOTEL.z),
    ]);
    const village = SITES[0];
    const villageStart = roadPoint(village.z, -ROAD_HALF_WIDTH);
    const villageTurn = roadPoint(village.z, -17);
    this.accessRoad([
      point3(villageStart.x, villageStart.z),
      point3(villageTurn.x, villageTurn.z),
      point3(village.x + 55, village.z + 22),
      point3(village.x + 43, village.z + 20),
    ]);
    const restaurantStart = roadPoint(RESTAURANT.z, -ROAD_HALF_WIDTH);
    const restaurantTurn = roadPoint(RESTAURANT.z, -15);
    this.accessRoad([
      point3(restaurantStart.x, restaurantStart.z),
      point3(restaurantTurn.x, restaurantTurn.z),
      point3(RESTAURANT.x + 45, RESTAURANT.z + 10),
      point3(RESTAURANT.x + 35, RESTAURANT.z + 8),
    ]);
    const ranger = SITES[3];
    const rangerStart = roadPoint(ranger.z, -ROAD_HALF_WIDTH);
    const rangerTurn = roadPoint(ranger.z, -16);
    this.accessRoad([
      point3(rangerStart.x, rangerStart.z),
      point3(rangerTurn.x, rangerTurn.z),
      point3(ranger.x + 33, ranger.z + 11),
      point3(ranger.x + 23, ranger.z + 8),
    ]);
    const harbour = SITES[2];
    const harbourStart = roadPoint(harbour.z, -ROAD_HALF_WIDTH);
    const harbourTurn = roadPoint(harbour.z, -15);
    this.accessRoad([
      point3(harbourStart.x, harbourStart.z),
      point3(harbourTurn.x, harbourTurn.z),
      point3(harbour.x + 52, harbour.z + 15),
      point3(harbour.x + 42, harbour.z + 12),
    ]);

    const linePositions: number[] = [];
    for (let z = -490; z <= 490; z += 18) {
      for (const lateral of [-0.08, 0.08]) {
        const start = roadPoint(z - 5, lateral);
        const end = roadPoint(z + 5, lateral);
        linePositions.push(start.x, ground(start.x, start.z) + 0.16, start.z, end.x, ground(end.x, end.z) + 0.16, end.z);
      }
    }
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    const lines = new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial({ color: '#e8d99b' }));
    this.scene.add(lines);

    const busStart = roadPoint(-480);
    this.lazyPlace('local_bus', busStart.x, busStart.z, busStart.heading, 4.2);

    const dustPositions = new Float32Array(36 * 3);
    const dust = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.PointsMaterial({ color: '#b8a37a', size: 0.32, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    dust.geometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    this.scene.add(dust);
    this.roadDust = dust;

    for (let z = -450; z <= 450; z += 45) {
      for (const side of [-1, 1]) {
        const point = roadPoint(z, side * (10.5 + (hash(Math.round(z), 11) - 0.5) * 3));
        const x = point.x;
        const pz = point.z;
        if (SITES.some((s) => Math.hypot(x - s.x, pz - s.z) < s.r + 8)) continue;
        const kind = z % 135 === 0 ? 'Flower_4_Group' : z % 90 === 0 ? 'Bush_Common_Flowers' : z % 180 === 0 ? 'Pine_2' : 'CommonTree_2';
        const h = kind.startsWith('Pine') ? 7 : kind.startsWith('Common') ? 6 : 1.2;
        const o = spawn(kind, { h, shadow: kind.startsWith('Pine') || kind.startsWith('Common') });
        o.position.set(x, ground(x, pz), pz);
        o.rotation.y = hash(Math.round(z), side + 20) * Math.PI * 2;
        this.statics.add(o);
        this.cullList.push({ o, x, z: pz, r: h * 1.5 });
      }

      if (z % 90 === 0) {
        for (const side of [-1, 1]) {
          const point = roadPoint(z, side * 7.5);
          const x = point.x, pz = point.z;
          if (SITES.some((s) => Math.hypot(x - s.x, pz - s.z) < s.r + 10)) continue;
          const y = ground(x, pz);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.8, 8), new THREE.MeshStandardMaterial({ color: '#252a2f', roughness: 0.35, metalness: 0.7 }));
          pole.position.set(x, y + 2.4, pz);
          pole.castShadow = true;
          this.statics.add(pole);
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshStandardMaterial({ color: '#fff2be', emissive: '#ffc66b', emissiveIntensity: 1.8 }));
          lamp.position.set(x, y + 4.82, pz);
          this.statics.add(lamp);
          if (this.lamps.length < 14) {
            const light = new THREE.PointLight('#ffd695', 0, 18, 1.8);
            light.position.set(x, y + 4.7, pz);
            this.scene.add(light);
            this.lamps.push(light);
          }
        }
      }
    }

    for (let z = -450; z <= 450; z += 30) {
      if (ROAD_VEHICLE_BAYS.some((bay) => Math.abs(z - bay.z) < 10)) continue;
      for (const side of [-1, 1]) {
        const point = roadPoint(z, side * (ROAD_SHOULDER_EDGE + 0.45));
        if (SITES.some((s) => Math.hypot(point.x - s.x, point.z - s.z) < s.r + 5)) continue;
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.08, 0.72, 8),
          new THREE.MeshStandardMaterial({ color: '#e5e0d2', roughness: 0.62, metalness: 0.2 }),
        );
        post.position.set(point.x, ground(point.x, point.z) + 0.36, point.z);
        post.castShadow = true;
        this.statics.add(post);
        const reflector = new THREE.Mesh(
          new THREE.BoxGeometry(0.13, 0.16, 0.06),
          new THREE.MeshStandardMaterial({ color: '#f5cb68', emissive: '#d99b37', emissiveIntensity: 0.55, roughness: 0.4 }),
        );
        reflector.position.set(point.x, ground(point.x, point.z) + 0.48, point.z);
        this.statics.add(reflector);
      }
    }

    for (let z = -480; z <= 480; z += 120) {
      const point = roadPoint(z, -9);
      const x = point.x, pz = point.z;
      const sign = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8), new THREE.MeshStandardMaterial({ color: '#5a5a50', metalness: 0.3, roughness: 0.7 }));
      post.position.y = 1.1;
      const board = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 0.12), new THREE.MeshStandardMaterial({ color: '#165a3a', roughness: 0.55 }));
      board.position.y = 2.3;
      sign.add(post, board);
      sign.position.set(x, ground(x, pz), pz);
      sign.rotation.y = point.heading + Math.PI;
      sign.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
      this.statics.add(sign);
    }

    for (const z of this.roadStops) {
      const point = roadPoint(z, -10);
      const shelter = new THREE.Group();
      const shelterMat = new THREE.MeshStandardMaterial({ color: '#b8c1b8', roughness: 0.42, metalness: 0.35 });
      const roof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.18, 3.2), shelterMat);
      roof.position.y = 3.2;
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.18, 0.7), new THREE.MeshStandardMaterial({ color: '#5b3d25', roughness: 0.72 }));
      bench.position.set(-0.4, 0.65, 0.25);
      shelter.add(roof, bench);
      for (const x of [-3.2, 3.2]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.2, 8), shelterMat);
        post.position.set(x, 1.6, -1.1);
        shelter.add(post);
      }
      shelter.position.set(point.x, ground(point.x, point.z), point.z);
      shelter.rotation.y = point.heading + Math.PI / 2;
      this.statics.add(shelter);

      const marker = roadPoint(z, -6.4);
      const stopPole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.07, 2.1, 8),
        new THREE.MeshStandardMaterial({ color: '#555b5e', metalness: 0.55, roughness: 0.48 }),
      );
      stopPole.position.set(marker.x, ground(marker.x, marker.z) + 1.05, marker.z);
      const stopBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.72, 0.08),
        new THREE.MeshStandardMaterial({ color: '#155b86', roughness: 0.46, metalness: 0.08 }),
      );
      stopBoard.position.set(marker.x, ground(marker.x, marker.z) + 2.35, marker.z);
      stopBoard.rotation.y = point.heading + Math.PI;
      this.statics.add(stopPole, stopBoard);
    }

    for (const z of [-330, -210, 90, 310]) {
      for (let i = 0; i < 3; i++) {
        const point = roadPoint(z + (i - 1) * 0.8, (i - 1) * 2.2);
        const patch = new THREE.Mesh(
          new THREE.CircleGeometry(0.8 + i * 0.35, 12),
          new THREE.MeshStandardMaterial({ color: i === 1 ? '#303236' : '#454842', roughness: 0.96, metalness: 0 }),
        );
        patch.rotation.x = -Math.PI / 2;
        patch.position.set(point.x, ground(point.x, point.z) + 0.13, point.z);
        patch.receiveShadow = true;
        this.scene.add(patch);
      }
    }

    for (const z of [-140, 260]) {
      const point = roadPoint(z);
      const bump = new THREE.Mesh(
        new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2, 0.12, 0.45),
        new THREE.MeshStandardMaterial({ color: '#c9b85e', roughness: 0.78, metalness: 0 }),
      );
      bump.position.set(point.x, ground(point.x, point.z) + 0.11, point.z);
      bump.rotation.y = point.heading;
      bump.receiveShadow = true;
      this.scene.add(bump);
    }
  }

  private lazyPlace(name: string, x: number, z: number, rotation: number, height: number) {
    this.pendingPremium.push({ name, x, z, rotation, height });
  }

  private installLocalBus(x: number, z: number, rotation: number, height: number) {
    const bus = spawn('local_bus', { h: height, shadow: true });
    bus.position.set(x, ground(x, z) + 0.15, z);
    bus.rotation.y = rotation;
    bus.rotation.order = 'YXZ';
    this.scene.add(bus);
    this.roadBus = bus;
    this.roadBusWheels = [];
    this.roadBusBrakeLights = [];

    for (const wheelZ of [-2.9, 2.85]) {
      for (const wheelX of [-1.18, 1.18]) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.62, 0.62, 0.34, 16),
          new THREE.MeshStandardMaterial({ color: '#17191b', roughness: 0.78, metalness: 0.08 }),
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wheelX, 0.82, wheelZ);
        wheel.castShadow = true;
        bus.add(wheel);
        this.roadBusWheels.push(wheel);
      }
    }
    this.roadBusHeadlight = new THREE.SpotLight('#fff1cf', 0, 42, Math.PI / 7, 0.55, 1.1);
    this.roadBusHeadlight.position.set(0, 2.1, 4.2);
    this.roadBusHeadlight.target.position.set(0, 0.2, 14);
    bus.add(this.roadBusHeadlight, this.roadBusHeadlight.target);
    for (const brakeX of [-1.05, 1.05]) {
      const brake = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#7a1010', emissive: '#a80000', emissiveIntensity: 0.18, roughness: 0.35 }),
      );
      brake.position.set(brakeX, 1.82, -4.48);
      bus.add(brake);
      this.roadBusBrakeLights.push(brake);
    }
  }

  private addAnimatedFire(x: number, z: number, height: number) {
    const fire = animated('animated_fire', height);
    fire.root.position.set(x, ground(x, z), z);
    fire.root.rotation.y = hash(Math.round(x), Math.round(z)) * Math.PI * 2;
    this.scene.add(fire.root);
    this.animatedFires.push(fire);
    this.cullList.push({ o: fire.root, x, z, r: height * 1.8 });
  }

  private premiumRoadVehicles() {
    for (const bay of ROAD_VEHICLE_BAYS) {
      const point = roadPoint(bay.z, bay.side * 13.2);
      const rotation = point.heading + (bay.z > 0 ? Math.PI : 0);
      void this.lazyPlace(bay.model, point.x, point.z, rotation, bay.height);
    }

    const ranger = SITES[3];
    void this.lazyPlace('animated_fire', ranger.x + 10, ranger.z + 7, 0, 2.4);
  }

  private bridge() {
    const z = -60;
    const rx = riverX(z), w = riverHalf(z);
    const x0 = rx - w - 13, x1 = rx + w + 13;
    const h0 = ground(x0, z) + 0.15, h1 = ground(x1, z) + 0.15;
    const prof = (t: number) => h0 + (h1 - h0) * t + Math.sin(Math.PI * clamp(t)) * 4.4;
    this.deck(x0, z, x1, z, 4.6, prof);
    for (const t of [0.3, 0.7]) {
      const px = x0 + (x1 - x0) * t;
      for (const dz of [-1.7, 1.7]) {
        const post = spawn('WoodLog_Moss', { len: prof(t) + 5 });
        post.rotation.x = -Math.PI / 2;
        post.position.set(px, -4.5, z + dz);
        this.statics.add(post);
      }
      addCollider({ x: px, z, r: 0, hx: 0.7, hz: 2.3, rot: 0, y0: -5, y1: prof(t) - 1.2, boat: true });
    }
    // railings
    const rail = (side: number) => {
      const n = 18;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const o = spawn('Fence', { h: 1 });
        const s = o.userData.size as THREE.Vector3;
        const segLen = (x1 - x0) / n;
        o.scale.x = segLen / s.x;
        o.position.set(x0 + (x1 - x0) * t, prof(t), z + side * 2.2);
        o.rotation.order = 'ZYX';
        o.rotation.z = Math.atan2(prof((i + 1) / n) - prof(i / n), segLen);
        this.statics.add(o);
        this.cullList.push({ o, x: o.position.x, z: o.position.z, r: 4 });
        if (t > 0.04 && t < 0.96) addCollider({ x: o.position.x, z: o.position.z, r: 0, hx: segLen / 2, hz: 0.12, rot: 0, y0: prof(t) - 0.3, y1: prof(t) + 1.1 });
      }
    };
    rail(-1);
    rail(1);
    const m = SITES[5];
    this.place('Mill', m.x - 5, m.z - 5, 1.9, 12);
    this.place('House_3', m.x - 6, m.z + 12, 1.4, 5.2);
    this.place('Cart', m.x + 6, m.z - 8, 0.4, 1.8);
    this.npc('Casual2', 'Miller Osric', 'villager', m.x + 4, m.z + 3, ['Mind the piers if you row under my bridge.', 'Upriver the banks grow wild. Find Whisper Falls, then keep going to the Headwaters.'], { roam: 7 });
  }

  private landmarks() {
    const c = SITES[3];
    this.place('Tent', c.x + 4, c.z - 4, -0.8, 3.4);
    this.place('Backpack', c.x - 2, c.z - 4, 1, 0.8, 'none');
    for (let i = 0; i < 4; i++) this.place('WoodLog_Moss', c.x - 2 + Math.cos(i * 2.1) * 4, c.z + 2 + Math.sin(i * 2.1) * 4, i * 2.1, 0.55, 'circle');
    this.fire(c.x - 2, c.z + 2);
    this.npc('Adventurer', 'Ranger Ash', 'ranger', c.x - 5, c.z + 1, ['You found my camp. Few wander this deep into the pines.', 'The crystals glow brighter at night.'], { roam: 4 });

    const t = SITES[4];
    this.place('Watchtower', t.x, t.z, 0, 14, 0.7);
    this.place('Crate', t.x + 4, t.z + 2, 0.5, 1, 'circle');

    // raft hidden at the falls, longboat in the cove
    this.moorings.push({ spec: 'raft', x: FALLS.poolX + 4, z: FALLS.z + 9, heading: Math.PI / 2, key: 'raft1' });
    this.moorings.push({ spec: 'viking', x: bank(538, -1, -8), z: 538, heading: 2.8, key: 'viking1' });
    const cx = bank(528, -1, 7);
    this.place('Tent', cx - 3, 520, 1.2, 2.8);
    for (let i = 0; i < 6; i++) this.place(i % 2 ? 'Barrel' : 'Crate', cx + (i % 3) * 1.4, 531 + Math.floor(i / 3) * 1.4, i, 1.1, 'circle');
    this.fire(cx + 1, 525);
    const isle = ISLANDS[0];
    this.place('Gazebo', isle.x, isle.z, 0, 4.5, 'none');
    this.fire(isle.x + 4, isle.z + 3);

    // floating debris and race buoys drift with the water
    for (let i = 0; i < 26; i++) {
      const z = -480 + hash(i, 77) * 950;
      const x = riverX(z) + (hash(i, 78) - 0.5) * riverHalf(z) * 1.4;
      if (ground(x, z) > -1) continue;
      const o = spawn(i % 3 === 0 ? 'Barrel' : i % 3 === 1 ? 'WoodLog_Moss' : 'Crate', { h: i % 3 === 1 ? 0.55 : 0.8 });
      this.scene.add(o);
      this.floaters.push({ o, x, z, drift: true, y: -0.3 });
    }
  }

  private fire(x: number, z: number) {
    this.place('Bonfire_Lit', x, z, 0, 1.1, 'circle');
    const y = ground(x, z) + 1.2;
    this.fires.push(new THREE.Vector3(x, y - 0.4, z));
    if (this.lamps.length < 4) {
      const l = new THREE.PointLight('#ff9040', 0, 26, 1.7);
      l.position.set(x, y + 0.6, z);
      this.scene.add(l);
      this.lamps.push(l);
    }
  }

  private collectibles() {
    let id = 0;
    const coin = (x: number, z: number, y?: number) => this.pickup('c' + id++, 'coin', x, z, y);
    // trails of coins along paths and river
    for (const z of [95, 104, 113]) coin(bank(z, 1, 12), z);
    for (const z of [-20, -32, -44]) coin(bank(z, 1, 12), z);
    for (const z of [160, 170, 180]) coin(riverX(z), z, 0.7);
    for (const z of [310, 325, 340]) coin(riverX(z) - 6, z, 0.7);
    for (const z of [-150, -166, -182]) coin(riverX(z) - 10, z, 0.7);
    for (const z of [-360, -376, -392]) coin(riverX(z) + 5, z, 0.7);
    for (const z of [260, 280]) coin(bank(z, -1, 10), z);
    coin(riverX(-60), -60);
    for (const t of [0, 1, 2]) coin(SITES[4].x - 8 - t * 7, SITES[4].z + 6 + t * 4);
    coin(ISLANDS[1].x, ISLANDS[1].z);
    coin(ISLANDS[2].x, ISLANDS[2].z);

    this.pickup('k1', 'crystal', ISLANDS[0].x - 5, ISLANDS[0].z - 6);
    this.pickup('k2', 'crystal', ISLANDS[3].x, ISLANDS[3].z);
    this.pickup('k3', 'crystal', FALLS.poolX - 11, FALLS.z - 13);
    this.pickup('k4', 'crystal', SITES[3].x + 22, SITES[3].z - 18);
    this.pickup('k5', 'crystal', SITES[4].x + 9, SITES[4].z - 7);
    this.pickup('k6', 'crystal', bank(-545, 1, 6), -545);
    this.pickup('k7', 'crystal', bank(512, -1, 24), 512);

    this.pickup('falls', 'chest', FALLS.poolX - 13, FALLS.z + 11);
    this.pickup('head', 'chest', bank(-560, -1, 7), -560);
    this.pickup('cove', 'chest', bank(525, -1, 13), 525);
    this.pickup('tower', 'chest', SITES[4].x - 4, SITES[4].z - 6);
  }

  private wildlife() {
    const spots: [string, number, number, number][] = [
      ['Deer', SITES[3].x - 20, SITES[3].z + 25, 2], ['Deer', SITES[3].x - 26, SITES[3].z + 30, 1.8],
      ['Stag', bank(-130, -1, 35), -130, 2.5], ['Deer', bank(30, -1, 30), 30, 1.9], ['Deer', bank(42, -1, 36), 42, 1.7],
      ['Fox', bank(120, 1, 40), 120, 0.9], ['Stag', bank(330, -1, 40), 330, 2.4], ['Fox', bank(-400, -1, 25), -400, 0.9],
      ['Wolf', EVEREST_BASE.x - 24, EVEREST_BASE.z + 18, 1.3],
      ['Wolf', EVEREST_BASE.x - 34, EVEREST_BASE.z + 26, 1.3],
    ];
    for (const [m, x, z, h] of spots) {
      const a = animal(m, h);
      a.root.position.set(x, ground(x, z), z);
      this.scene.add(a.root);
      this.animals.push({ a, x, z, home: new THREE.Vector2(x, z), tx: x, tz: z, wait: Math.random() * 5, flee: 0, species: m.toLowerCase() });
    }
  }

  update(dt: number, t: number, focus: THREE.Vector3, night: number, viewDist: number, lanternLit = false) {
    this.wolfThreat = false;
    this.premiumLoadTimer -= dt;
    if (this.premiumLoadTimer <= 0 && !this.premiumLoadBusy) {
      let nearestIndex = -1;
      let nearestDistance = 180;
      for (let i = 0; i < this.pendingPremium.length; i++) {
        const item = this.pendingPremium[i];
        const distance = Math.hypot(item.x - focus.x, item.z - focus.z);
        if (distance < nearestDistance) {
          nearestIndex = i;
          nearestDistance = distance;
        }
      }
      if (nearestIndex >= 0) {
        const item = this.pendingPremium.splice(nearestIndex, 1)[0];
        this.premiumLoadTimer = 8;
        this.premiumLoadBusy = true;
        this.premiumLoadQueue = this.premiumLoadQueue.then(async () => {
          try {
            if (await loadPremium(item.name)) {
              if (item.name === 'animated_fire') this.addAnimatedFire(item.x, item.z, item.height);
              else if (item.name === 'local_bus') this.installLocalBus(item.x, item.z, item.rotation, item.height);
              else this.place(item.name, item.x, item.z, item.rotation, item.height, 0.82);
            }
          } finally {
            this.premiumLoadBusy = false;
            this.premiumLoadTimer = Math.max(this.premiumLoadTimer, 8);
          }
        }).catch((error: unknown) => {
          console.error('Premium asset placement failed', item.name, error);
        });
      }
    }
    for (const fire of this.animatedFires) {
      fire.root.visible = Math.hypot(fire.root.position.x - focus.x, fire.root.position.z - focus.z) < viewDist * 0.8;
      if (fire.root.visible) fire.mixer?.update(dt);
    }
    if (this.roadBus) {
      let targetSpeed = 7.2;
      if (this.roadBusTurnTimer > 0) targetSpeed = 0;
      const zNext = this.roadBusT;
      const direction = this.roadBusDirection;
      const ahead = roadPoint(zNext + direction * 4);
      const behind = roadPoint(zNext - direction * 4);
      const headingDelta = Math.atan2(Math.sin(ahead.heading - behind.heading), Math.cos(ahead.heading - behind.heading));
      const curvature = Math.abs(headingDelta) / 8;
      const grade = Math.abs(ground(ahead.x, ahead.z) - ground(behind.x, behind.z)) / 8;
      targetSpeed = Math.min(targetSpeed, Math.sqrt(0.9 / Math.max(curvature, 0.001)));
      targetSpeed *= 1 - clamp(grade * 0.35, 0, 0.3);

      const stopIndex = this.roadStops.findIndex((stop) => {
        const dz = (stop - zNext) * direction;
        return dz > -2 && dz < 18;
      });
      if (stopIndex >= 0) {
        if (stopIndex !== this.roadBusStopIndex) {
          targetSpeed = Math.min(targetSpeed, 1.8);
          if (this.roadStops[stopIndex] - zNext < 2.2) {
            targetSpeed = 0;
            this.roadBusStopIndex = stopIndex;
            this.roadBusStopUntil = t + 6;
          }
        }
      }
      if (this.roadBusStopIndex >= 0) {
        if (t < this.roadBusStopUntil) targetSpeed = 0;
        else if ((zNext - this.roadStops[this.roadBusStopIndex]) * direction > 8) this.roadBusStopIndex = -1;
      }

      const laneOffset = -1.25;
      const busPathPoint = roadPoint(zNext, laneOffset);
      for (const npc of this.npcs) {
        const dx = npc.ch.root.position.x - busPathPoint.x;
        const dz = (npc.ch.root.position.z - busPathPoint.z) * direction;
        if (dz > 0 && dz < 9 && Math.abs(dx) < 3.2) targetSpeed = Math.min(targetSpeed, 1);
      }
      this.roadBusSpeed += (targetSpeed - this.roadBusSpeed) * Math.min(1, dt * (targetSpeed < this.roadBusSpeed ? 2.4 : 0.9));
      this.roadBusT += dt * this.roadBusSpeed * direction * Math.cos(roadPoint(zNext).heading);
      if (this.roadBusT >= 480) {
        this.roadBusT = 480;
        this.roadBusDirection = -1;
        this.roadBusSpeed = 0;
        this.roadBusTurnTimer = 2.2;
      } else if (this.roadBusT <= -480) {
        this.roadBusT = -480;
        this.roadBusDirection = 1;
        this.roadBusSpeed = 0;
        this.roadBusTurnTimer = 2.2;
      }
      const z = this.roadBusT;
      const roadPointAtBus = roadPoint(z, laneOffset);
      const x = roadPointAtBus.x;
      const worldZ = roadPointAtBus.z;
      const roadHeight = (px: number, pz: number) => {
        let h = ground(px, pz);
        for (const potholeZ of ROAD_POTHOLE_ZS) {
          const d = Math.abs(pz - potholeZ);
          if (d < 1.4) h -= (1 - d / 1.4) * 0.34;
        }
        for (const bumpZ of ROAD_SPEED_BUMP_ZS) {
          const d = Math.abs(pz - bumpZ);
          if (d < 1.8) h += (1 - d / 1.8) * 0.22;
        }
        return h;
      };
      const wheelOffsets = [[-1.18, -2.9], [1.18, -2.9], [-1.18, 2.85], [1.18, 2.85]];
      const desiredHeading = roadPointAtBus.heading + (this.roadBusDirection < 0 ? Math.PI : 0);
      const bodyCos = Math.cos(desiredHeading), bodySin = Math.sin(desiredHeading);
      const wheelPositions = wheelOffsets.map(([wheelX, wheelZ]) => ({
        x: x + wheelX * bodyCos + wheelZ * bodySin,
        z: worldZ - wheelX * bodySin + wheelZ * bodyCos,
      }));
      const wheelContacts = wheelPositions.map(({ x: wheelX, z: wheelZ }) => roadHeight(wheelX, wheelZ));
      const rearHeight = (wheelContacts[0] + wheelContacts[1]) * 0.5;
      const frontHeight = (wheelContacts[2] + wheelContacts[3]) * 0.5;
      const busHeight = (rearHeight + frontHeight) * 0.5;
      const pitch = Math.atan2(rearHeight - frontHeight, 5.75);
      const leftHeight = (wheelContacts[0] + wheelContacts[2]) * 0.5;
      const rightHeight = (wheelContacts[1] + wheelContacts[3]) * 0.5;
      const roll = Math.atan2(rightHeight - leftHeight, 2.36);
      this.roadBus.position.set(x, busHeight + 0.15, worldZ);
      if (this.roadBusTurnTimer > 0) {
        const remaining = this.roadBusTurnTimer;
        const delta = Math.atan2(Math.sin(desiredHeading - this.roadBus.rotation.y), Math.cos(desiredHeading - this.roadBus.rotation.y));
        this.roadBus.rotation.y += delta * Math.min(1, dt / remaining);
        this.roadBusTurnTimer = Math.max(0, remaining - dt);
        if (this.roadBusTurnTimer === 0) this.roadBus.rotation.y = desiredHeading;
      } else {
        this.roadBus.rotation.y = desiredHeading;
      }
      this.roadBus.rotation.x = pitch;
      this.roadBus.rotation.z = roll;
      this.roadBus.visible = Math.hypot(x - focus.x, worldZ - focus.z) < viewDist * 0.9;

      for (let i = 0; i < this.roadBusWheels.length; i++) {
        const wheel = this.roadBusWheels[i];
        const contact = wheelContacts[i];
        wheel.position.y = contact - busHeight + 0.62;
        wheel.rotation.x += dt * this.roadBusSpeed * this.roadBusDirection * 1.4;
      }
      if (this.roadBusHeadlight) this.roadBusHeadlight.intensity = night > 0.45 ? 45 : 0;
      for (const brake of this.roadBusBrakeLights) {
        const mat = brake.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = targetSpeed < this.roadBusSpeed - 0.2 ? 2.8 : 0.18;
      }
      if (this.roadDust) {
        const pos = this.roadDust.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const back = i / pos.count;
          const dustPoint = roadPoint(z - direction * back * 9, laneOffset + (hash(i, Math.floor(t * 2)) - 0.5) * (1.8 + back * 2.5));
          const px = dustPoint.x;
          const pz = dustPoint.z;
          pos.setXYZ(i, px, ground(px, pz) + 0.35 + Math.sin(t * 2 + i) * 0.12 + back * 0.7, pz);
        }
        pos.needsUpdate = true;
        this.roadDust.visible = this.roadBus.visible && (night < 0.95);
      }
    }
    this.cullTimer -= dt;
    if (this.cullTimer <= 0) {
      this.cullTimer = 0.2;
      for (const c of this.cullList) c.o.visible = Math.hypot(c.x - focus.x, c.z - focus.z) - c.r < viewDist * 0.8;
    }

    for (const n of this.npcs) {
      const r = n.ch.root;
      const d = Math.hypot(r.position.x - focus.x, r.position.z - focus.z);
      r.visible = d < (n.sight ?? 170);
      if (!r.visible) continue;
      if (n.talking > 0) {
        n.talking -= dt;
        r.rotation.y = Math.atan2(focus.x - r.position.x, focus.z - r.position.z);
        n.ch.play('talk');
      } else if (n.roam > 0) {
        if (n.wait > 0) {
          n.wait -= dt;
          n.ch.play(n.pose);
          if (n.wait <= 0) n.target.set(n.home.x + (Math.random() - 0.5) * n.roam * 2, n.home.y + (Math.random() - 0.5) * n.roam * 2);
        } else {
          const dx = n.target.x - r.position.x, dz = n.target.y - r.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.4 || floorAt(n.target.x, n.target.y, r.position.y) < 0.4) {
            n.wait = 2 + Math.random() * 5;
          } else {
            const p = { x: r.position.x + (dx / dist) * 1.2 * dt, z: r.position.z + (dz / dist) * 1.2 * dt };
            const push = resolve(p, 0.35, r.position.y);
            if (Math.hypot(push.x, push.z) > 0.015 && Math.random() < 0.03) n.wait = 0.5;
            r.position.x = p.x;
            r.position.z = p.z;
            const want = Math.atan2(dx, dz);
            r.rotation.y += Math.atan2(Math.sin(want - r.rotation.y), Math.cos(want - r.rotation.y)) * Math.min(1, dt * 6);
            n.ch.play('walk', 0.25, 0.9);
          }
        }
      } else {
        r.rotation.y = n.face;
        n.ch.play(n.pose);
      }
      if (n.pose !== 'sit') r.position.y = floorAt(r.position.x, r.position.z, r.position.y + 0.5);
      if (d < 110) n.ch.mixer.update(dt);
    }

    for (const an of this.animals) {
      const r = an.a.root;
      const dp = Math.hypot(an.x - focus.x, an.z - focus.z);
      r.visible = dp < 190;
      if (!r.visible) continue;
      const wolf = an.species === 'wolf';
      const alertRadius = night > 0.45 ? 48 : 25;
      const deterred = wolf && lanternLit && dp < 24;
      if (wolf && night > 0.45 && dp < alertRadius && !deterred) this.wolfThreat = true;
      if (wolf) {
        if (deterred || (night <= 0.45 && dp < 34)) {
          if (an.flee <= 0 || Math.hypot(an.tx - an.x, an.tz - an.z) < 1) {
            const ax = (an.x - focus.x) / (dp || 1), az = (an.z - focus.z) / (dp || 1);
            an.tx = an.x + ax * 28; an.tz = an.z + az * 28; an.flee = 4;
          }
        } else if (night > 0.45 && dp < alertRadius && dp > 11) {
          an.tx = focus.x; an.tz = focus.z;
          an.flee = 0;
        } else if (dp < 8 && an.flee <= 0) {
          const ax = (an.x - focus.x) / (dp || 1), az = (an.z - focus.z) / (dp || 1);
          an.tx = an.x + ax * 18; an.tz = an.z + az * 18; an.flee = 3;
        }
      } else if (dp < 13 && an.flee <= 0) {
        an.flee = 3.5;
        const ax = (an.x - focus.x) / (dp || 1), az = (an.z - focus.z) / (dp || 1);
        an.tx = an.x + ax * 30; an.tz = an.z + az * 30;
      }
      an.flee -= dt;
      const dx = an.tx - an.x, dz = an.tz - an.z, d = Math.hypot(dx, dz);
      const approaching = wolf && night > 0.45 && dp < alertRadius && !deterred && dp > 11;
      const speed = an.flee > 0 ? (wolf ? 5.2 : 7) : approaching ? 2.1 : 1.1;
      if (d > 0.5) {
        const p = { x: an.x + (dx / d) * speed * dt, z: an.z + (dz / d) * speed * dt };
        resolve(p, 0.6, r.position.y);
        if (ground(p.x, p.z) > 0.6) { an.x = p.x; an.z = p.z; } else { an.tx = an.home.x; an.tz = an.home.y; }
        const want = Math.atan2(dx, dz);
        r.rotation.y += Math.atan2(Math.sin(want - r.rotation.y), Math.cos(want - r.rotation.y)) * Math.min(1, dt * 5);
        an.a.play(an.flee > 0 ? 'Gallop' : 'Walk');
      } else {
        an.wait -= dt;
        an.a.play(Math.sin(t * 0.3 + an.home.x) > 0 ? 'Eating' : 'Idle');
        if (an.wait <= 0) {
          an.wait = 5 + Math.random() * 8;
          an.tx = an.home.x + (Math.random() - 0.5) * (wolf ? 14 : 22);
          an.tz = an.home.y + (Math.random() - 0.5) * (wolf ? 14 : 22);
        }
      }
      r.position.set(an.x, ground(an.x, an.z), an.z);
      if (dp < 120) an.a.mixer?.update(dt);
    }

    for (const p of this.pickups) {
      if (p.taken) continue;
      const near = Math.hypot(p.x - focus.x, p.z - focus.z) < 150;
      p.obj.visible = near;
      if (near && p.kind !== 'chest') {
        p.obj.rotation.y = t * 2 + p.x;
        p.obj.position.y = p.y + Math.sin(t * 2.4 + p.z) * 0.15;
      }
    }

    for (const f of this.floaters) {
      if (f.drift) {
        f.z += dt * 0.35;
        f.x += riverDX(f.z) * dt * 0.35;
        if (f.z > 500 || ground(f.x, f.z) > -0.5) { f.z = -450 + Math.random() * 100; f.x = riverX(f.z); }
      }
      f.o.position.set(f.x, f.y + Math.sin(t * 1.4 + f.x) * 0.07, f.z);
      f.o.rotation.z = Math.sin(t + f.z) * 0.06;
      if (f.drift) f.o.rotation.y = f.x * 0.1;
      f.o.visible = Math.hypot(f.x - focus.x, f.z - focus.z) < 220;
    }

    for (const l of this.lamps) l.intensity = (14 + Math.sin(t * 13 + l.position.x) * 3 + Math.sin(t * 7.3) * 2) * (0.15 + night);
  }
}
