# Riverbound — an open-world river adventure

Explore a 1.4 km river valley on foot, swimming or by boat. Three.js / WebGL 2, React UI, Vite.

## Run it
```bash
npm install
npm run dev        # development server
npm run build      # produces dist/index.html
npm run preview    # serve the built game
```
`dist/index.html` is self-contained (every model and texture is inlined), so it can also be opened directly in a browser.

## Exploration expansion
All free-roam; no new missions were added and the original seven still count only the original ten places.

| Place | Where (map) | Things to do |
|---|---|---|
| Riverview Hotel | east bank, opposite Whisper Falls | reception and room keys, stairs and galleries, two guest rooms (sleep, wardrobe, lamps), piano, clock, luggage cart, river terrace with telescope, fountain |
| The Copper Kettle | Lantern Lake, east bank | order meals, sell fish, dine inside or on the deck over the water, fireplace |
| The Driftwood | west bank, north of the village | drinks, darts, jukebox, stools |
| Orchard Hollow | west bank, south | cottages with working doors, beds and fireplaces, general store, apple picking, wishing well |
| Bluebell Meadow | far north, east bank | rope swing, picnic, standing stones, rabbits, fireflies |
| Everest Base Camp | remote northeast Himalaya | expedition board, tents, modeled permit, required Sherpa guide, technical kit and supplemental oxygen |
| Camp I · Khumbu Icefall | South Col route | fixed lines, ladder crossing, seracs and a mandatory route check-in |
| Camp II · Western Cwm | above the icefall | rest and acclimatization stop |
| Camp III · Lhotse Face | upper route | exposed fixed-line climb; acclimatization is required before proceeding |
| Camp IV · South Col | high camp | final rest and oxygen resupply before the summit push |
| Mount Everest Summit | 8,848.86 m | staged summit ascent and return with the hired guide |

The Everest terrain uses a compact crop of NASA SRTM 1-arc-second elevation data for tiles N27E086 and N28E086, rendered through the existing textured terrain shader and distance-based LOD system. The game uses its bundled GLB tents, backpack and animated character assets; additional icefall seracs, ladders, fixed lines and camp equipment are instanced or batched to limit draw calls. The regional elevation data is vertically scaled for the existing game world and is not a full-scale GIS reconstruction.
To regenerate the compact elevation crop from the corresponding raw SRTM `.hgt` tiles, run `node tools/build-everest-dem.mjs /path/to/N27E086.hgt /path/to/N28E086.hgt`.

Also: five rideable bicycles, ducks you can feed, deer that accept apples, butterflies and bird flocks, and wolves that stay in the alpine habitat and react to a lit lantern at night. Lions were not added because they do not fit this temperate mountain setting; bears are not included because the verified bundled animal pack does not provide a suitable bear model. The expedition is optional and does not change the original seven-mission count. It includes permit and guide requirements, staged acclimatization, oxygen cylinders, altitude-illness feedback, and summit weather/safety gates. Code lives in `src/game/expansion/`.

## Controls
| Action | Keyboard / mouse | Touch |
|---|---|---|
| Move, throttle, steer | WASD / arrows | left stick (boats: stick steers, GO / BRAKE) |
| Camera, zoom | click or drag, wheel | drag the screen; view mode and distance in Settings |
| Sprint / swim faster | Shift | RUN |
| Jump / boat brake | Space | JUMP / BRAKE |
| Talk, board, doors, sit, sleep, ride, use; review expedition board | E | ACTION |
| Bag / lantern | B / L | Bag button |
| Pick a menu option | 1–9 or click | tap |
| Fish (X cancels) | F | FISH |
| Repair boat near a dock | R, or step ashore | step ashore |
| Map / pause | M / Esc or P | minimap / Menu |

## What there is to do
Seven chained missions, a four-boat River Derby with AI rivals, fishing with seven species, six boat types,
ten original locations (some secret) plus free-roam locations, checkpoints, coins, crystals and chests, villagers and wildlife,
a staged Mount Everest expedition with paid in-game permit and mandatory guide, a day/night cycle and seven kinds of weather. Save/load uses browser local storage (with autosave).

## Layout
```
src/App.tsx            menus and screens
src/ui/Hud.tsx         HUD and touch controls
src/game/game.ts       loop, player, missions, race, fishing, saves, camera
src/game/terrain.ts    geography, terrain mesh with LOD, splat material
src/game/water.ts      water shader, planar reflection, ripples, waterfalls
src/game/sky.ts        day/night, weather, sun, environment lighting
src/game/vegetation.ts instanced forests, impostors, grass
src/game/world.ts      villages, docks, bridge, NPCs, animals, pickups
src/game/boats.ts      boat handling, buoyancy, collision, wakes
src/game/effects.ts    particles, rain, post-processing
src/game/assets.ts     model loading, materials, animation
src/assets/            models, textures, animation data (see ASSETS.md)
tools/                 asset pipeline used to prepare the files (needs the raw downloads in /tmp/raw,
                       @gltf-transform, meshoptimizer and sharp; not needed to build or play)
```

## Saves
Same browser storage keys as V-1. Older saves load unchanged; new data (outfit, bag, room keys, bicycle positions, expedition kit and summit completion) is optional.

## Graphics and performance
Settings include Low, Balanced, High and Ultra presets, plus manual controls for render scale, reflections, vegetation distance and animation density, shadows, water, particles, ambient occlusion, anti-aliasing and effects. Frame-rate focus caps the most expensive settings; the optional performance display reports a stable active-play FPS sample, frame time, preset and render resolution. Settings persist in browser storage, and dynamic resolution lowers scale only after a sustained low-FPS sample.

## Known limits
* The models are stylised low-poly (Quaternius), not photorealistic.
* Everest uses vertically compressed real elevation data in the existing terrain system, rather than a full-scale streamed geographic region; the guide and altitude-safety systems are simplified gameplay.
* Everest elevation is based on public SRTM data, but the in-game route, weather, costs and acclimatization are simplified gameplay—not official permit pricing, current route conditions, medical advice or a guide to real-world climbing.
* The added wolf is an animated CC0 Quaternius model. No suitable bear model was verified in the bundled animal pack; lions are ecologically inappropriate here.
* There is no dedicated motorboat or bridge model in the set used: the speedboat is a lifeboat/dinghy model and the mill bridge is assembled from dock and fence models.
* Sound is synthesised, not recorded.
* New buildings and furniture are procedural geometry with procedural textures, lit without ray tracing; they do not match a photographic render.
* The floor reflection in the hotel lobby is High preset only.
* Draw calls at the village are about 12% higher than V-1, and about 25% at the harbour.
* Interior furniture is not drawn in the river's reflection, and appears only within about 45 m.
* Performance must be measured on the target device. The FPS display samples active gameplay; paused-menu rendering is intentionally throttled and excluded. No 50+ FPS target is claimed without a target-hardware run.
