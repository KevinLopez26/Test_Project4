# Game: Parry Arena 2
Arena Movement Shooter — a first-person arena duel where you bat incoming shots back at the shooter.
Players: 4+ (networked) | Input: keyboard + mouse | Engine: draum (three.js + Rapier) | Target: browsers
draum v1 does NOT support: multiplayer, WebGPU, 2D tooling, nav meshes, save games, touch controls. Stop and ask if a task needs one.
Multiplayer here is DIY netcode, approved by the person on 2026-12-20: `net/relay.js` (node built-ins only: `node:http`
upgrade + `node:crypto`, no npm deps, nothing imported from `Tools`) + the browser's native `WebSocket`, driving one
deterministic lockstep simulation. Keep the game's rules testable without the socket (AGENTS.md:317) — `draum check`
and `draum playtest` run the rules offline. Tunneling (`Tools/cf/cloudflared.exe`) is dev-time only.

## Session startup
Read in order:
1. This file (`CLAUDE.md`).
2. Top entry of `PROGRESS.md`.
3. If `TASKS.md` does not exist yet, draft it from the repo and ask for confirmation before coding.
4. Otherwise, read the next unchecked task in `TASKS.md` and ONLY the relevant section of `AGENTS.md` (`draum skill --ref <name>` for details).
Never read `.draum/` unless a command names a file.

## Task authoring (when creating/updating TASKS.md)
- Ground every task in real files/functions present in the repo; do not guess.
- Keep each task small (<= 3 files + playtest) with a clear "Done when" line, ordered by dependency.
- Keep core decisions/controls/data tables in a short header block at the top of `TASKS.md` so no separate `PLAN.md` is needed.
- Expand later milestones only when reached.

## Project rules
- All balance numbers, stats, and entity tables live in `data/*.js`. Scripts never hard-code them.
- Randomness only from `this.tree.random`; delays with `this.after`.
- No `Date.now`, raw timers, `requestAnimationFrame`, CDN imports, WebSocket, or unapproved dependencies.
- Keep files under 250 lines. Touch at most 3 files per task (+ playtest); split in `TASKS.md` if larger.
- Write/keep playtests for new behaviour. Never delete or weaken a test to make it pass.
- If a feature (shader, `skap` rig) fails twice, replace it with a simple primitive placeholder, note it, and move on.
- Never edit `CLAUDE.md` without asking. Never run `draum skill --install`.

## Definition of done (every task)
1. `draum check` passes with 0 errors and 0 warnings.
2. `draum playtest` passes (including a playtest for the new behaviour).
3. For visible/interactive changes: run `draum run` with player inputs, plus `draum see` at key moments. Describe what you see factually before judging; never say "looks good".
4. Tick the task in `TASKS.md`, prepend a <= 6-line handoff to `PROGRESS.md` (changed, files, verified vs not, next step), and report back so the user can decide whether to `/clear`.
5. Commit git after user decides it is ready to `/clear`

## Studio & stuck rules
- At session start, run `draum feedback`; close fixed notes with `draum feedback --done <n> --reply "<summary>"`.
- Same error 3 times: stop, log what you tried in `PROGRESS.md`, and ask the user.

## Commands
`draum check | run | see | tree | inspect | playtest | dev | feedback | build` and `draum skap check|render|animate`.


