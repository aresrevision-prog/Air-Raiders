# BLOCKWARS AI — Claude Handoff (Corrected Game Concept)

Read this file before changing the project. This is the source of truth for the intended game. Do not reinterpret it as a pirate game, a generic combat game, or a video-generation app.

## 1. The actual game

**BLOCKWARS AI is a Minecraft-inspired voxel game about crews using small fleets of flying machines to raid fictional AI streamers' bases.**

The player belongs to a crew. The crew owns:
- A **main flying base** — the crew's home, headquarters, hangar, workshop, storage and upgrade hub.
- A **small fleet of flying machines** — craft that launch from the flying base and travel as a group to investigate and raid streamer bases.

The flying base is the crew's central home and should feel important. Players upgrade it over time, making it stronger, more useful, better defended and capable of supporting a more powerful fleet.

The core fantasy:

**Build up your flying base → assemble and upgrade a small fleet → find a streamer → plan an aerial raid → attack their base → steal loot → get the fleet and crew home → upgrade everything → raid bigger targets.**

This is NOT a pirate-themed game. Do not use pirate ships, pirate crews, pirate flags, or pirate framing. The machines can be imaginative voxel aircraft, airships, hovercraft, flying contraptions or other original flying vehicles. The tone is a fun, adventurous, blocky game.

## 2. The central gameplay loop: find streamers and raid them

Fictional AI streamers live in the voxel world. They have their own bases, valuables, routines, defenses, personalities and in-game livestreams.

Players:
1. Watch a stream.
2. Study the background for clues: mountains, islands, waterfalls, towers, unusual trees, caves, rivers, buildings and other landmarks.
3. Use the clues to work out where the streamer's base is in the game world.
4. Scout the target and assess its defenses and likely loot.
5. Choose which flying machines and crew members to send.
6. Launch the fleet from the main flying base.
7. Fly to the target and carry out an aerial / infiltration raid.
8. Get past defenses, traps and guards; steal valuables.
9. Escape and return to the flying base with the loot.
10. Spend the rewards upgrading the flying base, fleet, crew and equipment.

The distinctive mechanic is **livestream observation → environmental clue analysis → target location → fleet deployment → raid**.

All streamers, locations, clues, bases, theft, traps and combat are fictional and happen inside the game. This is not about finding real streamers' real-world locations or targeting real people.

## 3. The main flying base (the player's home)

The player has **one main flying base** that acts as the crew's headquarters and home in the sky. It should be visually prominent and central to progression.

The flying base can be upgraded over time. Possible upgrade areas:
- **Hangar capacity:** store, repair and launch more flying machines.
- **Engines / lift systems:** improve speed, range, mobility or carrying capacity.
- **Armour:** improve durability against attacks.
- **Defences:** turrets, shields, alarms, countermeasures and other fictional protections.
- **Workshop:** build, repair and modify fleet vehicles.
- **Crew quarters:** increase crew capacity and improve crew readiness.
- **Storage / vault:** hold more loot and protect valuable items.
- **Navigation / communications:** improve scouting, map information and target tracking.
- **Command room:** improve raid planning and fleet coordination.

Upgrades should have visible effects on the flying base as well as meaningful gameplay effects. The base should evolve from a modest starter craft/base into an impressive airborne headquarters.

The main flying base is not just another disposable raid vehicle. It is the player's persistent home and progression anchor.

## 4. The small fleet

The crew owns a small fleet of separate flying machines that launch from and return to the main flying base.

Give different craft useful roles. Examples:
- **Scout craft:** fast, light, good for reconnaissance and spotting defenses.
- **Infiltration craft:** quiet or agile, useful for getting crew close to a target.
- **Assault craft:** tougher, suited to drawing fire or breaking through defenses.
- **Cargo craft:** carries more stolen loot and supplies.
- **Support craft:** repairs, shields, distracts or assists other vehicles.

These are examples, not a requirement to use these exact names. Make the vehicles visually distinct and readable.

Players should be able to:
- Acquire or unlock new craft.
- Upgrade speed, armour, cargo, stealth, weapons or support equipment as appropriate to the game's tone.
- Assign crew members to craft and roles.
- Choose a fleet loadout before each raid.
- Risk damage or losses during raids.
- Repair and refit craft at the main flying base.
- Expand hangar capacity as the flying base is upgraded.

A raid should involve deploying a **fleet**, not simply teleporting one player to an enemy base.

## 5. AI streamers

AI streamers should eventually behave like independent players, not stationary quest-givers.

Each streamer can have:
- A unique personality and intelligence level.
- A base layout, defenses, traps, valuables and storage.
- An inventory and loot that can change over time.
- A livestream showing current in-game activity and surroundings.
- Routines, habits, reactions and security behavior.
- The ability to accidentally reveal clues, deliberately conceal their location, move valuables, upgrade defenses, detect suspicious activity or react to raids.

Example fictional streamers:
- **GrimByte** — cautious and defensive; difficult to locate.
- **Pixel Pete** — careless and chatty; may reveal landmarks.
- **ByteBandit** — clever and mobile; may move valuables when suspicious.

Livestream clues might include twin peaks, a waterfall, a red barn, a ruined tower, a cave entrance, a river bend, a distinctive island or a particular tree line.

For an initial playable build, deterministic simulated behavior is fine. Clearly identify it as simulated rather than claiming real autonomous AI.

## 6. Crew members and co-op

Players form a crew and recruit specialists. Suggested roles:
- **Pilot** — improves vehicle handling and flight performance.
- **Scout** — improves clue discovery and reconnaissance.
- **Engineer** — repairs craft, disables traps and upgrades the flying base.
- **Infiltrator** — improves stealth and loot collection.
- **Defender** — protects crew and vehicles.
- **Captain / Coordinator** — improves fleet coordination and raid planning.

Friends should eventually be able to join the same crew, occupy roles, crew different vehicles, investigate together, launch coordinated raids, share loot and help defend the main flying base.

Do not claim real-time multiplayer is implemented unless it genuinely works.

## 7. Raids

A raid should be a multi-stage operation:
1. Select a located streamer target.
2. Review clues, location confidence, target activity and known defenses.
3. Choose a fleet loadout from the vehicles available in the hangar.
4. Assign crew members to vehicles and roles.
5. Choose an approach: stealth, distraction, coordinated assault, or another suitable tactic.
6. Launch from the main flying base.
7. Travel to the target area.
8. Deal with aerial defenses, guards, alarms and traps.
9. Land, infiltrate or otherwise reach the target's valuables.
10. Steal loot and load it onto the fleet.
11. Escape and return to the main flying base.
12. Resolve damage, loot, crew condition, reputation and consequences.

Fleet composition, base upgrades, crew assignments, equipment, target intelligence and player decisions should affect raid outcomes. There should be meaningful risk: craft can be damaged, loot can be lost, and the streamer can react or strengthen defenses.

## 8. Progression and economy

Loot and currency fund:
- Main flying base upgrades.
- New flying machines and fleet upgrades.
- Crew recruitment and training.
- Equipment and raid supplies.
- Repairs and recovery after failed raids.

Progression should move from a small, basic flying base with a tiny fleet to a powerful airborne headquarters supporting a specialised fleet and skilled crew.

## 9. Existing prototype and deployment

A basic frontend prototype has already been deployed:
- Public URL: https://blockwars-ai.vercel.app
- Vercel project: `blockwars-ai`
- Framework: Vite
- Renderer: Three.js
- Deployment URL: https://blockwars-d1p5onm9s-aresrevision.vercel.app

Existing deployed source files:
- `package.json`
- `index.html`
- `src/style.css`
- `src/main.js`

The current prototype contains a simple blocky outdoor world, a block-character player, three placeholder AI characters (GrimByte, Pixel Pete and ByteBandit), a treasure chest, basic steal/attack/trap/loot interactions, an event feed and a highlight list.

**Important:** This is only a basic client-side prototype. It does not currently provide real AI streamer brains, real livestreams, clue-based target investigation, fleet gameplay, an upgradeable main flying base, real multiplayer/networking, a backend, persistent accounts/saves, or actual exported gameplay videos. Inspect the actual project before making claims or changes. Do not assume source files are available locally.

## 10. Recommended next milestone: a playable vertical slice

Build a connected, polished browser prototype that demonstrates the actual concept. Prioritise a working game loop over a large number of disconnected mock screens.

### A. Main flying base screen
- Show the player's one main flying base in a voxel/illustrated 3D scene.
- Show its level, condition, capacity, available resources and upgrade options.
- Let the player buy a few upgrades, such as engines, hangar, armour, workshop, storage or defences.
- Make upgrades visibly change the base and/or its stats.

### B. Fleet hangar
- Show the player's small fleet of distinct flying machines.
- Display each craft's role, condition, capacity and upgrade level.
- Let the player select a fleet for a raid.
- Let the player repair or upgrade craft using earned resources.
- Keep the fleet size constrained by hangar capacity so upgrading the main flying base matters.

### C. Streamer livestreams
- Show fictional streamer cards with voxel-like stream scenes.
- Include unique visible environmental clues in each scene.
- Show streamer name, activity, personality hints and clue difficulty.
- Let the player inspect streams and record clues.

### D. Investigation map
- Let players collect and review clues.
- Provide a fictional world map with regions and landmarks.
- Allow clue matching and triangulation.
- Show uncertainty/confidence; do not reveal every target immediately.
- Unlock a target when enough evidence has been collected.

### E. Crew management
- Show crew members and roles.
- Allow recruitment or upgrades with earned currency.
- Assign crew members to fleet vehicles and raid jobs.
- Make roles affect investigation, flight, infiltration and raid results.

### F. Raid planning and execution
- Choose a located streamer target.
- Select available fleet vehicles and crew.
- Choose a raid approach.
- Play through a small interactive raid with travel, defenses, infiltration, loot and escape.
- Return surviving craft and loot to the main flying base.
- Apply damage, repairs, rewards and consequences.

### G. Economy and event feed
- Track currency, loot, reputation, base condition, fleet condition and crew readiness.
- Show streamer reactions, discoveries, launches, raid events and upgrade results.

The first version can use local deterministic simulation. Clearly label simulated AI and placeholder livestreams. Do not fake real multiplayer, real AI streaming, or persistent backend functionality.

## 11. Engineering guidance

- Inspect the current project, source and deployment before editing.
- Preserve the existing deployment and avoid destructive changes.
- Keep the game responsive on desktop and mobile.
- Separate game state/rules from UI rendering where practical.
- Use reusable components and maintainable code.
- Avoid unnecessary dependencies.
- Test the production build before deploying.
- Never expose secrets in client code.
- If backend/multiplayer is added later, make game state server-authoritative; do not trust the client for currency, inventory, vehicle ownership, raid outcomes or player identity.
- Be explicit about what is simulated versus genuinely connected.

## 12. Definition of done

A player should be able to:
1. Inspect their main flying base and buy at least one meaningful upgrade.
2. View their small fleet and select vehicles for a mission.
3. Watch a fictional stream and identify at least two environmental clues.
4. Use clues to narrow down a streamer's in-game base location.
5. Prepare a raid by assigning fleet vehicles and crew.
6. Launch a fleet raid.
7. Complete a playable encounter and escape or fail.
8. Return loot and apply vehicle damage/repair consequences.
9. Spend rewards on a fleet, crew or main flying base upgrade.
10. See the changed base/fleet state reflected in the interface.

Deliver working code, not just mockups or a design description. At the end, report what is genuinely implemented, what remains simulated, how to run it, and the deployment URL if a deployment is completed.

---

## Instruction to Claude

Take ownership of continuing BLOCKWARS AI from the existing prototype. First inspect the actual code and deployment. Then implement the next playable vertical slice above.

**Keep these three pillars central:**
1. One upgradeable main flying base that is the crew's home and headquarters.
2. A small fleet of specialised flying machines that launches from that base to carry out raids.
3. Finding fictional AI streamers through their in-game livestreams, then raiding their bases for loot.

Do not make this a pirate game. Do not replace the flying base with a normal ground base. Do not make raids a single-character ground-combat demo. The main flying base and the fleet are essential to the game's identity.
