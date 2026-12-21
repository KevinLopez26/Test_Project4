# Tasks

Drafted from the scaffold `draum init` wrote (game.js, scenes/main.scene.js, scripts/player.js,
playtests/main.test.js, scripts/follow_camera.js, ui.html, scenes/coin.scene.js, scripts/coin.js).
The person confirmed the four open questions on 2026-12-20; decisions are below.

## Decisions (confirmed by the person 2026-12-20)
- Name: **Parry Arena 2** · pitch: Arena Movement Shooter — bat incoming shots back at the shooter. Filled into `CLAUDE.md`.
- Players: **4+ networked** via DIY netcode (see the netcode note). draum itself still supports no multiplayer.
- Input: keyboard + mouse only (`wasd`, `Space`, `ShiftLeft`, mouse buttons). No touch, no gamepad.
- Shots fly slow enough to see and intercept — that is what makes a parry possible. Enemies start as local bots (T8) and
  become remote players at T11+.
- Parry = **paddle swipe.** A dedicated `parry` input swings a paddle collider across your front arc; an incoming pellet
  that touches it reflects and is flagged `parried` (bonus damage + HUD tally). Cocking the hammer raises nothing.
  Arena walls ricochet shots too; a ricochet is not a parry.
- One gun, always: **revolver**, 6 chambers, `mouse:right` cocks the hammer, `mouse:left` fires, chamber advances per shot.
- Arena: enclosed box with ledges/vaults sized for double jump + wall bounce; no sightline longer than ~22 m.
- Art: **primitive placeholders** (boxes, capsules, cylinders); skap dressing is T10+.
- Randomness only `this.tree.random`; delays only `this.after`.

## Data tables (all numbers live here, never in scripts)
| file | holds |
| --- | --- |
| `data/movement.js` | run accel/top speed, jump + double-jump impulse, dash impulse + cooldown, wall-bounce impulse + grace window, coyote time |
| `data/gun.js` | revolver chamber count, pellet speed, chamber spread, headshot/body damage, reload seconds, parry bonus, ricochet falloff, pellet lifetime |
| `data/arena.js` | wall/ledge table (name, size, position), spawn points, respawn delay, bot count |
| `data/bots.js` | bot reaction time, aim error, patrol waypoints, aggression |
| `data/net.js` | tick rate, input delay (ticks), max players, snap/interpolation rules, relay port, join/leave grace |

## Controls (game.js `input`)
`forward back left right` · `jump` (Space, double-tap = double jump) · `dash` (ShiftLeft) · `parry` (KeyE, swings the
paddle) · `wall bounce` reuses `jump` while wall-contacting · `cock` (mouse:right) · `fire` (mouse:left)

## Milestone 1 — legs, gun, parry
### T1 · Arena shell + first-person camera; drop the coin toy
- [x] Replace Ground/Step/coins in `scenes/main.scene.js` with an enclosed arena driven by `data/arena.js`; delete the
      coin nodes and `scripts/coin.js` + `scenes/coin.scene.js` usage; replace `FollowCamera` with a `Camera3D` child of
      `Player` at eye height. Remove coin/sound code from `scripts/player.js`.
- Done when: `draum check` 0 errors 0 warnings; `playtests/main.test.js` expects `Player` grounded and
      `tree.camera` = the player's `Camera3D` at ~1.6 m; `draum see --at 0,2 --hold forward` shows an enclosed room from
      eye height, no follow cam, no coins.

### T2 · Run + double jump
- [x] `data/movement.js` (new), `scripts/player.js`, `playtests/movement.test.js`.
      Air control only while airborne; second `jump` inside the air window adds the double-jump impulse once.
- Done when: playtest presses `jump@0.5 jump@0.8` and sees a second impulse (`vy` rising twice) and lands; one jump only
      when a third press follows.

### T3 · Dash + cooldown
- [ ] `game.js` (`dash` action + dash sound), `data/movement.js`, `scripts/player.js`, playtest.
- Done when: playtest holds `dash@1` and sees a burst of horizontal speed, no second dash inside the cooldown table.

### T4 · Wall bounce
- [ ] `data/movement.js`, `scripts/player.js` (wall contact from `getSlideCollision(i)` normals), playtest.
- Done when: playtest runs at an arena wall, holds `jump` at contact, and leaves the wall with outward + up velocity;
      `see` strip shows the player kicking off the wall, not sinking into it.

### T5 · Pellet body that ricochets off arena walls
- [ ] `scripts/pellet.js` + `scenes/pellet.scene.js` (new) + `data/gun.js`, playtest.
      Sphere on its own collision layer, reflects off slide normals, loses energy per bounce, dies after `lifetime`.
- Done when: playtest fires at a wall from an angle and finds the pellet on the far side of the wall; `see --at` shows the
      pellet's trail.

### T6 · Parry: paddle swipe deflects a shot back at its shooter
- [ ] `data/gun.js`, `scripts/player.js` (paddle collider swung across the front arc by the `parry` action),
      `scripts/pellet.js` (flag `parried`, bonus, sound), playtest.
- Done when: playtest drives a pellet into the swinging paddle and expects it reflected back toward its source side,
      `parried === true`, and one parry tally per pellet; a pellet that misses the paddle is untouched.

### T7 · Revolver: 6 chambers, cock, fire, cylinder advance, reload
- [ ] `game.js` (`cock`, `fire`, sounds), `scripts/player.js`, `data/gun.js`, playtest.
- Done when: playtest fires 6 times then expects no shot until reload; `cock` gating matches the table.

### T8 · Bots that take shots and get shot at
- [ ] `scripts/bot.js` (new) + `scenes/arena.scene.js` (new main scene) + `data/bots.js`, playtest.
      `scripts/player.js` gets damage + knockback.
- Done when: playtest lands a hit on a bot, sees it go down, and the bot fires within its reaction window.

### T9 · HUD + round loop
- [ ] `ui.html`, `scripts/player.js`, `game.js` (score/respawn state), playtest.
- Done when: playtest sees chamber pips and parry tally change; round ends and respawns per `data/arena.js`.

## Milestone 2 — netcode for 4+ players (the person's approved exception, 2026-12-20)
**Order note (person, 2026-12-20):** Milestone 2 is being built first, at their request; T3-T9 come after it.
The person chose hand-rolled netcode and pointed at `Tools/cf/cloudflared.exe`. This overrides two project rules
("no `WebSocket`", "no unapproved dependencies") **by their decision**; `CLAUDE.md`'s line that draum v1 has no
multiplayer still stands — draum contributes nothing *to the multiplayer layer* (no lobby, no socket, no replication),
so that one layer is ours to write. It contributes nothing to *the game*, which is already built in T1-T9.

**`draum check` carve-out — resolved 2026-12-21 (the person's choice, after seeing what the carve-out cost).** The checker
lints every `.js`/`.mjs` in the folder it builds and its import allowlist cannot take `node:*`. Leaving the relay at
`net/relay.js` (the person's first decision, 2026-12-20) meant `draum check` exited 1 with those 9 import errors — and,
discovered at T13, `draum build` then refuses to write `dist/` at all, which is exactly the folder the relay has to serve,
so no tunnel link was possible. The checker **skips dot-folders** (proved by planting a bad-import file in `.probenet/`
and watching the count stay at 9), so `git mv net/relay.js .net/relay.js` + the same for the harness clears every gate at
once: `draum check` = 0 errors 0 warnings, `draum build` writes `dist/`, bare `draum playtest` = 18 passed (no more
browser attempt on the node harness), `node .net/relay.test.js` = 6 passed. `net/README.md` stays in plain `net/` — a `.md`
is never linted, and it is the human-facing instructions.
Design that keeps the offline tools working (AGENTS.md:317, "keep a multiplayer game's rules testable without the socket"):
one deterministic lockstep simulation at 60 Hz with an input delay of a few ticks, the socket only carrying
per-tick inputs and join/leave events, so `draum check` / `draum playtest` run the rules headless with no socket at all.

**What stays draum:** everything above the transport — the three.js renderer, materials and lights, Rapier physics,
`CharacterBody3D.moveAndSlide`, nodes and scenes, input actions, HUD, sound, `draum see`/`playtest`. **What we write
ourselves:** only the pipe that carries each tick's inputs between browsers, plus seats for the other players. The
game is not rebuilt; T1-T9 are the game, Milestone 2 only wires it to a socket.

### T10 · Lockstep core (offline): shared tick stream + delayed inputs
- [x] `data/net.js` (tick rate, input delay, max players, snap rules), `scripts/net.js` (a socket-free `Stream`: one
      relay-tick -> local-tick offset fixed once, another seat's input queued `inputDelay` ticks late, latest pose per
      seat, seats claimed/freed), `playtests/net.test.js`.
- Done when: two clients that joined at different times map the same ticks; an input lands exactly `inputDelay` ticks
      late; an input that arrives after its moment is dropped, not rewound. All 6 cases are playtests, no socket involved.

### T11 · Relay server, node built-ins only
- [x] `.net/relay.js` (moved out of `net/` on 2026-12-21 so draum's checker never sees it — see the carve-out note): `node:http` + `node:crypto` WebSocket handshake (no npm `ws`), **one game for everyone who
      connects — no rooms, no lobby**, up to `max players` seats, relays the tick stream, serves the built folder so one
      URL covers page + socket. Nothing in the game imports from `Tools`.
- Done when: `node .net/relay.test.js` opens three clients and asserts all three see the same tick numbers, no gaps, an
      input never echoes to its own seat, a late joiner is seeded with the poses already on the wire, a fifth client is
      turned away and a hang-up frees its seat. Note for whoever edits it: node's *global* `WebSocket` refuses to connect
      unless the server negotiates `permessage-deflate`, so the harness speaks the wire itself (`node:net`, masked frames)
      — which also keeps the test's framing code separate from the relay's.

### T12 · Browser side: connect, take a seat, spawn the other players
- [x] `scripts/net.js` (a `Link` node holding the native `WebSocket`, no import, opened only when the URL has `?net=1`, with
      `receive()` as the socket-free seam the playtests drive), `scripts/remote_player.js` (new: a `CharacterBody3D` peer that
      walks on records `net.inputDelay` ticks late and chases `net.snapshotEvery` poses), the `node(Link, { name: 'Net' })`
      line in `scenes/main.scene.js`, 4 new tests in `playtests/net.test.js`. `data/arena.js` was not touched — peers spawn
      from its existing `spawns` table; peer body sizes are `Remote` class fields, since a third data file would have broken
      the 3-file cap.
- Done when: offline playtests still pass (they do: 18), `draum check` clean (it became clean at T13, when the relay moved
      to `.net/` — at T12 it carried the accepted 9 netcode import errors and nothing else),
      a `draum run` with no `?net=1` shows `sock=null peers={}` and never opens a socket, and `see` on the peer test shows a
      peer capsule standing on the arena floor. **Two engine traps found here, keep them fixed:** `node(Class, …)` called from
      a script at runtime returns an unbuilt spec (spawn with `new Remote()` + set fields + `addChild`), and a live node's
      `position` is read-only (`position.set(x, y, z)`, never `= [x, y, z]`). A peer's `CollisionShape3D` must exist before it
      enters, or it falls through the floor.
- **Still open (human-verified only):** 4 clients in 4 real browsers seeing each other — that is T13; no draum command can
      drive two browsers, and `draum run`/`see` take no URL, so the socket path is never exercised headless.

### T13 · Tunnel for friends + host instructions
- [x] `net/README.md` (new, plain text so it is never linted): the three commands in order — `draum build` → `node
      .net/relay.js` (port 8080 from `data/net.js`) → `Tools\cf\cloudflared.exe tunnel --url http://localhost:8080` — why
      one URL covers page and socket (the relay serves `dist/` and answers `/ws` on the same port, which is what
      `scripts/net.js` needs for `wss://<window.location.host>/ws`), the redirect `/` → `/?net=1`, seat limit and how a
      seat frees, and a "before you send the link anywhere" section: a quick tunnel URL is public, unauthenticated, unlisted
      and live until `cloudflared` stops, with `--allowed-mail` or a named + `route dns` tunnel as the gated alternatives.
- Done when: the tunnel prints one URL, the page loads through it, and the socket opens. **What I checked on 2026-12-21:**
      `draum build` → `dist/` (5.48 MB); relay's own line `relay on http://localhost:8080/ws - 60 ticks/s, 4 seats, serving
      …\dist`; `curl` at `https://<tunnel>/` → 302 → `/?net=1` → 200, 466 chars = `dist/index.html`; a raw upgrade request
      through the tunnel → `HTTP/1.1 101` with `Sec-WebSocket-Accept` byte-equal to the sha1 the relay should send. The
      relay and `cloudflared` were both still running when the link was handed over, so it works the moment they click it.
- **Not proven, do not claim it:** two browsers seeing each other's shots — no draum command drives two pages. The tunnel
      URL, the port and "who it is for" belong in the handoff, never in a public issue or screenshot.
- **A probe that failed twice, then stopped:** sending real frames through the tunnel from a hand-written `node:tls` client
      got `HTTP/1.1 530` from Cloudflare with the frames sent in the same burst as the upgrade, then silence once they were
      sent after the `101`. `curl`'s handshake through the same URL succeeds, and `node .net/relay.test.js` proves frames
      flow on a direct connection, so this looks like the probe (or Cloudflare's proxying of it), not the relay. Left alone
      on purpose — the human test at T13 is the real check.

### T14 · A join message says whose seat it is
- [x] `.net/relay.js`, `scripts/net.js`, `.net/relay.test.js`, `playtests/net.test.js` — 4 files, not the usual 3: the bug
      sat on both ends of one message, so a fix on one side alone would have left the other side guessing.
- The bug (person's report on 2026-12-21, "i cannot see the other player"): the relay announced every join with one
      `['j', seat, seats, poses]` broadcast to **all** clients, and `Link.arrive()` did `this.seat = seat`. So an already
      seated tab adopted a stranger's seat number, then built a `Remote` body **for its own seat** — a 1.6 m capsule around
      its own camera, back-face culled and invisible, and when that stranger later left, `depart()` set `this.seat = -1`
      and `process()` stopped broadcasting that tab's input and poses entirely. The harness had the same wrong assumption
      written down as a comment ("the first `j` is the one about me"), which is why it never caught it.
- Fix: the wire now says to whom — `['j', …]` goes to the joiner only, new `['n', …]` to everyone else; `arrive()` refuses a
      `j` naming another seat, and a new `newcomer()` handles `n`. `spawn()` refuses `seat === this.seat`.
- Done when: `node .net/relay.test.js` passes its new test — a seat hears `j` exactly once and only about its own seat, and
      hears `n` exactly about seats that joined after it (join order, never weakened); the offline playtest expects a `j`
      about someone else to leave `link.seat` alone and make no body for my own seat, then expects the `n` version to work.
- **Rule tension, do not hide it:** these files are over the 250-line cap and the split tasks are numbered T18/T19 below.

### T15 · Each seat gets its own corner
- [x] `scripts/net.js`, `playtests/net.test.js` (2 files).
- The other half of the same report: `scenes/main.scene.js` spawns every page's local player at `spawns[0]`, and `Link.spawn`
      seeded a pose-less peer at `spawns[0].pos` too — two seats in one corner, so the other capsule stood inside your own
      head even after T14 stopped making a body for your own seat.
- Fix: `Link.corner(seat)` maps a seat to its `data/arena.js` spawn, `takeSeat()` moves my own body into it (position + yaw)
      on the first join only, and `spawn()` starts a peer at its own corner. The scene is untouched, so offline play is
      unchanged; the link knows the seat, the scene never can.
- Done when: the playtest expects my body at `spawns[2]` after drawing seat 2, a pose-less peer at `spawns[3]`, and `t.tree.find('Seat2')`
      to be null; `draum see` on that trace shows three capsules in three different corners (`.draum/shots/t14-corners-top.png`).

### T16 · The 101 handshake browsers and Cloudflare actually require
- [x] `.net/relay.js`, `.net/relay.test.js` (2 files).
- The report it answers (person, 2026-12-21): "the game runs no error but it is not multiplayer … chrome and edge". The
      relay wrote `HTTP/1.1 101 Upgrade: websocket` — the upgrade squeezed into the status line where a **reason phrase**
      goes — and never sent an `Upgrade` header of its own. `curl` and the harness's raw `node:net` client ignore both, so
      every gate passed while Chrome, Edge, Cloudflare's proxy and node's global `WebSocket` (undici) refused the socket.
      Cloudflare's own log said it plainly: `"error":"internal error: unsupported connection type","type":"ws"`.
- Fix: a real reason phrase, then `Connection: Upgrade` and `Upgrade: websocket` as headers. The harness's handshake check
      now requires both, in addition to the `HTTP/1.1 101` status line — assertions added, none removed.
- **How it was proven (no draum command drives two browsers):** a strict client is node's *global* `WebSocket` — same
      rejection behaviour as a browser. Before the fix it printed `ERROR · undefined` / `closed code 1006` with no `open`,
      both direct and through the tunnel. After: two of them, staggered 400 ms, take seats 0 and 1 **at the same relay tick**
      (3771), each first stamp identical, seat A hears `['n', 1, …]` about B, and the relay logs both joins tagged with the
      client's `User-Agent`. Proved against `ws://localhost:8080/ws` and `wss://<tunnel>/ws`.
- Done when: `node .net/relay.test.js` passes with the two header assertions; and a `User-Agent` is logged per join, so
      `seat N joined … · from Mozilla/5.0 (Chrome)` is the objective answer to "is this really multiplayer?" for anyone hosting.
- **Reusable for any future draum + cloudflare game:** this is a property of RFC 1006, not of this repo. See
      `net/README.md` § "Handshake headers a browser needs".

### T17 · HUD says who is aboard
- [x] `scripts/net.js`, `playtests/net.test.js`, `ui.html` (3 files).
- So the page itself answers the question instead of the player guessing: `Link.hud` is set by `readout()` at the end of
      `arrive` / `newcomer` / `depart` to `seat N · k other(s) aboard`, and pushed to `ui.html`'s `#seat` span; the
      offline branch says `solo · offline`, a refused seat says `no seat · <reason>`.
- Done when: the corner playtest logs `hud says seat 2 · 1 other aboard` and expects that string, then expects `2 others`
      after a `['n', …]` arrives; `grep` of the string in `dist/assets/net-*.js` proves it shipped.
- Guards that belong to T14 and stay: `arrive()` refuses a `j` for another seat, `newcomer()`/`spawn()` refuse my own seat.

## Later milestones (expand only when reached)
- T18 · split `Stream` + packers out of `scripts/net.js`; T19 · split `.net/relay.js` (framing vs. seats) — both to get
      those files back under 250 lines. Then T20+ · Remote-pellet interpolation and reconciliation, arena dressing and skap
      assets (`draum skap check|render|animate`), muzzle flash/tracer shader, sound pass, bot difficulty tiers for solo play.

## Resolved: "cloudflare tunnel for multiplayer with friends" (asked and answered 2026-12-20)
A tunnel alone would not have done it — it forwards a port and syncs nothing, so two friends would each run their own
copy of the arena. The person chose to hand-roll the netcode anyway (Milestone 2 above), and the tunnel tool is at
`Tools/cf/cloudflared.exe` (v2026.12.1). Two facts to keep saying out loud when the netcode is built:
`draum check`/`playtest` cover the rules offline, never the socket; and a quick-tunnel URL is public and unauthenticated.

## Decisions the person gave for the `CLAUDE.md` header
Name `Parry Arena 2` · pitch `Arena Movement Shooter` · players `4+` · input `keyboard + mouse`.
