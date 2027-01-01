// Regenerates ASSETS.md from the files that are actually bundled.
import fs from 'fs';
const q = 'https://quaternius.com/packs/';
const packs = {
  'Ultimate Modular Men Pack': [q + 'ultimatemodularcharacters.html', 'modular_men', { Adventurer: 'Adventurer', Farmer: 'Farmer', Casual2: 'Casual2', Worker_m: 'Worker', Beach: 'Beach' }],
  'Ultimate Modular Women Pack': [q + 'ultimatemodularwomen.html', 'modular_women', { Medieval_f: 'Medieval', Worker_f: 'Worker', Casual_f: 'Casual' }],
  'Ships Pack': [q.replace('packs/', ''), 'ships_pack', { Rowboat: 'Boat', BoatWSail: 'BoatWSail', Viking_boat: 'Viking_boat', Lifeboat: 'Lifeboat', Sail_ship: 'Sail_ship' }],
  'Animated Cute Fish Pack': [q + 'cutefish.html', 'cute_fish_pack', Object.fromEntries(['Dock_Long', 'Dock_Wide', 'FishingRod_Lvl2', 'Koi', 'RedSnapper', 'Tuna', 'Goldfish', 'Piranha', 'Swordfish', 'Tetra'].map((n) => [n, n]).concat([['FishingBoat', 'Boat']]))],
  'Survival Pack': [q.replace('packs/', ''), 'survival_pack', { Raft: 'Raft', Tent: 'Tent', Backpack: 'Backpack' }],
  'Medieval Village Pack': [q + 'medievalvillage.html', 'medieval_village_pack', Object.fromEntries(['House_1', 'House_2', 'House_3', 'House_4', 'Inn', 'Mill', 'Bell_Tower', 'Blacksmith', 'Sawmill', 'Well', 'MarketStand_1', 'MarketStand_2', 'Gazebo', 'Barrel', 'Crate', 'Cart', 'Fence', 'Bench_1', 'Hay', 'Bonfire_Lit'].map((n) => [n, n]))],
  'Modular Medieval Buildings': [q.replace('packs/', ''), 'modular_medieval_buildings_pack', { Watchtower: 'Watchtower' }],
  'RPG Items Pack': [q.replace('packs/', ''), 'rpg_items_pack', { Chest_Closed: 'Chest_Closed', Coin_Star: 'Coin_Star', Crystal2: 'Crystal2' }],
  'Ultimate Animated Animal Pack': [q + 'ultimateanimatedanimals.html', 'animals_pack', { Deer: 'Deer', Stag: 'Stag', Fox: 'Fox', Wolf: 'Wolf' }],
  'Nature Pack': [q.replace('packs/', ''), 'nature_pack', { PalmTree_1: 'PalmTree_1', PalmTree_3: 'PalmTree_3', Lilypad: 'Lilypad', WoodLog_Moss: 'WoodLog_Moss', TreeStump_Moss: 'TreeStump_Moss' }],
};
const have = new Set(fs.readdirSync('src/assets/models').map((f) => f.replace('.glb', '')));
let out = `# Asset manifest

All 3D models and animations are by **Quaternius**, released **CC0 1.0** (public domain). Credit is not required; it is given anyway.
Files were downloaded from public GitHub mirrors of the official packs:

* https://github.com/trebeljahr/quaternius-showcase (\`public/glb/<pack>/\`; its LICENSES.md records the packs as CC0-1.0)
* https://github.com/tilakpatell/tilakverse-assets (\`quaternius/\`; ships the CC0 licence files)

Existing bundled models were recompressed with meshopt and quantisation; textures were resized to 512 px WebP, unused attributes and clips removed, and orange/red leaf textures recoloured green. \`Wolf.glb\` is bundled unmodified from the pinned public showcase mirror at commit \`e47a86cdc6a7c57ea8c8e515602953da2e24c50e\` (source blob \`c54b02936167a3b0d9a7e8d467432ba4fa788d6b\`).

| Bundled file | Source pack | Original file | Pack page / author site | Licence |
|---|---|---|---|---|
`;
const listed = new Set();
for (const [pack, [url, folder, files]] of Object.entries(packs))
  for (const [k, v] of Object.entries(files)) if (have.has(k)) { listed.add(k); out += `| models/${k}.glb | ${pack} | ${folder}/${v}.glb | ${url} | CC0 1.0 |\n`; }
for (const k of have) if (!listed.has(k)) out += `| models/${k}.glb | Stylized Nature MegaKit | glTF/${k}.gltf | ${q}stylizednaturemegakit.html | CC0 1.0 |\n`;
out += `
## Animations
\`anims.json\` is retargeted offline (tools/retarget.mjs) from Quaternius **Universal Animation Library 1 and 2** (CC0 1.0), ${q}universalanimationlibrary.html.

## Textures
| Bundled file | Source | URL | Licence |
|---|---|---|---|
| tex/grass_d, grass_n | Poly Haven "leafy_grass" | https://polyhaven.com/a/leafy_grass | CC0 |
| tex/forest_d, forest_n | Poly Haven "forrest_ground_01" | https://polyhaven.com/a/forrest_ground_01 | CC0 |
| tex/sand_d, sand_n | Poly Haven "coast_sand_01" | https://polyhaven.com/a/coast_sand_01 | CC0 |
| tex/rock_d, rock_n | Poly Haven "rock_face" | https://polyhaven.com/a/rock_face | CC0 |
| tex/rough | packed roughness of the rock, sand and forest sets above | same | CC0 |
| tex/water1, water2 | three.js examples Water_1_M_Normal / Water_2_M_Normal | https://github.com/mrdoob/three.js/tree/dev/examples/textures/water | distributed with three.js (MIT repository) |

## Code libraries
three.js (MIT), React (MIT), Vite (MIT), Tailwind CSS (MIT).

## Made in code (no external files)
Terrain, sky, clouds, water and waterfall shaders, rain, particles, all sound effects and ambience (WebAudio synthesis) and the map.
`;
fs.writeFileSync('ASSETS.md', out);
console.log(listed.size, have.size);
