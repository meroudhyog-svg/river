import * as THREE from 'three';
import { hash, fbm } from '../terrain';
import { tex } from '../assets';

/* High-resolution procedural surfaces: crisp at any distance and no download weight. */

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

let seed = 7;
const rnd = () => hash(seed++, 91);

/** fine tonal grain */
function grain(g: CanvasRenderingContext2D, w: number, h: number, n: number, a: number) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${a * rnd()})` : `rgba(255,255,255,${a * rnd()})`;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

function marble(base: string, vein: string, tiles: number) {
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * w, y = rnd() * h, r = 30 + rnd() * 130;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      const c = rnd() < 0.5 ? '255,255,255' : '0,0,0';
      grd.addColorStop(0, `rgba(${c},${0.035 + rnd() * 0.04})`);
      grd.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = grd; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.strokeStyle = vein;
    for (let v = 0; v < 46; v++) {
      let x = rnd() * w, y = rnd() * h, a = -0.7 + rnd() * 0.5;
      const dir = a;
      g.globalAlpha = 0.12 + rnd() * (v < 10 ? 0.6 : 0.3);
      g.lineWidth = v < 10 ? 1.6 + rnd() * 1.6 : 0.5 + rnd();
      g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 70; s++) {
        a += (dir - a) * 0.18 + (fbm(x / 60, y / 60, 3) - 0.47) * 0.7 + (rnd() - 0.5) * 0.45;
        x += Math.cos(a) * 9; y += Math.sin(a) * 9;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
    grain(g, w, h, 9000, 0.07);
    if (tiles > 1) {
      g.strokeStyle = 'rgba(40,30,22,.35)'; g.lineWidth = 2;
      for (let i = 0; i <= tiles; i++) {
        const p = (i * w) / tiles;
        g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.moveTo(0, p); g.lineTo(w, p); g.stroke();
      }
    }
  });
}

function wood(base: [number, number, number], boards: number, vertical = false) {
  return canvas(1024, 1024, (g, w, h) => {
    const bw = w / boards;
    for (let b = 0; b < boards; b++) {
      const k = 0.82 + rnd() * 0.34;
      const col = `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`;
      g.save();
      if (vertical) { g.translate(b * bw, 0); } else { g.translate(0, b * bw); g.rotate(-Math.PI / 2); g.translate(-bw * 0, 0); }
      const W = bw, H = vertical ? h : w;
      if (!vertical) g.translate(-0, 0);
      g.fillStyle = col;
      if (vertical) g.fillRect(0, 0, W, H); else g.fillRect(-W, 0, W, H);
      const ox = vertical ? 0 : -W;
      for (let i = 0; i < 38; i++) {
        const x = ox + rnd() * W, amp = 2 + rnd() * 5, f = 0.006 + rnd() * 0.012, ph = rnd() * 6;
        g.strokeStyle = rnd() < 0.65 ? `rgba(35,15,5,${0.1 + rnd() * 0.25})` : `rgba(255,214,160,${0.06 + rnd() * 0.12})`;
        g.lineWidth = 0.6 + rnd() * 1.8;
        g.beginPath();
        for (let y = 0; y <= H; y += 12) g.lineTo(x + Math.sin(y * f + ph) * amp, y);
        g.stroke();
      }
      g.fillStyle = 'rgba(20,8,2,.55)';
      g.fillRect(ox, 0, 2.5, H);
      if (!vertical) g.fillRect(ox, rnd() * H, W, 2.5);
      g.restore();
    }
    grain(g, w, h, 7000, 0.08);
  });
}

function fabric(color: string, weave = 0.13) {
  return canvas(512, 512, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 3) {
      g.fillStyle = `rgba(0,0,0,${rnd() * weave})`; g.fillRect(i, 0, 1, h);
      g.fillStyle = `rgba(255,255,255,${rnd() * weave})`; g.fillRect(0, i, w, 1);
    }
    grain(g, w, h, 6000, 0.12);
  });
}

/** damask medallions, used for cushions and rugs */
function ornament(bg: string, fg: string, cells: number, border = '') {
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const c = w / cells;
    g.strokeStyle = fg; g.fillStyle = fg;
    for (let i = 0; i <= cells; i++)
      for (let j = 0; j <= cells; j++) {
        for (const [ox, oy, s] of [[0, 0, 1], [0.5, 0.5, 0.55]]) {
          g.save(); g.translate((i + ox) * c, (j + oy) * c); g.globalAlpha = 0.65 * s + 0.15;
          for (let p = 0; p < 8; p++) {
            g.rotate(Math.PI / 4);
            g.beginPath(); g.ellipse(0, c * 0.23 * s, c * 0.055 * s, c * 0.15 * s, 0, 0, 7); g.fill();
            g.beginPath(); g.arc(0, c * 0.43 * s, c * 0.035 * s, 0, 7); g.fill();
          }
          g.lineWidth = 3;
          g.beginPath(); g.arc(0, 0, c * 0.34 * s, 0, 7); g.stroke();
          g.restore();
        }
      }
    if (border) {
      for (const [m, lw, col] of [[34, 68, border], [84, 12, fg], [12, 8, fg]] as const) {
        g.strokeStyle = col; g.lineWidth = lw; g.strokeRect(m, m, w - m * 2, h - m * 2);
      }
    }
    grain(g, w, h, 30000, 0.16);
  }, !border);
}

function plaster(color: string) {
  return canvas(512, 512, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    grain(g, w, h, 22000, 0.07);
  });
}

function stones() {
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = '#5d574f'; g.fillRect(0, 0, w, h);
    const rows = 9, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * 100;
      const start = x;
      while (x < w + start) {
        const bw = 90 + rnd() * 120;
        const k = 105 + rnd() * 70;
        g.fillStyle = `rgb(${k + 12},${k + 3},${k - 12})`;
        for (const dx of [0, w, -w]) { g.beginPath(); g.roundRect(x + 5 + dx, r * rh + 5, bw - 10, rh - 10, 18); g.fill(); }
        x += bw;
      }
    }
    grain(g, w, h, 40000, 0.2);
  });
}

function shingles(color: [number, number, number]) {
  return canvas(512, 512, (g, w, h) => {
    const rows = 10, cols = 10, rh = h / rows, cw = w / cols;
    for (let r = 0; r < rows; r++)
      for (let c = -1; c <= cols; c++) {
        const k = 0.75 + hash(((c + cols) % cols) + 3, r) * 0.45;
        g.fillStyle = `rgb(${color[0] * k | 0},${color[1] * k | 0},${color[2] * k | 0})`;
        const x = c * cw + (r % 2) * cw * 0.5;
        g.beginPath(); g.roundRect(x + 1, r * rh, cw - 2, rh + 3, [0, 0, 12, 12]); g.fill();
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, r * rh, cw, 4);
      }
    grain(g, w, h, 9000, 0.14);
  });
}

/** landscape oil painting */
function painting(variant: number) {
  return canvas(512, 384, (g, w, h) => {
    const skies = [['#3c6ea8', '#f4c98a'], ['#28335c', '#e88a6a'], ['#5b8fbf', '#dcebe6']][variant % 3];
    const sky = g.createLinearGradient(0, 0, 0, h * 0.7);
    sky.addColorStop(0, skies[0]); sky.addColorStop(1, skies[1]);
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const ridge = (base: number, amp: number, color: string, s: number) => {
      g.fillStyle = color; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) g.lineTo(x, base - Math.abs(fbm(x / 70 + s, s * 3, 5) - 0.45) * amp * 3);
      g.lineTo(w, h); g.fill();
    };
    ridge(h * 0.55, 150, '#8194b0', variant + 1);
    ridge(h * 0.68, 110, '#4f6a6a', variant + 5);
    ridge(h * 0.8, 60, '#2d4a34', variant + 9);
    g.fillStyle = '#7fb3cc';
    g.beginPath(); g.moveTo(w * 0.44, h * 0.74); g.quadraticCurveTo(w * 0.62, h * 0.86, w * 0.3, h); g.lineTo(w * 0.72, h); g.quadraticCurveTo(w * 0.7, h * 0.84, w * 0.48, h * 0.74); g.fill();
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w, y = h * 0.8 + rnd() * h * 0.2, s = 6 + rnd() * 18;
      if (x > w * 0.32 && x < w * 0.7) continue;
      g.fillStyle = `rgb(${20 + rnd() * 30},${50 + rnd() * 50},${30 + rnd() * 20})`;
      g.beginPath(); g.moveTo(x, y - s * 2); g.lineTo(x - s * 0.6, y); g.lineTo(x + s * 0.6, y); g.fill();
    }
    grain(g, w, h, 14000, 0.12);
  }, false);
}

/** sign lettering on a transparent background */
export function sign(lines: { text: string; size: number; y: number; font?: string }[], w: number, h: number, color = '#f4c65a', bg = '', crest = false) {
  return canvas(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = color; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20); }
    const gold = g.createLinearGradient(0, 0, 0, h);
    gold.addColorStop(0, '#fff0b8'); gold.addColorStop(0.45, color); gold.addColorStop(0.75, '#b7842b'); gold.addColorStop(1, '#ffe08a');
    g.fillStyle = color === '#f4c65a' ? gold : color;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
    if (crest) {
      const u = w / 1024;
      const poly = (pts: number[]) => { g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i] * u, pts[i + 1] * u); g.closePath(); g.fill(); };
      poly([250, 250, 450, 45, 500, 110, 470, 100, 450, 135, 425, 120, 340, 210]);
      poly([400, 190, 590, 20, 700, 150, 800, 250, 680, 190, 640, 130, 610, 160, 580, 95, 540, 140]);
    }
    for (const l of lines) {
      g.font = `700 ${l.size}px ${l.font ?? 'Georgia, "Times New Roman", serif'}`;
      g.fillText(l.text, w / 2, l.y, w - 30);
    }
  }, false);
}

function clockFace() {
  return canvas(512, 512, (g, w) => {
    g.translate(w / 2, w / 2);
    g.fillStyle = '#f6f1e6'; g.beginPath(); g.arc(0, 0, 250, 0, 7); g.fill();
    g.fillStyle = '#1b1712'; g.font = '600 44px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) g.fillText(String(i), Math.sin((i / 6) * Math.PI) * 196, -Math.cos((i / 6) * Math.PI) * 196);
    for (let i = 0; i < 60; i++) { g.save(); g.rotate((i / 30) * Math.PI); g.fillRect(-2, -240, i % 5 ? 2 : 6, i % 5 ? 12 : 22); g.restore(); }
  }, false);
}

function dartboard() {
  return canvas(512, 512, (g, w) => {
    g.translate(w / 2, w / 2);
    g.fillStyle = '#151311'; g.beginPath(); g.arc(0, 0, 254, 0, 7); g.fill();
    for (const [r, a, b] of [[210, '#b3231c', '#1d6b3a'], [192, '#151311', '#e8dcc0'], [128, '#b3231c', '#1d6b3a'], [110, '#151311', '#e8dcc0']] as const)
      for (let i = 0; i < 20; i++) {
        g.fillStyle = i % 2 ? a : b; g.beginPath(); g.moveTo(0, 0);
        g.arc(0, 0, r, (i / 10) * Math.PI - 0.157, ((i + 1) / 10) * Math.PI - 0.157); g.fill();
      }
    for (const [r, c] of [[26, '#1d6b3a'], [11, '#b3231c']] as const) { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
  }, false);
}

export interface MatDef { mat: THREE.MeshStandardMaterial; tile: number }
export type MatName = keyof ReturnType<typeof createMaterials>;

/**
 * `glow` adds a warm self-lit term so interiors stay rich at night without
 * needing dozens of dynamic lights (a cheap stand-in for baked lighting).
 */
export function createMaterials() {
  const m = (map: THREE.Texture | null, o: THREE.MeshStandardMaterialParameters = {}, tile = 2, glow = 0): MatDef => {
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.75, ...o });
    if (glow) {
      mat.emissive = new THREE.Color(1, 0.82, 0.6).multiply(map ? new THREE.Color(1, 1, 1) : mat.color).multiplyScalar(glow);
      mat.emissiveMap = map;
    }
    return { mat, tile };
  };
  const glowM = (color: string, intensity: number): MatDef => ({ mat: new THREE.MeshStandardMaterial({ color: '#100c08', emissive: color, emissiveIntensity: intensity, roughness: 0.4 }), tile: 1 });
  const cushionMap = ornament('#1f3a66', '#aebfe0', 4);
  return {
    marbleFloor: m(marble('#c9b9a2', '#f7efe2', 4), { color: '#c9a880', roughness: 0.08, metalness: 0.25 }, 6, 0.11),
    marbleDark: m(marble('#2a2624', '#d8c7a8', 1), { roughness: 0.14, metalness: 0.25 }, 3.5, 0.16),
    marbleTable: m(marble('#3a3634', '#e6d9c4', 1), { roughness: 0.08, metalness: 0.2 }, 1.4, 0.12),
    slats: m(wood([156, 76, 30], 12, true), { roughness: 0.28, metalness: 0.08 }, 2.2, 0.18),
    walnut: m(wood([92, 50, 28], 5, true), { roughness: 0.35 }, 1.2, 0.18),
    planks: m(wood([156, 102, 60], 8), { roughness: 0.55 }, 2.4, 0.12),
    deck: m(wood([132, 98, 68], 7), { roughness: 0.8 }, 2.4),
    timber: m(wood([104, 68, 42], 6, true), { roughness: 0.8 }, 1.6),
    cream: m(plaster('#d9c19a'), { color: '#e8cfaa' }, 3, 0.15),
    white: m(plaster('#e6d4b4'), { color: '#d9c09c', roughness: 0.6 }, 3, 0.09),
    stucco: m(plaster('#e6d6bb'), { roughness: 0.9 }, 3),
    sage: m(plaster('#9fae8e'), { roughness: 0.9 }, 3),
    terracotta: m(plaster('#c07a58'), { roughness: 0.9 }, 3),
    stone: m(stones(), { roughness: 0.95 }, 3),
    roofRed: m(shingles([168, 72, 52]), { roughness: 0.8 }, 2.4),
    roofSlate: m(shingles([78, 86, 100]), { roughness: 0.65 }, 2.4),
    sofa: m(fabric('#b7a58d'), { roughness: 0.95 }, 0.8, 0.14),
    cushion: m(cushionMap, { roughness: 0.9 }, 0.8, 0.18),
    linen: m(fabric('#f1ede4', 0.06), { roughness: 0.9 }, 1, 0.14),
    duvet: m(fabric('#274a6d', 0.1), { roughness: 0.9 }, 1, 0.16),
    redCloth: m(fabric('#8c2f2a', 0.1), { roughness: 0.9 }, 1, 0.14),
    leather: m(fabric('#6b3520', 0.08), { roughness: 0.42 }, 0.8, 0.14),
    rug: m(ornament('#1a2b4a', '#c9a96a', 5, '#7a1f24'), { roughness: 1 }, 0, 0.14),
    rugRed: m(ornament('#74222a', '#d9bd82', 4, '#1c2a44'), { roughness: 1 }, 0, 0.14),
    gold: m(null, { color: '#d9a84a', metalness: 0.9, roughness: 0.24, emissive: '#3a2300' }),
    steel: m(null, { color: '#bfc4ca', metalness: 0.9, roughness: 0.28 }),
    ice: m(tex('rock_d'), {
      color: '#b7dce8', metalness: 0.08, roughness: 0.3,
      normalMap: tex('rock_n'), normalScale: new THREE.Vector2(0.35, 0.35),
    }, 1.6),
    black: m(null, { color: '#16161a', metalness: 0.35, roughness: 0.3 }),
    redPaint: m(null, { color: '#b3261e', metalness: 0.4, roughness: 0.25 }),
    bluePaint: m(null, { color: '#1f5fa0', metalness: 0.4, roughness: 0.25 }),
    rubber: m(null, { color: '#1b1b1d', roughness: 0.9 }),
    ceramic: m(null, { color: '#e9e3d8', roughness: 0.18 }, 2, 0.1),
    soil: m(null, { color: '#2d2015', roughness: 1 }),
    leaf: m(null, { color: '#2f6b2c', roughness: 0.6, side: THREE.DoubleSide, emissive: '#0a1a06' }),
    leafLight: m(null, { color: '#5b9138', roughness: 0.6, side: THREE.DoubleSide, emissive: '#101e06' }),
    petal: m(null, { color: '#fbf7ee', roughness: 0.55, side: THREE.DoubleSide, emissive: '#3a3528' }),
    pink: m(null, { color: '#e2709a', roughness: 0.6, side: THREE.DoubleSide, emissive: '#3a0f1e' }),
    apple: m(null, { color: '#c32620', roughness: 0.3, emissive: '#2a0500' }),
    orange: m(null, { color: '#e98a1f', roughness: 0.55 }),
    glassWin: m(null, { color: '#bfe0f2', metalness: 0.6, roughness: 0.04, transparent: true, opacity: 0.12, depthWrite: false }),
    glassRail: m(null, { color: '#cfeee8', metalness: 0.4, roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false }),
    glassDark: m(null, { color: '#1c2a38', metalness: 0.85, roughness: 0.08, emissive: '#3a2508' }),
    water: m(null, { color: '#4fa3b8', metalness: 0.5, roughness: 0.05, transparent: true, opacity: 0.7, emissive: '#0b2b33' }),
    bottleG: m(null, { color: '#1f6a43', metalness: 0.3, roughness: 0.08, transparent: true, opacity: 0.82, emissive: '#06200f' }),
    bottleA: m(null, { color: '#a45a14', metalness: 0.3, roughness: 0.08, transparent: true, opacity: 0.85, emissive: '#331600' }),
    bottleB: m(null, { color: '#2a5f9a', metalness: 0.3, roughness: 0.08, transparent: true, opacity: 0.8, emissive: '#06152a' }),
    warm: glowM('#ffc56e', 2.4),
    led: glowM('#ffac3a', 3.2),
    crystal: m(null, { color: '#fff4dc', metalness: 0.6, roughness: 0.04, emissive: '#ffd48a', emissiveIntensity: 0.9 }),
    art0: m(painting(0), { roughness: 0.6 }, 0, 0.2),
    art1: m(painting(1), { roughness: 0.6 }, 0, 0.2),
    art2: m(painting(2), { roughness: 0.6 }, 0, 0.2),
    clock: m(clockFace(), { roughness: 0.3 }, 0, 0.3),
    darts: m(dartboard(), { roughness: 0.8 }, 0, 0.2),
  };
}
export type Materials = ReturnType<typeof createMaterials>;
