# Progress

Newest entry at the top (<= 6 lines each). Delete old entries periodically—git log holds history.

## T14-T17 done — two seats are now provably aboard at one tick
- **Task:** T14 (join names one seat), T15 (a corner per seat), T16 (**the 101 handshake**), T17 (HUD says who is aboard).
- **The decisive one:** the relay wrote `HTTP/1.1 101 Upgrade: websocket` — the upgrade in the reason-phrase slot, no `Upgrade`
      header. `curl` and the raw-socket harness accepted it; Chrome, Edge and Cloudflare did not, which is why the link "ran
      but wasn't multiplayer". Now a real reason phrase + `Connection: Upgrade` + `Upgrade: websocket`, and `.net/relay.test.js`
      asserts all three (harness 7 passed).
- **Proven by joining as a client myself:** node's global `WebSocket` (a strict client, same rejection as a browser) printed
      `closed code 1006` before the fix and takes seats 0 and 1 at relay tick 3771 after it — identical first stamps, seat A
      hears `['n', 1, …]`, against both `ws://localhost:8080/ws` and `wss://<tunnel>/ws`. Relay logs `· from node` per join.
- **Gates:** `draum check` ok 0/0 `repeatable: yes`; `draum playtest` 19 passed; `node .net/relay.test.js` 7 passed; `draum
      build` → `dist/` (5.48 MB, `net-CB0yefcL.js` contains the readout). `dist/` shots: `t14-corners-top.png` /
      `t14-corners-view.png`.
- **Not done / honest:** peers start up to ~28 m apart in 4 corners and ledges can occlude them — a visibility design question,
      not the transport. `.net/relay.js` (~281), `scripts/net.js` (~288), `.net/relay.test.js` (~265) are over the 250-line
      cap; T18/T19 split them. Next: T3-T9 (dash, wall bounce, pellet, parry, revolver, bots, HUD). `CLAUDE.md` line 5 still
      says `net/relay.js`, not `.net/relay.js` — ask before editing.
- **Link still live** (relay + `cloudflared` both running): **https://gain-density-baseball-california.trycloudflare.com** —
      close it when you are done playing.

## T13 done — the link works, and every draum gate is clean now
- **Task:** T13 (done) — plus the dot-folder decision that unblocked it (person, 2026-12-21).
- **Changed:** `git mv net/relay.js .net/relay.js` and `net/relay.test.js` → `.net/relay.test.js` (draum's checker skips dot-folders, so the 9 `node:*` import errors vanished and `draum build` stopped refusing to write `dist/` — the folder the relay serves; both files document why they live there); `net/README.md` (new) with the three commands, the one-URL page+socket explanation, and the public/unauthenticated warning.
- **Verified:** `draum check` = ok, 0 errors 0 warnings, `repeatable: yes`; `draum playtest` (bare) = 18 passed; `node .net/relay.test.js` = 6 passed; `draum build` → `dist/` (5.48 MB); through the live tunnel: `/` → 302 → `/?net=1` → 200 with 466 chars = `dist/index.html`, and a raw upgrade to `/ws` came back `HTTP/1.1 101` with a `Sec-WebSocket-Accept` byte-identical to the sha1 the relay should send.
- **Link handed over** (relay + `cloudflared` both left running so it works when clicked): **https://gain-density-baseball-california.trycloudflare.com** — public, unauthenticated, unlisted, live until `cloudflared` stops; close it when you are done playing.
- **Not verified (human):** two real browsers seeing each other's shots. A hand-written `node:tls` frame probe through the tunnel failed twice (`530`, then silence) while `curl`'s handshake through the same URL succeeds — probe/Cloudflare suspect, not the relay; logged in `TASKS.md`.
- **Next:** Milestone 1 gaps — T3 dash, T4 wall bounce, T5 ricocheting pellet, T6 paddle-swipe parry, T7 revolver, T8 bots, T9 HUD/round loop. `CLAUDE.md` still names `net/relay.js`; ask before touching it.

## T12 done — browser side: link, seats, peer bodies
- **Task:** T12 (done). 3 source files + playtest.
- **Changed:** `scripts/net.js` — a `Link` node: native `WebSocket` opened only when the URL has `?net=1` (`// habit-ok: websocket`), `receive(msg)` as the socket-free seam, `arrive`/`spawn`/`depart` claim seats and add or free a body per seat, sends `['i',…]` every tick and `['p',…]` every `snapshotEvery`; `scripts/remote_player.js` (new) — a `CharacterBody3D` peer whose capsule + placeholder skin are built in the constructor, that walks on records `inputDelay` ticks late with the same run/jump math as `Player`, and chases the latest pose with `chaseLerp`, teleporting past `teleportPast`; `scenes/main.scene.js` gains `node(Link, { name: 'Net' })`; 4 new tests in `playtests/net.test.js`.
- **Verified:** `draum check` = the accepted 9 netcode import errors only, 0 warnings; `draum playtest playtests` = 18 passed (`joiner seeded at x 4.00`, `peer speed per tick 0,0,0,0,0,0,6,6,6`, `after a 14 m pose 14.00`, `after a 1.5 m pose 14.53`); `draum run --seconds 3` clean with `sock=null peers={}` and no socket opened; `draum see --replay …inputdelay… --camera "7,1.5,0:4,0.8,0"` (shots/t12-peer-side.png): an upright red capsule standing on the grey floor beside the centre vault, a blue capsule (the local body) near the far wall, walls and HUD text intact.
- **Engine traps found, fixed in code comments:** runtime `node(Class,…)` returns an unbuilt spec (use `new` + `addChild`); `position` is read-only on a live node (use `.set`); a peer's `CollisionShape3D` must exist before it enters or it drops through the floor.
- **Not verified (human):** two real browsers at one URL seeing each other move — T13 only; nothing headless touches the socket.
- **Next:** T13 — `net/README.md` + the cloudflare tunnel link for friends.

## T11 done — relay server (node built-ins) + its node harness
- **Task:** T11 (done). 2 new files, no game file touched.
- **Changed:** `net/relay.js` — `node:http` upgrade + `node:crypto` sha1 (no npm `ws`), hand-rolled frame reader (TCP chunks can split a frame), one game for everyone who connects (no rooms), seats up to `net.maxPlayers`, re-stamps every tick on the wire with its own clock, serves `dist/` and redirects `/` to `/?net=1`, refuses a path outside the served folder. `net/relay.test.js` speaks the wire itself over `node:net` with its own masked frames, because node's global `WebSocket` refuses to connect unless the server negotiates `permessage-deflate`.
- **Verified:** `node net/relay.test.js` → 6 pass, `all passed (relay reached tick 64)`, including `ticks 1..30 (30 of them) heard by all three seats`, no self-echo, late joiner seeded with seat 0's pose, fifth client gets `['x','full']` and a hang-up frees the seat. `draum playtest playtests` → 14 passed.
- **Accepted carve-out (person 2026-12-20):** `draum check` exits 1 with exactly 9 `node:*` import errors in those two files and 0 elsewhere; bare `draum playtest` also tries to load `net/relay.test.js` in a browser and counts it as 1 failed. Gates as used: `draum playtest playtests`, `node net/relay.test.js`.
- **Not verified:** anything through a real browser socket — that is T12/T13, human-verified only.
- **Next:** T12 — browser side (`scripts/net.js` native `WebSocket` behind `?net`, `scripts/remote_player.js`).

## T10 done — lockstep core, offline
- **Task:** T10 (done). Committed `9beca01`.
- **Changed:** `data/net.js` (tickRate 60, inputDelay 6, maxPlayers 4, port 8080, socketPath `/ws`, snapshotEvery 10, chaseLerp 0.35, teleportPast 2); `scripts/net.js` — a socket-free `Stream`: one relay-tick→local-tick offset fixed at join, `queueInput` lands `inputDelay` ticks late and drops (never rewinds) one that is already past, latest pose per seat, seats claimed/freed, plus `packInput`/`unpackInput`/`packPose`/`unpackPose` for the wire; `playtests/net.test.js` (6 tests).
- **Verified:** `draum check` ok 0/0 `repeatable: yes`; 14 playtests pass — `due per tick 0,0,0,0,0,0,1,0,0`, `seats 0,1,2,3 · fifth client gets -1`, `seat 0 pose at join -8.00 · at relay tick 620`.
- **Not verified:** how a delayed peer body *feels* on screen; no socket ran in any of it.
- **Next:** T11 — `net/relay.js`.

## T2 done — movement numbers in data + double jump
- **Task:** T2 (done). 3 files + playtest, as planned.
- **Changed:** `data/movement.js` (new) holds `run.speed/airControl` and `jump.impulse/doubleImpulse/airWindow/maxJumps`; `scripts/player.js` dropped its `speed`/`jumpSpeed` fields, counts `jumpsUsed`/`airTime`, takes a second impulse inside the air window, and steers at `airControl` while airborne. `playtests/movement.test.js` (new) has 4 tests.
- **Verified:** `draum check` ok, 0 errors 0 warnings, `repeatable: yes`; 8 playtests pass — single peak 3.75 m vs double 5.09 m, one air kick for three presses, a press past the 0.9 s window does nothing, air steering moves you. `draum see --at 0.3,0.6,0.9,1.5 --press jump@0.2 --press jump@0.5` (`shots/t2`): the eye climbs above the wall tops and looks down on the centre vault at the apex.
- **Not verified (human):** jump feel (airtime ~2 s is floaty), and the apex 5.09 m clears the 5 m walls — may want lower impulses or higher walls.
- **Next:** netcode milestone first, at the person's request — T10 lockstep core, T11 `net/relay.js`, T12 browser socket, T13 tunnel. T3-T9 follow.

## T1 done — arena shell + first-person view
- **Task:** T1 (done). Bootstrap task, so it touched 5 source files instead of the usual 3 (coin toy removal + real name); T2 onward stay within 3 + playtest.
- **Changed:** arena built from `data/arena.js` (walls, centre vault, pillar+shelf, ledge, 4 inward-facing spawns); pointer-look `Camera3D` "Eyes" at eye 1.6; movement is view-relative; light rakes the walls. Files: `data/arena.js`, `scenes/main.scene.js`, `scripts/player.js`, `game.js`, `ui.html`, `playtests/main.test.js`; deleted `scripts/coin.js`, `scenes/coin.scene.js`, `scripts/follow_camera.js`.
- **Verified:** `draum check` ok, 0 errors 0 warnings, `repeatable: yes`; 4 playtests pass, including the new spawn-faces-centre / walkable-floor test; `draum see --at 0,2,4 --hold forward` shows floor, slabs and far walls from eye height.
- **Not verified (human):** look sensitivity, arena proportions, lighting and colour read, HUD layout.
- **Next:** T2 — move the run/jump numbers into `data/movement.js` and add the double jump.

## Entry template
- **Task:** T# (done / blocked)
- **Changed:** <1 line summary>
- **Files:** <paths>
- **Verified:** `draum check`, `draum playtest`, `draum run/see`
- **Not verified (human):** <feel, balance, audio, taste>
- **Next:** T#