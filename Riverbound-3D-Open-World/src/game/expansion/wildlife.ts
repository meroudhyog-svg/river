import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ground, riverX, riverHalf, hash } from '../terrain';
import { waveHeight, type Water } from '../water';

interface Critter { x: number; z: number; hx: number; hz: number; tx: number; tz: number; wait: number; heading: number; obj: THREE.Group; fed: number }

function part(geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
  const g = geo.clone().toNonIndexed();
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  const c = new THREE.Color(color), n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const ball = new THREE.SphereGeometry(1, 16, 12);

function duckModel(drake: boolean) {
  const cone = new THREE.ConeGeometry(1, 1, 8).rotateX(Math.PI / 2);
  const body = drake ? '#8b8f96' : '#8a6440';
  return mergeGeometries([
    part(ball, body, 0, 0.14, 0, 0.2, 0.16, 0.32),
    part(ball, drake ? '#6b3d2a' : '#a47c52', 0, 0.16, 0.14, 0.17, 0.14, 0.17),
    part(ball, '#5b4a3a', 0.14, 0.19, -0.04, 0.08, 0.09, 0.23),
    part(ball, '#5b4a3a', -0.14, 0.19, -0.04, 0.08, 0.09, 0.23),
    part(cone, drake ? '#202328' : '#6e4e30', 0, 0.2, -0.34, 0.09, 0.07, 0.18),
    part(ball, drake ? '#1f6b47' : '#93704a', 0, 0.36, 0.25, 0.11, 0.115, 0.12),
    part(cone, '#f0a020', 0, 0.34, 0.41, 0.05, 0.03, 0.12),
    part(ball, '#0a0a0a', 0.085, 0.39, 0.31, 0.018, 0.018, 0.018),
    part(ball, '#0a0a0a', -0.085, 0.39, 0.31, 0.018, 0.018, 0.018),
  ])!;
}

function rabbitModel() {
  const fur = '#a8896a';
  return mergeGeometries([
    part(ball, fur, 0, 0.18, -0.05, 0.15, 0.16, 0.22),
    part(ball, fur, 0, 0.31, 0.15, 0.1, 0.1, 0.11),
    part(ball, fur, 0.045, 0.49, 0.11, 0.028, 0.13, 0.04),
    part(ball, fur, -0.045, 0.49, 0.11, 0.028, 0.13, 0.04),
    part(ball, '#f3ede2', 0, 0.2, -0.28, 0.065, 0.065, 0.065),
    part(ball, '#d8c3a6', 0, 0.16, 0.08, 0.1, 0.1, 0.1),
    part(ball, '#17100a', 0.08, 0.34, 0.21, 0.018, 0.018, 0.018),
    part(ball, '#17100a', -0.08, 0.34, 0.21, 0.018, 0.018, 0.018),
    part(ball, fur, 0.1, 0.05, 0.08, 0.05, 0.05, 0.11),
    part(ball, fur, -0.1, 0.05, 0.08, 0.05, 0.05, 0.11),
  ])!;
}

/** Ducks, rabbits, butterflies, songbirds and fireflies, all with very few draw calls. */
export class Wildlife {
  ducks: Critter[] = [];
  rabbits: Critter[] = [];
  private flutter: THREE.InstancedMesh;
  private flutterHome: [number, number, number][] = [];
  private birds: THREE.InstancedMesh;
  private flies: THREE.Points;
  private flyBase: Float32Array;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(scene: THREE.Scene, pondZ: number[], meadows: { x: number; z: number; r: number }[]) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    const make = (geo: THREE.BufferGeometry, x: number, z: number): Critter => {
      const obj = new THREE.Group();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      obj.add(mesh);
      scene.add(obj);
      return { x, z, hx: x, hz: z, tx: x, tz: z, wait: Math.random() * 3, heading: Math.random() * 6, obj, fed: 0 };
    };
    const drake = duckModel(true), hen = duckModel(false);
    pondZ.forEach((z, g) => {
      const side = g % 2 ? -1 : 1;
      for (let i = 0; i < 5; i++) {
        const dz = z + (i - 2) * 2.4;
        this.ducks.push(make(i % 2 ? drake : hen, riverX(dz) + side * (riverHalf(dz) - 7 - hash(i, g) * 5), dz));
      }
    });
    const rg = rabbitModel();
    meadows.forEach((md, k) => {
      for (let i = 0; i < 4; i++) {
        const a = hash(i, k + 60) * 6.28, r = md.r * (0.4 + hash(i, k + 61) * 0.5);
        this.rabbits.push(make(rg, md.x + Math.cos(a) * r, md.z + Math.sin(a) * r));
      }
      for (let i = 0; i < 16; i++) this.flutterHome.push([md.x + (hash(i, k + 70) - 0.5) * md.r * 1.8, md.z + (hash(i, k + 71) - 0.5) * md.r * 1.8, i]);
    });
    const wing = new THREE.CircleGeometry(0.09, 7).rotateX(-Math.PI / 2).translate(0.085, 0, 0);
    this.flutter = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), this.flutterHome.length * 2);
    const colors = ['#ffb02e', '#7fd0ff', '#ff7ab8', '#fff1a8'];
    for (let i = 0; i < this.flutter.count; i++) this.flutter.setColorAt(i, new THREE.Color(colors[(i >> 1) % 4]));
    this.flutter.frustumCulled = false;
    const bwing = new THREE.BufferGeometry();
    bwing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.16, 0.75, 0, -0.12, 0, 0, -0.14], 3));
    bwing.computeVertexNormals();
    this.birds = new THREE.InstancedMesh(bwing, new THREE.MeshLambertMaterial({ color: '#2a2d33', side: THREE.DoubleSide }), 36);
    this.birds.frustumCulled = false;
    const n = 260;
    this.flyBase = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const md = meadows[i % meadows.length];
      const x = md.x + (hash(i, 81) - 0.5) * md.r * 2.4, z = md.z + (hash(i, 82) - 0.5) * md.r * 2.4;
      this.flyBase.set([x, Math.max(0.2, ground(x, z)) + 0.4 + hash(i, 83) * 1.8, z], i * 3);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(this.flyBase.slice(), 3));
    this.flies = new THREE.Points(fg, new THREE.PointsMaterial({ color: new THREE.Color(2.5, 3, 0.8), size: 0.1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.flies.frustumCulled = false;
    scene.add(this.flutter, this.birds, this.flies);
  }

  /** draw ducks toward a thrown handful of feed */
  feed(x: number, z: number) {
    let n = 0;
    for (const d of this.ducks)
      if (Math.hypot(d.x - x, d.z - z) < 30) {
        d.fed = 12;
        d.tx = x + (Math.random() - 0.5) * 2.5;
        d.tz = z + (Math.random() - 0.5) * 2.5;
        n++;
      }
    return n;
  }

  update(dt: number, t: number, focus: THREE.Vector3, night: number, rain: number, water: Water) {
    for (const d of this.ducks) {
      const dist = Math.hypot(d.x - focus.x, d.z - focus.z);
      d.obj.visible = dist < 130;
      if (!d.obj.visible) continue;
      d.fed -= dt;
      const dx = d.tx - d.x, dz = d.tz - d.z, len = Math.hypot(dx, dz);
      const scared = dist < 3.5 && d.fed <= 0;
      if (scared) { d.tx = d.x + (d.x - focus.x) * 3; d.tz = d.z + (d.z - focus.z) * 3; }
      if (len > 0.3) {
        const v = (scared ? 2.6 : d.fed > 0 ? 1.4 : 0.5) * dt;
        const nx = d.x + (dx / len) * v, nz = d.z + (dz / len) * v;
        if (ground(nx, nz) < -0.35) { d.x = nx; d.z = nz; } else { d.tx = d.hx; d.tz = d.hz; }
        const want = Math.atan2(dx, dz);
        d.heading += Math.atan2(Math.sin(want - d.heading), Math.cos(want - d.heading)) * Math.min(1, dt * 3);
        if (Math.random() < dt) water.addRipple(d.x, d.z, 0.2);
      } else if ((d.wait -= dt) <= 0) {
        d.wait = 2 + Math.random() * 6;
        d.tx = d.hx + (Math.random() - 0.5) * 9;
        d.tz = d.hz + (Math.random() - 0.5) * 9;
      }
      d.obj.position.set(d.x, waveHeight(d.x, d.z, t) - 0.07, d.z);
      d.obj.rotation.set(d.fed > 0 && len <= 0.6 ? Math.max(0, Math.sin(t * 5 + d.hx)) * 0.5 : 0, d.heading, 0);
    }
    for (const r of this.rabbits) {
      const dist = Math.hypot(r.x - focus.x, r.z - focus.z);
      r.obj.visible = dist < 90;
      if (!r.obj.visible) continue;
      if (dist < 5 && r.wait > -10) {
        r.tx = r.x + ((r.x - focus.x) / dist) * 7;
        r.tz = r.z + ((r.z - focus.z) / dist) * 7;
      }
      const dx = r.tx - r.x, dz = r.tz - r.z, len = Math.hypot(dx, dz);
      let hop = 0;
      if (len > 0.3) {
        const v = (dist < 8 ? 4.5 : 1.2) * dt;
        const nx = r.x + (dx / len) * v, nz = r.z + (dz / len) * v;
        if (ground(nx, nz) > 0.8) { r.x = nx; r.z = nz; } else { r.tx = r.hx; r.tz = r.hz; }
        r.heading = Math.atan2(dx, dz);
        hop = Math.abs(Math.sin(t * (dist < 8 ? 14 : 9) + r.hx)) * 0.2;
      } else if ((r.wait -= dt) <= 0) {
        r.wait = 2 + Math.random() * 6;
        r.tx = r.hx + (Math.random() - 0.5) * 10;
        r.tz = r.hz + (Math.random() - 0.5) * 10;
      }
      r.obj.position.set(r.x, ground(r.x, r.z) + hop, r.z);
      r.obj.rotation.y = r.heading;
    }
    // butterflies by day in dry weather
    this.flutter.visible = night < 0.5 && rain < 0.2;
    if (this.flutter.visible) {
      this.flutterHome.forEach(([hx, hz, i], k) => {
        const x = hx + Math.sin(t * 0.5 + i) * 2.5 + Math.sin(t * 1.3 + i * 3) * 0.6, z = hz + Math.cos(t * 0.4 + i * 2) * 2.5;
        const y = Math.max(0, ground(x, z)) + 0.8 + Math.sin(t * 2 + i) * 0.35;
        const heading = t * 0.5 + i * 2, flap = Math.sin(t * 18 + i) * 1.1;
        for (let w = 0; w < 2; w++) {
          this.e.set(0, heading + w * Math.PI, w ? -flap : flap, 'YXZ');
          this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e), this.s.set(1, 1, 1));
          this.flutter.setMatrixAt(k * 2 + w, this.m);
        }
      });
      this.flutter.instanceMatrix.needsUpdate = true;
    }
    this.birds.visible = night < 0.6 && rain < 0.5;
    if (this.birds.visible) {
      for (let i = 0; i < 18; i++) {
        const flock = i % 3, a = t * (0.07 + flock * 0.015) + flock * 2.1 - (i % 6) * 0.05;
        const R = 70 + flock * 45;
        const cz = [-220, 60, 300][flock];
        const x = riverX(cz) + Math.cos(a) * R + ((i % 6) - 3) * 1.6, z = cz + Math.sin(a) * R + Math.abs((i % 6) - 3) * 1.4;
        const y = 34 + flock * 7 + Math.sin(t * 0.4 + i) * 2;
        const flap = Math.sin(t * 6 + i * 1.7) * 0.6;
        for (let w = 0; w < 2; w++) {
          this.e.set(0, -a, w ? Math.PI - flap : flap, 'YXZ');
          this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e), this.s.set(1, 1, 1));
          this.birds.setMatrixAt(i * 2 + w, this.m);
        }
      }
      this.birds.instanceMatrix.needsUpdate = true;
    }
    this.flies.visible = night > 0.4 && rain < 0.3;
    if (this.flies.visible) {
      const a = this.flies.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++)
        a.setXYZ(i, this.flyBase[i * 3] + Math.sin(t * 0.7 + i) * 0.7, this.flyBase[i * 3 + 1] + Math.sin(t * 1.1 + i * 2) * 0.35, this.flyBase[i * 3 + 2] + Math.cos(t * 0.6 + i * 1.3) * 0.7);
      a.needsUpdate = true;
      (this.flies.material as THREE.PointsMaterial).opacity = (night - 0.4) * 1.6;
    }
  }
}
