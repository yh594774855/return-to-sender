# Return to Sender

A haunted-post-office action game (Canvas 2D + Web Audio, Vite) built around one throw-and-recall glaive.

闹鬼邮局里的回旋刃动作游戏：扔出去、再召回，路径上的敌人都要挨刀。

▶ **Play online:** https://opengame.io/g/nie2cecvts (OpenGame Game Jam #1, Action-Adventure track)

| | |
|---|---|
| ![Title](screenshots/title.png) | ![Mailroom](screenshots/floor-1-room-2.png) |
| ![Boss](screenshots/floor-2-boss.png) | ![Ending](screenshots/ending.png) |

The last courier on a haunted post-office night shift has one enchanted letter-opener glaive. Throw it through the mailroom, then recall it to cut a path home and send enemy shots back to their owners.

## Play

- Move with **WASD** or the arrow keys.
- Aim with the mouse. Enable keyboard-only aiming in the pause menu to aim at the nearest enemy.
- Throw with **left click** or **J**. Click or press again, or hold, to recall the glaive.
- Dash with **right click**, **Space**, **Shift**, or **K**. Dash through a lodged glaive to snatch it.
- Press **Esc** or **P** to pause and adjust volume, screen shake, aim assist, and keyboard-only aiming.
- Press **M** to mute or unmute.

Gamepads support left-stick movement, right-stick aiming, **RT** to throw or recall, **A** or **LT** to dash, and **Start** to pause.

Line up enemies between the courier and the glaive before recalling. The return path deals more damage, can break a clerk’s shield from behind, and reflects projectiles. Catching a return that defeats multiple enemies builds a combo.

## The route

Survive five floors of three combat rooms each. The Pneumatic Tubes contain the Franking Machine, the Parcel Depot holds Sir Sealing-Wax, and the Rooftop in the Storm ends at the Postmaster. Choose an upgrade between floors. A failed delivery restarts the current room.

The title screen has a **How to Play** card and shows saved best time and score. The ending card reports run time, deaths, throws, best combo, and score. During a run, the HUD shows floor, room, hearts, score, glaive state, and boss health. Audio and music are synthesized with Web Audio.

## Run locally

Install the dependencies and start Vite’s development server.

```sh
npm install
npm run dev
```

Create the production build in `dist/` and serve it with Vite’s preview server.

```sh
npm run build
npm run preview
```

The testing build (`npm run build:test`) goes to `dist-test/` and includes `window.__rts` test hooks. The production build has no test hooks.

```sh
npm run build:test
```

## Checks

The browser checks use Python Playwright and Chromium. Build both modes before running them.

```sh
npm run build
npm run build:test
python3 tools/playtest.py
python3 tools/completion.py
python3 tools/perf.py
```

`playtest.py` checks browser startup, input, pause, resize, DPR scaling, production hook isolation, and the recovery panels. It writes title, floor, and boss captures to `shots/`.

`completion.py` clears the route by stepping the game’s 120 Hz simulation, then checks that the testing build can advance through all encounters to the ending screen.

`perf.py` reports animation-frame timing in a projectile-heavy room.

The OpenGame manifest check can be run from this directory with the OpenGame CLI installed.

```sh
opengame check . --build --json
```

## Tech
Vanilla JavaScript, Canvas 2D rendering, synthesized Web Audio music and SFX, Vite. No image or audio asset files.

## License
MIT
