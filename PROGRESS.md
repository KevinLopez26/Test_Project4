# Progress

Newest entry at the top (<= 6 lines each). Delete old entries periodically—git log holds history.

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