import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { writeFile } from 'node:fs/promises';

class NodeFileReader {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((result) => {
      this.result = result;
      this.onloadend?.();
    });
  }
}
globalThis.FileReader = NodeFileReader;

const bus = new THREE.Group();
bus.name = 'Riverbound Local Bus';

const mat = (color, metalness = 0, roughness = 0.55) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
const paint = mat('#c9292d', 0.05, 0.32);
const cream = mat('#f1e5c8', 0, 0.48);
const dark = mat('#111820', 0.35, 0.24);
const glass = mat('#1b3a4a', 0.18, 0.12);
const chrome = mat('#d8dde0', 0.82, 0.2);
const tire = mat('#17191b', 0.05, 0.82);
const light = mat('#fff1b8', 0.1, 0.2);

const box = (name, size, position, material) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.castShadow = mesh.receiveShadow = true;
  bus.add(mesh);
  return mesh;
};

box('lower-chassis', [3.15, 0.82, 8.8], [0, 1.25, 0], paint);
box('upper-body', [3.05, 2.05, 8.55], [0, 2.65, 0], cream);
box('roof', [3.18, 0.18, 8.65], [0, 3.72, 0], paint);
box('front-panel', [3.12, 1.18, 0.18], [0, 2.12, 4.36], paint);
box('rear-panel', [3.12, 1.18, 0.18], [0, 2.12, -4.36], paint);
box('front-windshield', [2.55, 0.82, 0.06], [0, 3.12, 4.47], glass);
box('rear-windshield', [2.45, 0.74, 0.06], [0, 3.12, -4.47], glass);
box('side-red-stripe-l', [0.05, 0.32, 7.8], [1.58, 2.05, 0], paint);
box('side-red-stripe-r', [0.05, 0.32, 7.8], [-1.58, 2.05, 0], paint);

for (const side of [-1, 1]) {
  for (let i = 0; i < 5; i++) {
    const z = -2.9 + i * 1.45;
    box(`window-${side}-${i}`, [0.06, 0.82, 1.08], [side * 1.555, 3.12, z], glass);
  }
  box(`side-door-${side}`, [0.06, 1.76, 1.42], [side * 1.575, 2.25, 2.98], paint);
  box(`door-glass-${side}`, [0.065, 0.7, 1.12], [side * 1.61, 3.18, 2.98], glass);
  box(`mirror-arm-${side}`, [0.08, 0.08, 0.75], [side * 1.92, 3.42, 3.45], chrome);
  box(`mirror-${side}`, [0.14, 0.42, 0.48], [side * 2.02, 3.44, 3.78], dark);
}

for (const z of [-2.9, 2.85]) {
  for (const x of [-1.18, 1.18]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.34, 20), tire);
    wheel.name = `wheel-${z}-${x}`;
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, 0.82, z);
    wheel.castShadow = true;
    bus.add(wheel);
  }
}

for (const x of [-1.05, 1.05]) {
  box(`headlamp-${x}`, [0.48, 0.34, 0.08], [x, 1.82, 4.48], light);
  box(`taillamp-${x}`, [0.38, 0.28, 0.08], [x, 1.82, -4.48], mat('#b81e1e', 0.1, 0.24));
}
box('front-grille', [1.72, 0.42, 0.08], [0, 1.1, 4.49], dark);
box('front-bumper', [3.25, 0.22, 0.18], [0, 0.72, 4.5], chrome);
box('rear-bumper', [3.25, 0.22, 0.18], [0, 0.72, -4.5], chrome);

const destination = box('destination-sign', [1.78, 0.28, 0.07], [0, 3.48, 4.48], mat('#f2b51b', 0, 0.3));
destination.name = 'Everest Valley Route';

bus.updateMatrixWorld(true);
const exporter = new GLTFExporter();
const data = await exporter.parseAsync(bus, { binary: true, onlyVisible: true });
await writeFile(new URL('../src/assets/models/Bus.glb', import.meta.url), Buffer.from(data));
