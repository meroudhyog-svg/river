import { HALF, ground, riverX, riverHalf, pathMask, clamp, FALLS } from './terrain';
import { PLACES } from './world';

const SIZE = 700;

/** Pre-renders a painted relief map of the world */
export function renderMapImage() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(SIZE, SIZE);
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++) {
      const x = -HALF + (i * HALF * 2) / SIZE, z = -HALF + (j * HALF * 2) / SIZE;
      const h = ground(x, z);
      const shade = clamp(1 + (h - ground(x - 5, z - 5)) * 0.07, 0.6, 1.35);
      let r: number, g: number, b: number;
      if (h < 0) { r = 52; g = 128; b = 158; if (h < -2) { r = 38; g = 104; b = 140; } }
      else if (h < 1) { r = 206; g = 184; b = 128; }
      else if (h < 14) { r = 104; g = 142; b = 72; }
      else if (h < 45) { r = 72; g = 112; b = 62; }
      else if (h < 105) { r = 128; g = 118; b = 100; }
      else { r = 222; g = 226; b = 232; }
      if (pathMask(x, z) > 0.4 && h > 0.5) { r = 176; g = 148; b = 100; }
      const k = (j * SIZE + i) * 4;
      img.data[k] = r * shade;
      img.data[k + 1] = g * shade;
      img.data[k + 2] = b * shade;
      img.data[k + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

export const toMap = (x: number, z: number) => [((x + HALF) / (HALF * 2)) * SIZE, ((z + HALF) / (HALF * 2)) * SIZE] as const;
export const fromMap = (u: number, v: number) => [u * HALF * 2 - HALF, v * HALF * 2 - HALF] as const;

/** Navigation route that follows the river when the destination is far along it */
export function route(x0: number, z0: number, x1: number, z1: number) {
  const pts: [number, number][] = [[x0, z0]];
  const dz = z1 - z0;
  const straightWet = Math.abs(dz) > 90;
  if (straightWet) {
    const side = x0 > riverX(z0) ? 1 : -1;
    const onWater = Math.abs(x0 - riverX(z0)) < riverHalf(z0) || (z0 === FALLS.z);
    const step = Math.sign(dz) * 25;
    for (let z = z0 + step; Math.abs(z1 - z) > 30; z += step) pts.push([riverX(z) + (onWater ? 0 : side * (riverHalf(z) + 12)), z]);
  }
  pts.push([x1, z1]);
  return pts;
}

export interface MapState {
  x: number; z: number; heading: number;
  discovered: Set<string>;
  goal: { x: number; z: number } | null;
  waypoint: { x: number; z: number } | null;
  boats: { x: number; z: number }[];
  rivals: { x: number; z: number; c: string }[];
  pickups: { x: number; z: number; kind: string }[];
}

export function drawMap(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, s: MapState, opts: { mini: boolean; w: number; h: number }) {
  const { mini, w, h } = opts;
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  const [px, py] = toMap(s.x, s.z);
  let scale = w / SIZE;
  if (mini) {
    scale = w / 150;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#5c584c';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale, scale);
    ctx.translate(-px, -py);
  } else ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0);
  const u = 1 / scale; // one screen pixel in map units

  const target = s.waypoint ?? s.goal;
  if (target) {
    const pts = route(s.x, s.z, target.x, target.z);
    ctx.beginPath();
    pts.forEach(([x, z], i) => {
      const [a, b] = toMap(x, z);
      if (i) ctx.lineTo(a, b); else ctx.moveTo(a, b);
    });
    ctx.strokeStyle = s.waypoint ? '#ff5fd2' : '#ffd54a';
    ctx.lineWidth = 2.5 * u;
    ctx.setLineDash([6 * u, 4 * u]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const dot = (x: number, z: number, r: number, fill: string) => {
    const [a, b] = toMap(x, z);
    ctx.beginPath();
    ctx.arc(a, b, r * u, 0, 6.29);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1 * u;
    ctx.strokeStyle = '#0008';
    ctx.stroke();
  };
  for (const p of s.pickups) dot(p.x, p.z, 2.2, p.kind === 'coin' ? '#ffd54a' : p.kind === 'crystal' ? '#ff7ac8' : '#ff9a3c');
  for (const b of s.boats) dot(b.x, b.z, 3, '#ffffff');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const p of PLACES) {
    const found = s.discovered.has(p.id);
    if (p.secret && !found) continue;
    const [a, b] = toMap(p.x, p.z);
    ctx.beginPath();
    ctx.arc(a, b, (mini ? 7 : 11) * u, 0, 6.29);
    ctx.fillStyle = found ? '#0f2a33ee' : '#444444cc';
    ctx.fill();
    ctx.lineWidth = 1.5 * u;
    ctx.strokeStyle = found ? '#ffd54a' : '#aaa';
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `${(mini ? 9 : 13) * u}px sans-serif`;
    ctx.fillText(found ? p.icon : '?', a, b + 0.5 * u);
    if (!mini) {
      ctx.font = `600 ${11 * u}px sans-serif`;
      ctx.lineWidth = 3 * u;
      ctx.strokeStyle = '#000b';
      const label = found ? p.name : 'Undiscovered';
      ctx.strokeText(label, a, b + 19 * u);
      ctx.fillText(label, a, b + 19 * u);
    }
  }
  for (const r of s.rivals) dot(r.x, r.z, 4, r.c);
  if (target) dot(target.x, target.z, 5, s.waypoint ? '#ff5fd2' : '#ffd54a');
  ctx.translate(px, py);
  ctx.rotate(Math.PI - s.heading);
  ctx.beginPath();
  ctx.moveTo(0, -9 * u);
  ctx.lineTo(6.5 * u, 7 * u);
  ctx.lineTo(0, 3.5 * u);
  ctx.lineTo(-6.5 * u, 7 * u);
  ctx.closePath();
  ctx.fillStyle = '#ff4d3d';
  ctx.fill();
  ctx.lineWidth = 1.5 * u;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.restore();
}
