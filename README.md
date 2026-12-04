# AIR RAIDERS (formerly BLOCKWARS AI) (v0.9)

Voxel browser game: one upgradeable **main flying base**, a **small fleet** of specialised flying machines, and **fictional AI streamers** you locate from clues in their livestreams and then raid.

- Live: https://blockwars-ai.vercel.app (Vercel project `blockwars-ai`)
- Stack: Vite + Three.js (no other dependencies). Run: `npm install && npm run dev`. Build: `npm run build`.

## Files
| File | What it holds |
|---|---|
| `src/state.js` | All game rules and state: regions/landmarks, craft types, crew roles, upgrades, costs, investigation, raid modifiers, raid resolution. No rendering. |
| `src/textures.js` | Procedural block textures + normal maps, colour→texture classifier, water normals. |
| `src/scene.js` | Voxel rendering: pixel texture, sky shader, animated sea, clouds, instanced terrain islands, 15 landmark builders, 5 craft models, the upgradeable flying base, streamer bases, particles. |
| `src/main.js` | App shell: base view (orbit camera), UI panel tabs, livestream viewer + clue clicking, investigation map, raid planning, real-time raid gameplay, HUD/radar, sound, save/load. |
| `src/style.css` | UI styling, responsive (desktop panel right / mobile bottom sheet, touch joystick). |

## What is genuinely implemented
1. **Flying base** (Base tab + 3D view): 8 upgrades (Hangar, Engines & Lift, Armour, Defences, Workshop, Crew Quarters, Vault, Nav & Comms), Lv 0–3. Each one is built onto the 3D base (hangar bays, engines, armour trim, turrets, crane, vault, radar dishes, cabins) and changes stats. Hull condition + repair. "Rest a day" restocks streamers and patches the fleet.
2. **Fleet hangar**: 5 craft types: Sparrow scout, Mule cargo airship, Wisp infiltration, Rhino assault, Mender support. Each has a role ability in raids. Build, repair, and refit up to Lv 3 (capped by Workshop). Owned/launch caps come from the Hangar level. Parked craft appear on the base deck (click one to open the Hangar).
3. **Livestreams** (Streams tab): each streamer has a 3D voxel stream scene of their region, with simulated chat and activity. Click landmarks in the background to record clues; decoys are not clues. Difficulty changes fog and camera (GrimByte is hard). A Scout crew member marks points of interest.
4. **Investigation map**: 6 regions with overlapping landmarks (river bend, waterfall and cave entrance appear in two regions each). Shows clue-match counts; Nav Lv 2 highlights candidates. Pinning needs at least 2 clues, and a wrong pin raises streamer alert.
5. **Crew**: 6 roles (Pilot, Scout, Engineer, Infiltrator, Defender, Captain). Recruit (capped by Quarters), train to Lv 3, assign to craft. Roles affect speed, damage, detection, winching, alarm, loot, repair costs and raid time.
6. **Raids**: pick a located target, a fleet loadout (launch slots) and an approach (Stealth / Distraction / Assault), then launch:
   - The fleet flies out from the flying base.
   - You fly the formation (WASD or touch joystick) over the island. Hold SPACE to winch glowing loot crates (cargo capacity = sum of craft cargo).
   - Turrets fire back and searchlights sweep; the alarm builds up and triggers full alert. ByteBandit hides a crate when alerted.
   - The Rhino lets you FIRE at turrets, the Mender heals the fleet, and the Sparrow shows turret ranges.
   - Craft can be downed (cargo lost). There is a timer, and the green ring is the escape point.
7. **Consequences**: loot becomes coins (Vault and Captain bonuses). Damage carries over to the hangar, and Engineers field-repair after raids. Streamers fortify; GrimByte fortifies twice as fast. ByteBandit relocates after being robbed, so new clues are needed. Retaliation strikes damage the base (reduced by Defences). The day advances and loot regenerates.
8. Guard drones (defence Lv 3+) that patrol, chase and shoot (Rhino can shoot them down); streamers walk a yard routine and run inside on alarm; environment-map reflections; How-to-play card (? button, Esc closes).
9. Objective tracker (NEXT bar), event feed, radar minimap, damage flash/shake, synth sound effects (toggle), adaptive resolution for Chromebooks, local save.

## v0.15: open world quests
- Every region island has a **settler** (Ysolde, Brannoc, Odell, Mara, Cinder, Fen — `R.SETTLERS`) standing at a lantern camp. Walk up, press E to talk: one quest offer per settler per day (`questOffer`, deterministic per day), hand-ins, flavour line.
- Quest types (`questInfo`, `questEvent`, `turnIn`): **courier** (deliver parcel to another settler), **supply run** (buy goods at Sky Market, bring back), **salvage** (recover N crates on an island), **survey** (walk to a gold survey beacon at a landmark), **bounty** (win a raid on a named rival — hooked in `endRaid`), **rescue** (find survivor at a wreck site, bring them home). Rewards: coins + rep scaled by distance and rep level, sometimes a Black Market boost. Max 3 active.
- Quest targets get a **gold sky beam** on their island; HUD tracker (top right) shows each quest's next step and distance; Map travel list marks targets ⭐. **Quest log**: Q key, deck station, or the Quests tab (Set course / Abandon, settler status, exploration stats).
- **Data caches**: 18 cyan caches (3 per region, near the island edges). Each gives coins + rep and a lore log in discovery order; all 18 = +1000 coins / +100 rep.
- Fixes: E taps can't be missed at low frame rates; you land a few steps from the Board-ship beacon; world rebuilds wait until you're back aboard.

## v0.14: real travel + walking on islands
- The sky world is real: all 6 region islands (positions = Map coords × 5.5), wreck islands, Sky Market and Black Market sit in the base scene at fixed world positions with floating name tags (`buildWorld()`, `worldIsl`). Ship position persists in `S.pos {x,z,yaw}`.
- Travel: Map table → Travel list → **Set course** (autopilot, `S.course`, `updTravel`), so you can walk the deck while cruising; or fly the Helm (faster now, SHIFT boost, SPACE/C up/down, R dock keeps your position). HUD shows the autopilot target and distance.
- Raids need range: target island must be within 170u (Launch console shows range + a Set course button). Flying within ~80u of a rival's island spots their outpost automatically.
- Ground mode: **Boarding ramp** station (deck stern) → step onto the nearest island within 120u (`mode = 'ground'`, height-following terrain, radial edge bounds, landmark/outpost collision). Salvage crates (once per island per day) give scrap + a good. Blue **Board ship** beacon returns you.
- Walk animation fixed: speed matched to stride (3.1 walk / 6.6 run), clip timeScales, smooth turning, movement in ship-local space, camera collides with stations.
- Sun shadows and clouds follow the ship (`scene.userData.focus`). Multiplayer ships now use absolute world positions.

## v0.13: day/night + always-online world
- Shared day/night cycle from real clock time (10-minute days; same for every player): sky gradient, sun/moon light, stars, moon sprite, cloud tint, fog and reflections all follow `applyTime(scene, tod)`. Header clock. Night raids: turret range −25%, searchlight alarm +35%.
- Always-online public world (Supabase Realtime channel `air-raiders:world`): auto-joins when you board, auto-reconnects every 6s on drop. Other players' motherships (full custom config) float around yours in the shared sky with name tags and move when they fly at the helm; world chat; online count. Private crew codes still share a deck.
- Global leaderboard table `air_raiders_leaderboard` (RLS on; public read/upsert, self-reported scores; synced every 30s).

## v0.12: quality pass on ships, houses, bots
- All blocks are now bevelled real-size geometry (no more sharp cubes); new `cyl()` + `nozzle()` helpers.
- Mothership: round main + auxiliary engine nozzles with glowing cores, sensor masts on the bow prongs. Craft jets are real nozzles.
- Rival bases are sky outposts: layered habitat, lit windows, accent trim, rotating comms dish, floodlights, cargo containers, landing pad, barrier segments per defence level.
- Bots: domed twin-barrel turrets (`turretMesh`) and quad-rotor drones with spinning props, sensor eye and gun pod (`droneMesh`; yellow for wreck scavengers).

## v0.11: realism pass
- Smooth natural floating islands (polar-grid terrain with vertex colours + detail textures, jagged rocky undersides) replace voxel terrain; `heightAt` is continuous.
- 128px procedural textures with smooth filtering + normal maps (metal panels with seams/rivets, stone, grass, dirt, sand, snow).
- Soft sprite clouds and a cloud sea; sky-based image lighting for reflections; subtle bloom (EffectComposer, auto-off on slow devices).

## v0.10: crew characters + organised deck
- Player and rival crews are realistic rigged humans (the Frontlines model + idle/walk/run, `public/models/`, `src/crew.js`) in an arena jumpsuit of your chosen colour (Crew board) with Frontlines-style tactical gear: chest rig, back plate, jetpack, belt, gloves, knee pads, boots, headset, glowing wrist comm. Falls back to block avatars if the model fails to load.
- Deck reorganised into zones with floor markings: COMMAND (Radio, Map, Helm), CREW (Crew board, Hire hall, Crew link), OPERATIONS (Hatch, Hangar, Launch, Upgrade), FLIGHT LINE (two neat rows of pads), TRADE (Sky Market, Black Market). Defences moved to hull-flank hardpoints. Cabins in a row, vault and crane moved.
- Third-person camera no longer clips into crafts/modules; station labels fade with distance; game loop is crash-proof; Mule hull restyled sci-fi.

## v0.9.1: new look from the design art
- Mothership rebuilt as a gunmetal dreadnought (layered armour, twin bow prongs, lit window rows, stepped bridge, stern engines) to match the official base-ship art.
- New "Shuttle pod" craft hull (wedge body, big blue canopy, cyan side strips, top radiator fins, yellow lights, twin rear engines); default for Sparrow, Wisp and Mender; existing light/standard hulls migrate to it.

## v0.9: economy, multiplayer, wrecks, defences
- **Online crews** (`src/net.js`): Supabase Realtime broadcast + presence on channel `air-raiders:<crew code>` (project `lakjmdyzuqrwcncxybcw`, publishable key only, no tables, nothing stored). Crewmates on the same code see each other walking on deck (10 Hz position sync, name tags) and chat (T to chat). Raids are still solo; progress is still local, so it is not cheat-proof — make it server-authoritative before adding shared loot.
- **New craft**: Falcon (interceptor, FIRE), Atlas (heavy hauler, 5 cargo), Phantom (stealth bomber: cloak + FIRE).
- **Hire hall**: mercenaries (Lv 2–3) for 2 raids, max 2, don't use quarters.
- **Sky Market** (legal goods, daily prices, fuel cells; raids burn 1 fuel per craft) and **Black Market** (stolen goods from raids sell high but raise **heat**; under-the-counter items: Signal jammer, Overclock chip, Forged transponder). Heat >45 risks Sky Patrol inspections (fine + confiscation). Raid coin payout reduced; most value is now in stolen goods.
- **Crashed ships**: wreck salvage sites (🛸 targets at the Launch console) guarded by scavenger drones; salvage gives scrap + goods; new wrecks spawn.
- **Bigger, flatter raid islands** (radius 60, flatness 0.45) and bigger background islands; market and wreck platforms in the sky.
- **Ship defences**: 5 defence types placed in up to 8 deck slots (Defences upgrade unlocks slots). Defence power reduces counter-attacks and fights random sky-pirate ambushes.
- **3 save slots** on the load screen (load / new / delete; Esc to switch). Old saves migrate into slot 1.

## v0.8: walk your ship
- Load-in screen is the only screen (Board ship / Continue; Esc pauses back to it).
- You walk a character around the mothership deck (third-person: WASD, drag to look, SPACE jump, SHIFT sprint) and below deck in the rooms. All menus are in-world stations opened with E: Helm, Upgrade terminal, Hangar terminal, Radio console, Map table, Crew board, Launch console, Hatch (below deck) / Room terminal + Ladder. Station UIs open as a holo panel over the 3D view. Deck has collision with structures; touch joystick + JUMP/USE buttons on mobile.

## v0.7: sci-fi restyle
- Cleaner futuristic look: cyan accent UI, Rajdhani headings, glass cards; white/cyan mothership with glowing deck strips; metal-panel interiors with light strips; deeper sky.

## v0.6: renamed to Air Raiders, streams → signals
- Game is now **Air Raiders**. Targets are **rival sky crews** (Rustbucket Crew, Byte Bandits, Grim Syndicate), not streamers. (State keys still use `streamers` internally for save compatibility.)
- **Signals tab**: intercept a crew's radio, then tune the dial on an oscilloscope until the waveform locks. Holding the lock decodes a landmark clue; the chatter also contains hints. Byte Bandits drift frequency; Grim Syndicate's window is narrow. The Scout crew role and Nav upgrade widen it.
- **Map**: tap the 4 relay stations to take noisy compass bearings (Nav upgrade reduces the noise); the bearing lines cross over the base. To pin a region you need 3 pieces of evidence (decoded clues + bearings). The Byte Bandits relocate after a raid, so their trace resets.

## v0.5: custom ships, interiors, controls
- **Mothership** (the crew's HQ) is a custom-built airship, not an island: pick a hull design (Sky Cruiser +10% fleet speed, Carrier +1 launch slot, Fortress +50 hull), hull paint and trim colour. Upgrades are built onto its deck.
- **No ocean or ground**: open sky with a cloud sea below; only streamer bases sit on floating islands.
- **Custom-built craft** (Hangar → Customise): 4 part slots (hull, engine, wings, module) + paint. Modules grant abilities (cargo pod, twin cannon, repair drone, scanner, cloak, armour plates). Every part levels 1–3 with coins + scrap. Models are built from the fitted parts.
- **Inside tab**: walk-through interior of 7 rooms (Bridge, Hangar Bay, Workshop, Engine Room, Quarters, Vault, Armoury). Machinery grows with each room's upgrade; 3 decor slots per room (11 items); each item = +2% loot morale.
- **Controls**: WASD move · SPACE up · SHIFT down · hold E pick up · R dock · F fire (cannon module) · Esc back. Touch buttons for all. Helm direction bug fixed.

## v0.4 merge notes
- Merged from ChatGPT's "Skyfrontier" build: **Shield** (absorbs retaliation, recharges when resting, grows with Defences), **Scrap** resource (from wrecked turrets/drones and salvage; needed for craft refits), **Sky Contracts** ("The Lost Outpost", "Derelict Convoy" — one-off salvage missions), and **Helm mode** (fly the flying base yourself: WASD steer, Q/E altitude, engine power/speed/altitude readout).
- New texture system (`src/textures.js`): procedural 32×32 pixel-art textures + generated normal maps for grass, dirt, stone, planks, metal, brick, leaves, sand and snow. Blocks are auto-textured by colour, UVs repeat per world unit (no stretching), and the sea has an animated normal-mapped surface.

## What is simulated / NOT implemented
- AI streamers are **deterministic/random local simulation**, not real AI agents. Streams are rendered 3D scenes with scripted chat, not real video.
- **No multiplayer, no backend, no accounts.** Progress is saved in `localStorage` on this device only.
- No real-world locations or people. All streamers, places and theft are fictional.

## Next steps (suggested)
- Backend (e.g. Supabase) with server-authoritative currency/inventory/raid results before any multiplayer.
- Co-op crews (shared base, players crewing different craft).
- Streamer routines over a day/night cycle, moving valuables between rooms, ground infiltration stage after landing.
- More regions/streamers, craft cosmetics, base interior.

Original design brief: see `HANDOFF.md`.
