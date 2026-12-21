# Progress

Newest entry at the top (<= 6 lines each). Delete old entries periodically—git log holds history.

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