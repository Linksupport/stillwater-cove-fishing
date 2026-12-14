# Stillwater Cove

A day of fishing at a quiet cove: cast, read the bite, fight the fish, sell
the day. Original art and sound, all drawn and synthesized in the browser —
no assets, no network, no libraries.

## Play

Open `game/index.html` in desktop Chrome. Everything runs offline.

- **Mouse**: move to aim the cast, press and hold to charge the power meter,
  release to cast. When the bobber dips and the "!" flashes, click to set the
  hook. During the fight, hold the mouse to reel.
- **Keyboard**: `Space` casts / hooks / reels (hold), `←`/`→` adjust the aim,
  `1`-`3` switch bait, `M` mutes.
- Rod and bait are bought in the shop (bottom left) with coins; the Willow
  and Heron rods cast farther and forgive more tension.

## The loop

Each cast advances the clock from dawn to dusk. Three spots — **Shallows**,
**Reeds**, and **Deep** — hold different fish, and each species cares about
time of day and bait. When a fish bites you have a moment to hook it; then
the reel minigame: keep the glowing fish marker inside the drifting green
zone while you reel. Reeling while the fish **surges** strains the line —
the tension bar climbs toward snapping — so ease off and let it run. Fish
tire as their stamina drains; land them before the line goes.

Ten species (plus one old boot), each drawn to read as itself: the reed
perch's dark bars, the pike's long jaws and pale spots, the eel's ribbon,
the catfish's whiskers, the crowned mara's spines, the lumen trout's glow.
Catches are sold automatically at dusk, when the day's summary tots up what
the day was worth. Coins and the species log persist in `localStorage`.

## Screenshot modes

Deterministic, no input, seedable via `?seed=N` (default 7):

- `game/index.html?shot=play&seed=7` — mid-fight: fish on the line, tension
  bar, HUD, day log with catches, species grid, shop.
- `game/index.html?shot=catch&seed=7` — a landed Crowned Mara catch card
  ("new species!") over the cove, log and shop panels.
- `game/index.html?shot=dusk&seed=7` — day-end summary ("what the day was
  worth") over the dusk sky.
- `game/index.html?shot=title&seed=7` — dawn calm, aim marker and shop
  visible (the title shot).

## Files

- `game/index.html` — page, canvas, HUD/panels DOM
- `game/style.css` — all styling, system fonts only
- `game/src/species.js` — species table + drawing each species
- `game/src/scene.js` — sky/water/dock/angler rendering
- `game/src/audio.js` — WebAudio-synthesized sounds
- `game/src/game.js` — state machine, cast/bite/fight logic, shop/log, input,
  shot modes

## Build

`node main.ts` (Node 22) copies `game/` and `screenshots/` to
`MAKEFUN_OUTPUT_DIR` (default `/output`) and writes `dossier.json` there.
