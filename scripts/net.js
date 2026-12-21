import { net } from '../data/net.js';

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
