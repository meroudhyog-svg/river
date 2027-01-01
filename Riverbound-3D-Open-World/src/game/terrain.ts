import * as THREE from 'three';
import { tex, G } from './assets';
import everestDemUrl from '../assets/everest-dem.bin?url';

export const HALF = 700; // world spans -HALF..HALF
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/* --------------------------------- noise ---------------------------------- */
export function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export function fbm(x: number, y: number, oct = 4) {
  let a = 0.5, s = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise(x, y);
    x = x * 2.03 + 17.3;
    y = y * 2.03 + 5.1;
    a *= 0.5;
  }
  return s;
}
function ridged(x: number, y: number) {
  let a = 0.55, s = 0;
  for (let i = 0; i < 4; i++) {
    const n = 1 - Math.abs(noise(x, y) * 2 - 1);
    s += a * n * n;
    x = x * 2.1 + 3.7;
    y = y * 2.1 + 9.2;
    a *= 0.48;
  }
  return s;
}

/* -------------------------------- geography ------------------------------- */
export const riverX = (z: number) => 120 * Math.sin(z / 185) + 42 * Math.sin(z / 79 + 1.3);
export const riverDX = (z: number) => (120 / 185) * Math.cos(z / 185) + (42 / 79) * Math.cos(z / 79 + 1.3);
export const riverHalf = (z: number) => {
  let w = 25 + 7 * Math.sin(z / 63) + 4 * Math.sin(z / 23);
  w += 45 * Math.exp(-(((z - 270) / 85) ** 2)); // Lantern lake
  w += 30 * Math.exp(-(((z - 520) / 70) ** 2)); // south cove
  w *= smooth(-640, -560, z) * 0.7 + 0.3;
  return w;
};
const smoothSlope = (a: number, b: number, v: number) => {
  const t = (v - a) / (b - a);
  return t <= 0 || t >= 1 ? 0 : (6 * t * (1 - t)) / (b - a);
};
const riverHalfSlope = (z: number) => {
  const lake = Math.exp(-(((z - 270) / 85) ** 2));
  const cove = Math.exp(-(((z - 520) / 70) ** 2));
  const raw = 25 + 7 * Math.sin(z / 63) + 4 * Math.sin(z / 23) + 45 * lake + 30 * cove;
  const rawSlope =
    (7 / 63) * Math.cos(z / 63) +
    (4 / 23) * Math.cos(z / 23) -
    (90 * (z - 270) / 85 ** 2) * lake -
    (60 * (z - 520) / 70 ** 2) * cove;
  const taper = 0.3 + 0.7 * smooth(-640, -560, z);
  return rawSlope * taper + raw * 0.7 * smoothSlope(-640, -560, z);
};
export const RIVER_N = -600;
export const RIVER_S = 590;

export const ISLANDS = [
  { x: riverX(255) - 22, z: 255, r: 17, h: 3.4 },
  { x: riverX(300) + 30, z: 300, r: 12, h: 2.2 },
  { x: riverX(222) + 27, z: 222, r: 8, h: 1.6 },
  { x: riverX(-150) + 4, z: -150, r: 6.5, h: 1.4 },
];

const FZ = -250;
export const FALLS = { z: FZ, poolX: riverX(FZ) - 78, topY: 27 };
export const HEAD_FALLS = { x: riverX(-596), z: -596, topY: 34 };

/** flattened building sites */
export interface Site { x: number; z: number; r: number; h: number }
const EVEREST_ORIGIN = { lat: 27.9881, lon: 86.925, x: 650, z: -650 };
const EVEREST_ROTATION = -0.625;
const EVEREST_METRES_PER_UNIT = 40;
export const EVEREST_VERTICAL_SCALE = 0.02;
const EVEREST_DEM = { minX: 350, minZ: -700, step: 0.75, width: 468, height: 468 };
let everestElevations: Uint16Array | null = null;

function everestWorld(lat: number, lon: number) {
  const east = (lon - EVEREST_ORIGIN.lon) * 111320 * Math.cos(EVEREST_ORIGIN.lat * Math.PI / 180);
  const north = (lat - EVEREST_ORIGIN.lat) * 111132;
  return {
    x: EVEREST_ORIGIN.x + (east * Math.cos(EVEREST_ROTATION) - north * Math.sin(EVEREST_ROTATION)) / EVEREST_METRES_PER_UNIT,
    z: EVEREST_ORIGIN.z + (east * Math.sin(EVEREST_ROTATION) + north * Math.cos(EVEREST_ROTATION)) / EVEREST_METRES_PER_UNIT,
  };
}

export async function loadEverestDem() {
  const response = await fetch(everestDemUrl);
  if (!response.ok) throw new Error(`Everest elevation data failed to load (${response.status}).`);
  const data = await response.arrayBuffer();
  if (data.byteLength !== EVEREST_DEM.width * EVEREST_DEM.height * 2)
    throw new Error('Everest elevation data has an unexpected size.');
  const view = new DataView(data);
  everestElevations = Uint16Array.from({ length: data.byteLength / 2 }, (_, i) => view.getUint16(i * 2, true));
}

type EverestCamp = Site & { id: string; name: string; altitude: number; stage: number };
const camp = (id: string, name: string, lat: number, lon: number, altitude: number, stage: number): EverestCamp => ({
  ...everestWorld(lat, lon), r: 12, h: altitude * EVEREST_VERTICAL_SCALE, id, name, altitude, stage,
});
export const EVEREST_BASE: EverestCamp = camp('everest-base', 'Everest Base Camp', 28.0025, 86.8525, 5364, 0);
export const EVEREST_CAMPS: readonly EverestCamp[] = [
  camp('camp-i', 'Camp I · Khumbu Icefall', 27.9976, 86.8771, 6065, 1),
  camp('camp-ii', 'Camp II · Western Cwm', 27.99696, 86.8804, 6400, 2),
  camp('camp-iii', 'Camp III · Lhotse Face', 27.99386, 86.896, 7200, 3),
  camp('camp-iv', 'Camp IV · South Col', 27.99012, 86.9148, 7950, 4),
];
export const EVEREST_SUMMIT: EverestCamp = camp('everest-summit', 'Mount Everest Summit', 27.9881, 86.925, 8848.86, 5);
const route: readonly [number, number, number][] = [
  [28.0025, 86.8525, 5364], [28.0003, 86.8634, 5381], [27.9976, 86.8771, 6065],
  [27.99696, 86.8804, 6400], [27.99386, 86.896, 7200], [27.99012, 86.9148, 7950],
  [27.98882, 86.92137, 8417], [27.9881, 86.925, 8848.86],
];
export const MOUNTAIN_PATH: readonly [number, number, number][] = route.map(([lat, lon, altitude]) => {
  const p = everestWorld(lat, lon);
  return [p.x, p.z, altitude * EVEREST_VERTICAL_SCALE];
});

function everestHeight(x: number, z: number): number | null {
  if (!everestElevations || x < EVEREST_DEM.minX || x > 700 || z < -700 || z > -350) return null;
  const fx = (x - EVEREST_DEM.minX) / EVEREST_DEM.step;
  const fz = (z - EVEREST_DEM.minZ) / EVEREST_DEM.step;
  const i = Math.min(EVEREST_DEM.width - 2, Math.floor(fx));
  const j = Math.min(EVEREST_DEM.height - 2, Math.floor(fz));
  const u = fx - i, v = fz - j;
  const a = everestElevations[j * EVEREST_DEM.width + i] * EVEREST_VERTICAL_SCALE;
  const b = everestElevations[j * EVEREST_DEM.width + i + 1] * EVEREST_VERTICAL_SCALE;
  const c = everestElevations[(j + 1) * EVEREST_DEM.width + i] * EVEREST_VERTICAL_SCALE;
  const d = everestElevations[(j + 1) * EVEREST_DEM.width + i + 1] * EVEREST_VERTICAL_SCALE;
  const edge = Math.min(x - EVEREST_DEM.minX, 700 - x, z + 700, -350 - z);
  const blend = smooth(0, 24, edge);
  let h = lerp(rawHeight(x, z), lerp(lerp(a, b, u), lerp(c, d, u), v), blend);
  const trail = mountainTrailPoint(x, z);
  if (trail.distance < 7) h = lerp(h, trail.height, 1 - smooth(2, 7, trail.distance));
  return h;
}

export const SITES: Site[] = [
  { x: riverX(70) + riverHalf(70) + 34, z: 70, r: 36, h: 2.4 }, // Willowmere village
  { x: riverX(200) - riverHalf(200) - 30, z: 196, r: 26, h: 2.2 }, // Fisher's hamlet
  { x: riverX(420) + riverHalf(420) + 26, z: 420, r: 32, h: 1.8 }, // Harbour
  { x: riverX(-340) + 82, z: -340, r: 14, h: 6 }, // Ranger camp
  { x: riverX(150) + 150, z: 150, r: 13, h: 30 }, // Watchtower hill
  { x: riverX(-60) - riverHalf(-60) - 30, z: -66, r: 17, h: 3 }, // Old mill
];

/* expansion locations */
export const HOTEL: Site = { x: riverX(-232) + riverHalf(-232) + 34, z: -232, r: 34, h: 2.4 };
export const RESTAURANT: Site = { x: riverX(285) + riverHalf(285) + 20, z: 285, r: 27, h: 2 };
export const BAR: Site = { x: riverX(10) - riverHalf(10) - 20, z: 10, r: 17, h: 2.1 };
export const ORCHARD: Site = { x: riverX(372) - riverHalf(372) - 42, z: 372, r: 30, h: 2.2 };
export const MEADOW: Site = { x: riverX(-412) + riverHalf(-412) + 34, z: -412, r: 22, h: 2.5 };
SITES.push(HOTEL, RESTAURANT, BAR, ORCHARD, MEADOW, EVEREST_BASE, ...EVEREST_CAMPS, EVEREST_SUMMIT);

/** Main east-bank valley road, running from Thunder Headwaters to Southwind Harbour. */
export const ROAD_HALF_WIDTH = 4.2;
export const ROAD_SHOULDER_WIDTH = 2;
export const ROAD_SHOULDER_EDGE = ROAD_HALF_WIDTH + ROAD_SHOULDER_WIDTH;
const ROAD_PROFILE_START = -540;
const ROAD_PROFILE_STEP = 2;
const ROAD_PROFILE_GRADE_LIMIT = 0.08;
const ROAD_EARTHWORK_SLOPE = 0.5;
const ROAD_PARKING_BAYS = [
  { z: -300, side: 1 },
  { z: -80, side: 1 },
  { z: 180, side: 1 },
  { z: 420, side: 1 },
  { z: -420, side: 1 },
];
let roadProfile: Float32Array | null = null;

const inlandBypass = (z: number, centre: number, extent: number, amount: number) =>
  amount * (1 - smooth(0, extent, Math.abs(z - centre)));
const inlandBypassSlope = (z: number, centre: number, extent: number, amount: number) =>
  -amount * smoothSlope(0, extent, Math.abs(z - centre)) * Math.sign(z - centre);

function roadSlope(z: number) {
  const northCurve = z < -180 ? 34 * smoothSlope(-180, -500, z) : 0;
  return (
    riverDX(z) +
    riverHalfSlope(z) +
    northCurve +
    (7 / 128) * Math.cos(z / 128) +
    inlandBypassSlope(z, -340, 110, 65) +
    inlandBypassSlope(z, -232, 150, 45) +
    inlandBypassSlope(z, 70, 110, 45) +
    inlandBypassSlope(z, 285, 100, 12) +
    inlandBypassSlope(z, 420, 110, 35)
  );
}

export function roadCenter(z: number) {
  const eastBank = riverX(z) + riverHalf(z);
  const northCurve = z < -180 ? smooth(-180, -500, z) * 34 : 0;
  const valleyCurve = Math.sin(z / 128) * 7;
  const siteBypasses =
    inlandBypass(z, -340, 110, 65) +
    inlandBypass(z, -232, 150, 45) +
    inlandBypass(z, 70, 110, 45) +
    inlandBypass(z, 285, 100, 12) +
    inlandBypass(z, 420, 110, 35);
  return eastBank + 58 + valleyCurve + northCurve + siteBypasses;
}

/** Road cross-section point, measured laterally in metres from the centreline. */
export function roadPoint(z: number, lateral = 0) {
  const slope = roadSlope(z);
  const length = Math.hypot(1, slope);
  return {
    x: roadCenter(z) + lateral / length,
    z: z - (lateral * slope) / length,
    heading: Math.atan2(slope, 1),
  };
}

export function roadDistance(x: number, z: number) {
  const initialSlope = roadSlope(z);
  const initialDx = x - roadCenter(z);
  const stationZ = z + (initialDx * initialSlope) / (1 + initialSlope * initialSlope);
  const slope = roadSlope(stationZ);
  const dx = x - roadCenter(stationZ);
  const dz = z - stationZ;
  return Math.abs(dx - dz * slope) / Math.hypot(1, slope);
}

function nearRoadCorridor(x: number, z: number) {
  return z >= -520 && z <= 520 && Math.abs(x - roadCenter(z)) < 80;
}

export function roadElevation(z: number) {
  if (!roadProfile) {
    const sampleCount = 1 + (540 - ROAD_PROFILE_START) / ROAD_PROFILE_STEP;
    const profile = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      const sampleZ = ROAD_PROFILE_START + i * ROAD_PROFILE_STEP;
      let sum = 0;
      for (let dz = -24; dz <= 24; dz += 8) {
        const zAt = sampleZ + dz;
        sum += rawHeight(roadCenter(zAt), zAt);
      }
      profile[i] = sum / 7;
    }

    const maxRise = ROAD_PROFILE_GRADE_LIMIT * ROAD_PROFILE_STEP;
    const startIndex = Math.round((-500 - ROAD_PROFILE_START) / ROAD_PROFILE_STEP);
    const endIndex = Math.round((500 - ROAD_PROFILE_START) / ROAD_PROFILE_STEP);
    const startHeight = rawHeight(roadCenter(-500), -500);
    const endHeight = rawHeight(roadCenter(500), 500);
    profile[startIndex] = startHeight;
    profile[endIndex] = endHeight;
    for (let i = startIndex + 1; i < endIndex; i++) {
      const startReach = maxRise * (i - startIndex);
      const endReach = maxRise * (endIndex - i);
      profile[i] = clamp(
        profile[i],
        Math.max(startHeight - startReach, endHeight - endReach),
        Math.min(startHeight + startReach, endHeight + endReach),
      );
    }
    for (let i = startIndex + 1; i < endIndex; i++)
      profile[i] = clamp(profile[i], profile[i - 1] - maxRise, profile[i - 1] + maxRise);
    for (let i = endIndex - 1; i > startIndex; i--)
      profile[i] = clamp(profile[i], profile[i + 1] - maxRise, profile[i + 1] + maxRise);
    roadProfile = profile;
  }

  const index = clamp((clamp(z, -500, 500) - ROAD_PROFILE_START) / ROAD_PROFILE_STEP, 0, roadProfile.length - 1.001);
  const lower = Math.floor(index);
  return lerp(roadProfile[lower], roadProfile[lower + 1], index - lower);
}

/** building footprints where no grass may grow: [x, z, half width, half depth] */
export const CLEAR: [number, number, number, number][] = [
  [HOTEL.x + 5, HOTEL.z, 28, 17],
  [RESTAURANT.x - 6, RESTAURANT.z, 15, 12],
  [BAR.x, BAR.z, 8, 9],
  [ORCHARD.x - 12, ORCHARD.z - 9, 4, 5], [ORCHARD.x - 12, ORCHARD.z + 9, 4, 5], [ORCHARD.x + 1, ORCHARD.z - 15, 5, 4],
];

/** 0 = open ground; 1 = on a path */
export function pathMask(x: number, z: number) {
  let m = 0;
  // long paved valley road
  if (nearRoadCorridor(x, z)) {
    m = Math.max(m, 1 - smooth(ROAD_HALF_WIDTH, ROAD_SHOULDER_EDGE, roadDistance(x, z)));
  }
  // riverside trail on both banks
  if (z > -110 && z < 450) {
    const side = x - riverX(z);
    const off = riverHalf(z) + 12 + 3 * Math.sin(z / 31);
    const d = Math.abs(Math.abs(side) - off);
    m = Math.max(m, 1 - smooth(1, 2.6, d));
  }
  for (const s of SITES) {
    if (s.r < 20) continue;
    m = Math.max(m, (1 - smooth(6, 12, Math.hypot(x - s.x, z - s.z))) * 0.9);
  }
  m = Math.max(m, (1 - smooth(4, 12, mountainTrailDistance(x, z))) * 0.9);
  return m;
}

function mountainTrailPoint(x: number, z: number) {
  let distance = Infinity, height = MOUNTAIN_PATH[0][2];
  for (let i = 0; i < MOUNTAIN_PATH.length - 1; i++) {
    const [x0, z0, h0] = MOUNTAIN_PATH[i], [x1, z1, h1] = MOUNTAIN_PATH[i + 1];
    const dx = x1 - x0, dz = z1 - z0;
    const t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz));
    const d = Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t));
    if (d < distance) {
      distance = d;
      height = lerp(h0, h1, t);
    }
  }
  return { distance, height };
}

export function mountainTrailDistance(x: number, z: number) {
  return mountainTrailPoint(x, z).distance;
}

function rawHeight(x: number, z: number): number {
  const dx = riverDX(z);
  const d = Math.abs(x - riverX(z)) / Math.sqrt(1 + dx * dx * 0.7);
  const w = riverHalf(z);

  const hills = fbm(x / 95 + 11, z / 95 + 3) * 22 - 7;
  const away = smooth(w + 18, w + 110, d);
  let land = 1.6 + fbm(x / 31, z / 31) * 2.4 + Math.max(0, hills) * away;
  const mtn = smooth(150, 330, d);
  const edge = smooth(HALF - 230, HALF - 20, Math.max(Math.abs(x), Math.abs(z)));
  const north = smooth(-570, -680, z), south = smooth(600, 690, z);
  const m = Math.max(mtn, edge, north, south);
  if (m > 0) land += m * (34 + ridged(x / 170, z / 170) * 150 + fbm(x / 40, z / 40) * 14);

  let h: number;
  if (d < w) {
    const t = d / w;
    h = -0.35 - 4.2 * (1 - t * t) + (fbm(x / 9, z / 9) - 0.5) * 0.9;
  } else {
    const t = smooth(w, w + 9 + noise(x / 40, z / 40) * 10, d);
    h = lerp(-0.35, land, t);
    // occasional rocky bluffs
    h += smooth(0.62, 0.75, fbm(x / 60 + 40, z / 60 + 7)) * 7 * smooth(w + 8, w + 24, d);
  }
  // river ends
  if (z < RIVER_N || z > RIVER_S) {
    const t = z < RIVER_N ? smooth(RIVER_N, RIVER_N - 30, z) : smooth(RIVER_S, RIVER_S + 50, z);
    h = lerp(h, Math.max(land, z < RIVER_N ? HEAD_FALLS.topY + d * 0.15 : 12 + d * 0.1), t);
  }
  return h;
}

export function heightAt(x: number, z: number): number {
  const everest = everestHeight(x, z);
  if (everest !== null) return everest;
  let h = rawHeight(x, z);

  for (const s of SITES) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < s.r * 2) {
      const k = 1 - smooth(s.r, s.r * 2, d);
      const dxr = Math.abs(x - riverX(z)) - riverHalf(z);
      h = lerp(h, s.h, k * smooth(1, 7, dxr));
    }
  }
  for (const i of ISLANDS) {
    const d = Math.hypot(x - i.x, z - i.z) + (noise(x / 5, z / 5) - 0.5) * 3;
    if (d < i.r * 1.6) h = Math.max(h, lerp(i.h, -3, smooth(i.r * 0.35, i.r * 1.5, d)));
  }
  // Whisper Falls: plateau, plunge pool, channel to the river, upper stream
  const px = FALLS.poolX, dz = z - FALLS.z;
  if (x < px + 90 && x > px - 150 && Math.abs(dz) < 110) {
    const wall = smooth(px - 14, px - 20, x + (noise(z / 7, 1.7) - 0.5) * 4) * (1 - smooth(45, 100, Math.abs(dz)));
    if (wall > 0) h = lerp(h, Math.max(h, FALLS.topY + fbm(x / 20, z / 20) * 3), wall);
    const stream = (1 - smooth(3, 6, Math.abs(dz - 3 * Math.sin((x - px) / 14) * smooth(px - 20, px - 40, x)))) * smooth(px - 17, px - 21, x) * smooth(px - 130, px - 90, x);
    if (stream > 0) h = lerp(h, FALLS.topY - 1.2, stream);
    const pool = Math.hypot(x - px, dz);
    if (x > px - 17) {
      if (pool < 28) h = Math.min(h, lerp(-3.2, Math.max(h, 1.5), smooth(15, 28, pool)));
      const rx = riverX(z);
      if (x > px && x < rx) h = Math.min(h, lerp(-2, Math.max(h, 2), smooth(7, 15, Math.abs(dz))));
    }
  }
  const trail = mountainTrailPoint(x, z);
  if (trail.distance < 14) h = lerp(h, trail.height, 1 - smooth(5, 14, trail.distance));
  if (nearRoadCorridor(x, z)) {
    const roadD = roadDistance(x, z);
    const crown = roadElevation(z) + 0.12;
    if (roadD <= ROAD_SHOULDER_EDGE) {
      h = crown;
    } else {
      const slopeHeight = (roadD - ROAD_SHOULDER_EDGE) * ROAD_EARTHWORK_SLOPE;
      if (crown > h) h = Math.max(h, crown - slopeHeight);
      else h = Math.min(h, crown + slopeHeight);
    }
  }
  for (const bay of ROAD_PARKING_BAYS) {
    if (Math.abs(z - bay.z) > 24) continue;
    const centre = roadPoint(bay.z, bay.side * 13.2);
    const heading = roadPoint(bay.z).heading;
    const dx = x - centre.x, dz = z - centre.z;
    const along = dx * Math.sin(heading) + dz * Math.cos(heading);
    const lateral = dx * Math.cos(heading) - dz * Math.sin(heading);
    const sideLateral = lateral * bay.side;
    if (Math.abs(along) < 13.5 && sideLateral > -11.5 && sideLateral < 11.5) {
      const bayZ = bay.z + along * Math.cos(heading);
      const bayHeight = roadElevation(bayZ) + 0.12;
      const sideWeight = sideLateral < -9.5
        ? 1 - smooth(-11.5, -9.5, sideLateral)
        : sideLateral > 9.5 ? 1 - smooth(9.5, 11.5, sideLateral) : 1;
      const edgeWeight = (1 - smooth(11.5, 13.5, Math.abs(along))) * sideWeight;
      h = lerp(h, bayHeight, edgeWeight);
    }
  }
  return h;
}

/* ----------------------------- cached heightmap ---------------------------- */
const RES = 2; // metres per cell
export const N = (HALF * 2) / RES + 1;
export const heights = new Float32Array(N * N);

export function buildHeights() {
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) heights[j * N + i] = heightAt(-HALF + i * RES, -HALF + j * RES);
}

/** Fast bilinear terrain height, matching the rendered mesh closely */
export function ground(x: number, z: number) {
  const fx = clamp((x + HALF) / RES, 0, N - 1.001);
  const fz = clamp((z + HALF) / RES, 0, N - 1.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
  const a = heights[j * N + i], b = heights[j * N + i + 1], c = heights[(j + 1) * N + i], d = heights[(j + 1) * N + i + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}

export function slopeAt(x: number, z: number) {
  return Math.hypot(ground(x + 1.5, z) - ground(x - 1.5, z), ground(x, z + 1.5) - ground(x, z - 1.5)) / 3;
}

export function heightTexture() {
  const size = N;
  const half = new Uint16Array(size * size);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(heights[i]);
  const t = new THREE.DataTexture(half, size, size, THREE.RedFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/* ------------------------------ terrain mesh ------------------------------ */
function terrainMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      tGrass: { value: tex('grass_d') }, tForest: { value: tex('forest_d') }, tSand: { value: tex('sand_d') }, tRock: { value: tex('rock_d') },
      nGrass: { value: tex('grass_n') }, nForest: { value: tex('forest_n') }, nSand: { value: tex('sand_n') }, nRock: { value: tex('rock_n') },
      tRough: { value: tex('rough') }, uWet: G.wet,
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 splat; varying vec3 vSplat; varying vec3 vWp; varying vec3 vWn;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSplat = splat; vWp = (modelMatrix*vec4(position,1.)).xyz; vWn = normal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tGrass,tForest,tSand,tRock,nGrass,nForest,nSand,tRough,nRock;
        uniform float uWet; varying vec3 vSplat; varying vec3 vWp; varying vec3 vWn;
        vec4 W; float wR; vec3 tw;
        vec3 sampleT(sampler2D t, vec2 uv){ return mix(texture2D(t,uv).rgb, texture2D(t,uv*.23+.37).rgb, .45); }`)
      .replace('#include <color_fragment>', `
        // splat: x = sand, y = forest soil, z = path
        vec3 an = normalize(vWn);
        float rock = smoothstep(.18,.36, 1.0-an.y + (texture2D(tRough, vWp.xz*.011).r-.5)*.14);
        float sand = max(vSplat.x, vSplat.z);
        float soil = vSplat.y*(1.0-sand);
        float grass = max(0.0, 1.0 - sand - soil);
        W = vec4(grass, soil, sand, 0.0)*(1.0-rock); W.w = rock;
        tw = pow(abs(an), vec3(4.0)); tw /= tw.x+tw.y+tw.z;
        vec2 uvT = vWp.xz;
        vec3 cG = sampleT(tGrass, uvT*.22) * vec3(.93,1.04,.80);
        vec3 cF = sampleT(tForest, uvT*.2);
        float road = smoothstep(.15,.85,vSplat.z);
        float gravelBand = 1.0-smoothstep(.72,.78,fract((vWp.z+500.0)/180.0));
        vec3 gravel = vec3(.58,.48,.38) * (.85+texture2D(tRough,uvT*.55).r*.3);
        vec3 asphalt = vec3(.10,.115,.125) * (.82 + texture2D(tRough, uvT*.35).r*.22);
        vec3 roadCol = mix(asphalt, gravel, gravelBand);
        vec3 cS = mix(sampleT(tSand, uvT*.24) * vec3(1.06,1.0,.9), roadCol, road);
        vec3 cR = sampleT(tRock, vWp.zy*.09)*tw.x + sampleT(tRock, vWp.xz*.09)*tw.y + sampleT(tRock, vWp.xy*.09)*tw.z;
        cR = mix(vec3(dot(cR,vec3(.33))), cR, .45);
        float strata = texture2D(tRough, vec2((vWp.x+vWp.z)*.006, vWp.y*.045)).g;
        cR *= .55 + strata*1.1;
        float moss = smoothstep(.45,.7, texture2D(tRough, (vWp.xz+vWp.y)*.021).r) * (1.0-smoothstep(30.,70.,vWp.y)) * smoothstep(.15,.5,an.y);
        cR = mix(cR, cG*.8, moss);
        vec3 col = cG*W.x + cF*W.y + cS*W.z + cR*W.w*1.2;
        float macro = texture2D(tRough, vWp.xz*.0037).g;
        col *= .78 + macro*.5;
        // wet shoreline and river bed
        wR = max(smoothstep(.75,.05,vWp.y), uWet*.6);
        col *= mix(1.0,.55,wR);
        col = mix(col, col*vec3(.65,.85,.75), smoothstep(-.3,-2.5,vWp.y));
        // snow caps
        float snow = smoothstep(105.,135., vWp.y + (macro-.5)*40.) * smoothstep(.45,.7,an.y);
        col = mix(col, vec3(.85,.88,.93), snow);
        diffuseColor.rgb = col * vColor.rgb;`)
      .replace('#include <roughnessmap_fragment>', `
        vec3 rg = texture2D(tRough, vWp.xz*.2).rgb;
        float roughnessFactor = clamp(.95*W.x + rg.b*W.y + rg.g*W.z + rg.r*W.w - wR*.55, .12, 1.0);`)
      .replace('#include <normal_fragment_maps>', `
        vec3 nt = (texture2D(nGrass, vWp.xz*.22).xyz*W.x + texture2D(nForest, vWp.xz*.2).xyz*W.y
                 + texture2D(nSand, vWp.xz*.24).xyz*W.z) + vec3(.5,.5,1.)*W.w;
        nt = nt*2.0-1.0;
        vec3 nr = texture2D(nRock, vWp.zy*.09).xyz*tw.x + texture2D(nRock, vWp.xz*.09).xyz*tw.y + texture2D(nRock, vWp.xy*.09).xyz*tw.z;
        nr = (nr*2.0-1.0)*W.w;
        vec3 bump = vec3(nt.x + nr.x*1.4, 0.0, -nt.y - nr.y*1.4);
        normal = normalize(normal + (viewMatrix*vec4(bump,0.0)).xyz*.9);`);
  };
  return mat;
}

export interface TerrainChunk { lod: THREE.LOD; cx: number; cz: number }

export function buildTerrain(scene: THREE.Scene) {
  const mat = terrainMaterial();
  const CH = 140, count = (HALF * 2) / CH;
  const chunks: TerrainChunk[] = [];
  const make = (x0: number, z0: number, step: number) => {
    const n = CH / step + 1;
    const total = n * n + n * 4;
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), spl = new Float32Array(total * 3), col = new Float32Array(total * 3);
    const idx: number[] = [];
    const put = (v: number, x: number, z: number, drop: number) => {
      const h = ground(x, z);
      pos.set([x - x0 - CH / 2, h - drop, z - z0 - CH / 2], v * 3);
      const e = 2;
      const nx = ground(x - e, z) - ground(x + e, z), nz = ground(x, z - e) - ground(x, z + e);
      const l = Math.hypot(nx, 2 * e, nz);
      nor.set([nx / l, (2 * e) / l, nz / l], v * 3);
      const dxr = Math.abs(x - riverX(z)) - riverHalf(z);
      let sand = (1 - smooth(0.5, 1.6, h + (noise(x / 7, z / 7) - 0.5) * 1.2)) * (1 - smooth(16, 30, dxr));
      sand = Math.max(sand, smooth(0.5, 0.65, noise(x / 35 + 9, z / 35)) * (1 - smooth(6, 16, dxr)));
      if (h < 0.3) sand = 1;
      const soil = smooth(0.42, 0.62, fbm(x / 75 + 3, z / 75 + 8));
      spl.set([clamp(sand), soil, clamp(pathMask(x, z))], v * 3);
      // baked ambient occlusion from local concavity
      const avg = (ground(x + 4, z) + ground(x - 4, z) + ground(x, z + 4) + ground(x, z - 4)) / 4;
      const ao = clamp(1 - Math.max(0, avg - h) * 0.22, 0.55, 1);
      col.set([ao, ao, ao], v * 3);
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) put(j * n + i, x0 + i * step, z0 + j * step, 0);
    for (let j = 0; j < n - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    // skirts hide LOD seams
    let v = n * n;
    const edges = [
      (k: number) => k, (k: number) => (n - 1) * n + (n - 1 - k), (k: number) => (n - 1 - k) * n, (k: number) => k * n + n - 1,
    ];
    for (const edge of edges) {
      const start = v;
      for (let k = 0; k < n; k++) {
        const src = edge(k);
        put(v++, pos[src * 3] + x0 + CH / 2, pos[src * 3 + 2] + z0 + CH / 2, 6);
        if (k) {
          const a = edge(k - 1), b = edge(k), c = start + k - 1, d = start + k;
          idx.push(a, b, c, b, d, c);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('splat', new THREE.BufferAttribute(spl, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    return m;
  };
  for (let cz = 0; cz < count; cz++)
    for (let cx = 0; cx < count; cx++) {
      const x0 = -HALF + cx * CH, z0 = -HALF + cz * CH;
      const lod = new THREE.LOD();
      lod.position.set(x0 + CH / 2, 0, z0 + CH / 2);
      lod.addLevel(make(x0, z0, 2), 0);
      lod.addLevel(make(x0, z0, 5), 210);
      lod.addLevel(make(x0, z0, 14), 420);
      lod.matrixAutoUpdate = false;
      lod.updateMatrix();
      scene.add(lod);
      chunks.push({ lod, cx: x0 + CH / 2, cz: z0 + CH / 2 });
    }
  return chunks;
}
