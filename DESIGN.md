# RETURN TO SENDER — design brief (OpenGame Game Jam #1, entry 2, track: action-adventure)

## One-line pitch
You are the last night-shift courier of a haunted post office. Your only weapon is a single enchanted
letter-opener glaive: throw it, it ricochets and sticks in a wall — then **call it back**, and it slices
through everything on its way home. Enemy shots it touches on the way are sent back to whoever fired them.

## The core mechanic (must be readable in 5 seconds)
- **Throw** (left mouse / J): the glaive flies toward the cursor fast, bounces off walls up to 2 times
  (upgradable), damages what it passes, then lodges in a wall or the floor where it stops.
- **Recall** (left mouse again / J again, or hold): it flies straight back to the courier, accelerating,
  dealing MORE damage than the throw (recall damage scales with distance travelled). Catching it gives a
  small "catch" flourish and, if it killed 2+ enemies on that trip, a **Combo** (2x, 3x … with growing
  juice: hitstop, chromatic flash, coin burst, rising pitch).
- **Return to sender**: enemy projectiles the glaive touches (throw or recall) are reflected back at their
  shooter at double speed and count as your hits.
- While the glaive is out, you are unarmed. **Dash** (right mouse / Space / Shift) gives a short burst
  with i-frames. Dashing *through* the lodged glaive picks it up instantly ("snatch").
- Positioning puzzle that makes depth: lure enemies BETWEEN you and your lodged glaive, then recall.
  Shielded enemies block from the front — recall hits them from behind.

## Structure (10–20 minutes for a first clear)
Top-down 2D arena rooms connected by doors that seal while enemies live. 5 floors of the building,
3–4 combat rooms each, a short breather room with an upgrade choice between floors, and bosses:
1. **Sorting Hall** (tutorial floor; teaches throw, recall, line-up, dash, reflect with on-floor ink prompts)
2. **Pneumatic Tubes** (tube vents that push the glaive/player; spitters) → mini-boss **The Franking Machine**
3. **Dead Letter Office** (dark: lantern light around the courier and the glaive; shielded clerks, splitters)
4. **Parcel Depot** (conveyor belts move enemies and the lodged glaive; bombers, crates that break)
   → boss **Sir Sealing-Wax** (armoured knight, shield turns to face you, must be recalled through)
5. **Rooftop in the Storm** (wind, lightning telegraphs, mixed elites) → final boss **The Postmaster**
   (multi-phase: stamp shockwaves, letter-bullet curtains to reflect, summons; hit his weak seal with recall)
After the final boss: ending card, run time, score, rank (S/A/B/C), deaths, best combo; saved best per run
and an **Express mode** (harder, unlocked after first clear) for replay value.

Death: restart the current room (not the floor) with a 1-second rewind-free fade; floor checkpoint on
upgrade rooms. Courier has 5 hearts; hearts refill partially between floors. Generous early, sharp late.

## Enemies (each with a readable silhouette, colour and telegraph)
- **Paperling** – folded-paper chaser that swarms; dies in 1 hit.
- **Inkspitter** – keeps distance, lobs ink blobs (reflectable) with a 0.5 s glow telegraph.
- **Stampede** – charges in a straight line after a wind-up; stuns itself on walls.
- **Clerk with a ledger shield** – blocks from the front; vulnerable from behind or to reflected shots.
- **Splitter envelope** – splits into 2 small ones.
- **Parcel bomber** – walks up and explodes after a fuse; explosion hurts enemies too.
- **Wax turret** – stationary, fires rings of 8 bullets (great reflect fodder).
- Elite variants on floors 4–5 (gold trim, more HP).

## Upgrades (choose 1 of 3 between floors; each changes how you play)
Extra ricochet, Pierce shields, Heavy recall (bigger damage, slower), Magnet catch (glaive curves to you),
Split recall (two ghost blades on recall), Ink trail (glaive leaves a burning line), Quick hands (faster
throw), Postage due (killing with reflected shots heals ½ heart every 5), Second wind (+1 heart), Dash
echo (dash leaves a decoy). Show clear icons and one-line descriptions.

## Look and feel ("visual fidelity" without assets)
- All art procedural, drawn in Canvas 2D. Moody, high-contrast palette: deep ink-blue night, warm
  lamp-orange highlights, wax-seal red for danger, parchment white for the hero and glaive.
- Pre-render glows, sprites and floor tiles once to offscreen canvases (no per-frame shadowBlur).
  Use additive 'lighter' compositing for light, sparks and the glaive trail. Dynamic light pools via a
  pre-rendered radial gradient lightmap layer (multiply/destination-out darkness in floor 3).
- Floors look different: sorting shelves & mail sacks, brass tubes, dusty dark archive, conveyor depot,
  rain-slick rooftop with lightning flashes and parallax city lights.
- Juice: hitstop (40–90 ms), screen shake with falloff, squash/stretch, enemy hit flash white, knockback,
  paper confetti & ink splatter decals that stay on the floor, damage pops, slow-motion on last kill of
  a room, glaive spin + motion trail, catch flash, door slam, combo banner.
- Audio: WebAudio synthesized SFX (throw whoosh, ricochet ting with pitch per bounce, thunk lodge,
  recall rising whistle, slice, catch, reflect ping, explosions, door) and a small procedural music loop
  per floor with an intensity layer during combat. Respect OpenGame host mute.

## Controls
Mouse + keyboard primary (WASD move, mouse aim, LMB throw/recall, RMB/Space dash, Esc/P pause, M mute).
Keyboard-only alternative: arrows/WASD + J throw/recall aimed at nearest enemy (auto-aim), K dash.
Gamepad support (left stick move, right stick aim, RT throw/recall, A/LT dash) is a bonus.
Aim-assist toggle, screen-shake toggle, volume sliders in settings.

## Tech constraints
Vite + vanilla JS, Canvas 2D (no WebGL needed: runs everywhere, including GPU-less browsers).
Fixed-timestep simulation (120 Hz) + interpolated render; device-pixel-ratio capped; auto quality
(particle caps, light resolution) if frame time is high. Must be smooth on an integrated-GPU laptop at
1080p. No external requests at runtime, no asset files required (fonts: system font stack or
procedurally drawn titles). localStorage save (best time, best score, unlocked Express, settings).
OpenGame SDK: init immediately at boot, og.ready() after first frame, onPause -> pause, host mute,
og.track for floor_start / floor_complete / run_complete, achievements only if the SDK makes it trivial.
Safe boot: a tiny main.js that wires the SDK first and shows a clear error panel if the game module
fails to load; buttons must never be dead.
Debug/test hooks (window.__rts, URL switches) only in `vite build --mode testing` (dist-test/).
