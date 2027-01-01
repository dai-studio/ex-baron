![A red biplane flying over green hills toward a runway, with mountains and the coast behind](docs/flight.jpg)

# Baron

A cartoon biplane game for the browser: take off, fly and land over a procedurally generated world. It is built with TypeScript, three.js (WebGL 2) and Vite.

The design is in `design.dai`, the build plan in `plan.dai`, and the build log in `progress.dai`. Open them in DAI Studio.

https://baron.by.dai.studio

## Run

Needs Node 26 or newer (with npm 11); `.node-version` / `.nvmrc` pin it for nvm, fnm and Cloudflare Workers Builds.

```sh
npm install
npm run dev      # http://localhost:5288
npm test         # vitest: world determinism, flight model, every hangar loadout
npm run build    # static build in dist/ (host on any CDN)
```

No environment variables or accounts are needed to run or build it.

With `npm run dev`, add `?debug` to the URL to get a live flight-model tuning panel (lil-gui) and a stats overlay. It is left out of production builds (`import.meta.env.DEV`), so it doesn't exist on the live site.

## Hangar

The game opens on a main menu over a flyover of the world. Press **Hangar** (or H) to build your plane: **Plane** (Biplane with a wooden prop, Turboprop with a turbo prop, or Jet), **Paint** (8 colours) and **Wheels** (Hard, Medium, Soft). The plane and wheels change how it flies; the stat bars show the trade-offs. Use ← → to pick a category, ↑ ↓ to choose, then go back to the main menu (Esc) and press FLY! Your choice is saved, and `?plane=jet.scarlet.soft` (style.paint.wheels) picks one from the URL. Every airfield has a 900 m asphalt runway with grass shoulders, so every combination can take off and land.

## Cross-country

Pick **Mission → Cross-country** on the main menu to fly from your home field to another airfield. A **Flight plan** panel appears beside the menu with the destination (◀ ▶, or ← → on the keyboard) and a map of the route, its length, rough flight time and highest altitude. The route is planned for your plane's turning circle: a climb-out from the home runway, a smooth curve that clears the hills, and a straight-in final on a 4° glide slope, landing into the wind unless that means a long detour or the terrain blocks the approach.

In the air, transparent white arrows mark the path ahead. If you stray more than about 150 m from it, a **PATH** marker (or an arrow at the screen edge) shows where to rejoin. The destination is the gold caret on the compass and the gold strip on the minimap. Land at the destination to finish. Your medal depends on the landing grade and how much of the flight you spent on the path (75% for gold, 50% for silver), and records are kept per world and destination.

## Skywriting

Pick **Mission → Skywriting** and type a message (two words, up to 12 letters; A–Z, 0–9, ! and ?). The **Skywriting** panel shows the letters and the flight path: the plane writes the message flat in the sky over the home field, the letters sized from its turning circle (about 470 m tall for the biplane, much bigger for the jet), with the length and rough time of the flight.

The sortie starts in the air at writing altitude, lined up with the first letter. Follow the arrows and hold **Space** (gamepad A, the SMOKE button on touch) on the orange ones: those are the letter strokes. Between strokes the plane loops round with the smoke off, as real skywriters do at every corner. The cue under the objective counts down to SMOKE ON and warns when the smoke should be off, and the card in the top-right shows the nearby letters, the smoke written so far and the plane.

After the last stroke the camera rises to show the whole message. The score (0–100) is how much of the letters you drew times how much of your smoke landed on them (stray smoke costs up to 40%). The debrief shows a picture of your writing, the score and how much of the letters you drew. Medals: gold from 85, silver from 70, bronze from 50. Records are kept per world and message.

## Flaps

Flaps add lift so you can fly slower: **T/O** (half) shortens the take-off run, and **LAND** (full) lowers the stall speed by about 15% and adds drag, so the approach is slower and steeper and the landing roll shorter. Press F for more flap and V for less. The flaps take a second or two to move, and above the plane's flap speed (about 1.6× its clean stall speed) the airflow blows them back; the HUD shows **FLAPS — TOO FAST!** until you slow down.

## Controls

| Action | Keys |
| --- | --- |
| Pitch | W / S or ↑ / ↓ (S pulls up) |
| Roll | A / D or ← / → |
| Rudder | Q / E |
| Throttle | Number keys: 1 (idle) … 9, 0 (full) |
| Flaps | F more / V less (UP, T/O, LAND); gamepad d-pad ↓ / ↑ |
| Trim | [ nose down / ] nose up, or the mouse wheel; T trims for the speed you are flying; gamepad LB / RB |
| Brakes | B |
| Camera | C (chase / cockpit) |
| Mouse stick | M toggles |
| Bail out | X |
| Smoke (Skywriting) | Hold Space; gamepad A; touch SMOKE |
| Hangar (main menu) | H |
| Cross-country destination (main menu) | ← / → |
| Pause (restart from the Pause menu) | Esc |
| Key list while flying (top-left, starts collapsed) | K |
| Gamepad | Left stick to fly, right stick X for rudder and Y for throttle |

**Units** (main menu or Pause menu): Metric (km/h, m, m/s, km) or Imperial (knots, feet, feet per minute, nautical miles). The choice is saved.

## Phones, tablets and the app

On a phone or tablet, hold it sideways and fly with your thumbs: drag anywhere on the left half to steer (drag down to climb), move the throttle lever on the right edge, and use the FLAP, BRAKE and CAM buttons. Rudder is automatic. **Steer by tilting** is in the Pause menu.

Baron is also an installable app (PWA) that runs in its own window and works offline after the first visit. In Chrome or Edge, press **📲 Install app** on the main menu (or the install icon in the address bar); on iPhone or iPad, tap **Share → Add to Home Screen**. When a new version is deployed, the main menu shows **New version ready — Restart**.

The service worker is only built by `npm run build` (from `src/pwa/sw.template.js`, with the precache list filled in by a plugin in `vite.config.ts`), so `npm run dev` never caches anything. To try it locally: `npm run build && npx vite preview`.

## Code map

| Folder | Contents | Design section |
| --- | --- | --- |
| `src/core` | fixed 120 Hz loop, input, settings and saves | §6 |
| `src/world` | seeded RNG and noise, terrain, biomes, airfields, chunk workers with LOD rings, props, clouds | §4 |
| `src/render` | toon material with rim light, inverted-hull outlines, depth-edge ink pass + FXAA, sky, water | §5 |
| `src/plane` | hangar loadouts and spec composer, procedural plane meshes, flight model, assist helpers | §3, §8 |
| `src/fx` | instanced cartoon particles, POW! bursts, skywriting smoke | §5, §12 |
| `src/ui`, `src/audio` | canvas HUD and minimap, menus, hangar screen, synthesised Web Audio | §3, §8 |
| `src/game` | game state machine (core loop §2), camera rig, cross-country route planner, skywriting font, planner and score | §2, §6, §11, §12 |

All art and audio are generated in code. There are no external asset files.

## License

BSD 2-Clause License. Copyright (c) 2026, DAI Studio. See [LICENSE](LICENSE). The built site includes three.js (MIT); its notice is in [THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt).
