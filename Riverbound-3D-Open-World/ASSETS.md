# Asset manifest

All 3D models and animations are by **Quaternius**, released **CC0 1.0** (public domain). Credit is not required; it is given anyway.
The additional road bus is served from `public/models/Bus.glb` and was generated specifically for this game from procedural PBR geometry as documented in `ASSETS.bus.md`.

## Premium road and vehicle additions

The following user-provided GLB assets are served from `public/models/` and are not inlined into the JavaScript bundle:

| Bundled file | Intended use |
|---|---|
| `public/models/fuel_truck.glb` | Roadside fuel/service vehicle |
| `public/models/animated_fire.glb` | Animated roadside and ranger-camp fire |
| `public/models/jeep_cherokee_overland_2026.glb` | Parked SUV at the eastern road |
| `public/models/jeep_compass_limited_altitude_2026.glb` | Parked compact SUV at the eastern road |
| `public/models/jeep_wrangler_sport_s_1941_2025.glb` | Parked Wrangler at the southern road |
| `public/models/2023_jeep_wrangler_rubicon_392_20th_anniversary.glb` | Parked premium off-road vehicle at the northern road |

Verify each attached model's creator and redistribution/license terms before publishing or commercial distribution.
Files were downloaded from public GitHub mirrors of the official packs:

* https://github.com/trebeljahr/quaternius-showcase (`public/glb/<pack>/`; its LICENSES.md records the packs as CC0-1.0)
* https://github.com/tilakpatell/tilakverse-assets (`quaternius/`; ships the CC0 licence files)

Existing bundled models were recompressed with meshopt and quantisation; textures were resized to 512 px WebP, unused attributes and clips removed, and orange/red leaf textures recoloured green. `Wolf.glb` is bundled unmodified from the pinned public showcase mirror at commit `e47a86cdc6a7c57ea8c8e515602953da2e24c50e` (source blob `c54b02936167a3b0d9a7e8d467432ba4fa788d6b`).

| Bundled file | Source pack | Original file | Pack page / author site | Licence |
|---|---|---|---|---|
| models/Adventurer.glb | Ultimate Modular Men Pack | modular_men/Adventurer.glb | https://quaternius.com/packs/ultimatemodularcharacters.html | CC0 1.0 |
| models/Farmer.glb | Ultimate Modular Men Pack | modular_men/Farmer.glb | https://quaternius.com/packs/ultimatemodularcharacters.html | CC0 1.0 |
| models/Casual2.glb | Ultimate Modular Men Pack | modular_men/Casual2.glb | https://quaternius.com/packs/ultimatemodularcharacters.html | CC0 1.0 |
| models/Worker_m.glb | Ultimate Modular Men Pack | modular_men/Worker.glb | https://quaternius.com/packs/ultimatemodularcharacters.html | CC0 1.0 |
| models/Beach.glb | Ultimate Modular Men Pack | modular_men/Beach.glb | https://quaternius.com/packs/ultimatemodularcharacters.html | CC0 1.0 |
| models/Medieval_f.glb | Ultimate Modular Women Pack | modular_women/Medieval.glb | https://quaternius.com/packs/ultimatemodularwomen.html | CC0 1.0 |
| models/Worker_f.glb | Ultimate Modular Women Pack | modular_women/Worker.glb | https://quaternius.com/packs/ultimatemodularwomen.html | CC0 1.0 |
| models/Casual_f.glb | Ultimate Modular Women Pack | modular_women/Casual.glb | https://quaternius.com/packs/ultimatemodularwomen.html | CC0 1.0 |
| models/Rowboat.glb | Ships Pack | ships_pack/Boat.glb | https://quaternius.com/ | CC0 1.0 |
| models/BoatWSail.glb | Ships Pack | ships_pack/BoatWSail.glb | https://quaternius.com/ | CC0 1.0 |
| models/Viking_boat.glb | Ships Pack | ships_pack/Viking_boat.glb | https://quaternius.com/ | CC0 1.0 |
| models/Lifeboat.glb | Ships Pack | ships_pack/Lifeboat.glb | https://quaternius.com/ | CC0 1.0 |
| models/Sail_ship.glb | Ships Pack | ships_pack/Sail_ship.glb | https://quaternius.com/ | CC0 1.0 |
| models/Dock_Long.glb | Animated Cute Fish Pack | cute_fish_pack/Dock_Long.glb | https://quaternius.com/packs/cutefish.html | CC0 1.0 |
| models/Dock_Wide.glb | Animated Cute Fish Pack | cute_fish_pack/Dock_Wide.glb | https://quaternius.com/packs/cutefish.html | CC0 1.0 |
| models/FishingRod_Lvl2.glb | Animated Cute Fish Pack | cute_fish_pack/FishingRod_Lvl2.glb | https://quaternius.com/packs/cutefish.html | CC0 1.0 |
| models/Koi.glb | Animated Cute Fish Pack | cute_fish_pack/Koi.glb | https://quaternius.com/packs/cutefish.html | CC0 1.0 |
| models/RedSnapper.glb | Animated Cute Fish Pack | cute_fish_pack/RedSnapper.glb | https://quaternius.com/packs/cutefish.html | CC0 1.0 |
| models/Tuna.glb | Animated Cute Fish Pack | cute_fish_pack/Tuna.glb | https://quaternius.com/packs/cutefish.html | CC0 1.0 |
| models/Goldfish.glb | Animated Cute Fish Pack | cute_fish_pack/Goldfish.glb | https://quaternius.com/packs/cutefish.html | CC0 1.0 |
| models/Piranha.glb | Animated Cute Fish Pack | cute_fish_pack/Piranha.glb | https://quaternius.com/packs/cutefish.html | CC0 1.0 |
| models/Swordfish.glb | Animated Cute Fish Pack | cute_fish_pack/Swordfish.glb | https://quaternius.com/packs/cutefish.html | CC0 1.0 |
| models/Tetra.glb | Animated Cute Fish Pack | cute_fish_pack/Tetra.glb | https://quaternius.com/packs/cutefish.html | CC0 1.0 |
| models/FishingBoat.glb | Animated Cute Fish Pack | cute_fish_pack/Boat.glb | https://quaternius.com/packs/cutefish.html | CC0 1.0 |
| models/Raft.glb | Survival Pack | survival_pack/Raft.glb | https://quaternius.com/ | CC0 1.0 |
| models/Tent.glb | Survival Pack | survival_pack/Tent.glb | https://quaternius.com/ | CC0 1.0 |
| models/Backpack.glb | Survival Pack | survival_pack/Backpack.glb | https://quaternius.com/ | CC0 1.0 |
| models/House_1.glb | Medieval Village Pack | medieval_village_pack/House_1.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/House_2.glb | Medieval Village Pack | medieval_village_pack/House_2.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/House_3.glb | Medieval Village Pack | medieval_village_pack/House_3.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/House_4.glb | Medieval Village Pack | medieval_village_pack/House_4.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Inn.glb | Medieval Village Pack | medieval_village_pack/Inn.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Mill.glb | Medieval Village Pack | medieval_village_pack/Mill.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Bell_Tower.glb | Medieval Village Pack | medieval_village_pack/Bell_Tower.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Blacksmith.glb | Medieval Village Pack | medieval_village_pack/Blacksmith.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Sawmill.glb | Medieval Village Pack | medieval_village_pack/Sawmill.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Well.glb | Medieval Village Pack | medieval_village_pack/Well.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/MarketStand_1.glb | Medieval Village Pack | medieval_village_pack/MarketStand_1.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/MarketStand_2.glb | Medieval Village Pack | medieval_village_pack/MarketStand_2.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Gazebo.glb | Medieval Village Pack | medieval_village_pack/Gazebo.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Barrel.glb | Medieval Village Pack | medieval_village_pack/Barrel.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Crate.glb | Medieval Village Pack | medieval_village_pack/Crate.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Cart.glb | Medieval Village Pack | medieval_village_pack/Cart.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Fence.glb | Medieval Village Pack | medieval_village_pack/Fence.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Bench_1.glb | Medieval Village Pack | medieval_village_pack/Bench_1.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Hay.glb | Medieval Village Pack | medieval_village_pack/Hay.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Bonfire_Lit.glb | Medieval Village Pack | medieval_village_pack/Bonfire_Lit.glb | https://quaternius.com/packs/medievalvillage.html | CC0 1.0 |
| models/Watchtower.glb | Modular Medieval Buildings | modular_medieval_buildings_pack/Watchtower.glb | https://quaternius.com/ | CC0 1.0 |
| models/Chest_Closed.glb | RPG Items Pack | rpg_items_pack/Chest_Closed.glb | https://quaternius.com/ | CC0 1.0 |
| models/Coin_Star.glb | RPG Items Pack | rpg_items_pack/Coin_Star.glb | https://quaternius.com/ | CC0 1.0 |
| models/Crystal2.glb | RPG Items Pack | rpg_items_pack/Crystal2.glb | https://quaternius.com/ | CC0 1.0 |
| models/Deer.glb | Ultimate Animated Animal Pack | animals_pack/Deer.glb | https://quaternius.com/packs/ultimateanimatedanimals.html | CC0 1.0 |
| models/Stag.glb | Ultimate Animated Animal Pack | animals_pack/Stag.glb | https://quaternius.com/packs/ultimateanimatedanimals.html | CC0 1.0 |
| models/Fox.glb | Ultimate Animated Animal Pack | animals_pack/Fox.glb | https://quaternius.com/packs/ultimateanimatedanimals.html | CC0 1.0 |
| models/Wolf.glb | Ultimate Animated Animal Pack | animals_pack/Wolf.glb | https://quaternius.com/packs/ultimateanimatedanimals.html | CC0 1.0 |
| models/PalmTree_1.glb | Nature Pack | nature_pack/PalmTree_1.glb | https://quaternius.com/ | CC0 1.0 |
| models/PalmTree_3.glb | Nature Pack | nature_pack/PalmTree_3.glb | https://quaternius.com/ | CC0 1.0 |
| models/Lilypad.glb | Nature Pack | nature_pack/Lilypad.glb | https://quaternius.com/ | CC0 1.0 |
| models/WoodLog_Moss.glb | Nature Pack | nature_pack/WoodLog_Moss.glb | https://quaternius.com/ | CC0 1.0 |
| models/TreeStump_Moss.glb | Nature Pack | nature_pack/TreeStump_Moss.glb | https://quaternius.com/ | CC0 1.0 |
| models/Birch_2.glb | Stylized Nature MegaKit | glTF/Birch_2.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Birch_4.glb | Stylized Nature MegaKit | glTF/Birch_4.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Bush_Common.glb | Stylized Nature MegaKit | glTF/Bush_Common.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Bush_Common_Flowers.glb | Stylized Nature MegaKit | glTF/Bush_Common_Flowers.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/CommonTree_1.glb | Stylized Nature MegaKit | glTF/CommonTree_1.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/CommonTree_2.glb | Stylized Nature MegaKit | glTF/CommonTree_2.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/CommonTree_4.glb | Stylized Nature MegaKit | glTF/CommonTree_4.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Fern_1.glb | Stylized Nature MegaKit | glTF/Fern_1.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Flower_3_Group.glb | Stylized Nature MegaKit | glTF/Flower_3_Group.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Flower_4_Group.glb | Stylized Nature MegaKit | glTF/Flower_4_Group.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Grass_Common_Tall.glb | Stylized Nature MegaKit | glTF/Grass_Common_Tall.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Grass_Wispy_Tall.glb | Stylized Nature MegaKit | glTF/Grass_Wispy_Tall.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Pine_1.glb | Stylized Nature MegaKit | glTF/Pine_1.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Pine_2.glb | Stylized Nature MegaKit | glTF/Pine_2.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Pine_4.glb | Stylized Nature MegaKit | glTF/Pine_4.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Plant_7_Big.glb | Stylized Nature MegaKit | glTF/Plant_7_Big.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Rock_Big_1.glb | Stylized Nature MegaKit | glTF/Rock_Big_1.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Rock_Big_2.glb | Stylized Nature MegaKit | glTF/Rock_Big_2.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Rock_Medium_1.glb | Stylized Nature MegaKit | glTF/Rock_Medium_1.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Rock_Medium_2.glb | Stylized Nature MegaKit | glTF/Rock_Medium_2.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |
| models/Rock_Medium_3.glb | Stylized Nature MegaKit | glTF/Rock_Medium_3.gltf | https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 |

## Animations
`anims.json` is retargeted offline (tools/retarget.mjs) from Quaternius **Universal Animation Library 1 and 2** (CC0 1.0), https://quaternius.com/packs/universalanimationlibrary.html.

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
