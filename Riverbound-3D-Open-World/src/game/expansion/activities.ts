import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Character } from '../assets';
import { resolve, floorAt, addCollider } from '../collision';
import { ground, HALF, EVEREST_BASE, EVEREST_CAMPS, EVEREST_VERTICAL_SCALE, mountainTrailDistance, slopeAt } from '../terrain';
import type { Game } from '../game';
import type { Door } from './builder';
import type { Expansion } from './expansion';

export interface MenuOption { label: string; detail?: string; disabled?: boolean; run: () => void }
export interface Menu { title: string; text: string; options: MenuOption[] }
export interface Seat { x: number; y: number; z: number; heading: number; top: number }
export interface SwingState { on: boolean; group: THREE.Group }
export interface Inventory { apple: number; feed: number; bait: number; lantern: number; climbingKit: number; oxygen: number }
export interface ExpansionSave {
  outfit: string; inv: Inventory; keys: string[]; sold: number; lantern: boolean; lamps: boolean; bikes: [number, number, number][];
  summitReached?: boolean; everestPermit?: boolean; guideHired?: boolean; everestStage?: number; acclimatization?: number;
  acclimatizedCamps?: number[]; oxygen?: number; altitudeSickness?: number; everestDescending?: boolean;
  rescueInsurance?: boolean; weatherBriefed?: boolean;
}
export interface Interaction { label: string; run: () => void; dist: number }

export const OUTFITS: [string, string][] = [
  ['Adventurer', 'Explorer'], ['Casual2', 'City casual'], ['Farmer', 'Farmhand'], ['Worker_m', 'Work gear'],
  ['Casual_f', 'Summer casual'], ['Worker_f', 'Artisan'], ['Medieval_f', 'Valley traditional'], ['Beach', 'Beachwear'],
];

const TUNES: Record<string, number[]> = {
  'River Waltz': [392, 494, 587, 494, 440, 523, 659, 523, 494, 587, 784, 587, 523, 440, 392],
  'Willow Lullaby': [523, 440, 392, 330, 392, 440, 523, 587, 523, 440, 392, 330, 294, 330, 262],
  'Harbour Jig': [392, 392, 523, 523, 587, 659, 587, 523, 494, 440, 392, 440, 494, 523, 523],
};

const BOOKS = [
  'The Serpent River was named for the way it loops twice before reaching the sea.',
  'Old millers say the stones in Bluebell Meadow grow warm before a storm.',
  'A sailor once swore the swordfish prefers the deep water of Lantern Lake.',
  'The Derby began as a wager between a miller and a fisherman. Both lost.',
  'Seven crystals were scattered in the valley. Only the patient find them all.',
];

/* ------------------------------- bicycles --------------------------------- */
/** merge an object's direct meshes by material */
function batch(root: THREE.Object3D) {
  const bins = new Map<THREE.Material, THREE.Mesh[]>();
  for (const c of [...root.children]) {
    const m = c as THREE.Mesh;
    if (!m.isMesh) continue;
    const mat = m.material as THREE.Material;
    if (!bins.has(mat)) bins.set(mat, []);
    bins.get(mat)!.push(m);
  }
  for (const [mat, list] of bins) {
    const geo = mergeGeometries(list.map((m) => { m.updateMatrix(); return m.geometry.clone().applyMatrix4(m.matrix); }))!;
    list.forEach((m) => { root.remove(m); m.geometry.dispose(); });
    const out = new THREE.Mesh(geo, mat);
    out.castShadow = true;
    root.add(out);
  }
}

class Bike {
  group = new THREE.Group();
  private wheels: THREE.Object3D[] = [];
  private fork = new THREE.Group();
  constructor(public x: number, public z: number, public heading: number, color: THREE.Material, dark: THREE.Material, metal: THREE.Material, leather: THREE.Material, y: number) {
    const tube = (parent: THREE.Object3D, a: number[], b: number[], r: number, m: THREE.Material) => {
      const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), m);
      mesh.position.copy(va).addScaledVector(d, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      mesh.castShadow = true;
      parent.add(mesh);
    };
    for (const wz of [-0.62, 0.62]) {
      const w = new THREE.Group();
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 10, 40), dark);
      tyre.rotation.y = Math.PI / 2;
      tyre.castShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.014, 6, 40), metal);
      rim.rotation.y = Math.PI / 2;
      w.add(tyre, rim);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI;
        tube(w, [0, Math.cos(a) * 0.3, Math.sin(a) * 0.3], [0, -Math.cos(a) * 0.3, -Math.sin(a) * 0.3], 0.005, metal);
      }
      w.position.set(0, 0.37, wz);
      this.wheels.push(w);
      this.group.add(w);
    }
    const crank = [0, 0.33, -0.05], seat = [0, 0.86, -0.25], head = [0, 0.86, 0.42];
    tube(this.group, crank, seat, 0.028, color);
    tube(this.group, crank, head, 0.032, color);
    tube(this.group, [0, 0.78, -0.22], head, 0.026, color);
    for (const s of [-0.06, 0.06]) {
      tube(this.group, [s, 0.37, -0.62], crank, 0.018, color);
      tube(this.group, [s, 0.37, -0.62], [0, 0.78, -0.22], 0.018, color);
      tube(this.fork, [s, 0.37, 0.62], [0, 0.72, 0.47], 0.018, metal);
    }
    tube(this.fork, [0, 0.72, 0.47], [0, 1.08, 0.36], 0.024, color);
    tube(this.fork, [-0.3, 1.08, 0.34], [0.3, 1.08, 0.34], 0.018, metal);
    for (const s of [-0.29, 0.29]) tube(this.fork, [s - 0.05, 1.08, 0.34], [s + 0.05, 1.08, 0.34], 0.028, leather);
    tube(this.group, seat, [0, 0.96, -0.27], 0.018, metal);
    const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), leather);
    saddle.scale.set(0.9, 0.4, 1.7);
    saddle.position.set(0, 0.98, -0.28);
    tube(this.group, [-0.14, 0.33, -0.05], [0.14, 0.33, -0.05], 0.022, dark);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.22, 12, 1, true), leather);
    basket.position.set(0, 0.95, 0.62);
    (leather as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    this.group.add(saddle, this.fork, basket);
    for (const part of [...this.wheels, this.fork, this.group]) batch(part);
    this.place(y, 0);
  }
  place(y: number, spin: number) {
    this.group.position.set(this.x, y, this.z);
    this.group.rotation.y = this.heading;
    for (const w of this.wheels) w.rotation.x += spin;
  }
}

/* ------------------------------- activities ------------------------------- */
export class Activities {
  menu: Menu | null = null;
  inv: Inventory = { apple: 0, feed: 0, bait: 0, lantern: 0, climbingKit: 0, oxygen: 0 };
  outfit = 'Adventurer';
  boost = { mult: 1, t: 0, name: '' };
  fade = 0;
  darts: null | { needle: number; t: number; throws: number; score: number; last: string } = null;
  scope: null | { yaw: number; pitch: number; from: THREE.Vector3 } = null;
  bikes: Bike[] = [];
  private riding: { bike: Bike; speed: number } | null = null;
  private seated: { seat: Seat; from: THREE.Vector3; swing?: SwingState } | null = null;
  private pushing = false;
  private sold = 0;
  private lanternOn = false;
  private climbing = false;
  private stamina = 100;
  private oxygen = 0;
  private acclimatization = 0;
  private altitudeSickness = 0;
  private sicknessWarned = false;
  private everestStage = 0;
  private acclimatizedCamps = new Set<number>();
  private everestPermit = false;
  private guideHired = false;
  private rescueInsurance = false;
  private weatherBriefed = false;
  private guide: Character | null = null;
  private everestDescending = false;
  private oxygenWarned = false;
  private summitReached = false;
  private lantern = new THREE.PointLight('#ffca80', 0, 18, 1.6);
  private wishes = 0;
  private bikeHomes: [number, number, number][] = [];

  constructor(private game: Game, private ex: Expansion) {
    game.scene.add(this.lantern);
  }

  get sound() { return this.game.sound; }
  get busy() { return !!(this.seated || this.riding || this.scope); }
  get isRiding() { return !!this.riding; }
  get lanternLit() { return this.lanternOn; }
  get climbingActive() { return this.climbing; }
  get climbingStamina() { return this.stamina; }
  get climbingKit() { return this.inv.climbingKit > 0; }
  get hasEverestPermit() { return this.everestPermit; }
  get hasGuide() { return this.guideHired; }
  get climbingOxygen() { return this.oxygen; }
  get climbingAcclimatization() { return this.acclimatization; }
  get climbingAltitudeSickness() { return this.altitudeSickness; }
  get climbingAltitude() { return Math.max(0, Math.round(this.game.pos.y / EVEREST_VERTICAL_SCALE)); }
  get currentEverestStage() { return this.everestStage; }

  addBike(x: number, z: number, heading: number) {
    const m = this.ex.mats;
    const colors = [m.redPaint.mat, m.bluePaint.mat, m.gold.mat];
    const b = new Bike(x, z, heading, colors[this.bikes.length % 3], m.rubber.mat, m.steel.mat, m.leather.mat.clone(), floorAt(x, z, 50));
    this.game.scene.add(b.group);
    this.bikes.push(b);
    this.bikeHomes.push([x, z, heading]);
  }

  say(name: string, text: string) { this.game.say(name, text); }

  /* --------------------------------- menus -------------------------------- */
  open(title: string, text: string, options: MenuOption[]) {
    this.menu = { title, text, options: [...options, { label: 'Close', run: () => {} }] };
    if (document.pointerLockElement) document.exitPointerLock();
    this.sound.click();
  }
  choose(i: number) {
    const o = this.menu?.options[i];
    if (!o || o.disabled) return;
    this.menu = null;
    this.sound.click();
    o.run();
  }
  close() { this.menu = null; }

  private pay(cost: number) {
    if (this.game.coins < cost) { this.say('', 'Not enough gold.'); return false; }
    this.game.coins -= cost;
    return true;
  }
  private consume(name: string, mult: number, secs: number, line: string) {
    this.boost = { mult, t: secs, name };
    this.game.action = { name: 'interact', t: 1.2 };
    this.sound.chime();
    this.game.notify(name, line);
  }
  private item(label: string, cost: number, detail: string, run: () => void): MenuOption {
    return { label: `${label} — ${cost ? `${cost} gold` : 'free'}`, detail, disabled: this.game.coins < cost, run: () => { if (this.pay(cost)) run(); } };
  }

  receptionMenu() {
    const keys = this.ex.hotel.keys;
    this.open('Riverview Hotel · Reception', `“Welcome. How may I help you?”  You have ${this.game.coins} gold.`, [
      { label: keys.has('std') ? 'Room 101 — key in hand' : 'Take the key to Room 101 — free', detail: 'Upstairs, off the east gallery', disabled: keys.has('std'), run: () => { keys.add('std'); this.sound.chime(); this.game.notify('Room key received', 'Room 101 is upstairs, past the chandelier.'); } },
      keys.has('suite') ? { label: 'Riverview Suite — key in hand', disabled: true, run: () => {} } : this.item('Riverview Suite key', 150, 'Yours for the whole journey', () => { keys.add('suite'); this.game.notify('Suite key received', 'Enjoy your stay.'); }),
      { label: 'Ask what there is to see', run: () => this.say('Arjun (Reception)', 'The Copper Kettle by Lantern Lake, the Driftwood bar across the river, Orchard Hollow further south, and Bluebell Meadow up north. Press M for the map.') },
      { label: 'Wait in the lounge for an hour', run: () => this.skipTime((this.game.timeOfDay + 1) % 24) },
    ]);
  }

  sleepMenu() {
    this.open('Rest', 'Sleep until…', ([['Dawn', 6.2], ['Midday', 12], ['Sunset', 18.4], ['Midnight', 0]] as const).map(([label, h]) => ({ label, run: () => this.skipTime(h) })));
  }
  private skipTime(h: number) {
    this.fade = 1.8;
    this.game.setTime(h);
    this.sound.note(262, 1.5, 'sine', 0.08);
    this.game.notify('You feel rested', `It is now ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`);
    this.game.save(true);
  }

  wardrobeMenu() {
    this.open('Wardrobe', 'Choose an outfit', OUTFITS.map(([m, label]) => ({ label, disabled: m === this.outfit, run: () => { this.setOutfit(m); this.game.notify('Outfit changed', label); } })));
  }
  setOutfit(model: string) {
    if (model === this.outfit) return;
    this.outfit = model;
    const next = new Character(model, 1.8);
    this.game.replacePlayer(next);
  }

  barMenu() {
    this.open('The Driftwood', `“What will it be?”  You have ${this.game.coins} gold.`, [
      this.item('River spring water', 0, 'A light step for 30 s', () => this.consume('Spring water', 1.08, 30, 'Cool and clear.')),
      this.item('Mango lassi', 12, 'Faster for 90 s', () => this.consume('Mango lassi', 1.18, 90, 'Sweet and bright.')),
      this.item('Himalayan ginger tea', 10, 'Faster for 2 min', () => this.consume('Ginger tea', 1.12, 120, 'Warmth right to your boots.')),
      this.item('Night-owl coffee', 20, 'Much faster for 60 s', () => this.consume('Night-owl coffee', 1.35, 60, 'Your legs have opinions.')),
    ]);
  }

  diningMenu() {
    const caught = this.game.fishTotal, fresh = Math.max(0, caught - this.sold);
    this.open('The Copper Kettle', `“Hungry?”  You have ${this.game.coins} gold.`, [
      this.item('Lake fish stew', 30, 'Faster for 3 min', () => this.consume('Fish stew', 1.25, 180, 'Rosa’s pride.')),
      this.item('Steamed momo dumplings', 20, 'Faster for 2 min', () => this.consume('Momo', 1.2, 120, 'Gone in a moment.')),
      this.item('Bread and soup', 8, 'Faster for 1 min', () => this.consume('Bread and soup', 1.12, 60, 'Simple and good.')),
      { label: `Sell your catch (${fresh} fish) — +${fresh * 15} gold`, disabled: !fresh, run: () => { this.game.coins += fresh * 15; this.sold = caught; this.sound.chime(true); this.game.notify('Catch sold', `+${fresh * 15} gold`); } },
    ]);
  }

  shopMenu() {
    const i = this.inv;
    this.open('Orchard Hollow General Store', `You have ${this.game.coins} gold.`, [
      i.lantern ? { label: 'Hand lantern — owned', disabled: true, run: () => {} } : this.item('Hand lantern', 40, 'Press L to light your way', () => { i.lantern = 1; this.lanternOn = true; this.game.notify('Lantern bought', 'Press L (or use your bag) to toggle it.'); }),
      this.item('Premium bait ×5', 30, 'Rare fish bite more often', () => { i.bait += 5; this.sound.chime(); }),
      this.item('Duck feed ×5', 8, 'Throw near the water', () => { i.feed += 5; this.sound.chime(); }),
      this.item('Crisp apple', 4, 'Eat it, or offer it to wildlife', () => { i.apple++; this.sound.chime(); }),
      { label: `Sell apples (${i.apple}) — +${i.apple * 3} gold`, disabled: !i.apple, run: () => { this.game.coins += i.apple * 3; i.apple = 0; this.sound.chime(); } },
    ]);
  }

  expeditionMenu() {
    const hasKit = this.climbingKit;
    const ready = this.everestPermit && this.guideHired && hasKit && this.rescueInsurance && this.weatherBriefed && (this.inv.oxygen > 0 || this.oxygen > 0);
    this.open('Mount Everest · South Col Expedition', `The in-game expedition models the South Col route. A climbing permit, one hired Sherpa guide, technical equipment, and supplemental oxygen are required. You have ${this.game.coins} gold.`, [
      this.everestPermit
        ? { label: 'Everest climbing permit — secured', detail: 'In-game permit; not an official Nepal fee.', disabled: true, run: () => {} }
        : this.item('Everest climbing permit / ticket', 350, 'Required authorization for the South Col ascent; this is an in-game fee, not an official Nepal price.', () => {
          this.everestPermit = true;
          this.sound.chime();
          this.game.notify('Permit issued', 'Your Everest climbing permit is recorded.');
          this.game.save(true);
        }),
      this.guideHired
        ? { label: 'Sherpa guide — hired', detail: 'Nima will accompany you on the route.', disabled: true, run: () => {} }
        : this.item('Hire a Sherpa guide', 250, 'Required. Nima accompanies the expedition and advises at each camp.', () => {
          this.guideHired = true;
          this.guide = new Character('Adventurer', 1.8);
          this.game.scene.add(this.guide.root);
          this.sound.chime();
          this.game.say('Nima · Sherpa guide', 'I will guide you up the South Col route. We acclimatize at the high camps; we do not rush the mountain.');
          this.game.save(true);
        }),
      this.rescueInsurance
        ? { label: 'Mountain rescue insurance — active', detail: 'Emergency evacuation coverage for the in-game expedition.', disabled: true, run: () => {} }
        : this.item('Mountain rescue insurance', 90, 'Required for guided emergency evacuation above Base Camp.', () => {
          this.rescueInsurance = true;
          this.sound.chime();
          this.game.notify('Insurance confirmed', 'Emergency rescue coverage is active for this expedition.');
          this.game.save(true);
        }),
      this.weatherBriefed
        ? { label: 'Summit weather briefing — received', detail: 'Nima will delay the summit push during unsafe weather.', disabled: true, run: () => {} }
        : this.item('Expedition weather briefing', 40, 'Check wind, storms and visibility before the summit push.', () => {
          this.weatherBriefed = true;
          this.sound.chime();
          this.game.notify('Weather briefing complete', `Current conditions: ${this.game.weatherName}. Nima will keep checking the summit window.`);
          this.game.save(true);
        }),
      hasKit
        ? { label: 'Technical climbing kit — ready', detail: 'Harness, crampons, ice axe, helmet and insulated layers.', disabled: true, run: () => {} }
        : this.item('Technical climbing kit', 180, 'Required for the fixed-line route and exposed icefall.', () => {
          this.inv.climbingKit = 1;
          this.sound.chime();
          this.game.notify('Climbing kit secured', 'Harness, crampons, ice axe, helmet and insulated layers added to your bag.');
          this.game.save(true);
        }),
      this.inv.oxygen > 0 || this.oxygen > 0
        ? { label: `Supplemental oxygen — ${this.inv.oxygen} spare cylinder(s)`, detail: 'Use oxygen above 7,000 m; restock at Base Camp.', disabled: true, run: () => {} }
        : this.item('Supplemental oxygen ×2', 120, 'Two cylinders for the upper mountain; essential above 7,000 m.', () => {
          this.inv.oxygen = 2;
          this.sound.chime();
          this.game.notify('Oxygen packed', 'Two supplemental oxygen cylinders added.');
          this.game.save(true);
        }),
      { label: this.climbing ? 'End the expedition' : this.everestDescending ? 'Resume the descent' : 'Begin the ascent', detail: ready ? `Next checkpoint: ${this.everestDescending ? (EVEREST_CAMPS[this.everestStage - 1]?.name ?? EVEREST_BASE.name) : (EVEREST_CAMPS[this.everestStage]?.name ?? 'Mount Everest summit')}.` : 'Secure the permit, guide, technical kit, oxygen, rescue insurance and weather briefing first.', disabled: !this.climbing && !ready, run: () => {
        this.climbing = !this.climbing;
        if (this.climbing) {
          this.stamina = Math.max(this.stamina, 65);
          if (this.oxygen < 20 && this.inv.oxygen > 0) {
            this.inv.oxygen--;
            this.oxygen = 100;
          }
          this.oxygenWarned = false;
          this.game.notify('South Col ascent started', 'Nima is with you. Check in at each camp and acclimatize before climbing above Camp II.');
        } else this.game.notify('Expedition ended', 'You are back in the valley.');
        this.game.save(true);
      } },
      { label: 'Route and safety', detail: 'Everest Base Camp → Khumbu Icefall → Western Cwm → Lhotse Face → South Col → summit. Acclimatization is required before Camps III and IV.', disabled: true, run: () => {} },
    ]);
  }

  reachCamp(stage: number) {
    const camp = EVEREST_CAMPS[stage - 1];
    if (!this.climbing || !this.everestPermit || !this.guideHired) return;
    if (this.everestDescending) {
      if (stage !== this.everestStage - 1 || stage < 0) {
        this.game.notify('Descent checkpoint', `Return to ${EVEREST_CAMPS[this.everestStage - 2]?.name ?? EVEREST_BASE.name} with Nima.`);
        return;
      }
      this.everestStage = stage;
      if (stage === 0) {
        this.climbing = false;
        this.everestDescending = false;
        this.acclimatization = 0;
        this.altitudeSickness = 0;
        this.acclimatizedCamps.clear();
        this.oxygen = 0;
        this.game.notify('Back at Everest Base Camp', 'The guided expedition is complete. Rest, resupply, and recover.');
      } else {
        this.game.notify(`Descent check-in · ${EVEREST_CAMPS[stage - 1].name}`, 'Nima confirms the team is safe and continues down the route.');
      }
      this.game.save(true);
      return;
    }
    if (!camp) {
      this.game.notify('Base Camp', 'You are at the start of the South Col route.');
      return;
    }
    if (stage <= this.everestStage) {
      this.game.notify(camp.name, `${camp.altitude.toLocaleString()} m · checkpoint already recorded.`);
      return;
    }
    if (stage !== this.everestStage + 1) {
      this.game.notify('Route checkpoint', `Check in at ${EVEREST_CAMPS[this.everestStage]?.name ?? EVEREST_BASE.name} first.`);
      return;
    }
    if (stage >= 3 && this.acclimatization < (stage === 3 ? 50 : 100)) {
      this.game.notify('Acclimatization required', `Rest at Camp II and Camp III before climbing to ${camp.name}.`);
      return;
    }
    this.everestStage = stage;
    this.game.notify(camp.name, `${camp.altitude.toLocaleString()} m · Nima checks the team in.`);
    this.game.save(true);
  }

  restAtHighCamp(stage = 0) {
    if (!this.climbing) {
      this.game.notify('Everest Base Camp', 'Review the expedition board and secure your permit, guide, and equipment.');
      return;
    }
    if (stage > this.everestStage) {
      this.game.notify('Camp not reached', 'Follow the fixed route and check in with Nima first.');
      return;
    }
    this.stamina = 100;
    this.altitudeSickness = Math.max(0, this.altitudeSickness - (stage === 0 ? 35 : 18));
    this.sicknessWarned = false;
    this.game.setTime((this.game.timeOfDay + 8) % 24);
    if (stage === 2 || stage === 3) {
      if (!this.acclimatizedCamps.has(stage)) {
        this.acclimatizedCamps.add(stage);
        this.acclimatization = Math.min(100, this.acclimatization + 50);
      }
    }
    if (stage === 4 && this.oxygen < 100 && this.inv.oxygen > 0) {
      this.inv.oxygen--;
      this.oxygen = 100;
      this.oxygenWarned = false;
    }
    this.game.action = { name: 'interact', t: 1.2 };
    this.sound.chime();
    this.game.notify('Rested at camp', stage === 2 || stage === 3
      ? `Eight hours at ${EVEREST_CAMPS[stage - 1].name}. Acclimatization: ${this.acclimatization}%.`
      : 'Eight hours of rest. Stamina restored; check your oxygen supply before moving higher.');
    this.game.save(true);
  }

  reachSummit() {
    if (!this.climbing || !this.everestPermit || !this.guideHired || !this.climbingKit) {
      this.game.notify('Summit route', 'The permit, hired Sherpa guide, and technical climbing kit are mandatory.');
      return;
    }
    if (this.everestStage < EVEREST_CAMPS.length || this.acclimatization < 100) {
      this.game.notify('Summit route', 'Check in at every high camp and complete both acclimatization rests.');
      return;
    }
    if (this.oxygen <= 0) {
      this.game.notify('Supplemental oxygen required', 'Nima will not continue above 8,000 m without oxygen. Restock at Camp IV.');
      return;
    }
    const weather = this.game.weatherName;
    if (weather === 'storm' || weather === 'heavy rain' || weather === 'rain') {
      this.game.notify('Summit window closed', `Nima delays the summit push while conditions are ${weather}. Return to Camp IV and wait for a safer weather window.`);
      return;
    }
    if (this.altitudeSickness >= 65) {
      this.game.notify('Turnaround decision', 'Nima assesses the symptoms and refuses the summit push. Descend and recover at a lower camp.');
      return;
    }
    if (this.everestDescending) {
      this.game.notify('Descent underway', 'Stay with Nima and check in at each lower camp.');
      return;
    }
    this.everestDescending = true;
    this.everestStage = 5;
    this.game.action = { name: 'interact', t: 1.6 };
    const firstAscent = !this.summitReached;
    this.summitReached = true;
    this.sound.chime(true);
    this.game.notify('Mount Everest · 8,848.86 m', firstAscent
      ? 'Summit reached with Nima. Begin the guided descent and check in at each lower camp.'
      : 'You have reached the summit again. Begin the guided descent to Base Camp.');
    this.game.save(true);
  }

  bagMenu() {
    const i = this.inv;
    this.open('Your bag', this.boost.t > 0 ? `${this.boost.name} boost: ${Math.ceil(this.boost.t)} s left` : 'Things you carry', [
      { label: `Eat an apple (${i.apple})`, disabled: !i.apple, run: () => { i.apple--; this.consume('Apple', 1.1, 45, 'Crunch.'); } },
      { label: `Throw duck feed (${i.feed})`, disabled: !i.feed, run: () => this.throwFeed() },
      { label: i.lantern ? (this.lanternOn ? 'Put the lantern away' : 'Light the lantern') : 'Lantern — sold at Orchard Hollow', disabled: !i.lantern, run: () => this.toggleLantern() },
      { label: `Premium bait: ${i.bait} (used automatically)`, disabled: true, run: () => {} },
      { label: i.climbingKit ? 'Climbing kit — carried' : 'Climbing kit — not acquired', disabled: true, run: () => {} },
      { label: `Supplemental oxygen cylinders: ${i.oxygen}`, detail: this.climbing ? `Oxygen cylinder charge: ${Math.round(this.oxygen)}%` : 'Cylinders are fitted above 7,000 m', disabled: true, run: () => {} },
    ]);
  }
  toggleLantern() {
    if (!this.inv.lantern) return;
    this.lanternOn = !this.lanternOn;
    this.sound.click();
  }
  private throwFeed() {
    const p = this.game.pos, h = this.game.facing;
    const x = p.x + Math.sin(h) * 5, z = p.z + Math.cos(h) * 5;
    for (let i = 0; i < 20; i++) this.game.fx.emit(p.x, p.y + 1.2, p.z, Math.sin(h) * 4 + (Math.random() - 0.5), 2 + Math.random(), Math.cos(h) * 4 + (Math.random() - 0.5), 0.9, 0.07, 9, 0xd9b45a, 1);
    const n = this.ex.wildlife.feed(x, z);
    this.inv.feed--;
    this.game.action = { name: 'interact', t: 1 };
    this.game.notify(n ? 'The ducks are coming' : 'No ducks nearby', n ? 'Stand still and watch.' : 'Look for them near the hotel, lake or bar.');
  }

  pianoMenu() {
    this.open('Lobby piano', 'What will you play?', Object.keys(TUNES).map((name) => ({
      label: name,
      run: () => { this.ex.musicMute = 12; TUNES[name].forEach((f, i) => { this.sound.note(f, 0.9, 'triangle', 0.14, i * 0.34); if (i % 3 === 0) this.sound.note(f / 2, 1.2, 'sine', 0.09, i * 0.34); }); this.game.notify(name, 'The lobby falls quiet to listen.'); },
    })));
  }
  jukeboxMenu() {
    const pick = (label: string, track: string): MenuOption => ({ label, disabled: this.ex.jukebox === track, run: () => { this.ex.jukebox = track; this.game.notify('Jukebox', label); } });
    this.open('Jukebox', 'Pick the mood', [pick('Late-night riverside blues', 'bar'), pick('Harbour dance', 'dance'), pick('Quiet strings', 'lobby'), pick('Silence', 'off')]);
  }

  readBook() { this.say('A well-thumbed book', BOOKS[(Math.random() * BOOKS.length) | 0]); this.game.action = { name: 'look', t: 1.5 }; }
  readClock() { this.say('Lobby clock', `It is ${this.game.timeLabel}.`); }

  wish() {
    if (!this.pay(1)) return;
    const p = this.game.pos;
    this.sound.splash(0.15);
    this.sound.note(1320, 0.8, 'sine', 0.1, 0.2);
    this.game.action = { name: 'interact', t: 1 };
    for (let i = 0; i < 14; i++) this.game.fx.emit(p.x + Math.sin(this.game.facing) * 2.5, p.y + 0.9, p.z + Math.cos(this.game.facing) * 2.5, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 1, 0.09, 5, 0xffe08a, 1);
    const lucky = ++this.wishes % 7 === 0;
    if (lucky) this.game.coins += 5;
    this.say('', lucky ? 'Your wish ripples back: you spot 5 gold on the rim.' : 'Your coin sinks, glinting. Perhaps the river heard you.');
  }

  telescope() {
    const p = this.game.pos;
    const target = new THREE.Vector3(this.ex.scopeTarget.x, this.ex.scopeTarget.y, this.ex.scopeTarget.z);
    const dx = target.x - p.x, dy = target.y - (p.y + 1.6), dz = target.z - p.z;
    this.scope = { yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), from: new THREE.Vector3(p.x, p.y + 1.75, p.z) };
    this.say('Brass telescope', 'Drag or move the mouse to look around. Wheel zooms. Press E to step back.');
  }

  touchStone() {
    const next = this.game.weatherName === 'mist' ? 'sunny' : 'mist';
    this.game.setWeather(next);
    [330, 494, 659, 988].forEach((f, i) => this.sound.note(f, 2.5, 'sine', 0.1, i * 0.25));
    this.game.action = { name: 'interact', t: 1.4 };
    this.say('The old stone', next === 'mist' ? 'It hums. A soft mist begins to rise from the ground.' : 'It hums. The mist thins and drifts away.');
  }

  picnic() {
    const p = this.game.pos;
    this.sit({ x: p.x, y: p.y, z: p.z, heading: this.game.facing, top: 0.12 });
    this.consume('Picnic', 1.15, 120, 'Bread, fruit and birdsong.');
  }

  swing(state: SwingState) {
    const p = state.group.position;
    this.sit({ x: p.x, y: p.y - 3.35, z: p.z, heading: 0, top: 0.6 });
    if (this.seated) this.seated.swing = state;
    state.on = true;
  }

  useDoor(door: Door, locked: string | null) {
    if (locked && !door.open) { this.sound.note(140, 0.15, 'square', 0.08); this.say('Locked', locked); return; }
    door.open = !door.open;
    door.collider.y1 = door.open ? -999 : door.y1;
    this.sound.note(door.open ? 210 : 150, 0.35, 'sawtooth', 0.035);
    if (!door.open) this.sound.thud();
  }

  pick() { this.inv.apple++; this.game.action = { name: 'pickup', t: 1 }; this.sound.chime(); this.game.notify('Apple picked', `You carry ${this.inv.apple}. Press B for your bag.`); }

  /* --------------------------------- darts -------------------------------- */
  startDarts() {
    this.darts = { needle: 0, t: 0, throws: 3, score: 0, last: '' };
  }
  private throwDart() {
    const d = this.darts!;
    if (d.throws <= 0) { this.darts = null; return; }
    const off = Math.abs(d.needle);
    const pts = off < 0.06 ? 50 : off < 0.16 ? 25 : off < 0.4 ? 18 : off < 0.7 ? 10 : 2;
    d.score += pts;
    d.throws--;
    d.last = pts === 50 ? 'Bullseye!' : `${pts} points`;
    this.sound.note(pts === 50 ? 900 : 180, 0.12, 'square', 0.12);
    if (pts === 50) this.sound.chime(true);
    if (!d.throws && d.score >= 60) this.game.coins += 10;
  }

  /* -------------------------------- movement ------------------------------ */
  sit(seat: Seat) {
    if (this.seated || this.riding) return;
    this.seated = { seat, from: this.game.pos.clone() };
    this.game.pos.set(seat.x - Math.sin(seat.heading) * 0.05, seat.y + seat.top - 0.52, seat.z - Math.cos(seat.heading) * 0.05);
    this.game.setFacing(seat.heading);
    this.game.player.play('sit');
    this.sound.footstep('wood');
  }
  private stand() {
    const s = this.seated;
    if (!s) return;
    if (s.swing) s.swing.on = false;
    this.seated = null;
    this.game.pos.copy(s.from);
    this.game.player.play('idle');
    this.game.player.root.rotation.x = 0;
  }
  private mount(bike: Bike) {
    this.riding = { bike, speed: 0 };
    this.game.pos.set(bike.x, floorAt(bike.x, bike.z, this.game.pos.y), bike.z);
    this.game.setFacing(bike.heading);
    this.game.lookAlong(bike.heading);
    this.sound.note(1900, 0.25, 'triangle', 0.1);
    this.sound.note(1900, 0.3, 'triangle', 0.1, 0.18);
  }
  private dismount() {
    const r = this.riding;
    if (!r) return;
    this.riding = null;
    const h = r.bike.heading, p = this.game.pos;
    const q = { x: p.x + Math.cos(h) * 0.9, z: p.z - Math.sin(h) * 0.9 };
    resolve(q, 0.4, p.y);
    p.set(q.x, floorAt(q.x, q.z, p.y + 0.5), q.z);
    this.game.player.play('idle');
  }

  /** stand up / get off / stop whatever is going on */
  release() {
    this.stand();
    this.dismount();
    this.scope = null;
    this.darts = null;
    this.menu = null;
    this.pushing = false;
  }

  /** returns true when the player is not under normal walking control */
  updatePlayer(dt: number): boolean {
    const g = this.game, inp = g.input, p = g.player;
    const moving = Math.hypot(inp.forward, inp.right) > 0.5;
    if (this.scope) {
      p.root.position.copy(g.pos);
      return true;
    }
    if (this.seated) {
      const s = this.seated;
      if (moving && !this.menu && !this.darts) { this.stand(); return false; }
      if (s.swing) {
        const a = s.swing.group.rotation.x, o = s.swing.group.position;
        g.pos.set(o.x, o.y - Math.cos(a) * 2.75 - 0.5, o.z - Math.sin(a) * 2.75);
      }
      p.root.position.copy(g.pos);
      p.root.rotation.set(s.swing ? s.swing.group.rotation.x : 0, g.facing, 0, 'YXZ');
      p.play(g.action?.name === 'interact' ? 'sittalk' : 'sit');
      return true;
    }
    if (this.riding) {
      const r = this.riding, b = r.bike;
      const max = (inp.sprint ? 12 : 8.5) * this.boost.mult;
      if (inp.forward > 0.1) r.speed = Math.min(max, r.speed + dt * 5);
      else if (inp.forward < -0.1) r.speed = Math.max(-2.5, r.speed - dt * 9);
      else r.speed *= Math.exp(-dt * 0.8);
      if (inp.jump) r.speed *= Math.exp(-dt * 4);
      b.heading -= inp.right * dt * 2.1 * Math.min(1, Math.abs(r.speed) / 2.5) * Math.sign(r.speed || 1);
      const q = { x: g.pos.x + Math.sin(b.heading) * r.speed * dt, z: g.pos.z + Math.cos(b.heading) * r.speed * dt };
      const push = resolve(q, 0.55, g.pos.y);
      const h = floorAt(q.x, q.z, g.pos.y);
      const step = Math.hypot(q.x - g.pos.x, q.z - g.pos.z);
      // no riding into deep water or up cliffs
      if (h < -0.25 || h - g.pos.y > step * 1.1 + 0.15 || Math.abs(q.x) > HALF - 12 || Math.abs(q.z) > HALF - 12) {
        r.speed = 0;
      } else {
        g.pos.set(q.x, h, q.z);
        if (Math.hypot(push.x, push.z) > 0.04) r.speed *= 0.9;
      }
      b.x = g.pos.x; b.z = g.pos.z;
      b.place(g.pos.y, (r.speed * dt) / 0.34);
      b.group.rotation.z = inp.right * Math.min(0.2, Math.abs(r.speed) * 0.02);
      g.setFacing(b.heading);
      p.root.position.set(g.pos.x - Math.sin(b.heading) * 0.26, g.pos.y + 0.39, g.pos.z - Math.cos(b.heading) * 0.26);
      p.root.rotation.set(0, b.heading, b.group.rotation.z, 'YXZ');
      p.play('drive');
      return true;
    }
    return false;
  }

  /** nearest thing the player can use */
  interaction(): Interaction | null {
    const now = (label: string, run: () => void) => ({ label, run, dist: -1 });
    if (this.darts) return now(this.darts.throws ? 'Throw' : 'Finish', () => this.throwDart());
    if (this.scope) return now('Step back from the telescope', () => (this.scope = null));
    if (this.seated) return now('Stand up', () => this.stand());
    if (this.riding) return now('Get off the bicycle', () => this.dismount());
    const p = this.game.pos;
    if (this.pushing) return now('Let go of the cart', () => this.releaseCart());
    let best: Interaction | null = null;
    const offer = (x: number, y: number, z: number, r: number, label: string, run: () => void) => {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < r && Math.abs(y - p.y) < 1.6 && (!best || d < best.dist)) best = { label, run, dist: d };
    };
    for (const h of this.ex.reg.hotspots) {
      if (Math.abs(h.x - p.x) > h.r || Math.abs(h.z - p.z) > h.r || (h.enabled && !h.enabled())) continue;
      offer(h.x, h.y, h.z, h.r, typeof h.label === 'function' ? h.label() : h.label, () => h.run(this));
    }
    for (const b of this.bikes) offer(b.x, b.group.position.y, b.z, 1.7, 'Ride the bicycle', () => this.mount(b));
    const c = this.ex.hotel.cart;
    offer(c.group.position.x, c.group.position.y, c.group.position.z, 1.9, 'Push the luggage cart', () => { this.pushing = true; c.collider.y1 = -999; });
    if (this.inv.apple)
      for (const a of this.game.world.animals) if (a.species !== 'wolf')
        offer(a.x, a.a.root.position.y, a.z, 3.2, 'Offer an apple', () => {
          this.inv.apple--;
          a.flee = -20; a.wait = 8; a.tx = a.x; a.tz = a.z;
          this.game.action = { name: 'interact', t: 1.2 };
          this.sound.chime();
          for (let i = 0; i < 10; i++) this.game.fx.emit(a.x, a.a.root.position.y + 2, a.z, (Math.random() - 0.5), 0.8 + Math.random(), (Math.random() - 0.5), 1.4, 0.16, -0.2, 0xff6f9c, 1);
          this.game.notify('A new friend', 'It takes the apple gently from your hand.');
        });
    return best;
  }

  private releaseCart() {
    const c = this.ex.hotel.cart;
    this.pushing = false;
    // the old collider stays disabled; register one where the cart now rests
    const y = c.group.position.y;
    const next = { x: c.group.position.x, z: c.group.position.z, r: 0.7, y0: y - 0.5, y1: y + 2.4 };
    addCollider(next);
    c.collider = next;
  }

  update(dt: number) {
    const g = this.game, p = g.pos;
    this.boost.t -= dt;
    if (this.boost.t <= 0) this.boost.mult = 1;
    this.fade = Math.max(0, this.fade - dt);
    if (this.darts) {
      this.darts.t += dt;
      this.darts.needle = Math.sin(this.darts.t * (3.2 + (3 - this.darts.throws) * 0.7));
      if (Math.hypot(g.input.forward, g.input.right) > 0.5) this.darts = null;
    }
    if (this.pushing) {
      const c = this.ex.hotel.cart, h = g.facing;
      const x = p.x + Math.sin(h) * 1.35, z = p.z + Math.cos(h) * 1.35;
      // the cart stays on the hotel's ground floor
      const home = c.home;
      const inside = Math.abs(p.y - home.y) < 0.3 && Math.abs(x - this.ex.hotelCentre.x) < 12 && Math.abs(z - this.ex.hotelCentre.z) < 11;
      if (inside) { c.group.position.set(x, home.y, z); c.group.rotation.y = h + Math.PI / 2; }
      else this.releaseCart();
    }
    this.lantern.intensity = this.lanternOn ? 9 + Math.sin(performance.now() * 0.009) * 0.6 : 0;
    this.lantern.position.set(p.x + Math.sin(g.facing + 0.9) * 0.6, p.y + 1.4, p.z + Math.cos(g.facing + 0.9) * 0.6);
    if (this.climbing) {
      const trail = mountainTrailDistance(p.x, p.z);
      const moving = trail < 18 && Math.hypot(g.input.forward, g.input.right) > 0.1;
      if (moving) {
        const altitude = this.climbingAltitude;
        const exposure = Math.max(0, altitude - 5364) / 3485 * (0.25 + g.rainLevel * 0.5 + g.windStrength * 0.35 + g.nightLevel * 0.2);
        const drain = 0.45 + Math.max(0, slopeAt(p.x, p.z) - 0.1) * 7 + g.rainLevel * 1.2 + g.windStrength * 0.25 + exposure;
        this.stamina = Math.max(0, this.stamina - dt * (drain + (this.oxygen <= 0 && altitude > 7000 ? 0.9 : 0)));
      } else if (trail < 4) this.stamina = Math.min(100, this.stamina + dt * 0.25);
      const altitude = this.climbingAltitude;
      if (altitude > 7000 && this.oxygen > 0) {
        const oxygenDrain = 0.12 + Math.max(0, altitude - 7000) / 1848 * 0.18 + g.windStrength * 0.04;
        this.oxygen = Math.max(0, this.oxygen - dt * oxygenDrain);
      }
      if (altitude >= 6000) {
        const acclimationPenalty = (1 - this.acclimatization / 100) * 0.16;
        if (altitude > 7000 && this.oxygen <= 0) {
          this.altitudeSickness = Math.min(100, this.altitudeSickness + dt * (0.24 + acclimationPenalty));
        } else if (altitude > 7000) {
          this.altitudeSickness = Math.max(0, this.altitudeSickness - dt * 0.08);
        } else {
          this.altitudeSickness = Math.max(0, this.altitudeSickness - dt * 0.035);
        }
        if (this.altitudeSickness >= 65 && !this.sicknessWarned) {
          this.sicknessWarned = true;
          this.game.notify('Altitude illness warning', 'Nima advises a descent. Severe symptoms require an immediate lower-camp turnaround.');
        }
        if (this.altitudeSickness >= 100 && !this.everestDescending) {
          this.everestDescending = true;
          this.game.action = { name: 'interact', t: 1.8 };
          this.game.notify('Emergency turnaround', 'Nima ends the ascent and begins a guided descent. Follow the fixed route to the next lower camp.');
          this.game.save(true);
        }
      } else if (!moving) {
        this.altitudeSickness = Math.max(0, this.altitudeSickness - dt * 0.12);
      }
      if (altitude > 7000 && this.oxygen <= 0 && !this.oxygenWarned) {
        this.oxygenWarned = true;
        this.game.notify('Supplemental oxygen exhausted', 'Nima recommends turning back or returning to Camp IV to restock.');
      }
    }
    this.updateGuide(dt);
    if (!this.riding) for (const b of this.bikes) b.group.visible = Math.hypot(b.x - p.x, b.z - p.z) < 75;
  }

  private updateGuide(dt: number) {
    if (!this.guide) return;
    const p = this.game.pos, h = this.game.facing;
    const x = this.climbing ? p.x - Math.sin(h) * 2.2 : EVEREST_BASE.x - 3;
    const z = this.climbing ? p.z - Math.cos(h) * 2.2 : EVEREST_BASE.z + 3;
    const d = Math.hypot(this.guide.root.position.x - x, this.guide.root.position.z - z);
    this.guide.root.visible = d < 90 || this.climbing;
    if (this.guide.root.visible) {
      const blend = d > 9 ? 1 : Math.min(1, dt * 4);
      this.guide.root.position.x += (x - this.guide.root.position.x) * blend;
      this.guide.root.position.z += (z - this.guide.root.position.z) * blend;
      this.guide.root.position.y = ground(this.guide.root.position.x, this.guide.root.position.z);
      this.guide.root.rotation.y = h + Math.PI;
      this.guide.play(this.climbing && d > 1.2 ? 'walk' : 'idle');
      this.guide.mixer.update(dt);
    }
  }

  /* --------------------------------- saves -------------------------------- */
  /** where to record the player: never inside a chair */
  get savePos() { return this.seated?.from ?? this.game.pos; }

  serialize(): ExpansionSave {
    return {
      outfit: this.outfit, inv: { ...this.inv }, keys: [...this.ex.hotel.keys], sold: this.sold,
      lantern: this.lanternOn, lamps: this.ex.hotel.lampsOn, bikes: this.bikes.map((b) => [b.x, b.z, b.heading]),
      summitReached: this.summitReached, everestPermit: this.everestPermit, guideHired: this.guideHired,
      everestStage: this.everestStage, acclimatization: this.acclimatization,
      acclimatizedCamps: [...this.acclimatizedCamps], oxygen: this.oxygen, altitudeSickness: this.altitudeSickness, everestDescending: this.everestDescending,
      rescueInsurance: this.rescueInsurance, weatherBriefed: this.weatherBriefed,
    };
  }
  /** older saves carry no expansion data and simply get the defaults */
  restore(d?: Partial<ExpansionSave>) {
    this.release();
    this.inv = { apple: 0, feed: 0, bait: 0, lantern: 0, climbingKit: 0, oxygen: 0, ...d?.inv };
    this.sold = d?.sold ?? 0;
    this.lanternOn = !!d?.lantern;
    this.climbing = false;
    this.stamina = 100;
    this.oxygen = Math.max(0, Math.min(100, d?.oxygen ?? 0));
    this.altitudeSickness = Math.max(0, Math.min(100, d?.altitudeSickness ?? 0));
    this.sicknessWarned = this.altitudeSickness >= 65;
    this.oxygenWarned = false;
    this.everestPermit = !!d?.everestPermit;
    this.guideHired = !!d?.guideHired;
    this.rescueInsurance = !!d?.rescueInsurance;
    this.weatherBriefed = !!d?.weatherBriefed;
    this.everestStage = Math.max(0, Math.min(5, d?.everestStage ?? 0));
    this.everestDescending = !!d?.everestDescending;
    this.acclimatization = Math.max(0, Math.min(100, d?.acclimatization ?? 0));
    this.acclimatizedCamps = new Set((d?.acclimatizedCamps ?? []).filter((n) => n === 2 || n === 3));
    this.summitReached = !!d?.summitReached;
    if (this.guide) this.game.scene.remove(this.guide.root);
    this.guide = null;
    if (this.guideHired) {
      this.guide = new Character('Adventurer', 1.8);
      this.guide.root.position.set(EVEREST_BASE.x - 3, ground(EVEREST_BASE.x - 3, EVEREST_BASE.z + 3), EVEREST_BASE.z + 3);
      this.game.scene.add(this.guide.root);
    }
    this.boost = { mult: 1, t: 0, name: '' };
    this.setOutfit(d?.outfit ?? 'Adventurer');
    this.ex.hotel.keys.clear();
    d?.keys?.forEach((k) => this.ex.hotel.keys.add(k));
    this.ex.hotel.lampsOn = d?.lamps ?? true;
    this.bikes.forEach((b, i) => {
      [b.x, b.z, b.heading] = d?.bikes?.[i] ?? this.bikeHomes[i];
      b.group.rotation.z = 0;
      b.place(floorAt(b.x, b.z, ground(b.x, b.z) + 1), 0);
    });
    for (const door of this.ex.reg.doors) {
      door.open = false;
      door.collider.y1 = door.y1;
    }
    const c = this.ex.hotel.cart;
    c.group.position.copy(c.home);
    c.collider.y1 = -999;
    const next = { x: c.home.x, z: c.home.z, r: 0.75, y0: c.home.y - 0.5, y1: c.home.y + 2.4 };
    addCollider(next);
    c.collider = next;
  }
}
