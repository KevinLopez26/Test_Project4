import { net } from '../data/net.js';
import { Input, Node3D } from 'draum';
import { Remote } from '../scripts/remote_player.js';
import { spawns } from '../data/arena.js';

/**
 * One tick stream, shared by every seat. Deliberately socket-free, so `draum check` and `draum playtest`
 * can drive the rules with no server and no browser at all (AGENTS.md:317).
 *
 * Two clocks exist, and this class is the only thing that maps them onto each other:
 *   relayTick  - the relay's own 60 Hz count, started when the relay process starts
 *   localTick  - the client's sim tick (`tree.tick`), started when its page loaded
 * A client that loads late has local 0 while the relay is far ahead, so `anchor` is a single offset fixed once,
 * on the first clock message. After that, every tick of every seat maps the same way on every machine.
 */
export class Stream {
  constructor(cfg = net) {
    this.cfg = cfg;
    this.anchor = null; // localTick = relayTick + anchor
    this.relayNow = 0; // last relay tick heard
    this.now = 0; // the local tick the sim is at
    this.lag = 0; // ticks the relay is ahead of this sim
    this.pending = []; // { at, seat, input }, oldest first
    this.poses = new Map(); // seat -> { at, pose }, latest seen
    this.seats = []; // seat ids, in join order
    this.droppedLate = 0; // inputs that arrived after their moment had passed
  }

  /** Fix the offset between the two clocks. Only the first binding counts: the clocks never re-sync. */
  bind(relayTick, localTick) {
    if (this.anchor === null) this.anchor = localTick - relayTick;
    return this.anchor;
  }

  localTickFor(relayTick) {
    return this.anchor === null ? null : relayTick + this.anchor;
  }

  /** The relay's per-tick clock message. Keeps `lag` honest so a client can tell it is falling behind. */
  clock(relayTick, localTick) {
    this.bind(relayTick, localTick);
    this.relayNow = relayTick;
    this.advance(localTick);
    return this.localTickFor(relayTick);
  }

  /** Call once per tick with the sim's tick number, before applying inputs. */
  advance(localTick) {
    this.now = localTick;
    if (this.anchor !== null) this.lag = this.localTickFor(this.relayNow) - localTick;
  }

  /**
   * Queue another seat's input. It is applied `inputDelay` ticks after it arrives: every client delays the
   * others equally, so nobody gets an early shot and the local player still feels instant.
   * False means the input is already late (a slow link), and dropping it is what keeps the sim from rewinding.
   */
  queueInput(relayTick, seat, input) {
    const at = this.localTickFor(relayTick) + this.cfg.inputDelay;
    if (at === null || at <= this.now) {
      this.droppedLate++;
      return false;
    }
    this.pending.push({ at, seat, input });
    return true;
  }

  /** The inputs due on this tick, oldest first. Empty when nothing is due, so remote bodies still move. */
  takeInputs(localTick) {
    if (!this.pending.length) return [];
    const due = this.pending.filter((p) => p.at <= localTick);
    if (!due.length) return [];
    this.pending = this.pending.filter((p) => p.at > localTick);
    return due;
  }

  /** Poses are not lockstepped: each seat sends its own pose every `snapshotEvery` ticks, and a remote body
   * chases it. That is what absorbs the physics drift between two machines' Rapier runs. */
  notePose(relayTick, seat, pose) {
    this.poses.set(seat, { at: relayTick, pose });
  }

  poseOf(seat) {
    return this.poses.get(seat) || null;
  }

  /** Seats fill the lowest free index; a client past `maxPlayers` is turned away (no lobby, no waiting room). */
  claim() {
    for (let s = 0; s < this.cfg.maxPlayers; s++) if (!this.seats.includes(s)) return s;
    return -1;
  }

  join(seat) {
    if (!this.seats.includes(seat)) this.seats.push(seat);
    return this.seats.slice();
  }

  leave(seat) {
    this.seats = this.seats.filter((s) => s !== seat);
    this.poses.delete(seat);
    return this.seats.slice();
  }
}

/** Wire record for one seat's input on one tick. The array order is the protocol; keep the two in step. */
export function packInput(i) {
  return [i.mvx, i.mvy, i.jump ? 1 : 0, i.yaw, i.pitch];
}

export function unpackInput(a) {
  return { mvx: a[0], mvy: a[1], jump: !!a[2], yaw: a[3], pitch: a[4] };
}

/** A seat's pose: where it is, where it is going, which way it faces. */
export function packPose(p) {
  return [p.x, p.y, p.z, p.vx, p.vy, p.vz, p.yaw];
}

export function unpackPose(a) {
  return { x: a[0], y: a[1], z: a[2], vx: a[3], vy: a[4], vz: a[5], yaw: a[6] };
}

/**
 * The one node in the page that talks to the relay. It holds the `Stream`, opens the socket only when the page
 * arrives through the relay (`/?net=1`, which `net/relay.js` redirects `/` to), spawns a `Remote` body per other
 * seat and feeds each one its delayed input. With no `net=1` in the address — every `draum check`, `run` and
 * `playtest` — `sock` stays null and the game is single player, offline, exactly as it was.
 *
 * The relay's messages are `['c', tick]`, `['i', tick, seat, input]`, `['p', tick, seat, pose]`,
 * `['j', seat, seats, poses]` (about *me*, sent only to me), `['n', seat, seats, poses]` (about *another* seat, sent
 * to everyone else), `['l', seat, seats]`, `['x', why]`. `receive` is the same entry the socket uses, so a
 * playtest can drive a whole game with no server at all.
 */
export class Link extends Node3D {
  seat = -1;
  refused = '';
  hud = 'solo'; // the text shown in the HUD, kept readable by the playtests
  sock = null; // stays null for every offline run: check, run, see and playtest never open a socket

  ready() {
    this.stream = new Stream(net);
    this.peers = new Map(); // seat -> Remote body
    this.home = this.getParent();
    this.player = this.home.getNodeOrNull('Player');

    let query = '';
    try {
      query = window.location.search;
    } catch (e) {
      query = '';
    }
    if (/net=1/.test(query)) this.connect();
    else this.tree.ui.set('#seat', 'solo · offline'); // says which game it is on screen, instead of looking broken
  }

  connect() {
    const secure = window.location.protocol === 'https:' ? 'wss' : 'ws';
    // The socket is the hand-rolled netcode the person approved; the game's rules stay testable without it.
    const sock = new WebSocket(`${secure}://${window.location.host}${net.socketPath}`); // habit-ok: websocket
    sock.onmessage = (e) => this.receiveMsg(e.data);
    this.sock = sock;
  }

  physicsProcess(dt) {
    this.stream.advance(this.tree.tick);
    // The keys this player pressed this tick, taken once so the relay copy and the local body agree.
    this.mine = Input.getVector('left', 'right', 'forward', 'back');
    this.mineJump = Input.isActionJustPressed('jump');

    for (const due of this.stream.takeInputs(this.tree.tick)) {
      const peer = this.peers.get(due.seat);
      if (peer) peer.due = unpackInput(due.input);
    }
  }

  // After physics, so the pose sent is the one the body actually ended the tick in.
  process(dt) {
    if (!this.sock || this.sock.readyState !== 1 || this.seat < 0) return;
    const body = this.player;
    this.sock.send(JSON.stringify(['i', packInput({ mvx: this.mine.x, mvy: this.mine.y, jump: this.mineJump, yaw: body.yaw, pitch: body.pitch })]));
    if (this.tree.tick % net.snapshotEvery === 0) {
      this.sock.send(JSON.stringify(['p', packPose({ x: body.position.x, y: body.position.y, z: body.position.z, vx: body.velocity.x, vy: body.velocity.y, vz: body.velocity.z, yaw: body.yaw })]));
    }
  }

  receiveMsg(text) {
    let msg;
    try {
      msg = JSON.parse(text);
    } catch (e) {
      return;
    }
    this.receive(msg);
  }

  receive(msg) {
    if (!Array.isArray(msg) || !msg.length) return;
    const kind = msg[0];
    if (kind === 'c') this.stream.clock(msg[1], this.tree.tick);
    else if (kind === 'i') this.stream.queueInput(msg[1], msg[2], msg[3]);
    else if (kind === 'p') {
      this.stream.notePose(msg[1], msg[2], unpackPose(msg[3]));
      const peer = this.peers.get(msg[2]);
      if (peer) peer.setPose(unpackPose(msg[3]), this.stream.lag);
    } else if (kind === 'j') this.arrive(msg[1], msg[2], msg[3]);
    else if (kind === 'n') this.newcomer(msg[1], msg[2], msg[3]);
    else if (kind === 'l') this.depart(msg[1]);
    else if (kind === 'x') {
      this.refused = String(msg[1]); // the relay had no free seat: this page stays single player
      this.hud = `no seat · ${this.refused}`;
      this.tree.ui.set('#seat', this.hud);
    }
  }

  /** You are `seat`: the relay sends this one to the socket that just took a seat, and to nobody else. */
  arrive(seat, seats, poses) {
    if (this.seat >= 0 && this.seat !== seat) return; // a 'j' about someone else: never adopt another seat
    if (this.seat < 0) this.takeSeat(seat); // first join only: this is the moment my seat number becomes known
    this.seat = seat;
    this.stream.join(seat);
    for (const row of poses) if (row[0] !== seat && row[1]) this.spawn(row[0], unpackPose(row[1]));
    // Aboard but not described yet: it has never sent a pose, so start it at its own spawn.
    for (const s of seats) if (s !== seat && !this.peers.has(s)) this.spawn(s, null);
    this.readout();
  }

  /** Another seat joined while you were already aboard: that seat is a body, and it is never you. */
  newcomer(seat, seats, poses) {
    if (seat === this.seat) return;
    const row = poses.find((p) => p[0] === seat);
    this.spawn(seat, row && row[1] ? unpackPose(row[1]) : null);
    this.readout();
  }

  /** The HUD line that answers, from inside the page, "am I in the same game as my friend?" */
  readout() {
    const others = this.peers.size;
    this.hud = this.seat < 0 ? 'no seat yet' : `seat ${this.seat} · ${others} other${others === 1 ? '' : 's'} aboard`;
    this.tree.ui.set('#seat', this.hud);
  }

  /** The corner `data/arena.js` assigns a seat. The scene cannot know which seat a browser got, so the link places
   * both sides: every page used to spawn its local player at `spawns[0]`, which is the other half of "I cannot see
   * the other player" - two seats in one corner means one capsule around each camera. */
  corner(seat) {
    return spawns[((seat % spawns.length) + spawns.length) % spawns.length];
  }

  /** Move my own body into my seat's corner, facing the middle of the arena. */
  takeSeat(seat) {
    const home = this.corner(seat);
    if (!home || !this.player) return;
    this.player.position.set(home.pos[0], home.pos[1], home.pos[2]);
    this.player.yaw = home.yaw; // only until the mouse moves, so the first view is down the arena, not into a wall
  }

  /** Peers are made with `new`, not `node()`: a `node()` call outside a scene file stays an unbuilt spec. */
  spawn(seat, pose) {
    // Never a body for your own seat: that is the ghost copy that hid the other player, standing with its capsule
    // around the local camera. And never a second body for one seat.
    if (seat === this.seat || this.peers.has(seat)) return null;

    const body = new Remote();
    body.name = `Seat${seat}`;
    body.seat = seat;
    // `position` is a read-only Vector3 on a live node, so it is set, not replaced. A seat with no pose yet is new
    // aboard and starts at its own corner, facing the middle, until its first snapshot arrives.
    const at = pose ? [pose.x, pose.y, pose.z] : this.corner(seat).pos;
    body.position.set(at[0], at[1], at[2]);
    if (pose) body.setPose(pose, 0);
    else body.yaw = this.corner(seat).yaw;
    this.addChild(body); // body.ready() runs here, and makes its own capsule shape and placeholder skin
    this.peers.set(seat, body);
    return body;
  }

  depart(seat) {
    const body = this.peers.get(seat);
    if (body) {
      body.queueFree();
      this.peers.delete(seat);
    }
    this.stream.leave(seat);
    if (seat === this.seat) this.seat = -1; // our own seat went: the relay closed this page
    this.readout();
  }
}
