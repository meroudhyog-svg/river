import * as THREE from 'three';
import { Builder, type Registry, type Zone, type LightAnchor } from './builder';
import { createMaterials, type Materials } from './materials';
import { buildHotel, type HotelParts } from './hotel';
import { buildRestaurant, buildBar, buildOrchard, buildMeadow } from './venues';
import { Wildlife } from './wildlife';
import { Activities } from './activities';
import * as F from './props';
import { spawn } from '../assets';
import { sign } from './materials';
import { HOTEL, RESTAURANT, BAR, ORCHARD, MEADOW, SITES, FALLS, EVEREST_BASE, EVEREST_CAMPS, EVEREST_SUMMIT, MOUNTAIN_PATH, ground, hash, riverX, type Site } from '../terrain';
import type { Game } from '../game';
import type { Water } from '../water';

const LOBBY_Y = 0.12;

/** Everything added on top of the original valley. */
export class Expansion {
  mats: Materials = createMaterials();
  reg: Registry = { hotspots: [], zones: [], lights: [], doors: [], anim: [] };
  sites: Builder[] = [];
  hotel!: HotelParts;
  wildlife!: Wildlife;
  acts: Activities;
  zone: Zone | null = null;
  jukebox = 'bar';
  musicMute = 0;
  hotelCentre = { x: HOTEL.x, z: HOTEL.z };
  scopeTarget = { x: FALLS.poolX - 13, y: 12, z: FALLS.z };
  private pool: THREE.PointLight[] = [];
  private outdoor = new Set<LightAnchor>();
  private lightT = 0;
  private apples: { mesh: THREE.Object3D; t: number }[] = [];
  private icefall = new THREE.Group();

  constructor(private game: Game, lightCount: number) {
    const { scene, world } = game;
    const builder = (s: Site, y: number, radius: number) => {
      const b = new Builder(scene, this.mats, this.reg, s.x, s.h + y, s.z, radius);
      this.sites.push(b);
      return b;
    };
    this.acts = new Activities(game, this);

    const hotel = builder(HOTEL, LOBBY_Y, 34);
    this.hotel = buildHotel(hotel, world);
    buildRestaurant(builder(RESTAURANT, 0.12, 24), world);
    buildBar(builder(BAR, 0.14, 14), world);
    const orchard = builder(ORCHARD, 0.1, 30);
    buildOrchard(orchard, world, (mesh, x, y, z) => {
      const a = { mesh, t: 0 };
      this.apples.push(a);
      this.reg.hotspots.push({ x, y, z, r: 1.5, label: 'Pick an apple', enabled: () => a.t <= 0, run: (acts) => { a.t = 90; mesh.visible = false; acts.pick(); } });
    });
    buildMeadow(builder(MEADOW, 0, 22), world);
    this.villageFeatures(builder(SITES[0], 0, 40));
    this.everest(builder(EVEREST_BASE, 0, 55));
    for (const s of this.sites) s.finish();
    this.buildIcefall();

    for (const l of this.reg.lights)
      if (!this.reg.zones.some((z) => l.x >= z.x0 - 0.5 && l.x <= z.x1 + 0.5 && l.z >= z.z0 - 0.5 && l.z <= z.z1 + 0.5)) this.outdoor.add(l);
    // a fixed pool of lights follows the player, so shaders never recompile
    for (let i = 0; i < lightCount; i++) {
      const p = new THREE.PointLight('#ffc98a', 0, 14, 1.7);
      scene.add(p);
      this.pool.push(p);
    }

    this.acts.addBike(HOTEL.x + 22, HOTEL.z + 9, 0.2);
    this.acts.addBike(HOTEL.x + 23.2, HOTEL.z + 9.2, 0.2);
    this.acts.addBike(SITES[0].x - 14, SITES[0].z - 7, 1.4);
    this.acts.addBike(ORCHARD.x + 4, ORCHARD.z + 8, 2);
    this.acts.addBike(RESTAURANT.x + 11, RESTAURANT.z + 6, 0);

    this.wildlife = new Wildlife(scene, [HOTEL.z + 18, RESTAURANT.z - 22, BAR.z + 14, 85], [
      { x: MEADOW.x, z: MEADOW.z, r: 20 },
      { x: ORCHARD.x + 16, z: ORCHARD.z, r: 14 },
      { x: riverX(-232) + 78, z: HOTEL.z + 42, r: 14 },
    ]);
  }

  private everest(b: Builder) {
    const tent = (x: number, z: number, rot: number) => {
      const o = spawn('Tent', { h: 3.2 });
      o.position.set(...b.world(x, 0, z));
      o.rotation.y = rot;
      b.group.add(o);
      b.solid(x, z, 3.1, 3.1, 0, 3.1, rot);
    };
    for (const [x, z, rot] of [[-8, -2, 0.4], [7, 2, -0.5], [-2, 8, 0.2]]) tent(x, z, rot);
    b.box('slats', -1.5, 0, 5, 1.6, 1.1, 1.2);
    b.box('steel', -1.5, 1.1, 5, 1.6, 0.12, 1.2);
    const pack = spawn('Backpack', { h: 1.2 });
    pack.position.set(...b.world(-1.5, 1.2, 5));
    pack.rotation.y = 0.7;
    b.group.add(pack);
    b.signboard(sign([{ text: 'SAGARMATHA', size: 76, y: 0.38 }, { text: 'EVEREST BASE CAMP · 5,364 m', size: 30, y: 0.72 }], 720, 180, '#f1eadc', '#24333b'), 0, 2.3, -9, 4, 1, 0);
    b.spot(0, 0, -9, 2.7, () => this.acts.climbingKit ? 'Review Everest expedition permits' : 'Review the Everest expedition board', (a) => a.expeditionMenu());
    b.spot(4, 0, 5, 1.7, 'Rest at Everest Base Camp', (a) => a.restAtHighCamp(0));
    b.spot(-5, 0, 5, 1.7, 'Check in at Everest Base Camp', (a) => a.reachCamp(0));

    for (let i = 0; i < EVEREST_CAMPS.length; i++) {
      const site = EVEREST_CAMPS[i];
      const camp = new Builder(b.scene, b.mats, b.reg, site.x, site.h, site.z, 24);
      this.sites.push(camp);
      const tentAt = (x: number, z: number, rot: number) => {
        const o = spawn('Tent', { h: i < 2 ? 3 : 2.8 });
        o.position.set(...camp.world(x, 0, z));
        o.rotation.y = rot;
        camp.group.add(o);
        camp.solid(x, z, 2.8, 2.8, 0, 2.8, rot);
      };
      tentAt(-3, -1, 0.3);
      if (i < 2) tentAt(4, 3, -0.5);
      camp.box('slats', 3, 0, -3, 1.3, 0.8, 0.9);
      camp.box('steel', 3, 0.8, -3, 1.3, 0.1, 0.9);
      for (const x of [-1, 0, 1]) {
        camp.cyl('steel', x * 0.42, 0, 5, 0.17, 0.17, 0.55, 12);
        camp.cyl('black', x * 0.42, 0.55, 5, 0.14, 0.14, 0.06, 12);
      }
      camp.cyl('steel', 8, 0, -4, 0.045, 0.045, 3.6, 8);
      camp.plane('redCloth', 8.7, 2.9, -4, 1, 0.65, 0, 0.08);
      camp.signboard(sign([
        { text: site.name.toUpperCase(), size: 58, y: 0.4 },
        { text: `${site.altitude.toLocaleString()} m · SOUTH COL ROUTE`, size: 24, y: 0.72 },
      ], 700, 160, '#f1eadc', '#24333b'), 0, 2, -7, 3.2, 0.75, 0);
      camp.spot(0, 0, -7, 2.5, `Check in at ${site.name}`, (a) => a.reachCamp(site.stage));
      camp.spot(4, 0, 4, 1.8, `Rest at ${site.name}`, (a) => a.restAtHighCamp(site.stage));
    }

    for (let i = 0; i < MOUNTAIN_PATH.length - 1; i++) {
      const [x0, z0, h0] = MOUNTAIN_PATH[i], [x1, z1, h1] = MOUNTAIN_PATH[i + 1];
      const length = Math.hypot(x1 - x0, z1 - z0);
      const midX = (x0 + x1) / 2, midZ = (z0 + z1) / 2, midY = (h0 + h1) / 2;
      const segment = new Builder(b.scene, b.mats, b.reg, midX, midY, midZ, length / 2 + 14);
      this.sites.push(segment);
      const halfX = (x1 - x0) / 2, halfZ = (z1 - z0) / 2;
      const sideX = (z1 - z0) / length * 1.1;
      const sideZ = -(x1 - x0) / length * 1.1;
      for (const side of [-1, 1])
        segment.rod('redCloth', [-halfX + sideX * side, h0 - midY + 1, -halfZ + sideZ * side], [halfX + sideX * side, h1 - midY + 1, halfZ + sideZ * side], 0.045, 7);
      for (const t of [0.2, 0.8]) {
        const px = -halfX + (x1 - x0) * t, pz = -halfZ + (z1 - z0) * t;
        const py = h0 + (h1 - h0) * t - midY;
        segment.rod('steel', [px, py, pz], [px, py + 1.2, pz], 0.035, 7);
        segment.ball('gold', px, py + 1.2, pz, 0.08, 1, 8);
      }
      if (i === 1) {
        for (const side of [-0.55, 0.55]) {
          segment.rod('steel', [-halfX + side, h0 - midY, -halfZ], [halfX + side, h1 - midY, halfZ], 0.035, 8);
          for (let rung = 1; rung < 9; rung++) {
            const t = rung / 9, px = -halfX + (x1 - x0) * t;
            const pz = -halfZ + (z1 - z0) * t;
            const py = h0 + (h1 - h0) * t - midY;
            segment.rod('steel', [px - 0.55, py, pz], [px + 0.55, py, pz], 0.025, 6);
          }
        }
      }
    }

    const summit = new Builder(b.scene, b.mats, b.reg, EVEREST_SUMMIT.x, EVEREST_SUMMIT.h, EVEREST_SUMMIT.z, 18);
    this.sites.push(summit);
    summit.cyl('steel', 0, 0, 0, 0.035, 0.035, 2.8, 8);
    summit.plane('redCloth', 0.65, 2.35, 0, 1.2, 0.65, 0, 0.08);
    summit.signboard(sign([
      { text: 'MOUNT EVEREST', size: 58, y: 0.4 },
      { text: '8,848.86 m · SAGARMATHA', size: 25, y: 0.72 },
    ], 650, 160, '#fff3d4', '#36434a'), -2, 1.6, 2, 3.1, 0.75, 0);
    summit.spot(0, 0, 0, 3.5, 'Reach the Mount Everest summit', (a) => a.reachSummit());
  }

  private buildIcefall() {
    const from = EVEREST_BASE, to = EVEREST_CAMPS[0];
    const geometry = new THREE.IcosahedronGeometry(1, 2);
    const material = this.mats.ice.mat;
    const seracs = new THREE.InstancedMesh(geometry, material, 46);
    seracs.castShadow = false;
    seracs.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < seracs.count; i++) {
      const t = 0.15 + hash(i, 17) * 0.72;
      const side = (hash(i, 31) - 0.5) * 13;
      const dx = to.x - from.x, dz = to.z - from.z, len = Math.hypot(dx, dz);
      const x = from.x + dx * t + dz / len * side;
      const z = from.z + dz * t - dx / len * side;
      const h = 1.1 + hash(i, 53) * 2.5;
      dummy.position.set(x, ground(x, z) + h * 0.35, z);
      dummy.rotation.set(hash(i, 67) * 0.3, hash(i, 71) * Math.PI, hash(i, 79) * 0.25);
      dummy.scale.set(0.7 + hash(i, 83) * 0.8, h, 0.7 + hash(i, 89) * 0.8);
      dummy.updateMatrix();
      seracs.setMatrixAt(i, dummy.matrix);
      seracs.setColorAt(i, new THREE.Color().setHSL(0.52 + hash(i, 97) * 0.035, 0.28, 0.67 + hash(i, 101) * 0.16));
    }
    seracs.instanceMatrix.needsUpdate = true;
    this.icefall.add(seracs);
    this.game.scene.add(this.icefall);
  }

  /** give the original village's props something to do */
  private villageFeatures(b: Builder) {
    const s = SITES[0];
    const spot = (dx: number, dz: number, r: number, label: string, run: Parameters<Builder['spot']>[5]) => b.spot(dx, ground(s.x + dx, s.z + dz) - b.oy, dz, r, label, run);
    spot(0, 0, 2.6, 'Toss a coin in the well (1 gold)', (a) => a.wish());
    for (const [dx, dz, rot] of [[-5, 6, 2.4], [6, 5, -2.4]]) b.seat(dx, ground(s.x + dx, s.z + dz) - b.oy, dz, rot, 0.55, 'Sit on the bench', 1.5);
    spot(-6, -8.2, 1.7, 'Buy an apple (4 gold)', (a) => {
      if (this.game.coins < 4) return a.say('Mara', 'Four gold, love. Come back when you have it.');
      this.game.coins -= 4; a.pick();
    });
    spot(28, -14.5, 2.4, 'Ring the bell', (a) => { for (let i = 0; i < 4; i++) { a.sound.note(220, 2.6, 'sine', 0.22, i * 1.1); a.sound.note(553, 1.8, 'sine', 0.08, i * 1.1); } });
    F.flowerBed(b, -18, -7, 1.2, 4);
  }

  get indoors() { return !!this.zone; }

  update(dt: number, t: number, focus: THREE.Vector3, night: number, viewDist: number, water: Water) {
    this.zone = this.reg.zones.find((z) => focus.x > z.x0 && focus.x < z.x1 && focus.z > z.z0 && focus.z < z.z1 && focus.y > z.y0 - 0.8 && focus.y < z.y1) ?? null;
    let near = false;
    for (const s of this.sites) if (s.cull(focus.x, focus.z, viewDist) < 80) near = true;
    for (const d of this.reg.doors) {
      if (d.auto) {
        const open = Math.hypot(d.x - focus.x, d.z - focus.z) < 3.4 && Math.abs(d.y - focus.y) < 1.5;
        if (open !== d.open) {
          d.open = open;
          d.collider.y1 = open ? -999 : d.y1;
          if (open) this.game.sound.note(320, 0.4, 'sine', 0.03);
        }
      }
      d.t += ((d.open ? 1 : 0) - d.t) * Math.min(1, dt * 6);
      const u = d.pivot.userData as { base: number; pos: THREE.Vector3; w: number };
      if (d.kind === 'swing') d.pivot.rotation.y = u.base + d.t * 1.75 * d.dir;
      else d.pivot.position.set(u.pos.x - Math.cos(u.base) * d.dir * d.t * u.w * 0.92, u.pos.y, u.pos.z + Math.sin(u.base) * d.dir * d.t * u.w * 0.92);
    }
    if (near) for (const a of this.reg.anim) a(dt, t, this.game.timeOfDay);
    for (const a of this.apples) if (a.t > 0 && (a.t -= dt) <= 0) a.mesh.visible = true;

    this.lightT -= dt;
    if (this.lightT <= 0) {
      this.lightT = 0.2;
      const ranked = this.reg.lights
        .map((l) => ({ l, d: Math.hypot(l.x - focus.x, (l.y - focus.y - 2) * 1.6, l.z - focus.z) }))
        .filter((q) => q.d < 48 && (!q.l.on || q.l.on()))
        .sort((a, b) => a.d / a.l.dist - b.d / b.l.dist);
      this.pool.forEach((p, i) => {
        const q = ranked[i];
        if (!q) { p.intensity = 0; return; }
        p.position.set(q.l.x, q.l.y, q.l.z);
        p.color.set(q.l.color);
        p.distance = q.l.dist;
        p.intensity = q.l.intensity * (this.outdoor.has(q.l) ? 0.08 + night : 0.7 + night * 0.3);
      });
    }

    this.wildlife.update(dt, t, focus, night, this.game.rainLevel, water);
    this.icefall.visible = Math.hypot(focus.x - EVEREST_BASE.x, focus.z - EVEREST_BASE.z) < 100;
    this.musicMute -= dt;
    this.acts.update(dt);
  }

  /** which background music belongs here */
  get music(): string {
    if (this.musicMute > 0 || !this.zone?.music) return 'off';
    if (this.zone.music === 'bar') return this.jukebox;
    return this.zone.music === 'dining' ? 'lobby' : this.zone.music;
  }

  setReflectionPass(on: boolean) {
    for (const s of this.sites) s.reflect(on);
  }

  /** the polished lobby floor reflects the room on the High preset */
  setMirror(enabled: boolean) {
    const on = enabled && !!this.zone && this.zone.music === 'lobby';
    this.hotel.mirror.visible = on;
    this.hotel.floor.opacity = on ? 0.8 : 1;
  }

  dispose() {
    this.hotel.mirror.dispose();
  }
}
