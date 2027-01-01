import * as THREE from 'three';
import { loadAll, Character, G, spawn, missing } from './assets';
import { buildHeights, buildTerrain, loadEverestDem, ground, riverX, riverHalf, clamp, lerp, smooth, HALF, SITES, FALLS, HEAD_FALLS, hash, fbm, HOTEL, RESTAURANT, BAR, ORCHARD, MEADOW, EVEREST_BASE, mountainTrailDistance } from './terrain';
import { clearColliders, resolve, floorAt, solidAt, platforms } from './collision';
import { Vegetation } from './vegetation';
import { Sky, WEATHERS, type WeatherName } from './sky';
import { Water, waveHeight } from './water';
import { Particles, Rain, Post } from './effects';
import { Sound } from './audio';
import { Input } from './input';
import { Boat, SPECS } from './boats';
import { World, PLACES, type Npc, type Pickup } from './world';
import { renderMapImage, drawMap, type MapState } from './map';
import { Expansion } from './expansion/expansion';
import type { ExpansionSave } from './expansion/activities';

export type Preset = 'low' | 'balanced' | 'high' | 'ultra';
export type CameraView = 'third' | 'close' | 'first';
export interface Settings {
  preset: Preset; fov: number; volume: number; sensitivity: number; reflections: number; renderScale: number;
  effects: boolean; autoWeather: boolean; dayLength: number; foliageDensity: number; objectDistance: number;
  shadowQuality: number; shadowDistance: number; waterQuality: number; particles: number;
  ambientOcclusion: boolean; antiAliasing: boolean; performanceMode: boolean;
  cameraView: CameraView; cameraDistance: number; showPerformanceMonitor: boolean;
}

export interface Hud {
  mode: 'foot' | 'swim' | 'boat';
  prompt: string;
  boat: { name: string; speed: number; condition: number } | null;
  pos: [number, number, number];
  place: string;
  time: string;
  weather: string;
  fps: number;
  fpsStable: boolean;
  frameTimeMs: number;
  preset: Preset;
  calls: number;
  tris: number;
  mission: { title: string; text: string; dist: number | null };
  coins: number;
  crystals: number;
  found: number;
  fishCount: number;
  stamina: number;
  altitude: number;
  oxygen: number;
  acclimatization: number;
  altitudeSickness: number;
  guide: boolean;
  race: { time: number; checkpoint: number; total: number; place: number; countdown: number } | null;
  fishing: null | { state: 'cast' | 'wait' | 'bite' | 'reel'; tension: number; zone: number; progress: number };
  dialog: { name: string; text: string } | null;
  toast: { id: number; title: string; sub: string } | null;
  fishLog: Record<string, { n: number; best: number }>;
  boatsFound: string[];
  discovered: string[];
  places: number;
  menu: { title: string; text: string; options: { label: string; detail?: string; disabled?: boolean }[] } | null;
  darts: { needle: number; throws: number; score: number; last: string } | null;
  note: { name: string; text: string } | null;
  boost: { name: string; t: number } | null;
  fade: number;
  riding: boolean;
  climbing: boolean;
}

interface SaveData {
  x: number; y: number; z: number; yaw: number; time: number; weather: WeatherName;
  coins: number; taken: string[]; discovered: string[]; mission: number; fishLog: Hud['fishLog']; boats: string[];
  boatState: Record<string, [number, number, number, number]>; inBoat: string | null; bestRace: number; checkpoint?: string;
  ext?: ExpansionSave;
}

const SAVE_KEY = 'riverbound-save-v1';
const AUTO_KEY = 'riverbound-auto-v1';
function parse<T>(s: string | null): T | object {
  try { return s ? (JSON.parse(s) as T) : {}; } catch { return {}; }
}
export const hasSave = () => !!(localStorage.getItem(SAVE_KEY) || localStorage.getItem(AUTO_KEY));

/** dry, safe respawn points */
const CHECKPOINTS: Record<string, [number, number]> = {
  village: [SITES[0].x - 18, SITES[0].z + 2],
  hamlet: [SITES[1].x + 6, SITES[1].z],
  harbour: [SITES[2].x - 6, SITES[2].z],
  mill: [SITES[5].x + 8, SITES[5].z],
  camp: [SITES[3].x - 6, SITES[3].z + 5],
  tower: [SITES[4].x - 7, SITES[4].z + 4],
  falls: [FALLS.poolX + 12, FALLS.z + 25],
  hotel: [HOTEL.x + 23, HOTEL.z + 3],
  kettle: [RESTAURANT.x + 11, RESTAURANT.z],
  driftwood: [BAR.x - 9, BAR.z - 3],
  orchard: [ORCHARD.x + 4, ORCHARD.z + 3],
  meadow: [MEADOW.x - 7, MEADOW.z - 1],
  'everest-base': [EVEREST_BASE.x - 8, EVEREST_BASE.z + 7],
};
const CORE = PLACES.filter((p) => !p.extra);
const PRESETS: Record<Preset, Partial<Settings>> = {
  low: { reflections: 0.08, renderScale: 0.65, effects: false, foliageDensity: 0.25, objectDistance: 0.42, shadowQuality: 0, shadowDistance: 28, waterQuality: 0.35, particles: 0.25, ambientOcclusion: false, antiAliasing: false, performanceMode: false },
  balanced: { reflections: 0.28, renderScale: 0.82, effects: true, foliageDensity: 0.55, objectDistance: 0.7, shadowQuality: 1, shadowDistance: 48, waterQuality: 0.55, particles: 0.55, ambientOcclusion: false, antiAliasing: false, performanceMode: false },
  high: { reflections: 0.5, renderScale: 1, effects: true, foliageDensity: 0.8, objectDistance: 0.92, shadowQuality: 2, shadowDistance: 78, waterQuality: 0.82, particles: 0.82, ambientOcclusion: true, antiAliasing: true, performanceMode: false },
  ultra: { reflections: 0.75, renderScale: 1, effects: true, foliageDensity: 1, objectDistance: 1, shadowQuality: 3, shadowDistance: 120, waterQuality: 1, particles: 1, ambientOcclusion: true, antiAliasing: true, performanceMode: false },
};

const MISSIONS = [
  { title: 'A Warm Welcome', text: 'Speak with Elder Rowan in Willowmere Village.', reward: 20 },
  { title: 'Take to the Water', text: 'Board a boat at the village dock (E).', reward: 30 },
  { title: 'Catch of the Day', text: "Catch 2 fish (F at water). Fisher Marla waits at Fisher's Hamlet.", reward: 80 },
  { title: 'The River Derby', text: 'Talk to Captain Isolde and finish the four-boat race.', reward: 120 },
  { title: 'Behind the Veil', text: 'Find the treasure chest at Whisper Falls, upriver.', reward: 150 },
  { title: 'Lights of the Valley', text: 'Gather 5 glowing crystals from hidden places.', reward: 250 },
  { title: 'River Legend', text: 'Discover all 10 locations of the valley.', reward: 500 },
  { title: 'Free Roam', text: 'The valley is yours. Collect every coin and beat your race time.', reward: 0 },
];

const FISH = [
  { name: 'River Perch', model: 'Tetra', min: 12, max: 28, diff: 0.7, w: 30 },
  { name: 'Golden Carp', model: 'Goldfish', min: 20, max: 45, diff: 0.9, w: 22 },
  { name: 'Red Snapper', model: 'RedSnapper', min: 30, max: 60, diff: 1.1, w: 18 },
  { name: 'Lake Koi', model: 'Koi', min: 35, max: 75, diff: 1.25, w: 14 },
  { name: 'River Piranha', model: 'Piranha', min: 18, max: 35, diff: 1.5, w: 9 },
  { name: 'Silver Tuna', model: 'Tuna', min: 60, max: 130, diff: 1.7, w: 5 },
  { name: 'Legendary Swordfish', model: 'Swordfish', min: 110, max: 190, diff: 2.1, w: 2 },
];

interface Rival { boat: Boat; name: string; color: string; lane: number; skill: number; cp: number; finished: number; stuck: number; reverse: number }
interface Race { active: boolean; t: number; countdown: number; cp: number; rivals: Rival[]; gates: { x: number; z: number; obj: THREE.Group }[]; finished: boolean }

export class Game {
  private renderer!: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1600);
  private sky!: Sky;
  private water!: Water;
  private veg!: Vegetation;
  world!: World;
  fx!: Particles;
  private rain!: Rain;
  private post!: Post;
  sound = new Sound();
  input!: Input;
  player!: Character;
  pos = new THREE.Vector3();
  vy = 0;
  private heading = 0;
  private grounded = true;
  private swimming = false;
  private stepT = 0;
  private boats: Boat[] = [];
  boat: Boat | null = null;
  private firstPersonHands = new THREE.Group();
  private firstPersonWheel!: THREE.Mesh;
  private firstPersonBar!: THREE.Mesh;
  private firstPersonPaddles: THREE.Group[] = [];
  private camYaw = 0;
  private camPitch = 0.28;
  private camDist = 5.5;
  private camPos = new THREE.Vector3();
  private reflectionPosition = new THREE.Vector3();
  private reflectionDirection = new THREE.Vector3();
  private renderDirection = new THREE.Vector3();
  private reflectionUpdatedAt = 0;
  private lastLook = 0;
  private shake = 0;
  private clock = new THREE.Clock();
  private raf = 0;
  paused = true;
  private running = false;
  private hudTimer = 0;
  private fps = 0;
  private frameTimeMs = 0;
  private fpsElapsed = 0;
  private fpsFrames = 0;
  private fpsWarmup = 0;
  private fpsStable = false;
  private wolfAlert = false;
  private rendererName = 'WebGL renderer';
  private autoScale = 1;
  private lowTime = 0;
  private highTime = 0;
  private weatherTimer = 140;
  private thunderTimer = 8;
  private autoSaveTimer = 30;
  action: { name: string; t: number } | null = null;
  private dialog: { npc: Npc; i: number; t: number } | null = null;
  private toast: Hud['toast'] = null;
  private toastQueue: { title: string; sub: string }[] = [];
  private toastT = 0;
  private toastId = 0;
  private mapImg!: HTMLCanvasElement;
  minimap: HTMLCanvasElement | null = null;
  bigmap: HTMLCanvasElement | null = null;
  waypoint: { x: number; z: number } | null = null;
  private race: Race | null = null;
  private fishing: null | { state: 'cast' | 'wait' | 'bite' | 'reel'; t: number; tension: number; zone: number; zoneV: number; progress: number; fish: (typeof FISH)[number]; bobber: THREE.Object3D; bx: number; bz: number } = null;
  private leaping: { o: THREE.Object3D; t: number; x: number; z: number; dx: number; dz: number } | null = null;
  private showFish: { o: THREE.Object3D; t: number } | null = null;

  // progress
  coins = 0;
  private taken = new Set<string>();
  private discovered = new Set<string>();
  private mission = 0;
  private fishLog: Hud['fishLog'] = {};
  private boatsFound = new Set<string>();
  private bestRace = 0;
  private checkpoint = 'village';

  settings: Settings;
  ext!: Expansion;
  private note: { name: string; text: string; t: number } | null = null;
  onHud: (h: Hud) => void = () => {};
  onPauseRequest: (what: 'pause' | 'map') => void = () => {};
  private resizeHandler = () => this.resize();
  private disposed = false;

  constructor(private container: HTMLElement) {
    const mobile = matchMedia('(pointer: coarse)').matches;
    const weak = mobile || (navigator.hardwareConcurrency || 4) <= 4;
    const saved = localStorage.getItem('riverbound-settings');
    const savedSettings = parse<Partial<Settings>>(saved) as Partial<Settings>;
    if ((savedSettings.preset as string) === 'performance') savedSettings.preset = 'balanced';
    this.settings = {
      preset: weak ? 'balanced' : 'high', fov: 62, volume: 0.7, sensitivity: 1, reflections: weak ? 0.2 : 0.5,
      renderScale: 1, effects: !weak, autoWeather: true, dayLength: 16,
      foliageDensity: weak ? 0.4 : 0.75, objectDistance: weak ? 0.58 : 0.9,
      shadowQuality: weak ? 1 : 2, shadowDistance: weak ? 42 : 75,
      waterQuality: weak ? 0.5 : 0.8, particles: weak ? 0.35 : 0.8,
      ambientOcclusion: !weak, antiAliasing: !weak, performanceMode: false,
      cameraView: 'third', cameraDistance: 5.5, showPerformanceMonitor: false,
      ...savedSettings,
    };
  }

  async init(onProgress: (p: number, label: string) => void) {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.info.autoReset = false;
    // software rasterisers are forced onto the lightest preset
    const gl = r.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    this.rendererName = name || String(gl.getParameter(gl.RENDERER)) || this.rendererName;
    if (/swiftshader|llvmpipe|software/i.test(name) && !localStorage.getItem('riverbound-settings')) {
      Object.assign(this.settings, { preset: 'low', reflections: 0, effects: false, renderScale: 0.6, foliageDensity: 0.2, objectDistance: 0.35, shadowQuality: 0, shadowDistance: 24, particles: 0.2, ambientOcclusion: false, antiAliasing: false, performanceMode: true });
    }
    this.container.appendChild(r.domElement);
    r.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
    this.input = new Input(r.domElement);

    await loadAll((p, l) => onProgress(p * 0.6, `Loading ${l}`));
    if (this.disposed) return;
    const step = async (p: number, label: string) => {
      onProgress(p, label);
      await new Promise((res) => setTimeout(res, 20));
    };
    onProgress(0.61, 'Loading Everest elevation model');
    await loadEverestDem();
    if (this.disposed) return;
    await step(0.62, 'Sculpting the valley');
    clearColliders();
    buildHeights();
    await step(0.7, 'Laying terrain');
    buildTerrain(this.scene);
    this.sky = new Sky(this.scene, r);
    await step(0.78, 'Filling the river');
    this.water = new Water(this.scene);
    this.fx = new Particles(this.scene);
    this.rain = new Rain(this.scene);
    this.post = new Post(r);
    await step(0.82, 'Growing forests');
    this.veg = new Vegetation(this.scene, r);
    this.veg.build();
    await step(0.9, 'Building villages');
    this.world = new World(this.scene);
    this.world.build();
    for (const m of this.world.moorings) this.boats.push(new Boat(SPECS[m.spec], this.scene, m.x, m.z, m.heading, m.key));
    this.player = new Character('Adventurer', 1.8);
    this.scene.add(this.player.root);
    this.createFirstPersonHands();
    await step(0.93, 'Furnishing the Riverview');
    this.ext = new Expansion(this, this.settings.preset === 'high' || this.settings.preset === 'ultra' ? 10 : 5);
    await step(0.95, 'Charting the map');
    this.mapImg = renderMapImage();
    this.resetState();
    window.addEventListener('resize', this.resizeHandler);
    this.applySettings();
    await step(0.98, 'Compiling shaders');
    this.updateCamera(1);
    this.veg.update(this.camera, this.pos, 600);
    this.sky.update(0.016, this.pos, this.camera);
    r.compile(this.scene, this.camera);
    onProgress(1, missing.length ? `Ready (fallbacks for: ${missing.join(', ')})` : 'Ready');
    this.running = true;
    this.clock.start();
    this.loop();
  }

  /* ------------------------------ shared helpers ---------------------------- */
  get facing() { return this.heading; }
  setFacing(h: number) { this.heading = h; }
  lookAlong(h: number) { this.camYaw = h; this.camPitch = 0.22; }
  get timeLabel() { return this.sky.label; }
  get rainLevel() { return this.sky.weather.rain; }
  get windStrength() { return this.sky.weather.wind; }
  get nightLevel() { return this.sky.night; }
  get fishTotal() { return Object.values(this.fishLog).reduce((a, v) => a + v.n, 0); }
  say(name: string, text: string) { this.note = { name, text, t: 5 }; }

  private createFirstPersonHands() {
    const sleeve = new THREE.MeshStandardMaterial({ color: '#465c4b', roughness: 0.92 });
    const skin = new THREE.MeshStandardMaterial({ color: '#b98261', roughness: 0.86 });
    const armGeo = new THREE.CapsuleGeometry(0.095, 0.42, 4, 8);
    const palmGeo = new THREE.SphereGeometry(0.105, 12, 8);
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.37, -0.44, -0.64);
      arm.rotation.z = side * 0.28;
      const sleeveMesh = new THREE.Mesh(armGeo, sleeve);
      sleeveMesh.rotation.z = -side * 0.48;
      sleeveMesh.position.set(-side * 0.055, -0.06, 0);
      const hand = new THREE.Mesh(palmGeo, skin);
      hand.position.set(-side * 0.13, 0.12, -0.07);
      arm.add(sleeveMesh, hand);
      this.firstPersonHands.add(arm);
    }
    this.firstPersonWheel = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 8, 28), new THREE.MeshStandardMaterial({ color: '#2c2d2c', metalness: 0.55, roughness: 0.4 }));
    this.firstPersonWheel.position.set(0, -0.54, -1.02);
    this.firstPersonHands.add(this.firstPersonWheel);
    this.firstPersonBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 8), this.firstPersonWheel.material);
    this.firstPersonBar.rotation.z = Math.PI / 2;
    this.firstPersonBar.position.set(0, -0.43, -0.77);
    this.firstPersonHands.add(this.firstPersonBar);
    for (const side of [-1, 1]) {
      const paddle = new THREE.Group();
      const wood = new THREE.MeshStandardMaterial({ color: '#76563a', roughness: 0.82 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 7), wood);
      shaft.position.y = -0.1;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.32, 0.045), wood);
      blade.position.y = -0.63;
      paddle.add(shaft, blade);
      paddle.position.set(side * 0.34, -0.3, -0.77);
      paddle.rotation.z = -side * 0.22;
      paddle.visible = false;
      this.firstPersonHands.add(paddle);
      this.firstPersonPaddles.push(paddle);
    }
    this.firstPersonHands.visible = false;
    this.camera.add(this.firstPersonHands);
  }

  getPerformanceStats() {
    return {
      fps: this.fpsStable ? this.fps : null,
      frameTimeMs: this.fpsStable ? this.frameTimeMs : null,
      resolution: `${this.renderer?.domElement.width ?? 0} × ${this.renderer?.domElement.height ?? 0}`,
      renderer: this.rendererName,
      preset: this.settings.preset,
      performanceMode: this.settings.performanceMode,
    };
  }

  replacePlayer(next: Character) {
    const parent = this.player.root.parent ?? this.scene;
    next.root.position.copy(this.player.root.position);
    next.root.rotation.copy(this.player.root.rotation);
    this.player.mixer.stopAllAction();
    parent.remove(this.player.root);
    parent.add(next.root);
    this.player = next;
    next.play(this.boat ? (this.boat.spec.motor ? 'drive' : 'sit') : 'idle');
    if (this.boat) this.boat.driver = next;
  }
  chooseMenu(i: number) { this.ext.acts.choose(i); this.onHud(this.hud(this.interaction())); }

  /* ------------------------------ state & saves ----------------------------- */
  private resetState() {
    this.endRace();
    this.cancelFishing();
    if (this.boat) this.leaveBoat(true);
    this.ext.acts.restore();
    this.note = null;
    this.coins = 0;
    this.taken.clear();
    this.discovered = new Set(['village']);
    this.mission = 0;
    this.fishLog = {};
    this.boatsFound = new Set();
    this.bestRace = 0;
    this.checkpoint = 'village';
    this.waypoint = null;
    this.dialog = null;
    this.toastQueue.length = 0;
    this.toast = null;
    this.world.pickups.forEach((p) => { p.taken = false; p.obj.visible = true; });
    this.world.moorings.forEach((m, i) => {
      const b = this.boats[i];
      b.pos.set(m.x, -b.spec.draft, m.z);
      b.heading = m.heading;
      b.vel.set(0, 0);
      b.condition = 100;
      b.idle(0);
    });
    const s = SITES[0];
    this.pos.set(s.x - 18, 0, s.z + 2);
    this.pos.y = floorAt(this.pos.x, this.pos.z, 20);
    this.vy = 0;
    this.heading = -Math.PI / 2;
    this.camYaw = -Math.PI / 2;
    this.camPitch = 0.22;
    this.sky.time = 9;
    this.sky.target = 'sunny';
    this.sky.weather = { ...WEATHERS.sunny };
    this.sky.refreshEnv();
    this.updateCamera(1);
  }

  newGame() {
    this.resetState();
    localStorage.removeItem(AUTO_KEY);
    this.notify('Willowmere Valley', 'Find Elder Rowan — follow the gold marker.');
  }

  private snapshot(): SaveData {
    const bs: SaveData['boatState'] = {};
    for (const b of this.boats) bs[b.key] = [b.pos.x, b.pos.z, b.heading, b.condition];
    return {
      x: this.ext.acts.savePos.x, y: this.ext.acts.savePos.y, z: this.ext.acts.savePos.z, ext: this.ext.acts.serialize(), yaw: this.camYaw, time: this.sky.time, weather: this.sky.target,
      coins: this.coins, taken: [...this.taken], discovered: [...this.discovered], mission: this.mission,
      fishLog: this.fishLog, boats: [...this.boatsFound], boatState: bs, inBoat: this.boat?.key ?? null, bestRace: this.bestRace, checkpoint: this.checkpoint,
    };
  }

  save(auto = false) {
    try {
      const data = JSON.stringify(this.snapshot());
      localStorage.setItem(auto ? AUTO_KEY : SAVE_KEY, data);
      if (!auto) { localStorage.setItem(AUTO_KEY, data); this.notify('Game Saved', 'Your journey is recorded.'); }
      return true;
    } catch {
      this.notify('Save failed', 'Browser storage is unavailable.');
      return false;
    }
  }

  load(auto = false) {
    const raw = auto ? localStorage.getItem(AUTO_KEY) ?? localStorage.getItem(SAVE_KEY) : localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(AUTO_KEY);
    if (!raw) return false;
    try {
      const d = JSON.parse(raw) as SaveData;
      this.resetState();
      this.coins = d.coins;
      this.taken = new Set(d.taken);
      this.discovered = new Set(d.discovered);
      this.mission = d.mission;
      this.fishLog = d.fishLog ?? {};
      this.boatsFound = new Set(d.boats);
      this.bestRace = d.bestRace ?? 0;
      this.checkpoint = d.checkpoint ?? 'village';
      for (const p of this.world.pickups) { p.taken = this.taken.has(p.id); p.obj.visible = !p.taken; }
      for (const b of this.boats) {
        const s = d.boatState[b.key];
        if (s) { b.pos.x = s[0]; b.pos.z = s[1]; b.heading = s[2]; b.condition = s[3]; b.idle(0); }
      }
      this.ext.acts.restore(d.ext);
      this.pos.set(d.x, d.y, d.z);
      // a save from before the expansion may stand where something has since been built
      if (!d.inBoat) { resolve(this.pos, 0.4, this.pos.y); this.pos.y = Math.max(this.pos.y, floorAt(this.pos.x, this.pos.z, this.pos.y + 0.5)); }
      this.camYaw = d.yaw;
      this.sky.time = d.time;
      this.sky.target = d.weather;
      this.sky.weather = { ...WEATHERS[d.weather] };
      this.sky.refreshEnv();
      const b = this.boats.find((x) => x.key === d.inBoat);
      if (b) this.enterBoat(b);
      this.updateCamera(1);
      this.notify('Journey Resumed', 'Welcome back to the valley.');
      return true;
    } catch (e) {
      console.warn('Corrupt save', e);
      return false;
    }
  }

  restart() { this.newGame(); }

  /** return to the last location checkpoint if stuck */
  unstuck() {
    this.endRace();
    this.cancelFishing();
    if (this.boat) this.leaveBoat(true);
    this.ext.acts.release();
    const q = PLACES.find((p) => p.id === this.checkpoint)!;
    const spot = CHECKPOINTS[q.id] ?? [SITES[0].x - 18, SITES[0].z + 2];
    this.pos.set(spot[0], floorAt(spot[0], spot[1], 60), spot[1]);
    this.vy = 0;
    this.player.root.position.copy(this.pos);
    this.updateCamera(1);
    this.notify('Returned to checkpoint', q.name);
  }

  /* -------------------------------- settings -------------------------------- */
  applySettings(patch?: Partial<Settings>) {
    let resetScale = false;
    if (patch) {
      resetScale = 'preset' in patch || 'renderScale' in patch || 'performanceMode' in patch;
      const next = { ...patch };
      if (next.preset && next.preset !== this.settings.preset) Object.assign(next, PRESETS[next.preset]);
      Object.assign(this.settings, next);
      localStorage.setItem('riverbound-settings', JSON.stringify(this.settings));
    }
    const s = this.settings;
    const performanceMode = s.performanceMode;
    const foliage = performanceMode ? Math.min(s.foliageDensity, 0.32) : s.foliageDensity;
    const reflections = performanceMode ? Math.min(s.reflections, 0.12) : s.reflections;
    const shadowQuality = performanceMode ? Math.min(s.shadowQuality, 1) : s.shadowQuality;
    const particles = performanceMode ? Math.min(s.particles, 0.28) : s.particles;
    this.sound.setVolume(s.volume);
    this.input.sensitivity = s.sensitivity;
    this.water.setQuality(reflections, performanceMode ? Math.min(s.waterQuality, 0.45) : s.waterQuality);
    this.sky.setShadows([0, 1024, 1536, 2048][Math.round(clamp(shadowQuality, 0, 3))], performanceMode ? Math.min(s.shadowDistance, 40) : s.shadowDistance);
    this.fx.limit = Math.round(300 + particles * 2200);
    this.rain.density = particles;
    this.veg.setQuality(foliage);
    G.foliage.value = foliage;
    this.post.bloom = s.effects && !performanceMode;
    if (resetScale) this.autoScale = 1;
    this.resize();
  }

  private get viewDist() {
    const distance = this.settings.performanceMode ? Math.min(this.settings.objectDistance, 0.58) : this.settings.objectDistance;
    return 140 + distance * 480;
  }

  private resize() {
    const w = this.container.clientWidth || window.innerWidth, h = this.container.clientHeight || window.innerHeight;
    const high = this.settings.preset === 'high' || this.settings.preset === 'ultra';
    const dprCap = this.settings.preset === 'ultra' ? 2 : high ? 1.5 : 1;
    const performanceScale = this.settings.performanceMode ? 0.82 : 1;
    const ratio = Math.min(window.devicePixelRatio || 1, dprCap) * this.settings.renderScale * this.autoScale * performanceScale;
    this.renderer.setPixelRatio(1);
    const bw = Math.max(2, Math.round(w * ratio)), bh = Math.max(2, Math.round(h * ratio));
    this.renderer.setSize(bw, bh, false);
    this.post.setSize(bw, bh, high, this.settings.antiAliasing && !this.settings.performanceMode ? 4 : 0);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setPaused(p: boolean) {
    this.paused = p;
    this.input.enabled = !p;
    this.input.reset();
    if (p) {
      if (document.pointerLockElement) document.exitPointerLock();
      this.sound.suspend();
    } else {
      this.sound.start();
      this.sound.resume();
      this.clock.getDelta();
      this.fpsElapsed = 0;
      this.fpsFrames = 0;
      this.fpsWarmup = 0;
      this.fpsStable = false;
      this.lowTime = 0;
      this.highTime = 0;
    }
  }

  setWeather(w: WeatherName) {
    this.sky.target = w;
    this.weatherTimer = 180;
  }
  setTime(t: number) {
    this.sky.time = t;
    this.sky.refreshEnv();
  }
  get timeOfDay() { return this.sky.time; }
  get weatherName() { return this.sky.target; }

  setWaypoint(x: number, z: number) {
    this.waypoint = this.waypoint && Math.hypot(this.waypoint.x - x, this.waypoint.z - z) < 30 ? null : { x, z };
    this.drawMaps();
  }

  dispose() {
    this.disposed = true;
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resizeHandler);
    this.input?.dispose();
    this.ext?.dispose();
    this.sound.suspend();
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
  }

  /* ------------------------------ notifications ----------------------------- */
  notify(title: string, sub = '') {
    this.toastQueue.push({ title, sub });
    if (this.toastQueue.length > 4) this.toastQueue.shift();
  }

  private completeMission(i: number) {
    if (this.mission !== i) return;
    const m = MISSIONS[i];
    this.coins += m.reward;
    this.mission++;
    this.sound.chime(true);
    this.notify(`Mission complete: ${m.title}`, `+${m.reward} gold`);
  }

  private missionGoal(): { x: number; z: number } | null {
    const p = (id: string) => PLACES.find((q) => q.id === id)!;
    const npc = (role: string) => this.world.npcs.find((n) => n.role === role)!.ch.root.position;
    switch (this.mission) {
      case 0: return npc('elder');
      case 1: return this.boats[0].pos;
      case 2: return npc('fisher');
      case 3: return this.race?.active ? this.race.gates[this.race.cp] ?? null : npc('race');
      case 4: return this.world.pickups.find((k) => k.id === 'falls')!;
      case 5: {
        const left = this.world.pickups.filter((k) => k.kind === 'crystal' && !k.taken);
        left.sort((a, b) => Math.hypot(a.x - this.pos.x, a.z - this.pos.z) - Math.hypot(b.x - this.pos.x, b.z - this.pos.z));
        return left[0] ?? null;
      }
      case 6: return CORE.filter((q) => !this.discovered.has(q.id)).sort((a, b) => Math.hypot(a.x - this.pos.x, a.z - this.pos.z) - Math.hypot(b.x - this.pos.x, b.z - this.pos.z))[0] ?? p('village');
      default: return null;
    }
  }

  private get coreFound() { return CORE.filter((p) => this.discovered.has(p.id)).length; }

  private get crystalCount() { return [...this.taken].filter((t) => /^k\d/.test(t)).length; }

  /* ---------------------------------- boats --------------------------------- */
  private enterBoat(b: Boat) {
    this.cancelFishing();
    this.ext.acts.release();
    this.boat = b;
    b.seat(this.player);
    this.swimming = false;
    this.camYaw = b.heading;
    this.sound.splash(0.2);
    this.water.addRipple(b.pos.x, b.pos.z, 0.8);
    if (!this.boatsFound.has(b.spec.id)) {
      this.boatsFound.add(b.spec.id);
      this.notify(`Boat discovered: ${b.spec.name}`, b.spec.blurb);
    }
    this.completeMission(1);
  }

  /** find dry footing or shallow water next to the boat */
  private exitSpot(b: Boat): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null, score = Infinity;
    for (let r = 2; r <= 8; r += 1)
      for (let a = 0; a < 16; a++) {
        const ang = b.heading + Math.PI / 2 + (a / 16) * Math.PI * 2;
        const x = b.pos.x + Math.sin(ang) * r, z = b.pos.z + Math.cos(ang) * r;
        const f = floorAt(x, z, 1.2);
        if (f < -0.5 || f > 3) continue;
        const q = { x, z };
        const push = resolve(q, 0.4, f);
        if (Math.hypot(push.x, push.z) > 0.05) continue;
        const s = r - (f > 0.4 ? 3 : 0);
        if (s < score) { score = s; best = new THREE.Vector3(x, f, z); }
      }
    return best;
  }

  private leaveBoat(silent = false) {
    const b = this.boat;
    if (!b) return;
    this.cancelFishing();
    const spot = this.exitSpot(b);
    // tying up at a dock repairs the hull (also covers touch play)
    if (!silent && b.condition < 100 && this.nearDock()) { b.condition = 100; this.notify('Boat repaired', 'The dock hands patched your hull.'); }
    b.seat(null);
    this.scene.add(this.player.root);
    this.boat = null;
    b.throttle = 0;
    if (spot) this.pos.copy(spot);
    else {
      // jump overboard
      this.pos.set(b.pos.x + Math.cos(b.heading) * 2.2, -0.9, b.pos.z - Math.sin(b.heading) * 2.2);
      if (!silent) { this.fx.splash(this.pos.x, 0, this.pos.z, 35); this.sound.splash(); }
    }
    this.vy = 0;
    this.heading = b.heading;
    this.player.root.rotation.set(0, this.heading, 0);
  }

  private nearestBoat(max: number) {
    let best: Boat | null = null, d = max;
    for (const b of this.boats) {
      const k = Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z) - b.spec.length * 0.35;
      if (k < d && Math.abs(this.pos.y - b.pos.y) < 3) { d = k; best = b; }
    }
    return best;
  }

  /* ---------------------------------- race ---------------------------------- */
  private startRace() {
    if (this.race) return;
    if (!this.boat) {
      // lend the player the nearest boat at the start line
      const b = this.boats.find((q) => q.key === 'motor1')!;
      this.enterBoat(b);
    }
    const player = this.boat!;
    const z0 = 96;
    const route = [z0 + 60, z0 + 130, 300, 355, 396, 355, 290, 210, 150, z0];
    const lanes = [14, 5, -5, 2, 0, -14, -20, -6, 3, 0];
    const gates = route.map((z, i) => {
      let x = riverX(z) + lanes[i] * (riverHalf(z) / 40);
      for (let k = 0; k < 12 && ground(x, z) > -1.6; k++) x = lerp(x, riverX(z), 0.3);
      const g = new THREE.Group();
      for (const side of [-1, 1]) {
        const barrel = spawn('Barrel', { h: 1.5 });
        barrel.position.set(side * 7, -0.55, 0);
        g.add(barrel);
        const pole = spawn('Coin_Star', { h: 1.2 });
        pole.position.set(side * 7, 1.7, 0);
        g.add(pole);
      }
      g.position.set(x, 0, z);
      this.scene.add(g);
      return { x, z, obj: g };
    });
    const grid = [-8, 0, 8];
    const names = ['Red Otter', 'Blue Heron', 'Green Pike'];
    const colors = ['#ff6b5e', '#58b7ff', '#7ee081'];
    const specIds = ['motor', 'motor', 'motor'];
    player.pos.x = riverX(z0) + 3;
    player.pos.z = z0;
    player.heading = Math.atan2(riverX(z0 + 25) - player.pos.x, 25);
    player.vel.set(0, 0);
    player.condition = 100;
    this.camYaw = player.heading;
    const rivals = names.map((name, i): Rival => {
      const x = riverX(z0) + grid[i] + (grid[i] >= 0 ? 7 : -1);
      const b = new Boat({ ...SPECS[specIds[i]] }, this.scene, x, z0, player.heading, 'rival' + i);
      // rivals match the player's hull so races stay fair
      const ps = player.spec;
      Object.assign(b.spec, { accel: ps.accel * 0.96, max: ps.max * (0.9 + i * 0.035), turn: Math.max(1.25, ps.turn), grip: 3 });
      const flag = spawn('Coin_Star', { h: 0.7 });
      flag.position.y = 2.6;
      (flag.children[0].children[0] as THREE.Mesh).material = new THREE.MeshStandardMaterial({ color: colors[i], emissive: colors[i], emissiveIntensity: 0.5 });
      b.group.add(flag);
      const ch = new Character(['Casual2', 'Worker_f', 'Farmer'][i], 1.75);
      b.seat(ch);
      return { boat: b, name, color: colors[i], lane: (i - 1) * 3.2, skill: 0.9 + i * 0.05, cp: 0, finished: 0, stuck: 0, reverse: 0 };
    });
    this.race = { active: true, t: 0, countdown: 3.99, cp: 0, rivals, gates, finished: false };
    this.waypoint = null;
    this.notify('River Derby', 'Pass between every pair of barrels. Down to the harbour and back!');
  }

  private endRace() {
    const r = this.race;
    if (!r) return;
    r.gates.forEach((g) => this.scene.remove(g.obj));
    r.rivals.forEach((v) => {
      v.boat.driver?.mixer.stopAllAction();
      this.scene.remove(v.boat.group);
    });
    this.race = null;
  }

  private placing() {
    const r = this.race!;
    const progress = (cp: number, x: number, z: number, fin: number) => (fin ? 1e6 - fin : cp * 1000 - Math.hypot((r.gates[cp]?.x ?? x) - x, (r.gates[cp]?.z ?? z) - z));
    const b = this.boat;
    const mine = b ? progress(r.cp, b.pos.x, b.pos.z, r.finished ? r.t : 0) : -1e9;
    return 1 + r.rivals.filter((v) => progress(v.cp, v.boat.pos.x, v.boat.pos.z, v.finished) > mine).length;
  }

  private updateRace(dt: number, t: number) {
    const r = this.race;
    if (!r) return;
    const counting = r.countdown > 0;
    if (counting) {
      const before = Math.ceil(r.countdown);
      r.countdown -= dt;
      if (Math.ceil(r.countdown) !== before) this.sound.beep(r.countdown <= 0);
    } else if (!r.finished) r.t += dt;

    for (const v of r.rivals) {
      const b = v.boat;
      const gate = r.gates[v.cp];
      let throttle = 0, steer = 0;
      if (!counting && gate) {
        // aim ahead along the river toward the next gate
        const dz = gate.z - b.pos.z;
        const dir = Math.sign(dz);
        const look = Math.abs(dz) > 22 ? b.pos.z + dir * 18 : gate.z + dir * 2;
        let tx = Math.abs(dz) > 22 ? riverX(look) + (gate.x - riverX(gate.z)) * 0.7 + v.lane : gate.x + v.lane * 0.6;
        const want = Math.atan2(tx - b.pos.x, look - b.pos.z);
        // obstacle avoidance: probe headings and pick the closest clear one
        const probe = (ang: number) => {
          for (let d = 4; d <= 19; d += 3) {
            const x = b.pos.x + Math.sin(ang) * d, z = b.pos.z + Math.cos(ang) * d;
            if (ground(x, z) > -0.8) return false;
            const q = { x, z };
            const p = resolve(q, 1.6, 0.2, true);
            if (p.x || p.z) return false;
            for (const o of this.boats.concat(r.rivals.map((k) => k.boat))) {
              if (o !== b && o !== this.boat && Math.hypot(o.pos.x - x, o.pos.z - z) < 2.6 && d < 12) return false;
            }
          }
          return true;
        };
        let chosen = want;
        for (const off of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.4, -1.4]) {
          if (probe(want + off)) { chosen = want + off; break; }
        }
        const err = Math.atan2(Math.sin(chosen - b.heading), Math.cos(chosen - b.heading));
        steer = clamp(-err * 2.2, -1, 1);
        // rubber band
        const gap = this.boat ? (v.cp - r.cp) : 0;
        throttle = clamp(v.skill - Math.abs(err) * 0.35 - gap * 0.07, 0.4, 1.05);
        if (v.reverse > 0) { v.reverse -= dt; throttle = -0.8; steer = -steer; }
        else {
          v.stuck = Math.abs(b.speed) < 1.2 && r.t > 3 ? v.stuck + dt : 0;
          if (v.stuck > 1.8) { v.reverse = 1.3; v.stuck = 0; }
        }
        if (Math.hypot(gate.x - b.pos.x, gate.z - b.pos.z) < 11) {
          v.cp++;
          if (v.cp >= r.gates.length) v.finished = r.t;
        }
      }
      b.update(dt, t, throttle, steer, !gate, this.water, this.fx);
      b.condition = Math.max(b.condition, 70);
      b.driver?.mixer.update(dt);
    }
    // boat-to-boat bumping
    const all = r.rivals.map((v) => v.boat);
    if (this.boat) all.push(this.boat);
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) this.bump(all[i], all[j]);

    const gate = r.gates[r.cp];
    r.gates.forEach((g, i) => {
      g.obj.visible = i >= r.cp && i <= r.cp + 1;
      g.obj.children.forEach((c, k) => { c.position.y = k % 2 ? 1.7 + Math.sin(t * 3) * 0.15 : -0.55 + waveHeight(g.x, g.z, t); if (k % 2) c.rotation.y = t * 2; c.scale.setScalar(i === r.cp ? 1.25 : 0.8); });
      const prev = i === 0 ? { x: riverX(96), z: 96 } : r.gates[i - 1];
      g.obj.rotation.y = Math.atan2(g.x - prev.x, g.z - prev.z);
    });
    if (gate && this.boat && !counting && Math.hypot(gate.x - this.boat.pos.x, gate.z - this.boat.pos.z) < 9) {
      r.cp++;
      this.sound.chime();
      if (r.cp >= r.gates.length) {
        const place = 1 + r.rivals.filter((v) => v.finished).length;
        r.finished = true;
        const prize = [200, 110, 60, 30][place - 1];
        this.coins += prize;
        const best = !this.bestRace || r.t < this.bestRace;
        if (best) this.bestRace = r.t;
        this.notify(`${['1st', '2nd', '3rd', '4th'][place - 1]} place — ${r.t.toFixed(1)}s`, `+${prize} gold${best ? ' · New best time!' : ''}`);
        this.completeMission(3);
        this.endRace();
        return;
      }
    }
    if (!this.boat) { this.notify('Race abandoned', 'You left your boat.'); this.endRace(); }
  }

  private bump(a: Boat, b: Boat) {
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    const d = Math.hypot(dx, dz), m = (a.spec.length + b.spec.length) * 0.27;
    if (d >= m || d < 0.01) return;
    const nx = dx / d, nz = dz / d, push = (m - d) / 2;
    a.pos.x -= nx * push; a.pos.z -= nz * push;
    b.pos.x += nx * push; b.pos.z += nz * push;
    const rel = (b.vel.x - a.vel.x) * nx + (b.vel.y - a.vel.y) * nz;
    if (rel < 0) {
      a.vel.x += nx * rel * 0.6; a.vel.y += nz * rel * 0.6;
      b.vel.x -= nx * rel * 0.6; b.vel.y -= nz * rel * 0.6;
      if (rel < -4 && (a === this.boat || b === this.boat)) { this.shake = 0.3; this.sound.thud(); }
    }
  }

  /* --------------------------------- fishing -------------------------------- */
  private castSpot(): [number, number] | null {
    const h = this.boat ? this.boat.heading : this.heading;
    for (const off of [0, 0.5, -0.5, 1.2, -1.2, 2, -2, Math.PI]) {
      for (const d of [7, 10, 4]) {
        const a = h + off + (this.boat ? 1.1 : 0);
        const x = this.pos.x + Math.sin(a) * d, z = this.pos.z + Math.cos(a) * d;
        if (ground(x, z) < -0.7 && floorAt(x, z, 3) < -0.5) return [x, z];
      }
    }
    return null;
  }

  private startFishing() {
    if (this.fishing || this.swimming || this.race || this.ext.acts.busy || (this.boat && Math.abs(this.boat.speed) > 2.5)) {
      if (this.boat) this.notify('Too fast to fish', 'Slow the boat first.');
      return;
    }
    const spot = this.castSpot();
    if (!spot) { this.notify('No water here', 'Stand at the riverbank or a dock.'); return; }
    const [bx, bz] = spot;
    const lake = Math.abs(bz - 270) < 100 ? 2.5 : 1;
    const bait = this.ext.acts.inv.bait > 0 ? 3 : 1;
    if (bait > 1) this.ext.acts.inv.bait--;
    const weights = FISH.map((f) => f.w * (f.diff > 1.2 ? lake * bait : 1));
    let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
    let fish = FISH[0];
    for (let i = 0; i < FISH.length; i++) { roll -= weights[i]; if (roll <= 0) { fish = FISH[i]; break; } }
    const bobber = spawn('Barrel', { h: 0.28 });
    (bobber.children[0].children as THREE.Mesh[]).forEach((m, i) => (m.material = new THREE.MeshStandardMaterial({ color: i ? '#ffffff' : '#e5352b', emissive: '#551010' })));
    bobber.position.set(bx, 0, bz);
    this.scene.add(bobber);
    this.fishing = { state: 'cast', t: 1.1, tension: 0.3, zone: 0.5, zoneV: 0, progress: 0.3, fish, bobber, bx, bz };
    if (!this.boat) {
      this.heading = Math.atan2(bx - this.pos.x, bz - this.pos.z);
      this.player.play('cast', 0.15, 1.4, true);
    }
  }

  private cancelFishing() {
    if (!this.fishing) return;
    this.scene.remove(this.fishing.bobber);
    this.fishing = null;
    if (this.boat) this.player.play(this.boat.spec.motor ? 'drive' : 'sit');
  }

  private updateFishing(dt: number, t: number, press: boolean, hold: boolean) {
    const f = this.fishing;
    if (!f) return;
    f.t -= dt;
    let y = waveHeight(f.bx, f.bz, t) - 0.08;
    if (f.state === 'cast') {
      const k = 1 - clamp(f.t / 1.1);
      const from = this.pos;
      f.bobber.position.set(lerp(from.x, f.bx, k), lerp(from.y + 2, y, k) + Math.sin(k * Math.PI) * 2.5, lerp(from.z, f.bz, k));
      if (f.t <= 0) {
        f.state = 'wait';
        f.t = 2 + Math.random() * 6 * (this.sky.weather.rain > 0.2 ? 0.6 : 1);
        this.water.addRipple(f.bx, f.bz, 0.7);
        this.fx.splash(f.bx, 0, f.bz, 8, 0.4);
        this.sound.splash(0.15);
        if (!this.boat) this.player.play('fishidle');
      }
      return;
    }
    if (f.state === 'wait') {
      if (Math.random() < dt * 0.5) this.water.addRipple(f.bx, f.bz, 0.25);
      if (press) { this.cancelFishing(); return; }
      if (f.t <= 0) { f.state = 'bite'; f.t = 1.4; this.sound.beep(true); this.water.addRipple(f.bx, f.bz, 1); this.fx.splash(f.bx, 0, f.bz, 14, 0.6); }
    } else if (f.state === 'bite') {
      y -= 0.18 + Math.sin(t * 25) * 0.08;
      if (press) { f.state = 'reel'; f.t = 25; if (!this.boat) this.player.play('reel'); }
      else if (f.t <= 0) { this.notify('It got away', 'Press the action button as soon as the float dips.'); this.cancelFishing(); return; }
    } else if (f.state === 'reel') {
      // keep the line tension inside the moving sweet spot
      f.zoneV += (Math.random() - 0.5) * dt * 5 * f.fish.diff;
      f.zoneV = clamp(f.zoneV, -0.35 * f.fish.diff, 0.35 * f.fish.diff);
      f.zone += f.zoneV * dt;
      if (f.zone < 0.18 || f.zone > 0.82) { f.zoneV *= -1; f.zone = clamp(f.zone, 0.18, 0.82); }
      f.tension = clamp(f.tension + (hold ? 0.75 : -0.65) * dt);
      const inside = Math.abs(f.tension - f.zone) < 0.17;
      f.progress = clamp(f.progress + (inside ? 0.24 : -0.13 * f.fish.diff) * dt);
      if (Math.random() < dt * 4) { this.fx.splash(f.bx, 0, f.bz, 4, 0.5); this.water.addRipple(f.bx, f.bz, 0.5); }
      f.bx = lerp(f.bx, this.pos.x, inside ? dt * 0.08 : 0);
      f.bz = lerp(f.bz, this.pos.z, inside ? dt * 0.08 : 0);
      y -= 0.1;
      if (f.progress >= 1) {
        const size = Math.round(f.fish.min + Math.random() ** 1.5 * (f.fish.max - f.fish.min));
        const log = this.fishLog[f.fish.name] ?? { n: 0, best: 0 };
        log.n++;
        log.best = Math.max(log.best, size);
        this.fishLog = { ...this.fishLog, [f.fish.name]: log };
        const gold = Math.round(size / 3);
        this.coins += gold;
        this.sound.chime(true);
        this.sound.splash();
        this.notify(`Caught: ${f.fish.name} (${size} cm)`, `+${gold} gold`);
        const o = spawn(f.fish.model, { len: 0.5 + size / 160 });
        this.scene.add(o);
        this.showFish = { o, t: 3 };
        if (Object.values(this.fishLog).reduce((a, v) => a + v.n, 0) >= 2) this.completeMission(2);
        this.cancelFishing();
        return;
      }
      if (f.progress <= 0 || f.t <= 0) { this.notify('The line snapped', 'Keep the marker inside the green zone.'); this.cancelFishing(); return; }
    }
    f.bobber.position.set(f.bx, y, f.bz);
  }

  /* -------------------------------- on foot --------------------------------- */
  private updateFoot(dt: number, t: number) {
    const inp = this.input;
    let mx = inp.right, mz = inp.forward;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const moving = len > 0.08;
    if (moving && this.fishing) this.cancelFishing();
    if (this.action) {
      this.action.t -= dt;
      if (this.action.t <= 0 || moving) this.action = null;
    }
    const sin = Math.sin(this.camYaw), cos = Math.cos(this.camYaw);
    const dx = sin * mz - cos * mx, dz = cos * mz + sin * mx;
    const depth = -ground(this.pos.x, this.pos.z);
    const wasSwim = this.swimming;
    this.swimming = depth > 1.15 && this.pos.y < -0.55 && floorAt(this.pos.x, this.pos.z, this.pos.y) < -1.1;
    const wading = !this.swimming && this.pos.y < -0.25;
    const acts = this.ext.acts;
    const onClimbRoute = acts.climbingActive && acts.climbingKit && mountainTrailDistance(this.pos.x, this.pos.z) < 14;
    const fatigue = acts.climbingStamina < 12 ? 0.35 : acts.climbingStamina < 35 ? 0.62 : 1;
    const oxygenFatigue = onClimbRoute && acts.climbingAltitude > 7000 && acts.climbingOxygen <= 0 ? 0.45 : 1;
    const exposure = onClimbRoute ? 1 - clamp(this.sky.weather.wind * 0.08 + smooth(135, 186, this.pos.y) * 0.12) : 1;
    const speed = this.swimming ? (inp.sprint ? 3.6 : 2.2) : onClimbRoute
      ? (inp.sprint && acts.climbingStamina > 40 ? 2.2 : 1.45) * fatigue * exposure * oxygenFatigue * acts.boost.mult
      : (inp.sprint ? 7.5 : Math.min(1, len) < 0.6 ? 2 : 4.2) * (wading ? 0.6 : 1) * acts.boost.mult;

    const nx = this.pos.x + dx * speed * dt, nz = this.pos.z + dz * speed * dt;
    // refuse to climb cliffs and mountainsides
    const canStep = (x: number, z: number) => {
      const h = floorAt(x, z, this.pos.y);
      const rise = h - floorAt(this.pos.x, this.pos.z, this.pos.y);
      const run = Math.hypot(x - this.pos.x, z - this.pos.z);
      const supportedClimb = acts.climbingActive && acts.climbingKit && mountainTrailDistance(x, z) < 6;
      const gradeLimit = supportedClimb ? 2.1 : 1.25;
      return Math.abs(x) < HALF - 12 && Math.abs(z) < HALF - 12 && (rise <= run * gradeLimit + 0.002 || h <= this.pos.y + 0.05);
    };
    if (moving) {
      if (canStep(nx, nz)) { this.pos.x = nx; this.pos.z = nz; }
      else if (canStep(nx, this.pos.z)) this.pos.x = nx;
      else if (canStep(this.pos.x, nz)) this.pos.z = nz;
      const want = Math.atan2(dx, dz);
      this.heading += Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading)) * Math.min(1, dt * 12);
    }
    resolve(this.pos, 0.38, this.pos.y);
    // boats and people are solid too
    const solid = (x: number, z: number, r: number) => {
      const ax = this.pos.x - x, az = this.pos.z - z, d = Math.hypot(ax, az);
      if (d < r && d > 0.001) { this.pos.x += (ax / d) * (r - d); this.pos.z += (az / d) * (r - d); }
    };
    for (const n of this.world.npcs) if (Math.abs(n.ch.root.position.y - this.pos.y) < 1.5) solid(n.ch.root.position.x, n.ch.root.position.z, 0.7);
    for (const a of this.world.animals) solid(a.x, a.z, 1);
    if (this.pos.y < 0.6) for (const b of this.boats) {
      const f = b.forward;
      for (const o of [-0.3, 0, 0.3]) solid(b.pos.x + f.x * b.spec.length * o, b.pos.z + f.y * b.spec.length * o, b.spec.length * 0.17);
    }

    const floor = floorAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.swimming) {
      this.pos.y = lerp(this.pos.y, -1.12 + waveHeight(this.pos.x, this.pos.z, t), 1 - Math.exp(-dt * 6));
      this.vy = 0;
      this.grounded = false;
      if (Math.random() < dt * (moving ? 7 : 1.5)) {
        this.water.addRipple(this.pos.x, this.pos.z, moving ? 0.6 : 0.3);
        if (moving) this.fx.splash(this.pos.x, 0, this.pos.z, 3, 0.3);
      }
      if (!wasSwim) { this.sound.splash(); this.fx.splash(this.pos.x, 0, this.pos.z, 35); }
    } else {
      if (inp.hit('Space') && this.grounded && !this.fishing && !onClimbRoute) { this.vy = 6.2; this.grounded = false; this.action = null; }
      this.vy -= (this.pos.y < -0.4 ? 9 : 18) * dt;
      if (this.pos.y < -0.4) this.vy = Math.max(this.vy, -3);
      this.pos.y += this.vy * dt;
      if (this.pos.y <= floor || (this.grounded && this.vy <= 0 && this.pos.y - floor < 0.55)) {
        if (this.vy < -9) { this.shake = 0.2; this.sound.thud(); }
        this.pos.y = floor;
        this.vy = 0;
        this.grounded = true;
      } else this.grounded = false;
    }

    // animation & footsteps
    const p = this.player;
    if (this.swimming) p.play(moving ? 'swim' : 'tread', 0.3, inp.sprint ? 1.4 : 1);
    else if (!this.grounded && this.pos.y - floor > 0.25) p.play('jump', 0.12);
    else if (this.fishing) { /* fishing clips handled by the fishing system */ }
    else if (this.action) p.play(this.action.name, 0.15, 1, true);
    else if (onClimbRoute) p.play(moving ? 'walk' : 'idle', 0.2, moving ? 0.62 : 1);
    else if (!moving) p.play('idle');
    else if (speed > 5) p.play('sprint', 0.2, 1);
    else if (speed > 3) p.play('jog', 0.2, 1.05);
    else p.play('walk', 0.2, 1.2);

    if (moving && this.grounded && !this.swimming) {
      this.stepT -= dt * speed;
      if (this.stepT <= 0) {
        this.stepT = 2.1;
        const onDeck = floor > ground(this.pos.x, this.pos.z) + 0.04;
        this.sound.footstep(this.pos.y < -0.1 ? 'water' : onDeck ? 'wood' : this.pos.y < 0.9 ? 'sand' : 'grass');
        if (this.pos.y < -0.1) { this.water.addRipple(this.pos.x, this.pos.z, 0.5); this.fx.splash(this.pos.x, 0, this.pos.z, 6, 0.4); }
      }
    }
    p.root.position.copy(this.pos);
    // swim clips are authored around the hips, so raise the body to the surface
    if (this.swimming) p.root.position.y += 1.06;
    p.root.rotation.set(0, this.heading, 0);
  }

  /* ------------------------------- interaction ------------------------------ */
  private interaction(): { label: string; run: () => void } | null {
    if (this.fishing) return null;
    const b = this.boat;
    const use = b ? null : this.ext.acts.interaction();
    if (use && use.dist < 0) return use;
    const marshal = this.world.npcs.find((n) => n.role === 'race')!;
    const mp = marshal.ch.root.position;
    if (b) {
      if (!this.race && Math.hypot(b.pos.x - mp.x, b.pos.z - mp.z) < 20) return { label: 'Start the River Derby', run: () => this.startRace() };
      if (Math.abs(b.speed) < 4) return { label: this.exitSpot(b) ? 'Step ashore' : 'Dive off the boat', run: () => this.leaveBoat() };
      return null;
    }
    let npc: Npc | null = null, nd = 2.6;
    for (const n of this.world.npcs) {
      const d = Math.hypot(n.ch.root.position.x - this.pos.x, n.ch.root.position.z - this.pos.z);
      if (d < nd && Math.abs(n.ch.root.position.y - this.pos.y) < 2) { nd = d; npc = n; }
    }
    if (use && (!npc || use.dist < nd)) return use;
    if (npc) {
      const n = npc;
      return {
        label: n.role === 'race' && this.dialog?.npc === n && !this.race ? 'Start the River Derby' : `Talk to ${n.name}`,
        run: () => {
          if (n.role === 'race' && this.dialog?.npc === n && this.dialog.i >= n.lines.length - 1) { this.dialog = null; this.startRace(); return; }
          const i = this.dialog?.npc === n ? (this.dialog.i + 1) % n.lines.length : 0;
          this.dialog = { npc: n, i, t: 7 };
          n.talking = 6;
          this.heading = Math.atan2(n.ch.root.position.x - this.pos.x, n.ch.root.position.z - this.pos.z);
          this.action = { name: 'talk', t: 1.6 };
          this.sound.click();
          if (n.role === 'elder') this.completeMission(0);
        },
      };
    }
    const chest = this.world.pickups.find((p) => p.kind === 'chest' && !p.taken && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 2 && Math.abs(p.y - this.pos.y) < 2);
    if (chest) return { label: 'Open the chest', run: () => { this.action = { name: 'pickup', t: 1.4 }; this.collect(chest); } };
    const boat = this.nearestBoat(this.swimming ? 2.8 : 3);
    if (boat) return { label: `Board ${boat.spec.name}`, run: () => this.enterBoat(boat) };
    return null;
  }

  private collect(p: Pickup) {
    p.taken = true;
    p.obj.visible = false;
    this.taken.add(p.id);
    for (let i = 0; i < 22; i++) this.fx.emit(p.x, p.y + 0.3, p.z, (Math.random() - 0.5) * 3, Math.random() * 3.5, (Math.random() - 0.5) * 3, 0.9, 0.16, 5, p.kind === 'crystal' ? 0xff7ac8 : 0xffd54a, 1);
    if (p.kind === 'coin') { this.coins += 10; this.sound.chime(); }
    else if (p.kind === 'crystal') {
      this.coins += 40;
      this.sound.chime(true);
      this.notify('Crystal found', `${this.crystalCount} of 7 · +40 gold`);
    } else {
      this.coins += 120;
      this.sound.chime(true);
      this.notify('Treasure chest opened', '+120 gold');
    }
  }

  private progressChecks() {
    for (const p of this.world.pickups) {
      if (p.taken || p.kind === 'chest') continue;
      const r = this.boat ? this.boat.spec.length * 0.5 : 1.2;
      if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < r && Math.abs(p.y - this.pos.y - 0.6) < 2.5) this.collect(p);
    }
    for (const q of PLACES) {
      // walking into a known location sets the checkpoint
      if (!this.boat && this.checkpoint !== q.id && CHECKPOINTS[q.id] && Math.hypot(q.x - this.pos.x, q.z - this.pos.z) < q.r) {
        this.checkpoint = q.id;
        this.notify('Checkpoint reached', q.name);
      }
      if (!this.discovered.has(q.id) && Math.hypot(q.x - this.pos.x, q.z - this.pos.z) < q.r) {
        this.discovered.add(q.id);
        this.coins += q.reward;
        this.sound.chime(true);
        this.notify(`Discovered: ${q.name}`, `${this.discovered.size}/${PLACES.length} locations · +${q.reward} gold`);
      }
    }
    // work done ahead of time still counts when its mission comes up
    if (this.boatsFound.size) this.completeMission(1);
    if (Object.values(this.fishLog).reduce((a, v) => a + v.n, 0) >= 2) this.completeMission(2);
    if (this.bestRace) this.completeMission(3);
    if (this.taken.has('falls')) this.completeMission(4);
    if (this.crystalCount >= 5) this.completeMission(5);
    if (this.coreFound >= CORE.length) this.completeMission(6);
  }

  /* --------------------------------- camera --------------------------------- */
  private updateCamera(dt: number) {
    const inp = this.input;
    const b = this.boat;
    const sens = 0.0026 * this.settings.sensitivity;
    if (inp.lookX || inp.lookY) this.lastLook = 0;
    this.lastLook += dt;
    this.camYaw -= inp.lookX * sens;
    this.camPitch = clamp(this.camPitch + inp.lookY * sens * 0.8, -0.35, 1.2);
    if (inp.zoom && !this.ext.acts.scope) {
      this.settings.cameraDistance = clamp(this.settings.cameraDistance + inp.zoom * 0.7, 3, 12);
      localStorage.setItem('riverbound-settings', JSON.stringify(this.settings));
    }
    this.camDist = this.settings.cameraDistance;
    if (b && this.lastLook > 1.6 && Math.abs(b.speed) > 1) {
      const d = Math.atan2(Math.sin(b.heading - this.camYaw), Math.cos(b.heading - this.camYaw));
      this.camYaw += d * Math.min(1, dt * 1.8);
      this.camPitch = lerp(this.camPitch, 0.26, Math.min(1, dt * 0.8));
    }
    const scope = this.ext.acts.scope;
    this.firstPersonHands.visible = false;
    this.player.root.visible = true;
    if (scope) {
      scope.yaw -= inp.lookX * sens * 0.25;
      scope.pitch = clamp(scope.pitch - inp.lookY * sens * 0.25, -0.5, 0.5);
      this.camera.position.copy(scope.from);
      this.camera.lookAt(scope.from.x + Math.sin(scope.yaw) * Math.cos(scope.pitch), scope.from.y + Math.sin(scope.pitch), scope.from.z + Math.cos(scope.yaw) * Math.cos(scope.pitch));
      this.camera.fov = clamp(this.camera.fov + inp.zoom * 3, 6, 30);
      if (this.camera.fov > 29) this.camera.fov = 14;
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld();
      return;
    }
    const firstPerson = this.settings.cameraView === 'first';
    this.firstPersonHands.visible = firstPerson;
    this.player.root.visible = !firstPerson;
    this.firstPersonWheel.visible = !!b?.spec.motor;
    this.firstPersonBar.visible = this.ext.acts.isRiding;
    this.firstPersonPaddles.forEach((paddle) => {
      paddle.visible = !!b && !b.spec.motor;
      paddle.rotation.x = Math.sin(G.time.value * 5) * (Math.abs(this.input.forward) > 0.1 ? 0.12 : 0.025);
    });
    if (firstPerson) {
      const target = new THREE.Vector3(
        b ? b.pos.x : this.pos.x,
        b ? b.pos.y + 1.65 : this.pos.y + (this.ext.acts.isRiding ? 1.48 : this.swimming ? 1.65 : 1.56),
        b ? b.pos.z : this.pos.z,
      );
      if (dt >= 1 || this.camPos.distanceTo(target) > 30) this.camPos.copy(target);
      else this.camPos.lerp(target, 1 - Math.exp(-dt * 10));
      this.camera.position.copy(this.camPos);
      const forward = new THREE.Vector3(Math.sin(this.camYaw), Math.sin(this.camPitch), Math.cos(this.camYaw));
      this.camera.lookAt(target.clone().addScaledVector(forward, 14));
      this.firstPersonHands.position.y = Math.sin(G.time.value * 7) * (Math.abs(this.input.forward) > 0.1 ? 0.012 : 0.003);
      const fov = this.settings.fov + (b ? clamp(Math.abs(b.speed) / 19) * 8 : 0);
      this.camera.fov = lerp(this.camera.fov, fov, Math.min(1, dt * 5));
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld();
      return;
    }
    const zone = this.ext.zone;
    const target = new THREE.Vector3();
    let dist = this.settings.cameraView === 'close' ? Math.min(this.camDist, 4) : this.camDist;
    if (b) {
      target.set(b.pos.x, b.pos.y + 2.1, b.pos.z);
      dist = (this.settings.cameraView === 'close' ? Math.min(this.camDist, 4) : this.camDist) + b.spec.length * 0.9 + Math.abs(b.speed) * 0.08;
    } else target.set(this.pos.x, this.pos.y + (this.swimming ? 1.9 : 1.55), this.pos.z);
    if (zone && !b) dist = Math.min(dist, zone.music === 'lobby' ? 6 : 3.4);
    const dir = new THREE.Vector3(-Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), -Math.cos(this.camYaw) * Math.cos(this.camPitch));
    // camera collision: march from the target and stop before solids
    let free = dist;
    for (let d = 0.6; d <= dist; d += 0.3) {
      if (solidAt(target.x + dir.x * d, target.y + dir.y * d, target.z + dir.z * d)) { free = Math.max(0.8, d - 0.4); break; }
    }
    const want = target.clone().addScaledVector(dir, free);
    want.y = Math.max(want.y, ground(want.x, want.z) + 0.4, 0.45);
    if (zone) want.y = Math.min(want.y, zone.y1 - 0.35);
    if (dt >= 1 || this.camPos.distanceTo(want) > 30) this.camPos.copy(want);
    else this.camPos.lerp(want, 1 - Math.exp(-dt * (free < dist - 0.2 ? 24 : 12)));
    this.camera.position.copy(this.camPos);
    if (this.shake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-dt * 6);
    }
    this.camera.lookAt(target);
    const speed = b ? Math.abs(b.speed) : 0;
    const fov = this.settings.fov + clamp(speed / 19) * 12 + (!b && inp.sprint && Math.abs(inp.forward) > 0.1 ? 4 : 0);
    this.camera.fov = lerp(this.camera.fov, fov, Math.min(1, dt * 4));
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /* -------------------------------- main loop ------------------------------- */
  private loop = () => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const raw = this.clock.getDelta();
    const dt = Math.min(raw, 0.05);
    if (this.paused) {
      // render a still, slowly living backdrop at low cost
      this.hudTimer -= dt;
      if (this.hudTimer > 0) return;
      this.hudTimer = 0.1;
      G.time.value += 0.1;
      this.sky.update(0.1, this.pos, this.camera);
      this.render();
      return;
    }
    if (raw > 0 && raw < 1) {
      this.fpsElapsed += raw;
      this.fpsFrames++;
      this.fpsWarmup += raw;
      if (this.fpsElapsed >= 1) {
        this.fps = this.fpsFrames / this.fpsElapsed;
        this.frameTimeMs = this.fpsElapsed * 1000 / this.fpsFrames;
        this.fpsStable = this.fpsWarmup >= 3;
        this.fpsElapsed = 0;
        this.fpsFrames = 0;
      }
    }
    this.step(dt);
    this.render();
  };

  step(dt: number) {
    const inp = this.input;
    G.time.value += dt;
    const t = G.time.value;
    this.sky.time = (this.sky.time + (dt * 24) / (this.settings.dayLength * 60)) % 24;

    const acts = this.ext.acts;
    if (acts.menu) {
      for (let i = 0; i < 9; i++) if (inp.hit(`Digit${i + 1}`)) acts.choose(i);
      if (inp.hit('KeyE', 'KeyX', 'Escape')) acts.close();
      inp.reset();
    } else {
      if (inp.hit('KeyM')) this.onPauseRequest('map');
      if (inp.hit('Escape', 'KeyP')) this.onPauseRequest('pause');
      if (inp.hit('KeyB') && !this.race && !this.fishing) acts.bagMenu();
      if (inp.hit('KeyL')) acts.toggleLantern();
    }

    const act = inp.hit('KeyE');
    const interaction = this.interaction();
    if (this.fishing) {
      this.updateFishing(dt, t, act || inp.hit('Space', 'KeyF'), inp.down('KeyE', 'Space', 'KeyF') || inp.held.jump);
      if (inp.hit('KeyX')) this.cancelFishing();
    } else if (inp.hit('KeyF')) this.startFishing();
    else if (act) interaction?.run();

    const b = this.boat;
    if (b) {
      const locked = (this.race?.countdown ?? 0) > 0;
      const impact = b.update(dt, t, locked || this.fishing ? 0 : inp.forward, locked ? 0 : inp.right, inp.jump && !this.fishing, this.water, this.fx, this.sky.weather.wind);
      if (impact) { this.shake = Math.min(0.5, impact * 0.05); this.sound.thud(); this.sound.splash(0.3); }
      this.pos.set(b.pos.x, Math.max(0, b.pos.y) + 0.2, b.pos.z);
      this.heading = b.heading;
      if (inp.hit('KeyR') && b.condition < 100 && this.nearDock()) { b.condition = 100; this.sound.chime(); this.notify('Boat repaired', 'Good as new.'); }
    } else if (!acts.updatePlayer(dt)) this.updateFoot(dt, t);

    for (const other of this.boats) {
      if (other === b) continue;
      if (other.vel.lengthSq() > 0.01) other.update(dt, t, 0, 0, true, this.water, this.fx);
      else other.idle(t);
      if (b && Math.hypot(b.pos.x - other.pos.x, b.pos.z - other.pos.z) < 10) this.bump(b, other);
    }
    this.updateRace(dt, t);
    // floating barrels, crates and logs are shoved aside by boats
    if (b) for (const f of this.world.floaters) {
      if (!f.drift) continue;
      const dx = f.x - b.pos.x, dz = f.z - b.pos.z, d = Math.hypot(dx, dz), m = b.spec.length * 0.45;
      if (d < m && d > 0.01) {
        f.x += (dx / d) * (m - d); f.z += (dz / d) * (m - d);
        b.vel.multiplyScalar(1 - Math.min(0.4, dt * 3));
        this.water.addRipple(f.x, f.z, 0.5);
        if (Math.abs(b.speed) > 3) { this.fx.splash(f.x, 0, f.z, 6, 0.6); this.sound.splash(0.12); }
      }
    }
    this.progressChecks();
    this.player.mixer.update(dt);

    const focus = this.pos;
    this.updateCamera(dt);
    this.world.update(dt, t, focus, this.sky.night, this.viewDist, this.ext.acts.lanternLit);
    if (this.world.wolfThreat !== this.wolfAlert) {
      this.wolfAlert = this.world.wolfThreat;
      if (this.wolfAlert) {
        this.sound.note(220, 1.8, 'sine', 0.045);
        this.sound.note(165, 2.2, 'triangle', 0.035, 0.18);
        this.notify('Wolves nearby', 'Keep your lantern lit and move carefully along the alpine route.');
      }
    }
    this.ext.update(dt, t, focus, this.sky.night, this.viewDist, this.water);
    if (this.note && (this.note.t -= dt) <= 0) this.note = null;
    this.sky.update(dt, focus, this.camera);
    const alpineFog = this.scene.fog as THREE.FogExp2;
    alpineFog.density *= 1 + smooth(125, 186, focus.y) * 0.45;
    this.updateWeather(dt, t);
    this.water.update(dt, this.camera, this.sky, (this.scene.fog as THREE.FogExp2).density);
    this.veg.update(this.camera, focus, this.viewDist);
    this.fx.update(dt);
    this.updateProps(dt, t);
    this.updateAudio(dt);

    if (this.dialog) {
      this.dialog.t -= dt;
      const n = this.dialog.npc.ch.root.position;
      if (this.dialog.t <= 0 || Math.hypot(n.x - this.pos.x, n.z - this.pos.z) > 6) this.dialog = null;
    }
    this.toastT -= dt;
    if (this.toastT <= 0) {
      const next = this.toastQueue.shift();
      this.toast = next ? { id: ++this.toastId, ...next } : null;
      this.toastT = next ? 3.4 : 0;
    }
    this.autoSaveTimer -= dt;
    if (this.autoSaveTimer <= 0 && !this.race) { this.autoSaveTimer = 25; this.save(true); }

    // dynamic resolution keeps modest hardware responsive
    this.lowTime = this.fpsStable && this.fps < 28 ? this.lowTime + dt : 0;
    if (this.lowTime > 4 && this.autoScale > 0.6) { this.autoScale -= 0.1; this.lowTime = 0; this.resize(); }
    this.highTime = this.fpsStable && this.fps > 55 ? this.highTime + dt : 0;
    if (this.highTime > 12 && this.autoScale < 0.99) { this.autoScale += 0.1; this.highTime = 0; this.resize(); }

    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.1;
      this.onHud(this.hud(interaction));
      this.drawMaps();
    }
    inp.endFrame();
  }

  private nearDock() {
    return platforms.some((p) => Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < p.hz + 7);
  }

  private updateWeather(dt: number, t: number) {
    const w = this.sky.weather;
    if (this.settings.autoWeather) {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = 100 + Math.random() * 120;
        const table: WeatherName[] = ['sunny', 'sunny', 'sunny', 'sunny', 'cloudy', 'cloudy', 'mist', 'rain', 'rain', 'heavy rain', 'storm', 'fog'];
        this.sky.target = table[Math.floor(Math.random() * table.length)];
        this.notify('Weather changing', this.sky.target.replace(/^\w/, (c) => c.toUpperCase()));
      }
    }
    this.sky.flash *= Math.exp(-dt * 7);
    if (this.sky.target === 'storm' && w.rain > 0.5) {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = 5 + Math.random() * 11;
        this.sky.flash = 1.1;
        setTimeout(() => !this.paused && this.sound.thunder(), 400 + Math.random() * 1400);
      }
    }
    const cam = this.camera.position;
    const indoors = this.ext.indoors;
    this.rain.update(cam, indoors ? 0 : w.rain, w.wind, this.sky.night);
    // splashes where drops hit ground and water
    const particles = this.settings.performanceMode ? Math.min(this.settings.particles, 0.28) : this.settings.particles;
    const n = Math.floor((indoors ? 0 : w.rain) * particles * 14);
    for (let i = 0; i < n; i++) {
      const x = this.pos.x + (Math.random() - 0.5) * 30, z = this.pos.z + (Math.random() - 0.5) * 30;
      const y = Math.max(ground(x, z), waveHeight(x, z, t));
      this.fx.emit(x, y + 0.05, z, (Math.random() - 0.5), 0.8 + Math.random(), (Math.random() - 0.5), 0.22, 0.07, 9, 0xbfd4ea, 0.6);
    }
    this.fx.light.value.copy(this.sky.horizon).multiplyScalar(0.7).addScalar(0.35 * (1 - this.sky.night) + 0.05);
  }

  private updateProps(dt: number, t: number) {
    const near = (v: THREE.Vector3, d: number) => Math.hypot(v.x - this.pos.x, v.z - this.pos.z) < d;
    for (const f of this.world.fires) if (near(f, 60) && Math.random() < dt * 14) {
      this.fx.emit(f.x + (Math.random() - 0.5) * 0.4, f.y, f.z + (Math.random() - 0.5) * 0.4, 0, 1 + Math.random(), 0, 0.6, 0.28, -0.4, Math.random() < 0.5 ? 0xff7a20 : 0xffb830, 0.9);
    }
    for (const c of this.world.chimneys) if (near(c, 120) && Math.random() < dt * 2.5) {
      this.fx.emit(c.x, c.y, c.z, this.sky.weather.wind * 0.8, 0.9, 0.1, 3.5, 0.6, -0.05, 0xb8b8b8, 0.28);
    }
    // waterfall mist
    for (const [x, z, spread] of [[FALLS.poolX - 13, FALLS.z, 6], [HEAD_FALLS.x, HEAD_FALLS.z - 1, 18]]) {
      if (Math.hypot(x - this.pos.x, z - this.pos.z) < 200 && Math.random() < dt * 22) {
        this.fx.emit(x + (Math.random() - 0.5) * 3, 0.5, z + (Math.random() - 0.5) * spread, Math.random() * 1.2, 0.6 + Math.random() * 1.4, (Math.random() - 0.5), 2.4, 1.6, 0.2, 0xeef6ff, 0.22);
      }
    }
    // morning / mist patches drifting over the river
    if (this.sky.weather.mist > 0.3 && Math.random() < dt * 9 * this.sky.weather.mist) {
      const z = this.pos.z + (Math.random() - 0.5) * 90;
      this.fx.emit(riverX(z) + (Math.random() - 0.5) * riverHalf(z) * 2, 0.8, z, 0.5, 0, 0.3, 7, 5, 0, 0xdfe8ee, 0.09);
    }
    // fish leaping from the river
    if (!this.leaping && Math.random() < dt * 0.25) {
      const z = this.pos.z + (Math.random() - 0.5) * 60;
      const x = riverX(z) + (Math.random() - 0.5) * riverHalf(z);
      if (ground(x, z) < -1.5 && Math.hypot(x - this.pos.x, z - this.pos.z) < 55) {
        const o = spawn(FISH[Math.floor(hash(t * 10 | 0, 3) * 4)].model, { len: 0.7 });
        this.scene.add(o);
        const a = Math.random() * 6.28;
        this.leaping = { o, t: 0, x, z, dx: Math.sin(a), dz: Math.cos(a) };
        this.fx.splash(x, 0, z, 12, 0.6);
        this.water.addRipple(x, z, 0.9);
      }
    }
    const l = this.leaping;
    if (l) {
      l.t += dt;
      const k = l.t / 0.9;
      l.o.position.set(l.x + l.dx * k * 2.4, Math.sin(k * Math.PI) * 1.4 - 0.2, l.z + l.dz * k * 2.4);
      l.o.rotation.order = 'YXZ';
      l.o.rotation.set((k - 0.5) * 2.2, Math.atan2(l.dx, l.dz), 0);
      if (k >= 1) {
        this.fx.splash(l.o.position.x, 0, l.o.position.z, 12, 0.6);
        this.water.addRipple(l.o.position.x, l.o.position.z, 0.9);
        this.scene.remove(l.o);
        this.leaping = null;
      }
    }
    const s = this.showFish;
    if (s) {
      s.t -= dt;
      s.o.position.set(this.pos.x, this.pos.y + 2.5 + Math.sin(t * 3) * 0.08, this.pos.z);
      s.o.rotation.y = t * 1.8;
      if (s.t <= 0) { this.scene.remove(s.o); this.showFish = null; }
    }
  }

  private updateAudio(dt: number) {
    const p = this.pos;
    const dr = Math.max(0, Math.abs(p.x - riverX(p.z)) - riverHalf(p.z));
    const falls = Math.max(1 - Math.hypot(p.x - FALLS.poolX, p.z - FALLS.z) / 110, 1 - Math.hypot(p.x - HEAD_FALLS.x, p.z - HEAD_FALLS.z) / 150, 0);
    const b = this.boat;
    const muffle = this.ext.indoors ? 0.18 : 1;
    this.sound.music(this.ext.music);
    this.sound.update(dt, {
      river: (1 - smooth(0, 60, dr)) * muffle, falls: falls * falls * muffle, wind: (0.25 + this.sky.weather.wind * 0.6 + smooth(15, 80, p.y)) * muffle,
      rain: this.sky.weather.rain * (this.ext.indoors ? 0.35 : 1), forest: (0.25 + smooth(0.35, 0.6, fbm(p.x / 110 + 5, p.z / 110 + 2, 3)) * 0.75) * muffle, night: this.sky.night,
      engine: b?.spec.motor ? 1 : 0, throttle: b?.throttle ?? 0, boatSpeed: b ? Math.abs(b.speed) : 0,
    });
  }

  private hud(interaction: { label: string } | null): Hud {
    const b = this.boat;
    const p = this.pos;
    const goal = this.waypoint ?? this.missionGoal();
    const here = PLACES.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r);
    const onRiver = Math.abs(p.x - riverX(p.z)) < riverHalf(p.z);
    const m = MISSIONS[Math.min(this.mission, MISSIONS.length - 1)];
    let extra = '';
    if (this.mission === 2) extra = ` (${Math.min(2, Object.values(this.fishLog).reduce((a, v) => a + v.n, 0))}/2)`;
    if (this.mission === 5) extra = ` (${this.crystalCount}/5)`;
    if (this.mission === 6) extra = ` (${this.coreFound}/${CORE.length})`;
    let prompt = interaction?.label ?? '';
    if (b && !this.race && b.condition < 100 && this.nearDock()) prompt = prompt ? `${prompt}  ·  [R] Repair` : 'Press R to repair';
    const r = this.race;
    const f = this.fishing;
    return {
      mode: b ? 'boat' : this.swimming ? 'swim' : 'foot',
      prompt,
      boat: b ? { name: b.spec.name, speed: Math.abs(b.speed) * 3.6, condition: b.condition } : null,
      pos: [Math.round(p.x), Math.round(p.y), Math.round(p.z)],
      place: here?.name ?? (onRiver ? 'Serpent River' : p.y > 30 ? 'High Ridges' : 'Willow Woods'),
      time: this.sky.label,
      weather: this.sky.target,
      fps: this.fpsStable ? Math.round(this.fps) : 0,
      fpsStable: this.fpsStable,
      frameTimeMs: this.fpsStable ? this.frameTimeMs : 0,
      preset: this.settings.preset,
      calls: this.renderer.info.render.calls,
      tris: this.renderer.info.render.triangles,
      mission: { title: m.title, text: m.text + extra, dist: goal ? Math.round(Math.hypot(goal.x - p.x, goal.z - p.z)) : null },
      coins: this.coins,
      crystals: this.crystalCount,
      found: this.discovered.size,
      fishCount: Object.values(this.fishLog).reduce((a, v) => a + v.n, 0),
      stamina: this.ext.acts.climbingActive ? this.ext.acts.climbingStamina / 100 : 1,
      altitude: this.ext.acts.climbingAltitude,
      oxygen: this.ext.acts.climbingOxygen / 100,
      acclimatization: this.ext.acts.climbingAcclimatization / 100,
      altitudeSickness: this.ext.acts.climbingAltitudeSickness / 100,
      guide: this.ext.acts.hasGuide,
      race: r ? { time: r.t, checkpoint: r.cp, total: r.gates.length, place: this.placing(), countdown: r.countdown } : null,
      fishing: f ? { state: f.state, tension: f.tension, zone: f.zone, progress: f.progress } : null,
      dialog: this.dialog ? { name: this.dialog.npc.name, text: this.dialog.npc.lines[this.dialog.i] } : null,
      toast: this.toast,
      fishLog: this.fishLog,
      boatsFound: [...this.boatsFound],
      discovered: [...this.discovered],
      places: PLACES.length,
      menu: this.ext.acts.menu && { title: this.ext.acts.menu.title, text: this.ext.acts.menu.text, options: this.ext.acts.menu.options.map(({ label, detail, disabled }) => ({ label, detail, disabled })) },
      darts: this.ext.acts.darts && { ...this.ext.acts.darts },
      note: this.note,
      boost: this.ext.acts.boost.t > 0 ? { name: this.ext.acts.boost.name, t: Math.ceil(this.ext.acts.boost.t) } : null,
      fade: Math.min(1, this.ext.acts.fade),
      riding: this.ext.acts.isRiding,
      climbing: this.ext.acts.climbingActive,
    };
  }

  mapState(): MapState {
    const goal = this.missionGoal();
    return {
      x: this.pos.x, z: this.pos.z, heading: this.boat ? this.boat.heading : this.heading,
      discovered: this.discovered, goal: goal ? { x: goal.x, z: goal.z } : null, waypoint: this.waypoint,
      boats: this.boats.filter((b) => b !== this.boat && this.boatsFound.has(b.spec.id)).map((b) => ({ x: b.pos.x, z: b.pos.z })),
      rivals: this.race?.rivals.map((v) => ({ x: v.boat.pos.x, z: v.boat.pos.z, c: v.color })) ?? [],
      pickups: this.world.pickups.filter((p) => !p.taken && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 70),
    };
  }

  drawMaps() {
    if (!this.mapImg) return;
    const s = this.mapState();
    for (const [c, mini] of [[this.minimap, true], [this.bigmap, false]] as const) {
      const ctx = c?.getContext('2d');
      if (c && ctx) drawMap(ctx, this.mapImg, s, { mini, w: c.width, h: c.height });
    }
  }

  private render() {
    const r = this.renderer;
    r.info.reset();
    const now = performance.now();
    const elapsed = now - this.reflectionUpdatedAt;
    this.camera.getWorldDirection(this.renderDirection);
    const cameraMoved = this.camera.position.distanceToSquared(this.reflectionPosition) > 1;
    const cameraTurned = this.renderDirection.dot(this.reflectionDirection) < 0.985;
    if (this.settings.reflections > 0 && (elapsed >= 1000 || (elapsed >= 80 && (cameraMoved || cameraTurned)))) {
      // Reuse a recent reflection while the camera is steady; skip rain and other small details in the pass.
      const small = [this.fx.points, this.rain.mesh];
      const was = small.map((o) => o.visible);
      small.forEach((o) => (o.visible = false));
      this.ext.setMirror(false);
      this.veg.setReflectionPass(true);
      this.ext.setReflectionPass(true);
      this.water.renderReflection(r, this.scene, this.camera, this.post.main.width, this.post.main.height);
      this.veg.setReflectionPass(false);
      this.ext.setReflectionPass(false);
      small.forEach((o, i) => (o.visible = was[i]));
      this.reflectionPosition.copy(this.camera.position);
      this.reflectionDirection.copy(this.renderDirection);
      this.reflectionUpdatedAt = now;
    }
    this.ext.setMirror((this.settings.preset === 'high' || this.settings.preset === 'ultra') && this.settings.effects && !this.settings.performanceMode);
    r.setRenderTarget(this.post.main);
    r.render(this.scene, this.camera);

    const u = this.post.uniforms;
    const sunW = this.camera.position.clone().addScaledVector(this.sky.sunDir, 500).project(this.camera);
    const facing = this.camera.getWorldDirection(new THREE.Vector3()).dot(this.sky.sunDir);
    u.uSun.value.set(sunW.x * 0.5 + 0.5, sunW.y * 0.5 + 0.5);
    u.uRays.value = this.settings.effects && facing > 0.2 && this.sky.sunDir.y > 0 ? 0.32 * smooth(0.2, 0.75, facing) * (1 - this.sky.weather.cloud * 0.8) : 0;
    u.uRayColor.value.copy(this.sky.sunColor);
    u.uAO.value = this.settings.ambientOcclusion && !this.settings.performanceMode ? 0.55 : 0;
    u.uBlur.value = this.settings.effects && this.boat ? clamp((Math.abs(this.boat.speed) - 9) / 10) : 0;
    u.uExposure.value = lerp(1.0, 1.35, this.sky.night);
    u.uDamage.value = this.boat ? clamp((40 - this.boat.condition) / 40) : 0;
    u.uUnder.value = this.camera.position.y < 0 ? 1 : 0;
    this.post.render();
  }
}
