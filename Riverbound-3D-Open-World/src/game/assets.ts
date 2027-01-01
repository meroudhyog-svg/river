import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import animData from '../assets/anims.json';

const modelUrls = import.meta.glob('../assets/models/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const texUrls = import.meta.glob('../assets/tex/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const premiumPublicModels: [string, string][] = [
  ['local_bus', '/models/Bus.glb'],
  ['animated_fire', '/models/animated_fire.glb'],
  ['fuel_truck', '/models/fuel_truck.glb'],
  ['jeep_cherokee_overland_2026', '/models/jeep_cherokee_overland_2026.glb'],
  ['jeep_compass_limited_altitude_2026', '/models/jeep_compass_limited_altitude_2026.glb'],
  ['jeep_wrangler_sport_s_1941_2025', '/models/jeep_wrangler_sport_s_1941_2025.glb'],
  ['2023_jeep_wrangler_rubicon_392_20th_anniversary', '/models/2023_jeep_wrangler_rubicon_392_20th_anniversary.glb'],
];

export interface Part { geo: THREE.BufferGeometry; mat: THREE.Material }
export interface Proto { name: string; parts: Part[]; size: THREE.Vector3 }

/** Shared uniforms for wind and wetness, updated once per frame */
export const G = {
  time: { value: 0 },
  wind: { value: 0.3 },
  foliage: { value: 1 },
  wet: { value: 0 },
};

const gltfs = new Map<string, GLTF>();
const textures = new Map<string, THREE.Texture>();
const protos = new Map<string, Proto>();
export const missing: string[] = [];

export async function loadPremium(name: string) {
  if (gltfs.has(name)) return true;
  const entry = premiumPublicModels.find(([premiumName]) => premiumName === name);
  if (!entry) return false;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  try {
    const gltf = await loader.loadAsync(entry[1]);
    gltfs.set(name, gltf);
    protos.delete(name);
    return true;
  } catch (error) {
    console.warn('Premium model failed', name, error);
    missing.push(name);
    return false;
  }
}

export async function loadAll(onProgress: (p: number, label: string) => void) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const models = Object.entries(modelUrls);
  const texs = Object.entries(texUrls);
  const total = models.length + texs.length;
  let done = 0;
  const tick = (label: string) => onProgress(++done / total, label);
  const tl = new THREE.TextureLoader();
  await Promise.all([
    ...texs.map(async ([path, url]) => {
      const name = path.split('/').pop()!.replace('.webp', '');
      try {
        const t = await tl.loadAsync(url);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 4;
        if (name.endsWith('_d')) t.colorSpace = THREE.SRGBColorSpace;
        textures.set(name, t);
      } catch (e) {
        console.warn('Texture failed', name, e);
        missing.push(name);
      }
      tick('Textures');
    }),
    ...models.map(async ([path, url]) => {
      const name = path.split('/').pop()!.replace('.glb', '');
      try {
        gltfs.set(name, await loader.loadAsync(url));
      } catch (e) {
        console.warn('Model failed', name, e);
        missing.push(name);
      }
      tick(name.replace(/_/g, ' '));
    }),
  ]);
}

export function tex(name: string): THREE.Texture {
  return textures.get(name) ?? new THREE.Texture();
}

/* ---------------------------- material upgrades ---------------------------- */

const upgraded = new WeakSet<THREE.Material>();
const NOISE = /* glsl */ `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`;

/** Gives flat-colour and textured materials PBR response: surface variation, grain, wetness and wind. */
export function upgradeMaterial(m: THREE.Material, opts: { skinned?: boolean } = {}) {
  if (upgraded.has(m)) return;
  upgraded.add(m);
  const mat = m as THREE.MeshStandardMaterial;
  if (!mat.isMeshStandardMaterial) return;
  const n = mat.name;
  const foliage = /Leaves|Grass|Flower|Green|Sail|Fabric/i.test(n) && !opts.skinned;
  const leafy = /Leaves|Grass|Flowers/.test(n);
  const wood = /wood|bark|plank/i.test(n);
  const stone = /stone|rock|plaster|rooftiles|beige/i.test(n);
  mat.metalness = /metal|gold|steel|bell/i.test(n) ? 0.75 : 0;
  mat.roughness = /metal|gold|steel|bell/i.test(n) ? 0.35 : /window|eye/i.test(n) ? 0.15 : wood ? 0.72 : 0.9;
  if (leafy) {
    mat.transparent = false;
    mat.alphaTest = 0.45;
    mat.side = THREE.DoubleSide;
    mat.depthWrite = true;
  }
  if (/gold/i.test(n)) { mat.color.set('#ffc742'); mat.emissive.set('#6a4200'); }
  if (/Fire/.test(n)) { mat.emissive.set('#ff7a1a'); mat.emissiveIntensity = 2.5; }
  if (/^Skin/.test(n)) mat.color.multiply(new THREE.Color(0.86, 0.7, 0.6));
  if (n === 'Grass') mat.color.multiply(new THREE.Color(0.8, 0.92, 0.55));
  if (n === 'DarkGreen' && !opts.skinned) mat.color.multiplyScalar(1.45);
  const sway = foliage && /Leaves|Grass|Flowers/.test(n);
  const variation = opts.skinned ? 0.1 : wood ? 0.34 : stone ? 0.3 : 0.18;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = G.time;
    sh.uniforms.uWind = G.wind;
    sh.uniforms.uFoliage = G.foliage;
    sh.uniforms.uWet = G.wet;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uWind; uniform float uFoliage; varying vec3 vVarPos;`)
      .replace('#include <project_vertex>', `
        vec4 wp4 = vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
        #endif
        wp4 = modelMatrix * wp4;
        ${sway ? `float sw = sin(uTime*1.7 + wp4.x*.21 + wp4.z*.17) + .5*sin(uTime*3.9 + wp4.x*.9 + wp4.y);
        float patch = fract(sin(dot(floor(wp4.xyz*vec3(.65,1.3,.65)),vec3(12.9898,78.233,37.719)))*43758.5453);
        float selected = step(1.0-uFoliage,patch);
        float distanceFade = 1.0-smoothstep(55.0,170.0,length((viewMatrix*wp4).xyz));
        float amt = uWind * selected * distanceFade * min(max(transformed.y,0.0)*.06, .35);
        wp4.x += sw*amt; wp4.z += sw*amt*.6;` : ''}
        vVarPos = ${opts.skinned ? 'position*40.0' : 'wp4.xyz'};
        vec4 mvPosition = viewMatrix * wp4;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uWet; varying vec3 vVarPos; ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float nv = vn(vVarPos*${wood ? 'vec3(5.0,1.2,5.0)' : 'vec3(2.3)'}) * .65 + vn(vVarPos*9.0)*.35;
        diffuseColor.rgb *= 1.0 + (nv-.5)*${(variation * 2).toFixed(2)};
        diffuseColor.rgb *= 1.0 - uWet*.22;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (nv-.5)*.25 - uWet*.45, .08, 1.0);`);
  };
  mat.customProgramCacheKey = () => `up_${sway}_${wood}_${variation}_${!!opts.skinned}`;
  mat.needsUpdate = true;
}

/* -------------------------------- prototypes ------------------------------- */

function toFloat(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
  return new THREE.BufferAttribute(out, a.itemSize);
}

/** Static model flattened to one geometry per material, centred on x/z with base at y=0 */
export function proto(name: string): Proto {
  const cached = protos.get(name);
  if (cached) return cached;
  const g = gltfs.get(name);
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  if (g) {
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const src = mesh.geometry;
      const geo = new THREE.BufferGeometry();
      const sk = mesh as THREE.SkinnedMesh;
      const pos = toFloat(src.attributes.position);
      // skinned meshes (fish) need bind-pose skinning applied to have correct size
      if (sk.isSkinnedMesh) {
        sk.skeleton.update();
        const v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i);
          sk.applyBoneTransform(i, v);
          pos.setXYZ(i, v.x, v.y, v.z);
        }
      }
      geo.setAttribute('position', pos);
      if (src.attributes.normal) geo.setAttribute('normal', toFloat(src.attributes.normal));
      geo.setAttribute('uv', src.attributes.uv ? toFloat(src.attributes.uv) : new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
      if (src.index) geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(src.index.array), 1));
      else geo.setIndex([...Array(pos.count).keys()]);
      geo.applyMatrix4(mesh.matrixWorld);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const mat = mesh.material as THREE.Material;
      if (!groups.has(mat)) groups.set(mat, []);
      groups.get(mat)!.push(geo);
    });
  }
  const parts: Part[] = [];
  const box = new THREE.Box3();
  for (const [mat, geos] of groups) {
    const geo = geos.length > 1 ? mergeGeometries(geos)! : geos[0];
    geo.computeBoundingBox();
    box.union(geo.boundingBox!);
    upgradeMaterial(mat);
    parts.push({ geo, mat });
  }
  if (!parts.length) {
    // fallback only if an asset failed to load (reported in the HUD)
    const geo = new THREE.DodecahedronGeometry(0.5);
    geo.translate(0, 0.5, 0);
    geo.computeBoundingBox();
    box.union(geo.boundingBox!);
    parts.push({ geo, mat: new THREE.MeshStandardMaterial({ color: '#7a6a55' }) });
  }
  const c = box.getCenter(new THREE.Vector3());
  for (const p of parts) {
    p.geo.translate(-c.x, -box.min.y, -c.z);
    p.geo.computeBoundingBox();
    p.geo.computeBoundingSphere();
  }
  const out = { name, parts, size: box.getSize(new THREE.Vector3()) };
  protos.set(name, out);
  return out;
}

/** A placeable copy of a static prototype. Sized by target height or length. */
export function spawn(name: string, opts: { h?: number; len?: number; w?: number; s?: number; shadow?: boolean } = {}) {
  const p = proto(name);
  const grp = new THREE.Group();
  const inner = new THREE.Group();
  const s = opts.s ?? (opts.h ? opts.h / p.size.y : opts.len ? opts.len / p.size.z : opts.w ? opts.w / p.size.x : 1);
  for (const part of p.parts) {
    const m = new THREE.Mesh(part.geo, part.mat);
    m.castShadow = opts.shadow ?? true;
    m.receiveShadow = true;
    inner.add(m);
  }
  inner.scale.setScalar(s);
  grp.add(inner);
  grp.userData.size = p.size.clone().multiplyScalar(s);
  return grp;
}

export function animated(name: string, height = 1) {
  const g = gltfs.get(name);
  if (!g) return { root: new THREE.Group(), mixer: null };
  const root = skeletonClone(g.scene);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  if (size.y > 0) root.scale.setScalar(height / size.y);
  root.updateMatrixWorld(true);
  const mixer = g.animations.length ? new THREE.AnimationMixer(root) : null;
  for (const clip of g.animations) mixer?.clipAction(clip).play();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
  return { root, mixer };
}

/* -------------------------------- characters ------------------------------- */

type ClipData = { d: number; n: number; q: string; p: string };
const clipCache: Record<string, Map<string, THREE.AnimationClip>> = {};

function bytes(b64: string) {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u.buffer;
}

function clipsFor(set: 'm' | 'f') {
  if (clipCache[set]) return clipCache[set];
  const data = animData as unknown as { bones: Record<string, string[]>; pos: string[]; sets: Record<string, Record<string, ClipData>> };
  const map = new Map<string, THREE.AnimationClip>();
  for (const [key, c] of Object.entries(data.sets[set])) {
    const q = new Int16Array(bytes(c.q));
    const p = new Float32Array(bytes(c.p));
    const times = Float32Array.from({ length: c.n }, (_, i) => (c.d * i) / (c.n - 1));
    const bones = data.bones[set];
    const nb = bones.length;
    const tracks: THREE.KeyframeTrack[] = bones.map((bone, b) => {
      const v = new Float32Array(c.n * 4);
      for (let f = 0; f < c.n; f++) for (let k = 0; k < 4; k++) v[f * 4 + k] = q[(f * nb + b) * 4 + k] / 32767;
      return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times as unknown as number[], v as unknown as number[]);
    });
    data.pos.forEach((bone, b) => {
      const v = new Float32Array(c.n * 3);
      for (let f = 0; f < c.n; f++) for (let k = 0; k < 3; k++) v[f * 3 + k] = p[(f * data.pos.length + b) * 3 + k];
      tracks.push(new THREE.VectorKeyframeTrack(`${bone}.position`, times as unknown as number[], v as unknown as number[]));
    });
    map.set(key, new THREE.AnimationClip(key, c.d, tracks));
  }
  clipCache[set] = map;
  return map;
}

export class Character {
  root = new THREE.Group();
  mixer: THREE.AnimationMixer;
  current = '';
  bones: Record<string, THREE.Object3D> = {};
  private actions = new Map<string, THREE.AnimationAction>();
  private clips: Map<string, THREE.AnimationClip>;

  constructor(model: string, height = 1.8) {
    const g = gltfs.get(model);
    const female = /_f$/.test(model);
    this.clips = clipsFor(female ? 'f' : 'm');
    const scene = g ? (skeletonClone(g.scene) as THREE.Group) : new THREE.Group();
    scene.traverse((o) => {
      this.bones[o.name] ??= o;
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        upgradeMaterial(m.material as THREE.Material, { skinned: true });
      }
    });
    scene.scale.setScalar(height / 1.88);
    this.root.add(scene);
    // the adventurer backpack is a rigid mesh: parent it to the chest
    const pack = this.bones['Backpack'];
    if (pack && this.bones['Chest']) {
      this.root.updateMatrixWorld(true);
      this.bones['Chest'].attach(pack);
    }
    this.mixer = new THREE.AnimationMixer(scene);
    this.play('idle');
    this.mixer.update(Math.random() * 2);
  }

  play(name: string, fade = 0.22, speed = 1, once = false) {
    let a = this.actions.get(name);
    if (!a) {
      const clip = this.clips.get(name);
      if (!clip) return;
      a = this.mixer.clipAction(clip);
      this.actions.set(name, a);
    }
    a.timeScale = speed;
    if (this.current === name) return;
    const prev = this.actions.get(this.current);
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    a.clampWhenFinished = once;
    a.play();
    if (prev) a.crossFadeFrom(prev, fade, false);
    this.current = name;
  }

  duration(name: string) {
    return this.clips.get(name)?.duration ?? 1;
  }
}

/** Animated wildlife */
export function animal(name: string, height: number) {
  const g = gltfs.get(name);
  const root = new THREE.Group();
  if (!g) return { root, mixer: null as THREE.AnimationMixer | null, play: (_: string) => {} };
  const scene = skeletonClone(g.scene);
  const size = proto(name).size;
  scene.scale.setScalar(height / size.y);
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.frustumCulled = false;
      upgradeMaterial(m.material as THREE.Material, { skinned: true });
    }
  });
  root.add(scene);
  const mixer = new THREE.AnimationMixer(scene);
  let cur = '';
  let act: THREE.AnimationAction | null = null;
  const play = (n: string) => {
    if (n === cur) return;
    const clip = g.animations.find((a) => a.name === n || a.name.split('|').pop() === n) ?? g.animations[0];
    if (!clip) return;
    const next = mixer.clipAction(clip);
    next.reset().play();
    if (act && act !== next) next.crossFadeFrom(act, 0.3, false);
    act = next;
    cur = n;
  };
  play('Idle');
  return { root, mixer, play };
}
