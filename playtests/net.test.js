import { test } from 'draum/test';
import { net } from '../data/net.js';
import { Stream, packInput, unpackInput, packPose, unpackPose } from '../scripts/net.js';

/** No socket, no browser: the whole point is that these rules run under `draum playtest`. */

test('two clients that joined at different times map the same ticks', async (t) => {
  const early = new Stream(net);
  const late = new Stream(net);
  early.clock(1000, 0); // the relay has been counting for a while; this page loaded now
  late.clock(1000, 0);

  const a = [];
  const b = [];
  for (let tick = 1000; tick < 1020; tick++) {
    const input = { mvx: (tick % 3) - 1, mvy: 1, jump: tick === 1005, yaw: tick * 0.01, pitch: 0 };
    early.queueInput(tick, 2, input);
    late.queueInput(tick, 2, input);
    early.advance(tick - 1000);
    late.advance(tick - 1000);
    a.push(early.takeInputs(tick - 1000).map((p) => p.at));
    b.push(late.takeInputs(tick - 1000).map((p) => p.at));
  }

  t.log('first three due-ticks', a.filter((x) => x.length)[0]);
  t.expect(b).toEqual(a);
  t.expect(a.some((x) => x.length)).toBeTruthy();
});

test("another seat's input lands inputDelay ticks late", async (t) => {
  const s = new Stream(net);
  s.clock(500, 40);
  const due = [];
  for (let local = 40; local < 40 + net.inputDelay + 3; local++) {
    if (local === 40) t.expect(s.queueInput(500, 1, { mvx: 1, mvy: 0, jump: false, yaw: 0, pitch: 0 })).toBeTruthy();
    s.advance(local);
    due.push(s.takeInputs(local).length);
  }

  t.log('due per tick', due.join(','));
  t.expect(due.slice(0, net.inputDelay)).toEqual(Array(net.inputDelay).fill(0));
  t.expect(due[net.inputDelay]).toBe(1);
});

test('an input that arrives after its moment is dropped, not rewound', async (t) => {
  const s = new Stream(net);
  s.clock(100, 10);
  for (let local = 10; local < 40; local++) s.advance(local);

  t.expect(s.queueInput(101, 1, { mvx: 1, mvy: 1, jump: false, yaw: 0, pitch: 0 })).toBeFalsy();
  t.expect(s.droppedLate).toBe(1);
  t.expect(s.pending.length).toBe(0);
});

test('the game takes maxPlayers seats and no more, and a leave frees one', async (t) => {
  const s = new Stream(net);
  const claimed = [];
  for (let n = 0; n < net.maxPlayers + 1; n++) {
    const seat = s.claim();
    claimed.push(seat);
    if (seat >= 0) s.join(seat);
  }
  const joined = s.seats.slice();

  t.log('seats', joined.join(','), '· fifth client gets', claimed[net.maxPlayers]);
  t.expect(claimed).toEqual([0, 1, 2, 3, -1]);
  t.expect(joined).toEqual([0, 1, 2, 3]);
  t.expect(s.leave(1)).toEqual([0, 2, 3]);
  t.expect(s.claim()).toBe(1);
});

test('input and pose records survive a wire round trip', async (t) => {
  const input = { mvx: -1, mvy: 0.5, jump: true, yaw: -2.36, pitch: 0.4 };
  const pose = { x: -10, y: 0.82, z: -10, vx: 3.2, vy: 0, vz: -1.7, yaw: 2.36 };

  t.expect(unpackInput(packInput(input))).toEqual(input);
  t.expect(unpackPose(packPose(pose))).toEqual(pose);
  t.expect(packInput(input).length).toBe(5);
  t.expect(packPose(pose).length).toBe(7);
});

test('a late joiner is told where everyone already is', async (t) => {
  const host = new Stream(net);
  host.clock(600, 0);
  host.join(0);
  for (let local = 0; local < 30; local++) {
    host.advance(local);
    if (local % net.snapshotEvery === 0) {
      host.notePose(600 + local, 0, { x: -10 + local * 0.1, y: 0.82, z: -10, vx: 0, vy: 0, vz: 0, yaw: 0 });
    }
  }

  const joiner = new Stream(net);
  const pose = host.poseOf(0);
  joiner.clock(629, 0);
  joiner.notePose(629, 0, pose.pose);

  t.log('seat 0 pose at join', pose.pose.x.toFixed(2), '· at relay tick', pose.at);
  t.expect(joiner.poseOf(0).pose).toEqual(pose.pose);
  t.expect(pose.at).toBe(620); // the newest snapshot, not the sim's last tick
});
