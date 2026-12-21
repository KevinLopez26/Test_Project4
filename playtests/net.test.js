import { test } from 'draum/test';
import { net } from '../data/net.js';
import { Stream, packInput, unpackInput, packPose, unpackPose } from '../scripts/net.js';
import { spawns } from '../data/arena.js';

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

/** The same rules again, now through the node the scene makes. `receive` is the entry the socket uses, so these
 * tests a whole game with no server, no browser socket and no tunnel. */

test('offline, the net node opens no socket and makes no peers', async (t) => {
  const link = t.find('Net');
  t.expect(link.sock).toBeNull();
  t.expect(link.seat).toBe(-1);
  t.expect(link.peers.size).toBe(0);
});

test('a peer walks on an input that arrives inputDelay ticks late', async (t) => {
  const link = t.find('Net');
  link.receive(['c', 100]); // the relay's clock, against this page's tick
  link.receive(['j', 0, [0, 1], [[1, packPose({ x: 4, y: 0.8, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 })]]]);

  const peer = link.peers.get(1);
  t.expect(peer).toBeTruthy();
  await t.ticks(1);
  t.log('joiner seeded at x', peer.position.x.toFixed(2));
  t.expect(Math.abs(peer.position.x - 4)).toBeLessThan(0.01);

  link.receive(['i', 101, 1, packInput({ mvx: 1, mvy: 0, jump: false, yaw: 0, pitch: 0 })]);
  const speeds = [];
  for (let n = 0; n < net.inputDelay + 3; n++) {
    await t.ticks(1);
    speeds.push(peer.velocity.x);
  }
  t.log('peer speed per tick', speeds.map((v) => v.toFixed(1)).join(','));
  t.expect(speeds.slice(0, net.inputDelay)).toEqual(Array(net.inputDelay).fill(0));
  t.expect(speeds[net.inputDelay]).toBeGreaterThan(0);
});

test('a pose past teleportPast snaps, a nearer one is leaned toward', async (t) => {
  const link = t.find('Net');
  link.receive(['c', 200]);
  link.receive(['j', 0, [0, 2], [[2, packPose({ x: 0, y: 0.8, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 })]]]);

  const peer = link.peers.get(2);
  t.expect(peer.position.x).toBe(0); // seeded where its join said it was

  // y 0.8 is where a 1.6 m capsule rests on the floor, so only x is off once the peer settles.
  link.receive(['p', 260, 2, packPose({ x: 14, y: 0.8, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 })]);
  await t.ticks(1);
  t.log('after a 14 m pose', peer.position.x.toFixed(2));
  t.expect(Math.abs(peer.position.x - 14)).toBeLessThan(0.05); // snapped there rather than walked

  link.receive(['p', 280, 2, packPose({ x: 15.5, y: 0.8, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 })]);
  await t.ticks(1);
  t.log('after a 1.5 m pose', peer.position.x.toFixed(2));
  t.expect(peer.position.x).toBeGreaterThan(14);
  t.expect(peer.position.x).toBeLessThan(15.5); // leaned part of the way, not snapped
});

test("a seat that hangs up retires its body, and the game still runs alone", async (t) => {
  const link = t.find('Net');
  link.receive(['c', 300]);
  link.receive(['j', 0, [0, 3], [[3, packPose({ x: -4, y: 0.8, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0 })]]]);
  t.expect(link.peers.has(3)).toBeTruthy();

  link.receive(['l', 3, [0]]);
  await t.ticks(1);
  t.expect(link.peers.has(3)).toBeFalsy();
  t.expect(t.tree.find('Seat3')).toBeNull();

  link.receive(['x', 'full']);
  t.expect(link.refused).toBe('full'); // a fifth client through the same relay is turned away, not crashed
  await t.ticks(2);
  t.expect(t.tree.ended).toBeNull();
});

test('each seat gets its own corner, and no body is ever made for my own seat', async (t) => {
  const link = t.find('Net');
  const me = t.find('Player');
  link.receive(['l', 0, [0]]); // draum gives every test a fresh page, so seat is already -1: this only proves that
    // leaving a seat nobody holds is harmless
  t.expect(link.seat).toBe(-1);

  link.receive(['c', 400]);
  link.receive(['j', 2, [2, 3], []]); // this page drew seat 2; seat 3 is aboard and has never sent a pose
  t.log('local player moved to', `${me.position.x.toFixed(1)},${me.position.z.toFixed(1)}`, '· seat 2 corner is', `${spawns[2].pos[0]},${spawns[2].pos[2]}`);
  t.expect(Math.abs(me.position.x - spawns[2].pos[0])).toBeLessThan(0.01);
  t.expect(Math.abs(me.position.z - spawns[2].pos[2])).toBeLessThan(0.01);
  t.expect(me.yaw).toBe(spawns[2].yaw);

  const peer = link.peers.get(3);
  t.expect(peer).toBeTruthy();
  t.log('a seat with no pose yet starts at', `${peer.position.x.toFixed(1)},${peer.position.z.toFixed(1)}`);
  t.expect(Math.abs(peer.position.x - spawns[3].pos[0])).toBeLessThan(0.01); // its own corner, not the one I am in
  t.expect(Math.abs(peer.position.z - spawns[3].pos[2])).toBeLessThan(0.01);
  t.expect(t.tree.find('Seat2')).toBeNull(); // a body for my own seat is the ghost that hid the other player
  t.log('hud says', link.hud);
  t.expect(link.hud).toBe('seat 2 · 1 other aboard'); // the page can say, out loud, whether a friend is aboard

  link.receive(['j', 0, [0, 2, 3], [[0, null]]]); // a 'j' about someone else must not steal my seat
  t.expect(link.seat).toBe(2);
  t.expect(link.peers.has(0)).toBeFalsy();

  link.receive(['n', 0, [0, 2, 3], [[0, null]]]); // the same news, sent the way the relay now sends it
  t.expect(link.peers.has(0)).toBeTruthy();
  t.expect(t.tree.find('Seat0')).toBeTruthy();
  t.expect(link.hud).toBe('seat 2 · 2 others aboard'); // and it counts them as they arrive
  await t.ticks(1);
  t.expect(t.tree.ended).toBeNull();
});
