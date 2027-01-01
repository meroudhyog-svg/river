import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addCollider, platforms, type Collider } from '../collision';
import type { Materials, MatDef, MatName } from './materials';
import type { Activities } from './activities';

export interface Hotspot {
  x: number; y: number; z: number; r: number;
  label: string | (() => string);
  run: (a: Activities) => void;
  enabled?: () => boolean;
}
export interface Zone { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; music?: 'lobby' | 'bar' | 'dining' }
export interface LightAnchor { x: number; y: number; z: number; color: string; intensity: number; dist: number; on?: () => boolean }
export interface Door {
  pivot: THREE.Object3D; collider: Collider; y1: number; open: boolean; t: number;
  x: number; y: number; z: number; kind: 'swing' | 'slide'; auto: boolean; dir: number;
}

export interface Registry {
  hotspots: Hotspot[];
  zones: Zone[];
  lights: LightAnchor[];
  doors: Door[];
  /** per-frame animations of nearby sites */
  anim: ((dt: number, t: number, hour: number) => void)[];
}

type V = [number, number, number];
interface Frame { x: number; y: number; z: number; ry: number }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();

/** Box with UVs measured in metres so textures never stretch */
function tiledBox(w: number, h: number, d: number, tile: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tile > 0) {
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++)
      for (let i = 0; i < 4; i++) {
        const k = f * 4 + i;
        uv.setXY(k, (uv.getX(k) * dims[f][0]) / tile, (uv.getY(k) * dims[f][1]) / tile);
      }
  }
  return g;
}

/**
 * Accumulates geometry per material and merges it, so a whole furnished
 * building costs only a few dozen draw calls. Coordinates are local to the
 * current frame; y is measured from the site's floor level.
 */
export class Builder {
  group = new THREE.Group();
  private detail = new THREE.Group();
  private bins = new Map<string, { def: MatDef; geos: THREE.BufferGeometry[]; detail: boolean }>();
  private frame: Frame;
  private inner = false;

  constructor(public scene: THREE.Scene, public mats: Materials, public reg: Registry, public ox: number, public oy: number, public oz: number, public radius = 30) {
    this.frame = { x: ox, y: oy, z: oz, ry: 0 };
  }

  world(x: number, y: number, z: number): V {
    const f = this.frame, c = Math.cos(f.ry), s = Math.sin(f.ry);
    return [f.x + x * c + z * s, f.y + y, f.z - x * s + z * c];
  }
  get heading() { return this.frame.ry; }

  /** run `fn` in a translated and rotated coordinate frame */
  at(x: number, y: number, z: number, ry: number, fn: () => void) {
    const old = this.frame;
    const [wx, wy, wz] = this.world(x, y, z);
    this.frame = { x: wx, y: wy, z: wz, ry: old.ry + ry };
    fn();
    this.frame = old;
  }

  /** small furnishings: only drawn when the player is close */
  interior(fn: () => void) {
    const old = this.inner;
    this.inner = true;
    fn();
    this.inner = old;
  }

  geo(name: MatName, g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const [wx, wy, wz] = this.world(x, y, z);
    E.set(rx, this.frame.ry + ry, rz, 'YXZ');
    M.compose(P.set(wx, wy, wz), Q.setFromEuler(E), S.set(sx, sy, sz));
    const out = g.index ? g.toNonIndexed() : g.clone();
    out.applyMatrix4(M);
    for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') out.deleteAttribute(k);
    const key = `${name}:${this.inner ? 1 : 0}`;
    let bin = this.bins.get(key);
    if (!bin) this.bins.set(key, (bin = { def: this.mats[name], geos: [], detail: this.inner }));
    bin.geos.push(out);
  }

  /** box standing on y, centred on x/z */
  box(mat: MatName, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) {
    this.geo(mat, tiledBox(w, h, d, this.mats[mat].tile), x, y + h / 2, z, 0, ry);
  }
  /** soft-edged box for upholstery and polished furniture */
  soft(mat: MatName, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.08, ry = 0, rx = 0) {
    this.geo(mat, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), x, y + h / 2, z, rx, ry);
  }
  cyl(mat: MatName, x: number, y: number, z: number, rTop: number, rBot: number, h: number, seg = 14) {
    this.geo(mat, new THREE.CylinderGeometry(rTop, rBot, h, seg), x, y + h / 2, z);
  }
  ball(mat: MatName, x: number, y: number, z: number, r: number, sy = 1, detail = 12) {
    this.geo(mat, new THREE.SphereGeometry(r, detail, Math.max(6, detail - 4)), x, y, z, 0, 0, 0, 1, sy, 1);
  }
  /** cylindrical rod between two local points */
  rod(mat: MatName, a: V, b: V, r: number, seg = 8) {
    const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va);
    const len = d.length();
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    g.applyQuaternion(Q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    this.geo(mat, g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  }
  /** a textured plane facing +z of the frame (rotate with ry) */
  plane(mat: MatName, x: number, y: number, z: number, w: number, h: number, ry = 0, rx = 0) {
    this.geo(mat, new THREE.PlaneGeometry(w, h), x, y, z, rx, ry);
  }

  /** free-standing mesh that is not merged (signs, moving parts) */
  mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...this.world(x, y, z));
    m.rotation.y = this.frame.ry + ry;
    m.castShadow = false;
    m.receiveShadow = true;
    (this.inner ? this.detail : this.group).add(m);
    return m;
  }
  signboard(tex: THREE.Texture, x: number, y: number, z: number, w: number, h: number, ry = 0, glow = 0.55) {
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.05, roughness: 0.35, metalness: 0.35, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: glow });
    return this.mesh(new THREE.PlaneGeometry(w, h), mat, x, y, z, ry);
  }

  /* ------------------------------- physics ------------------------------- */
  /** solid box from height y0 to y1 */
  solid(x: number, z: number, w: number, d: number, y0 = -1, y1 = 3, ry = 0, boat = false) {
    const [wx, , wz] = this.world(x, 0, z);
    const c: Collider = { x: wx, z: wz, r: 0, hx: w / 2, hz: d / 2, rot: this.frame.ry + ry, y0: this.frame.y + y0, y1: this.frame.y + y1, boat };
    addCollider(c);
    return c;
  }
  post(x: number, z: number, r: number, y1 = 2, y0 = -1) {
    const [wx, , wz] = this.world(x, 0, z);
    addCollider({ x: wx, z: wz, r, y0: this.frame.y + y0, y1: this.frame.y + y1 });
  }
  /** wall segment with its collider */
  wall(mat: MatName, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.box(mat, x, y, z, w, h, d);
    this.solid(x, z, w, d, y, y + h);
  }
  /** walkable rectangle at height y */
  floor(x: number, z: number, w: number, d: number, y: number) {
    const [wx, wy, wz] = this.world(x, y, z);
    platforms.push({ x: wx, z: wz, rot: this.frame.ry, hx: w / 2, hz: d / 2, h: () => wy });
  }
  /** walkable slope from (x0,z0,h0) to (x1,z1,h1) */
  ramp(x0: number, z0: number, x1: number, z1: number, width: number, h0: number, h1: number) {
    const a = this.world(x0, h0, z0), b = this.world(x1, h1, z1);
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    platforms.push({ x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, rot: Math.atan2(b[0] - a[0], b[2] - a[2]), hx: width / 2, hz: len / 2 + 0.05, h: (k) => a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (k + 1) / 2)) });
  }

  /* ----------------------------- interaction ----------------------------- */
  spot(x: number, y: number, z: number, r: number, label: Hotspot['label'], run: Hotspot['run'], enabled?: () => boolean) {
    const [wx, wy, wz] = this.world(x, y, z);
    const h = { x: wx, y: wy, z: wz, r, label, run, enabled };
    this.reg.hotspots.push(h);
    return h;
  }
  /** a place to sit. (x,z) is the seat centre, the sitter faces +z of the frame rotated by ry */
  seat(x: number, y: number, z: number, ry: number, top = 0.5, label = 'Sit down', r = 1.25) {
    const [wx, wy, wz] = this.world(x, y, z);
    const heading = this.frame.ry + ry;
    this.reg.hotspots.push({ x: wx, y: wy, z: wz, r, label, run: (a) => a.sit({ x: wx, y: wy, z: wz, heading, top }) });
  }
  light(x: number, y: number, z: number, color = '#ffc98a', intensity = 14, dist = 14, on?: () => boolean) {
    const [wx, wy, wz] = this.world(x, y, z);
    this.reg.lights.push({ x: wx, y: wy, z: wz, color, intensity, dist, on });
  }
  zone(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, music?: Zone['music']) {
    const a = this.world(x0, y0, z0), b = this.world(x1, y1, z1);
    this.reg.zones.push({ x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]), y0: a[1], y1: b[1], music });
  }

  /**
   * Door hinged at its left edge (or sliding). (x,z) is the doorway centre,
   * the door spans the frame's x axis.
   */
  door(x: number, y: number, z: number, w: number, h: number, mat: MatName, opts: { kind?: 'swing' | 'slide'; auto?: boolean; dir?: number; locked?: () => string | null; ry?: number } = {}) {
    const kind = opts.kind ?? 'swing', dir = opts.dir ?? 1;
    this.at(x, y, z, opts.ry ?? 0, () => {
      const pivot = new THREE.Group();
      const hinge = kind === 'swing' ? (-w / 2) * dir : 0;
      pivot.position.set(...this.world(hinge, 0, 0));
      pivot.rotation.y = this.frame.ry;
      const leaf = new THREE.Mesh(tiledBox(w - 0.04, h, 0.09, this.mats[mat].tile), this.mats[mat].mat);
      leaf.position.set(-hinge, h / 2, 0);
      leaf.castShadow = mat !== 'glassWin';
      pivot.add(leaf);
      if (mat === 'glassWin') {
        for (const [px, py, pw, ph] of [[-w / 2 + 0.06, h / 2, 0.08, h], [w / 2 - 0.06, h / 2, 0.08, h], [0, h - 0.04, w, 0.08], [0, 0.08, w, 0.16]]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.12), this.mats.gold.mat);
          bar.position.set(px - hinge, py, 0);
          pivot.add(bar);
        }
      } else {
        for (const side of [-1, 1]) {
          const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), this.mats.gold.mat);
          knob.position.set(-hinge + (w / 2 - 0.18) * dir, 1.05, side * 0.1);
          pivot.add(knob);
        }
      }
      pivot.userData = { base: pivot.rotation.y, pos: pivot.position.clone(), w };
      this.group.add(pivot);
      const collider = this.solid(0, 0, w, 0.25, 0, h);
      const [wx, wy, wz] = this.world(0, 0, 0);
      const door: Door = { pivot, collider, y1: collider.y1, open: false, t: 0, x: wx, y: wy, z: wz, kind, auto: !!opts.auto, dir };
      this.reg.doors.push(door);
      if (!opts.auto)
        this.reg.hotspots.push({
          x: wx, y: wy, z: wz, r: 1.7,
          label: () => (opts.locked?.() && !door.open ? 'Locked door' : door.open ? 'Close door' : 'Open door'),
          run: (a) => a.useDoor(door, opts.locked?.() ?? null),
        });
    });
  }

  /** merge a placed (static) object's meshes into the batches */
  bake(obj: THREE.Object3D) {
    obj.updateMatrixWorld(true);
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      const mat = m.material as THREE.MeshStandardMaterial;
      const key = `${mat.uuid}:${this.inner ? 1 : 0}`;
      let bin = this.bins.get(key);
      if (!bin) this.bins.set(key, (bin = { def: { mat, tile: 0 }, geos: [], detail: this.inner }));
      bin.geos.push(g);
    });
  }

  finish() {
    for (const bin of this.bins.values()) {
      const geo = mergeGeometries(bin.geos);
      bin.geos.forEach((g) => g.dispose());
      if (!geo) continue;
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, bin.def.mat);
      mesh.castShadow = !bin.def.mat.transparent && !bin.detail;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      (bin.detail ? this.detail : this.group).add(mesh);
    }
    this.bins.clear();
    this.scene.add(this.group, this.detail);
  }

  /** distance streaming */
  cull(px: number, pz: number, view: number) {
    const d = Math.hypot(px - this.ox, pz - this.oz) - this.radius;
    this.group.visible = d < Math.min(view * 0.75, 190 + this.radius * 4);
    this.detail.visible = d < 45;
    return d;
  }

  /** furnishings are too small to matter in the water mirror */
  reflect(on: boolean) {
    if (on) { this.wasVisible = this.detail.visible; this.detail.visible = false; }
    else this.detail.visible = this.wasVisible;
  }
  private wasVisible = false;
}
