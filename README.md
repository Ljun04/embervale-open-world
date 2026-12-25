# Embervale — Lanterns of the Nine Roads

A complete open-world adventure in a single vale, built for the make.fun
"Make the best open world game" bounty. Pure static files, no library, no
network: open `game/index.html` in a desktop browser and play.

## The world

- One continuous 5200×3800 vale with six biomes: meadow heartland, western
  pine forest, northern snowfields, eastern desert, southern savanna and a
  great lake fed by a river.
- Five settlements (Emberwick, Pinewatch, Lakehaven Dock, Sunspire,
  Frostmere) joined by the Nine Roads, plus five landmarks: the Old
  Lighthouse, Crystal Spire, Sunken Temple, Grainwind Mill and Dragonbones.
- Day/night cycle with golden hours, lit windows, a sweeping lighthouse beam,
  rain, mist and snowfall; chimney smoke, fireflies and water sparkle.

## The game

- Six-quest story: take Elder Maren's parcel north, gather moonherbs, sail
  to the Sunken Temple for the shard, drive wolves off the mill road, then
  relight Sunspire's beacon. Golden dotted route + objective marker guide
  every leg; minimap and full world map (M) show settlements and the route.
- Travel on foot, ride Bramble the horse, or sail Sella's boat across the
  lake. Where roads cross water, wide timber bridges carry feet and hooves:
  Pinewatch Bridge and Frostmere Bridge over the river, and the long
  Lighthouse Causeway across the lake — 150-wide decks with rails, lanterns
  and flat approaches; the golden route leads over them. Open water still
  needs the boat. Sprint with stamina, terrain slows you in snow, sand and
  mountains.
- Combat: mouse-aimed sword swings against wolves and slimes; hearts,
  levels, coins, gatherable moonherbs and ember crystals, named NPCs with
  dialogue, toasts, particles, save to localStorage, win and death screens.

## Controls

Desktop: WASD/arrows move · mouse aim · click attack · E talk/gather ·
F mount/dismount horse or boat · M world map · Shift sprint · R restart.
Phone/tablet (portrait or landscape — both fully playable, no rotate
prompt): left virtual stick moves (push to the edge to sprint), right
buttons ⚔ attack (hold to keep swinging) · E talk/gather · 🐴 ride/sail ·
🗺 map; tap title/end screens to start or restart. The view and HUD adapt
to any screen size, aspect and pixel ratio without stretching; portrait
narrows the view, zooms the camera in and reflows the HUD.

## Layout

- `game/index.html` — page shell; `game/src/world.js` — geography, biomes,
  roads, places, prop scattering; `game/src/render.js` — terrain painting and
  every sprite; `game/src/main.js` — state, quests, combat, HUD, maps.
- `main.ts` — Node 22 hand-in program; copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` via `vendor/makefun-game.ts`
  (the kit's copy, unchanged).
- `screenshots/` — four real renders (`?shot=cover|map|night|desert` stages
  each scene deterministically in the game's own code).

Local check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
