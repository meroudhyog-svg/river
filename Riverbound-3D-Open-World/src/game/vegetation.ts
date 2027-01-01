import * as THREE from 'three';
import { proto } from './assets';
import { HALF, ground, slopeAt, fbm, hash, noise, riverX, riverHalf, SITES, pathMask, FALLS, clamp, CLEAR, MEADOW } from './terrain';
import { addCollider } from './collision';

interface Inst { x: number; z: number; m: THREE.Matrix4; r: number; y: number; h: number }
interface Species {
  model: string;
  height: number; // nominal height in metres
  near: number; // full-detail distance
  far: number; // impostor distance (0 = no impostor)
  shadow: boolean;
  cap: number;
  list: Inst[];
  cells: Map<number, Inst[]>;
  meshes: THREE.InstancedMesh[];
  impostor?: THREE.InstancedMesh;
}

const CELL = 70;
const ck = (i: number, j: number) => (i + 100) * 1000 + (j + 100);

export class Vegetation {
  species: Record<string, Species> = {};
  private lastPos = new THREE.Vector3(1e9, 0, 0);
  private lastDir = new THREE.Vector3();
  private frustum = new THREE.Frustum();
  private sphere = new THREE.Sphere();
  quality = 1;
  visibleCount = 0;

  // dense grass that follows the player
  private grass: THREE.InstancedMesh[] = [];
  private grassCenter = new THREE.Vector2(1e9, 0);
  private grassRadius = 32;
  private grassRefreshT = 0;

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {}

  private def(model: string, height: number, near: number, far: number, cap: number, shadow = true) {
    this.species[model] = { model, height, near, far, cap, shadow, list: [], cells: new Map(), meshes: [] };
  }

  private add(name: string, x: number, z: number, scale: number, rot: number, sink = 0.1, tilt = 0) {
    const s = this.species[name];
    const p = proto(name);
    const y = ground(x, z) - sink;
    const sc = (s.height / p.size.y) * scale;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler((hash(x * 7 | 0, z * 3 | 0) - 0.5) * tilt, rot, (hash(z * 5 | 0, x | 0) - 0.5) * tilt)),
      new THREE.Vector3(sc, sc * (0.9 + hash(x | 0, z | 0) * 0.22), sc),
    );
    const inst = { x, z, y, m, r: Math.max(p.size.x, p.size.z, p.size.y) * sc * 0.75, h: p.size.y * sc };
    s.list.push(inst);
    const k = ck(Math.floor(x / CELL), Math.floor(z / CELL));
    if (!s.cells.has(k)) s.cells.set(k, []);
    s.cells.get(k)!.push(inst);
    return inst;
  }

  build() {
    this.def('CommonTree_1', 9.5, 75, 520, 260);
    this.def('CommonTree_2', 10.5, 75, 520, 260);
    this.def('CommonTree_4', 11.5, 75, 520, 260);
    this.def('Pine_1', 11, 75, 560, 320);
    this.def('Pine_2', 12, 75, 560, 320);
    this.def('Pine_4', 15, 75, 560, 320);
    this.def('Birch_2', 11, 70, 500, 180);
    this.def('Birch_4', 10, 70, 500, 180);
    this.def('PalmTree_1', 7.5, 150, 400, 80);
    this.def('PalmTree_3', 6.5, 150, 400, 80);
    this.def('Bush_Common', 1.6, 85, 0, 500, false);
    this.def('Bush_Common_Flowers', 1.4, 85, 0, 260, false);
    this.def('Fern_1', 0.8, 55, 0, 500, false);
    this.def('Plant_7_Big', 0.45, 45, 0, 300, false);
    this.def('Flower_3_Group', 0.85, 55, 0, 350, false);
    this.def('Flower_4_Group', 0.95, 55, 0, 350, false);
    this.def('Rock_Medium_1', 1.7, 240, 0, 500);
    this.def('Rock_Medium_2', 1.4, 240, 0, 500);
    this.def('Rock_Medium_3', 1.5, 240, 0, 500);
    this.def('Rock_Big_1', 5, 520, 0, 260);
    this.def('Rock_Big_2', 4.2, 520, 0, 260);
    this.def('WoodLog_Moss', 0.7, 80, 0, 60);
    this.def('TreeStump_Moss', 0.8, 80, 0, 80);
    this.def('Lilypad', 0.16, 90, 0, 250, false);

    const blocked = (x: number, z: number) => {
      for (const s of SITES) if (Math.hypot(x - s.x, z - s.z) < s.r + 3) return true;
      if (Math.hypot(x - FALLS.poolX, z - FALLS.z) < 24) return true;
      return pathMask(x, z) > 0.05;
    };

    // trees on a jittered grid, density driven by noise
    const step = 7.2;
    for (let gx = -HALF + 10; gx < HALF - 10; gx += step)
      for (let gz = -HALF + 10; gz < HALF - 10; gz += step) {
        const i = Math.round(gx / step), j = Math.round(gz / step);
        const x = gx + (hash(i, j) - 0.5) * step * 0.95, z = gz + (hash(j + 99, i) - 0.5) * step * 0.95;
        const h = ground(x, z);
        if (h < 1.1 || h > 95) continue;
        const forest = fbm(x / 110 + 5, z / 110 + 2, 3);
        const r = hash(i * 3 + 7, j * 5 + 1);
        const density = clamp((forest - 0.4) * 4.5, 0.04, 0.88) * (h > 45 ? 0.6 : 1);
        if (r > density) continue;
        if (slopeAt(x, z) > 0.75 || blocked(x, z)) continue;
        const kind = noise(x / 90 + 30, z / 90 + 60);
        const r2 = hash(i + 41, j + 73);
        let name: string;
        if (h > 18 || kind > 0.58) name = r2 < 0.38 ? 'Pine_1' : r2 < 0.72 ? 'Pine_2' : 'Pine_4';
        else if (kind < 0.34) name = r2 < 0.5 ? 'Birch_2' : 'Birch_4';
        else name = r2 < 0.35 ? 'CommonTree_1' : r2 < 0.7 ? 'CommonTree_2' : 'CommonTree_4';
        const sc = 0.7 + hash(i + 5, j + 11) * 0.65;
        const t = this.add(name, x, z, sc, hash(i, j + 3) * 6.28, 0.25, 0.05);
        addCollider({ x, z, r: 0.38 * sc, y0: t.y, y1: t.y + t.h * 0.6 });
      }

    // waterside trees and beach palms
    for (let z = -520; z < 570; z += 9) {
      for (const side of [-1, 1]) {
        const j = Math.round(z);
        const x = riverX(z) + side * (riverHalf(z) + 5 + hash(j, side) * 9);
        const h = ground(x, z);
        if (h < 0.3 || h > 8 || blocked(x, z)) continue;
        const r = hash(j * 3, side + 9);
        let name = '';
        if (z > 360 && r < 0.4) name = r < 0.2 ? 'PalmTree_1' : 'PalmTree_3';
        else if (r < 0.2) name = r < 0.1 ? 'CommonTree_2' : 'Birch_4';
        if (!name) continue;
        const t = this.add(name, x, z, 0.8 + hash(j, j) * 0.4, r * 20, 0.2);
        addCollider({ x, z, r: 0.4, y0: t.y, y1: t.y + t.h * 0.5 });
      }
    }

    // rocks: banks, shallows and hillsides
    for (let n = 0; n < 2600; n++) {
      const z = -590 + hash(n, 1) * 1180;
      const bank = n < 1500;
      const side = hash(n, 2) < 0.5 ? -1 : 1;
      const x = bank
        ? riverX(z) + side * (riverHalf(z) + (hash(n, 3) - 0.35) * 7)
        : riverX(z) + side * (riverHalf(z) + 12 + hash(n, 3) * 280);
      if (Math.abs(x) > HALF - 10 || (pathMask(x, z) > 0.05)) continue;
      if (SITES.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + 2)) continue;
      const h = ground(x, z);
      if (h < -1.6) continue;
      const big = !bank && hash(n, 4) < 0.22;
      const name = big ? (hash(n, 5) < 0.5 ? 'Rock_Big_1' : 'Rock_Big_2') : `Rock_Medium_${1 + Math.floor(hash(n, 6) * 3)}`;
      const sc = 0.35 + hash(n, 7) ** 2 * 1.2;
      const t = this.add(name, x, z, sc, hash(n, 8) * 6.28, 0.2 * sc, 0.4);
      const rad = (big ? 2.4 : 1.1) * sc;
      if (sc > 0.55 || big) addCollider({ x, z, r: rad, y0: t.y - 2, y1: t.y + t.h * 0.9, boat: true });
    }
    // boulders mid-river as racing hazards
    for (const [z, o] of [[140, 8], [185, -12], [345, 10], [380, -9], [-30, 11], [-105, -8], [-200, 9], [-400, -7]]) {
      const x = riverX(z) + o;
      const t = this.add('Rock_Medium_1', x, z, 1.3, z, -ground(x, z) * 0 + 0);
      t.m.setPosition(x, -1.1, z);
      addCollider({ x, z, r: 1.9, y0: -4, y1: 1.6, boat: true });
    }

    // crags around Whisper Falls
    for (let n = 0; n < 60; n++) {
      const dz = (hash(n, 51) - 0.5) * 120;
      if (Math.abs(dz) < 7) continue;
      const top = n % 3 === 0;
      const x = FALLS.poolX - (top ? 22 : 13 + hash(n, 52) * 3);
      const name = hash(n, 53) < 0.5 ? 'Rock_Big_1' : 'Rock_Big_2';
      const t = this.add(name, x, FALLS.z + dz, 0.6 + hash(n, 54), hash(n, 55) * 6, 1.4, 0.5);
      if (!top) addCollider({ x, z: FALLS.z + dz, r: 2, y0: t.y - 2, y1: t.y + t.h, boat: true });
    }
    for (const dz of [-6.5, 6.5]) this.add('Rock_Big_1', FALLS.poolX - 18, FALLS.z + dz, 0.8, dz, 1, 0.3);

    // undergrowth
    for (let n = 0; n < 9000; n++) {
      const z = -560 + hash(n, 11) * 1120;
      const side = hash(n, 12) < 0.5 ? -1 : 1;
      const x = riverX(z) + side * (riverHalf(z) + 4 + hash(n, 13) ** 1.5 * 170);
      if (Math.abs(x) > HALF - 20) continue;
      const h = ground(x, z);
      if (h < 0.8 || h > 45 || slopeAt(x, z) > 0.7 || blocked(x, z)) continue;
      const r = hash(n, 14);
      const name = r < 0.24 ? 'Bush_Common' : r < 0.31 ? 'Bush_Common_Flowers' : r < 0.6 ? 'Fern_1' : r < 0.72 ? 'Plant_7_Big' : r < 0.85 ? 'Flower_3_Group' : 'Flower_4_Group';
      this.add(name, x, z, 0.7 + hash(n, 15) * 0.7, hash(n, 16) * 6.28, 0.08);
    }
    for (let n = 0; n < 130; n++) {
      const z = -500 + hash(n, 21) * 1000;
      const x = riverX(z) + (hash(n, 22) < 0.5 ? -1 : 1) * (riverHalf(z) + 12 + hash(n, 23) * 100);
      const h = ground(x, z);
      if (h < 1 || h > 30 || blocked(x, z)) continue;
      const log = n % 2 === 0;
      const t = this.add(log ? 'WoodLog_Moss' : 'TreeStump_Moss', x, z, 1, hash(n, 24) * 6.28, 0.05);
      addCollider({ x, z, r: log ? 0.8 : 0.5, y0: t.y, y1: t.y + t.h });
    }
    // lily pads in calm shallows
    for (let n = 0; n < 240; n++) {
      const z = 190 + hash(n, 31) * 380;
      const side = hash(n, 32) < 0.5 ? -1 : 1;
      const x = riverX(z) + side * (riverHalf(z) - 2 - hash(n, 33) * 7);
      if (ground(x, z) > -0.3) continue;
      const t = this.add('Lilypad', x, z, 0.6 + hash(n, 34), hash(n, 35) * 6, 0);
      t.m.elements[13] = 0.06;
      t.y = 0;
    }

    for (const s of Object.values(this.species)) this.createMeshes(s);
    this.createGrass();
  }

  private createMeshes(s: Species) {
    const p = proto(s.model);
    const cap = Math.min(s.cap, Math.max(1, s.list.length));
    for (const part of p.parts) {
      const m = new THREE.InstancedMesh(part.geo, part.mat, cap);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = s.shadow;
      m.receiveShadow = true;
      s.meshes.push(m);
      this.scene.add(m);
    }
    if (s.far) this.createImpostor(s);
  }

  /** Renders the model once to a texture for the distant LOD */
  private createImpostor(s: Species) {
    const p = proto(s.model);
    const w = Math.max(p.size.x, p.size.z), h = p.size.y;
    const rt = new THREE.WebGLRenderTarget(256, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const sc = new THREE.Scene();
    for (const part of p.parts) {
      const src = part.mat as THREE.MeshStandardMaterial;
      sc.add(new THREE.Mesh(part.geo, new THREE.MeshLambertMaterial({ map: src.map, color: src.color, alphaTest: src.alphaTest, side: THREE.DoubleSide })));
    }
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(0.4, 1, 0.8);
    sc.add(sun, new THREE.HemisphereLight(0xcfe0ff, 0x4a4632, 1.4));
    const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h, 0, 0.1, w * 4);
    cam.position.set(0, 0, w * 2);
    const old = this.renderer.getRenderTarget();
    const oc = this.renderer.getClearColor(new THREE.Color()), oa = this.renderer.getClearAlpha();
    this.renderer.setRenderTarget(rt);
    this.renderer.setClearColor(0x2f4020, 0);
    this.renderer.clear();
    this.renderer.render(sc, cam);
    this.renderer.setRenderTarget(old);
    this.renderer.setClearColor(oc, oa);

    const a = new THREE.PlaneGeometry(w, h);
    a.translate(0, h / 2, 0);
    const b = a.clone().rotateY(Math.PI / 2);
    const geo = new THREE.BufferGeometry();
    const merge = (n: string) => new THREE.BufferAttribute(Float32Array.from([...a.attributes[n].array, ...b.attributes[n].array]), a.attributes[n].itemSize);
    geo.setAttribute('position', merge('position'));
    geo.setAttribute('uv', merge('uv'));
    const nor = new Float32Array(24);
    for (let i = 0; i < 8; i++) nor[i * 3 + 1] = 1;
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    const ia = Array.from(a.index!.array);
    geo.setIndex([...ia, ...ia.map((v) => v + 4)]);
    const mat = new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: 0.4, side: THREE.DoubleSide, color: 0xbfc4b4 });
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);`);
    };
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, s.list.length));
    m.count = 0;
    m.frustumCulled = false;
    s.impostor = m;
    this.scene.add(m);
  }

  private createGrass() {
    for (const [model, cap] of [['Grass_Common_Tall', 2800], ['Grass_Wispy_Tall', 900]] as const) {
      const p = proto(model);
      for (const part of p.parts) {
        const m = new THREE.InstancedMesh(part.geo, part.mat, cap);
        m.count = 0;
        m.frustumCulled = false;
        m.receiveShadow = true;
        this.grass.push(m);
        this.scene.add(m);
      }
    }
  }

  private updateGrass(center: THREE.Vector3) {
    if (Math.hypot(center.x - this.grassCenter.x, center.z - this.grassCenter.y) < 8) return;
    this.grassCenter.set(center.x, center.z);
    const R = this.grassRadius * (0.4 + this.quality * 0.6);
    const step = 2.5 - this.quality * 1.4;
    const counts = this.grass.map(() => 0);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let i = Math.floor((center.x - R) / step); i * step < center.x + R; i++)
      for (let j = Math.floor((center.z - R) / step); j * step < center.z + R; j++) {
        const x = (i + hash(i, j) * 0.9) * step, z = (j + hash(j, i + 5) * 0.9) * step;
        const d = Math.hypot(x - center.x, z - center.z);
        if (d > R) continue;
        const h = ground(x, z);
        if (h < 0.85 || h > 60) continue;
        const patch = noise(x / 13, z / 13);
        if (patch < 0.24 || pathMask(x, z) > 0.1 || slopeAt(x, z) > 0.65) continue;
        if (SITES.some((s) => s.r > 20 && s !== MEADOW && Math.hypot(x - s.x, z - s.z) < 13)) continue;
        if (CLEAR.some(([cx, cz, w, d]) => Math.abs(x - cx) < w && Math.abs(z - cz) < d)) continue;
        const wispy = noise(x / 21 + 8, z / 21) > 0.62 ? 1 : 0;
        const mesh = this.grass[wispy];
        if (!mesh || counts[wispy] >= mesh.instanceMatrix.count) continue;
        const fade = 1 - clamp((d - R * 0.6) / (R * 0.4));
        const s = (0.14 + hash(i + 3, j) * 0.17 + (patch - 0.3) * 0.25) * (0.35 + 0.65 * fade);
        q.setFromAxisAngle(up, hash(i, j + 7) * 6.28);
        pos.set(x, h - 0.03, z);
        m.compose(pos, q, sc.set(s * 1.25, s, s * 1.25));
        mesh.setMatrixAt(counts[wispy]++, m);
      }
    this.grass.forEach((g, i) => {
      g.count = counts[i];
      g.instanceMatrix.needsUpdate = true;
    });
  }

  setQuality(q: number) {
    this.quality = q;
    this.lastPos.set(1e9, 0, 0);
    this.grassCenter.set(1e9, 0);
  }

  update(camera: THREE.PerspectiveCamera, focus: THREE.Vector3, viewDist: number) {
    this.updateGrass(focus);
    const now = performance.now();
    if (now < this.grassRefreshT) return;
    this.grassRefreshT = now + 140;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    if (camera.position.distanceToSquared(this.lastPos) < 16 && dir.dot(this.lastDir) > 0.985) return;
    this.lastPos.copy(camera.position);
    this.lastDir.copy(dir);
    // widen the frustum so that small turns do not reveal gaps
    const proj = camera.projectionMatrix.clone();
    proj.elements[0] *= 0.72;
    proj.elements[5] *= 0.72;
    this.frustum.setFromProjectionMatrix(proj.multiply(camera.matrixWorldInverse));
    const cx = camera.position.x, cz = camera.position.z;
    const lodScale = 0.35 + this.quality * 0.65;
    let total = 0;
    const found: { i: Inst; d: number }[] = [];
    for (const s of Object.values(this.species)) {
      const near = s.near * lodScale;
      const far = Math.min(s.far ? s.far * lodScale : near, viewDist);
      const R = Math.max(near, far);
      found.length = 0;
      let nImp = 0;
      for (let i = Math.floor((cx - R) / CELL); i <= Math.floor((cx + R) / CELL); i++)
        for (let j = Math.floor((cz - R) / CELL); j <= Math.floor((cz + R) / CELL); j++) {
          const list = s.cells.get(ck(i, j));
          if (!list) continue;
          for (const t of list) {
            const d = Math.hypot(t.x - cx, t.z - cz);
            if (d > R) continue;
            this.sphere.center.set(t.x, t.y + t.h / 2, t.z);
            this.sphere.radius = t.r;
            // nearby objects are always kept so their shadows stay stable
            if (d > 35 && !this.frustum.intersectsSphere(this.sphere)) continue;
            if (d < near) found.push({ i: t, d });
            else if (s.impostor && d < far) s.impostor.setMatrixAt(nImp++, t.m);
          }
        }
      found.sort((a, b) => a.d - b.d);
      const cap = s.meshes[0]?.instanceMatrix.count ?? 0;
      const n = Math.min(found.length, cap);
      for (const mesh of s.meshes) {
        for (let k = 0; k < n; k++) mesh.setMatrixAt(k, found[k].i.m);
        mesh.count = n;
        mesh.visible = n > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (s.impostor) {
        for (let k = n; k < found.length; k++) s.impostor.setMatrixAt(nImp++, found[k].i.m);
        s.impostor.count = nImp;
        s.impostor.visible = nImp > 0;
        s.impostor.instanceMatrix.needsUpdate = true;
      }
      total += n + nImp;
    }
    this.visibleCount = total;
  }

  /** Hide small details from the water reflection pass */
  setReflectionPass(on: boolean) {
    for (const g of this.grass) g.visible = !on;
    for (const s of Object.values(this.species)) if (!s.shadow) for (const m of s.meshes) m.visible = !on && m.count > 0;
  }
}
