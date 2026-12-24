# Saltmere Vale

[![make.fun](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/dankurniaone/best-open-world-game-20261224-0000/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/dankurniaone/best-open-world-game-20261224-0000/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

Saltmere Vale is a small open world you can cross in one sitting and keep wandering after. You play a hooded traveler with a red scarf and a lantern. The vale has one village, a harbor, a windmill, a ruined castle, a lighthouse, and roads that tie them together. Walk it, borrow the red cart, or row the skiff. Every route works. Roads are fast, grass is slower, and swimming is slowest of all.

There is no build step and nothing to download. Open `game/index.html` in a desktop browser, or run `node serve.ts` and visit `http://localhost:8080`. All art is drawn in code on a canvas. All sound is made with WebAudio. Progress saves in your browser.

## How to play

Mara the baker has a parcel for the lighthouse keeper. That is where it starts. Six errands follow one after another, and the gold light always shows where the current one leads. The dotted red line on the map follows real roads, so you can plan a route or ignore it and cut across the wheat.

The errands:

1. Deliver a parcel from Emberwick Village to Lighthouse Point.
2. Light the three beacons at the falls, the castle, and the harbor. You earn sprint boots.
3. Gather eight star shards hidden near landmarks and lonely corners.
4. Find Biscuit the cat. Follow her paw prints into Pinewood and bring her home.
5. Race the full road loop through eight checkpoint gates against the clock.
6. Carry a silver trout from the harbor up to the astronomer at the observatory.

Between errands there is plenty to find. Nine named places wait to be discovered, each with its own pin on the map. Sheep graze by the lake road. Wolves hunt Pinewood after dark, and your lantern holds them at the edge of its light. The Sun Shrine in the red dunes refills your hearts. A full day takes four minutes, so you will see dawn, noon, sunset, and a starry night with fireflies and a sweeping lighthouse beam.

## Controls

- WASD or arrow keys: walk, or drive and steer
- Shift: sprint, while stamina lasts
- Space: talk to people, light beacons, read signposts
- E: get in or out of the cart and the skiff
- M or Tab: parchment map
- Mouse wheel or + and -: camera zoom
- P: pause. H: help. U: sound on or off. R: start over

## Places worth the walk

Emberwick Village sits at the crossroads. Windmill Hill turns over the wheat to the west, and Pinewatch Tower watches the forest beyond it. Crystal Falls drops off the northern rocks into a river that runs down to Mirror Lake. Castle Ruin and the Star Observatory hold the north-east hills. The Sun Shrine stands in the red dunes. Harbor Market sells fish by the south shore, and Lighthouse Point guards the coast road home.

## How it is built

Plain JavaScript modules, one job each, under `game/src/`:

- `config.js` holds the fixed facts: places, roads, people, shard spots.
- `world.js` paints the terrain once and places every tree, house, and signpost. The minimap and the full map draw that same terrain picture, so the map matches the ground.
- `quests.js` describes the errand chain and finds the shortest road route to your objective.
- `render.js` draws the world, the day and night light, and the glow of lanterns and beacons.
- `hud.js` draws the quest tracker, minimap, parchment map, title, and help.
- `main.js` runs the loop: movement with weight, driving, creatures, wolves, saving, and the staged scenes the screenshots come from.
- `input.js` and `audio.js` handle keys and the procedural sound.

`main.ts` hands the entry in. It copies `game/` and `screenshots/` to the output folder and writes `dossier.json` with the vendored make.fun library. The four screenshots are real frames of the game, staged with `?shot=hero`, `?shot=map`, `?shot=drive`, and `?shot=night`.

MIT licensed. See `LICENSE`.
