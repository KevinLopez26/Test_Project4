# Playing Parry Arena 2 with friends (one link, no rooms)

draum v1 has no multiplayer, so the transport is ours (approved 2026-12-20). Everything else — renderer, physics,
input, HUD, sound, the playtests — is still draum. The relay is node built-ins only: `node:http` upgrade + `node:crypto`
sha1, no npm `ws`. The two files live in `.net/` so the draum checker never sees them (its import allowlist cannot take
`node:*`, and while it saw them `draum build` refused to write `dist/` at all — the folder the relay serves).

## The three commands, in order

```powershell
draum build                                  # writes dist/ — the page every friend's browser will load
node .net/relay.js                           # the one game, on http://localhost:8080 (net.port in data/net.js)
Tools\cf\cloudflared.exe tunnel --url http://localhost:8080   # a public URL for that port (dev-time only)
```

`cloudflared` prints a `https://<words>-<words>-<words>-<words>.trycloudflare.com` line. That URL *is* the game: the relay
serves `dist/` and answers `/ws` on the same port, so page and socket share one origin — which is what `scripts/net.js`
needs (`wss://<window.location.host>/ws`). The relay redirects `/` to `/?net=1`, so opening the link takes a seat straight
away; without `?net=1` the game runs offline and opens no socket at all.

Everyone who connects shares one game: seats 0..`net.maxPlayers - 1` (4 by default), no lobby, no room selection. The
1 + `maxPlayers`-th client gets `['x','full']` and is turned away. Closing a tunnel or a tab frees the seat.

A join is announced **twice**, because two different things are being said. The joiner gets `['j', seat, seats, poses]`
— your own seat number, who is aboard, where they are. Everyone already aboard gets `['n', seat, seats, poses]` — a new
seat came along, and here it is. Getting this wrong on 2026-12-21 made a seated tab adopt a stranger's seat number and
build a body around its own camera, which is why the other player seemed invisible. Each seat also owns a corner of the
arena (`spawns` in `data/arena.js`): the page moves its own body into its seat's corner the moment it learns its seat number,
because the scene file can never know which seat a browser drew.

The relay prints one line per join and per leave, tagged with the client's `User-Agent`
(`seat 2 joined at tick 45 · aboard 0,2 · from Mozilla/5.0 (Chrome)`). That window is the honest
answer to "is this really multiplayer?": if your friend's seat appears there, their browser reached your game — and the
page's own HUD says the same thing out loud (`seat 2 · 1 other aboard`; solo play says `solo · offline`).

## Handshake headers a browser needs (read this first if a link "loads but isn't multiplayer")

This is a property of RFC 1006, not of this repo — it will bite every future game that puts a hand-rolled WebSocket
behind `cloudflared`. The `101` response must have **a reason phrase in the status line, and the upgrade in headers**:

```
HTTP/1.1 101 Upgrade request received
Sec-WebSocket-Accept: <sha1(key + 258EAFA5-E914-47DA-95CA-C5AB0DC85B11, base64)>
Connection: Upgrade
Upgrade: websocket
```

`curl` and a raw `node:net` client ignore a missing `Upgrade` header and tolerate the upgrade being smuggled into the
status line (`HTTP/1.1 101 Upgrade: websocket`). Chrome, Edge, Cloudflare's proxy and node's global `WebSocket` (undici)
do not — they fail the socket with no visible error on the page, while Cloudflare's log says
`"error":"internal error: unsupported connection type","type":"ws"`. So: the relay writes the headers properly (`.net/relay.js`),
and the harness asserts all three lines, because a lax client cannot catch a strict-server bug.

To reproduce it without a browser, use a **strict client**: node's global `WebSocket`. If it prints no `open` and closes
with code `1006`, a browser tab will fail the same way — that is the fastest two-seat test there is.

The relay owns the clock: every tick number on the wire is re-stamped with the relay's own tick, so all seats agree about
*when* something happened. Each browser runs its own full simulation; your own body answers your keys immediately, every
other seat's input arrives `net.inputDelay` (6) ticks late, and poses arrive every `net.snapshotEvery` (10) ticks and are
chased by `chaseLerp` (0.35) or snapped when further apart than `net.teleportPast` (2 m). Numbers live in `data/net.js`.

## What is actually checked, and by what

| gate | covers |
| --- | --- |
| `draum check` | the game: 0 errors, 0 warnings, `repeatable: yes` |
| `draum playtest` | 19 offline tests, including the net node with no socket (`sock=null peers={}`) and the HUD readout |
| `node .net/relay.test.js` | the transport over real sockets: 7 tests — three seats hear the same ticks with no gaps, no input echoes to its own seat, a late joiner is seeded with the poses already on the wire, a fifth client is turned away, a hang-up frees a seat, `/` opens in net mode and a path outside `dist/` is refused, and the `101` handshake carries the three lines above |
| two browsers at the tunnel URL | the only thing no command can check — see below, and see the strict-client recipe above |

Nothing here runs the socket through draum: `draum run`/`see` take no URL and drive one page, so a real two-seat game is
**human-verified only**. Say so in `PROGRESS.md` when it is reported as done.

## Before you send the link anywhere

A quick tunnel URL is public, unauthenticated and unlisted — anyone who has it can play, and Cloudflare's own logs see
the traffic. It also stays live until the `cloudflared` process stops, so close it when you are done playing. Hand it to
the people you mean to play with, and don't paste it into a public issue, chat log or screenshot. To put friends behind
an allowlist, use `--allowed-mail` on the tunnel, or point at a named tunnel you route to your own domain
(`cloudflared tunnel create parry-arena` + `route dns`).

Tunnels are dev-time only: no repo file may import from `Tools`, and nothing here deploys a local tool path.
