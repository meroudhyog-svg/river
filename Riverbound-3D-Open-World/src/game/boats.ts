import * as THREE from 'three';
import { spawn, Character } from './assets';
import { ground, riverX, riverDX, riverHalf, clamp, lerp, RIVER_N, RIVER_S } from './terrain';
import { resolve } from './collision';
import { waveHeight, type Water } from './water';
import type { Particles } from './effects';

export interface BoatSpec {
  id: string; name: string; model: string; length: number;
  accel: number; max: number; reverse: number; turn: number; grip: number;
  motor: boolean; draft: number; lift: number; seatY: number; seatZ: number; flip?: boolean; rock: number;
  blurb: string;
}

export const SPECS: Record<string, BoatSpec> = {
  row: { id: 'row', name: 'Wooden Rowboat', model: 'Rowboat', length: 4.6, accel: 4.2, max: 8, reverse: 3.5, turn: 1.5, grip: 2.4, motor: false, draft: 0.28, lift: 0.2, seatY: 0.02, seatZ: -0.3, rock: 1.2, blurb: 'Light and nimble. Paddle powered.' },
  motor: { id: 'motor', name: 'Red Speedboat', model: 'Lifeboat', length: 5.6, accel: 9, max: 19, reverse: 6, turn: 1.35, grip: 1.8, motor: true, draft: 0.34, lift: 0.14, seatY: 0.16, seatZ: -1.1, rock: 0.8, blurb: 'Quick, drifts in hard turns.' },
  fishing: { id: 'fishing', name: 'Fishing Skiff', model: 'FishingBoat', length: 5.6, accel: 5.5, max: 12, reverse: 4.5, turn: 1.2, grip: 2.8, motor: true, draft: 0.4, lift: 0.34, seatY: 0.2, seatZ: -1.0, rock: 0.7, blurb: 'Stable platform, great for fishing.' },
  sail: { id: 'sail', name: 'Harbour Sailboat', model: 'BoatWSail', length: 7.4, accel: 3.4, max: 13.5, reverse: 2.5, turn: 0.85, grip: 3.2, motor: false, draft: 0.5, lift: 0.28, seatY: 0.34, seatZ: -2.2, rock: 1.0, blurb: 'Catches the wind. Faster in storms.' },
  viking: { id: 'viking', name: 'Viking Longboat', model: 'Viking_boat', length: 9.5, accel: 5, max: 16, reverse: 4, turn: 0.8, grip: 3.6, motor: false, draft: 0.55, lift: 0.3, seatY: 0.5, seatZ: -2.6, rock: 0.5, blurb: 'Heavy, sturdy and surprisingly fast.' },
  raft: { id: 'raft', name: 'River Raft', model: 'Raft', length: 4.2, accel: 3.6, max: 7, reverse: 3, turn: 1.7, grip: 1.4, motor: false, draft: 0.16, lift: 0.08, seatY: 0.28, seatZ: -0.4, rock: 1.6, blurb: 'Bouncy. Barely draws any water.' },
};

export class Boat {
  group = new THREE.Group();
  private hull = new THREE.Group();
  heading = 0;
  vel = new THREE.Vector2();
  yawRate = 0;
  condition = 100;
  throttle = 0;
  speed = 0; // signed forward speed m/s
  private pitch = 0;
  private roll = 0;
  private bob = 0;
  private bobV = 0;
  private wakeT = 0;
  hitCooldown = 0;
  driver: Character | null = null;
  current = true;
  radius: number;

  constructor(public spec: BoatSpec, scene: THREE.Scene, x: number, z: number, heading: number, public key: string) {
    const m = spawn(spec.model, { len: spec.length });
    if (spec.flip) m.rotation.y = Math.PI;
    this.hull.add(m);
    // keep the deck floor above the waterline (draft still drives physics)
    this.hull.position.y = spec.lift;
    this.group.add(this.hull);
    this.group.rotation.order = 'YXZ';
    this.group.position.set(x, -spec.draft, z);
    this.heading = heading;
    this.group.rotation.y = heading;
    this.radius = spec.length * 0.22;
    scene.add(this.group);
  }

  get pos() { return this.group.position; }
  get forward() { return new THREE.Vector2(Math.sin(this.heading), Math.cos(this.heading)); }

  seat(ch: Character | null) {
    if (this.driver && this.driver !== ch) this.hull.remove(this.driver.root);
    this.driver = ch;
    if (ch) {
      this.hull.add(ch.root);
      // the sitting pose puts the hips ~0.5 m above the character origin
      ch.root.position.set(0, this.spec.seatY - 0.12 + this.spec.draft * 0.5, this.spec.seatZ);
      ch.root.rotation.set(0, 0, 0);
      ch.play(this.spec.motor ? 'drive' : 'sit');
    }
  }

  /** Returns impact strength when something solid was hit */
  update(dt: number, t: number, throttle: number, steer: number, brake: boolean, water: Water, fx: Particles, windBoost = 0) {
    const s = this.spec;
    const p = this.group.position;
    const health = 0.45 + 0.55 * (this.condition / 100);
    this.throttle = lerp(this.throttle, throttle, 1 - Math.exp(-dt * 4));
    const fx0 = Math.sin(this.heading), fz0 = Math.cos(this.heading);
    let vf = this.vel.x * fx0 + this.vel.y * fz0; // forward
    let vl = this.vel.x * fz0 - this.vel.y * fx0; // lateral

    const max = s.max * (s.id === 'sail' ? 1 + windBoost * 0.3 : 1) * health;
    const drive = this.throttle >= 0 ? this.throttle * s.accel : this.throttle * s.accel * 0.6;
    // water resistance: linear + quadratic so that top speed equals max
    const drag = (s.accel * (vf >= 0 ? (vf / max) ** 2 : (vf / s.reverse) ** 2) * Math.sign(vf)) * 0.85 + vf * (s.accel / max) * 0.15;
    vf += (drive - drag) * dt;
    if (Math.abs(this.throttle) < 0.05) vf *= Math.exp(-dt * 0.28);
    if (brake) vf *= Math.exp(-dt * 2.2);
    vl *= Math.exp(-dt * s.grip); // keel resistance

    // rudder authority grows with water speed
    const authority = clamp(Math.abs(vf) / 4, s.motor ? 0.22 : 0.45, 1) * (1 - clamp((Math.abs(vf) - max * 0.6) / max) * 0.35);
    const targetYaw = -steer * s.turn * authority * (vf < -0.3 ? -1 : 1);
    this.yawRate = lerp(this.yawRate, targetYaw, 1 - Math.exp(-dt * 2.8));
    this.heading += this.yawRate * dt;
    vf *= Math.exp(-dt * Math.abs(this.yawRate) * 0.12);

    const fx1 = Math.sin(this.heading), fz1 = Math.cos(this.heading);
    this.vel.set(fx1 * vf + fz1 * vl, fz1 * vf - fx1 * vl);
    this.speed = vf;

    // river current carries boats downstream (+z)
    let cx = 0, cz = 0;
    const dxr = p.x - riverX(p.z);
    if (this.current && Math.abs(dxr) < riverHalf(p.z) && p.z > RIVER_N && p.z < RIVER_S) {
      const k = (1 - (dxr / riverHalf(p.z)) ** 2) * 0.55;
      const d = riverDX(p.z), l = Math.hypot(d, 1);
      cx = (d / l) * k; cz = k / l;
    }
    p.x += (this.vel.x + cx) * dt;
    p.z += (this.vel.y + cz) * dt;

    // hull collision against river bed / banks and obstacles
    let impact = 0;
    this.hitCooldown -= dt;
    const half = s.length * 0.4;
    for (const off of [half, 0, -half]) {
      const px = p.x + fx1 * off, pz = p.z + fz1 * off;
      const q = { x: px, z: pz };
      resolve(q, this.radius, 0.2, true);
      if (ground(q.x, q.z) > -s.draft - 0.05) {
        // push toward deeper water
        const e = 1.2;
        let gx = ground(q.x + e, q.z) - ground(q.x - e, q.z);
        let gz = ground(q.x, q.z + e) - ground(q.x, q.z - e);
        const l = Math.hypot(gx, gz) || 1;
        gx /= l; gz /= l;
        const depth = ground(q.x, q.z) + s.draft + 0.05;
        const push = Math.min(0.5, depth * 0.8 + 0.02);
        q.x -= gx * push; q.z -= gz * push;
      }
      const mx = q.x - px, mz = q.z - pz;
      const m = Math.hypot(mx, mz);
      if (m > 1e-4) {
        p.x += mx; p.z += mz;
        const nx = mx / m, nz = mz / m;
        const vn = this.vel.x * nx + this.vel.y * nz;
        if (vn < 0) {
          this.vel.x -= nx * vn * 1.3;
          this.vel.y -= nz * vn * 1.3;
          impact = Math.max(impact, -vn);
          this.yawRate += (nx * fz1 - nz * fx1) * Math.sign(off) * vn * -0.05;
        }
      }
    }
    if (impact > 3 && this.hitCooldown <= 0) {
      this.hitCooldown = 0.6;
      this.condition = Math.max(5, this.condition - (impact - 2.5) * 2.2);
      fx.splash(p.x + fx1 * half, 0.1, p.z + fz1 * half, 25, 1.2);
    } else impact = 0;

    // buoyancy: spring toward wave surface, pitch/roll from samples
    const hF = waveHeight(p.x + fx1 * half, p.z + fz1 * half, t), hB = waveHeight(p.x - fx1 * half, p.z - fz1 * half, t);
    const hL = waveHeight(p.x + fz1, p.z - fx1, t), hR = waveHeight(p.x - fz1, p.z + fx1, t);
    const level = (hF + hB + hL + hR) / 4 - s.draft + Math.min(0.18, Math.abs(vf) * 0.01);
    this.bobV += ((level - this.bob) * 30 - this.bobV * 5) * dt;
    this.bob += this.bobV * dt;
    p.y = this.bob - s.draft * 0 + (this.bob === 0 ? -s.draft : 0);
    const tp = Math.atan2(hB - hF, half * 2) * s.rock - clamp(vf / s.max, -0.3, 1) * 0.06 - (this.throttle > 0.1 ? 0.012 : 0);
    const tr = Math.atan2(hL - hR, 2) * s.rock * 0.5 + this.yawRate * clamp(vf / 10, -1, 1) * 0.14 + Math.sin(t * 1.3 + p.x) * 0.012 * s.rock;
    this.pitch = lerp(this.pitch, tp, 1 - Math.exp(-dt * 5));
    this.roll = lerp(this.roll, tr, 1 - Math.exp(-dt * 4));
    this.group.rotation.set(this.pitch, this.heading, this.roll);

    // wake, foam and spray
    this.wakeT -= dt;
    const sp = Math.abs(vf);
    if (sp > 0.8 && this.wakeT <= 0) {
      this.wakeT = clamp(1.1 / sp, 0.07, 0.4);
      water.addRipple(p.x - fx1 * half, p.z - fz1 * half, clamp(sp / 9, 0.25, 1));
      if (sp > 5) {
        const bx = p.x + fx1 * half, bz = p.z + fz1 * half;
        for (const side of [-1, 1]) {
          fx.emit(bx + fz1 * side * 0.8, 0.15, bz - fx1 * side * 0.8, fz1 * side * sp * 0.15 + this.vel.x * 0.3, 0.8 + sp * 0.09 + Math.random(), -fx1 * side * sp * 0.15 + this.vel.y * 0.3, 0.7, 0.18 + sp * 0.008);
          fx.emit(p.x - fx1 * half + (Math.random() - 0.5), 0.12, p.z - fz1 * half + (Math.random() - 0.5), -fx1 * 1.5, 0.5 + Math.random() * sp * 0.12, -fz1 * 1.5, 0.9, 0.3, 5);
        }
      }
    }
    return impact;
  }

  /** gentle idle float for moored boats */
  idle(t: number) {
    const p = this.group.position;
    p.y = waveHeight(p.x, p.z, t) - this.spec.draft;
    this.group.rotation.set(Math.sin(t * 0.9 + p.z) * 0.02 * this.spec.rock, this.heading, Math.sin(t * 1.2 + p.x) * 0.035 * this.spec.rock);
  }
}
