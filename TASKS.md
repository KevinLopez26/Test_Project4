# Tasks

Drafted from the scaffold `draum init` wrote (game.js, scenes/main.scene.js, scripts/player.js,
playtests/main.test.js, scripts/follow_camera.js, ui.html, scenes/coin.scene.js, scripts/coin.js).
**Needs the person's confirmation on the four open questions in the header before coding.**

## Decisions (fill in CLAUDE.md header after confirmation)
- Name: **Parry Arena** (placeholder) · pitch: first-person arena duel where you bat enemy shots back at them.
- Players: 1 human vs AI bots (draum v1 has no networked multiplayer). Local split-screen is an open question.
- Input: keyboard + mouse only (`wasd`, `Space`, mouse:left = fire, mouse:right = cock). No touch, no gamepad.
- Enemies: **bots, not a second human.** Shot pellets fly slow enough to see and intercept — that is what makes a parry possible.
- Parry = an incoming shot touching the player's raised gun-shield (a convex collider in front of the player) reflects off
  it and is flagged `parried` (bonus damage + a HUD tally). Arena walls ricochet shots too; a ricochet is not a parry.
- One gun, always: **revolver**, 6 chambers, `mouse:right` cocks the hammer, `mouse:left` fires, chamber advances per shot.
- Arena: enclosed box with 3-4 ledges/vaults sized for double jump + wall bounce. No sightlines longer than ~22 m.
- Randomness only `this.tree.random`; delays only `this.after`.

## Data tables (all numbers live here, never in scripts)
| file | holds |
| --- | --- |
| `data/movement.js` | run accel/top speed, jump + double-jump impulse, dash impulse + cooldown, wall-bounce impulse + grace window, coyote time |
| `data/gun.js` | revolver chamber count, pellet speed, chamber spread, headshot/body damage, reload seconds, parry bonus, ricochet falloff, pellet lifetime |
| `data/arena.js` | wall/ledge table (name, size, position), spawn points, respawn delay, bot count |
| `data/bots.js` | bot reaction time, aim error, patrol waypoints, aggression |

## Controls (game.js `input`)
`forward back left right` · `jump` (Space, double-tap = double jump) · `dash` (ShiftLeft) · `wall bounce` reuses `jump` while
wall-contacting · `cock` (mouse:right) · `fire` (mouse:left)

## Milestone 1 — legs, gun, parry
### T1 · Arena shell + first-person camera; drop the coin toy
- [ ] Replace Ground/Step/coins in `scenes/main.scene.js` with an enclosed arena driven by `data/arena.js`; delete the
      coin nodes and `scripts/coin.js` + `scenes/coin.scene.js` usage; replace `FollowCamera` with a `Camera3D` child of
      `Player` at eye height. Remove coin/sound code from `scripts/player.js`.
- Done when: `draum check` 0 errors 0 warnings; `playtests/main.test.js` expects `Player` grounded and
      `tree.camera` = the player's `Camera3D` at ~1.6 m; `draum see --at 0,2 --hold forward` shows an enclosed room from
      eye height, no follow cam, no coins.

### T2 · Run + double jump
- [ ] `data/movement.js` (new), `scripts/player.js`, `playtests/movement.test.js`.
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

### T6 · Parry: gun-shield in front of the player reflects a shot
- [ ] `data/gun.js`, `scripts/player.js` (shield collider in front, raised by `cock`/parry window), `scripts/pellet.js`
      (flag `parried`, bonus, sound), playtest.
- Done when: playtest parks an incoming pellet into the shield and expects it reflected back along its source side,
      `parried === true`, and one parry tally per pellet.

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

## Later milestones (expand only when reached)
- T10+ · Arena dressing and skap assets (`draum skap check|render|animate`), muzzle flash/tracer shader, sound pass,
      split-screen 2P experiment, bot difficulty tiers, build + deploy.

## Open questions for the person
1. What counts as a parry — the raised gun-shield (as specced), a hand/paddle, or arena deflection plates?
2. 1 human vs bots, or local split-screen two humans?
3. Fill the `{{...}}` placeholders in `CLAUDE.md` (never edit it without asking)?
4. Art: primitive placeholders from the start, or skap assets exported from the sibling art repo?
