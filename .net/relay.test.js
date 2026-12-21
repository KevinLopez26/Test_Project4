/**
 * Proves the transport: three seats over a real socket see the same ticks, that nobody hears its own input
 * echoed back, and that a join message only ever names the seat it belongs to. Run with:  node .net/relay.test.js
 * The client here is hand-written from the RFC (`node:net`, masked frames), not the global `WebSocket`: node's
 * client refuses to connect unless the server negotiates `permessage-deflate`, which this relay declines. Sharing
 * the relay's framing code could not catch a framing bug, so re-implementing it in the test is deliberate.
 */
import assert from 'node:assert';
import { setTimeout as sleep } from 'node:timers/promises';
import { connect } from 'node:net';
import { randomBytes, createHash } from 'node:crypto';
import { Relay } from './relay.js';
import { net } from '../data/net.js';

const relay = new Relay(net, import.meta.dirname);
const peers = {};
let failures = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ok ${name}`);
  } catch (e) {
    failures++;
    console.log(`  FAIL ${name}\n    ${e.message}`);
  }
}

class Sock {
  constructor(port) {
    this.seat = null;
    this.ticks = [];
    this.inputs = [];
    this.joins = [];
    this.newseats = []; // 'n': another seat came aboard, this socket is not it
    this.leaves = [];
    this.rejected = null;
    this.fault = null; // a bad handshake is recorded, not thrown out of a socket handler
    this.buf = Buffer.alloc(0);
    this.body = ''; // bytes of the handshake response, up to the header end
    this.alive = false;
    this.closed = new Promise((done) => {
      this.doneClose = done;
    });
    const key = randomBytes(16).toString('base64');
    this.key = key;
    const sock = connect(port, '127.0.0.1', () => {
      sock.write(`GET /ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
        `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
    });
    this.sock = sock;
    sock.on('data', (chunk) => this.ingest(chunk));
    sock.on('error', () => this.finish());
    sock.on('close', () => this.finish()); // destroy() emits 'close', not 'end'
    this.opened = new Promise((done) => {
      this.doneOpen = done;
    });
  }

  /** Handshake response, then frames. Kept separate from the relay's own reader on purpose. */
  ingest(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    if (!this.alive) {
      const end = this.buf.indexOf('\r\n\r\n');
      if (end < 0) return;
      const head = this.buf.slice(0, end).toString('latin1');
      const lines = head.split('\r\n');
      if (!/^HTTP\/1\.1 101/.test(lines[0])) this.fault = `status line: ${lines[0]}`;
      // Chrome and Edge need both headers below. curl and `node:net` do not, which is how the old handshake —
      // `HTTP/1.1 101 Upgrade: websocket`, i.e. the upgrade written into the status line where a reason phrase goes
      // — passed this harness while every real browser tab failed to connect.
      else if (!/^upgrade:\s*websocket$/im.test(head)) this.fault = `no 'Upgrade: websocket' header: ${head}`;
      else if (!/^connection:\s*upgrade$/im.test(head)) this.fault = `no 'Connection: Upgrade' header: ${head}`;
      const want = acceptFor(this.key);
      const got = /sec-websocket-accept:\s*(\S+)/i.exec(head);
      if (!got || got[1] !== want) this.fault = `accept: got ${got && got[1]} want ${want}`; // base64 is case-sensitive
      this.alive = true;
      this.buf = this.buf.slice(end + 4);
      this.doneOpen('open');
    }
    this.frames();
  }

  frames() {
    for (;;) {
      const b = this.buf;
      if (b.length < 2) return;
      const op = b[0] & 0x0f;
      let len = b[1] & 0x7f;
      let at = 2;
      if (len === 126) {
        if (b.length < 4) return;
        len = b.readUInt16BE(2);
        at = 4;
      } else if (len === 127) {
        if (b.length < 6) return;
        len = b.readUInt32BE(2);
        at = 6;
      }
      if (b.length < at + len) return;
      const pay = b.slice(at, at + len);
      this.buf = b.slice(at + len);
      if (op === 1) this.route(pay.toString('utf8'));
    }
  }

  route(text) {
    const msg = JSON.parse(text);
    if (msg[0] === 'c') this.ticks.push(msg[1]);
    else if (msg[0] === 'j') {
      this.joins.push(msg);
      this.seat = msg[1]; // 'j' is the only message that names this socket's own seat, and it arrives once
    } else if (msg[0] === 'n') this.newseats.push(msg); // 'n' is about another seat, and never about me
    else if (msg[0] === 'i') this.inputs.push(msg);
    else if (msg[0] === 'l') this.leaves.push(msg);
    else if (msg[0] === 'x') this.rejected = msg[1];
  }

  /** Client -> server frames are masked, exactly as a browser sends them. */
  say(msg) {
    const body = Buffer.from(JSON.stringify(msg), 'utf8');
    const key = randomBytes(4);
    const pay = Buffer.from(body);
    for (let i = 0; i < pay.length; i++) pay[i] ^= key[i & 3];
    const short = pay.length < 126;
    const head = short ? Buffer.alloc(2) : Buffer.alloc(4);
    head[0] = 0x81; // masked, text
    if (short) head[1] = 0x80 | pay.length;
    else {
      head[1] = 0x80 | 126;
      head.writeUInt16BE(pay.length, 2);
    }
    this.sock.write(Buffer.concat([head, key, pay]));
  }

  unique() {
    return [...new Set(this.ticks)];
  }

  quit() {
    this.alive = false;
    this.sock.destroy();
  }

  finish() {
    this.alive = false;
    this.doneClose('closed'); // a promise settles once, so end+close is harmless
  }
}

/** The RFC's own accept hash, computed here rather than trusted from the relay. */
function acceptFor(key) {
  return createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
}

async function main() {
  const port = await relay.listen(0); // a free port, so this never clashes with a running relay

  await test('three seats get three different seats, 0..2', async () => {
    for (const name of ['a', 'b', 'c']) peers[name] = new Sock(port);
    await Promise.all([peers.a.opened, peers.b.opened, peers.c.opened]);
    await sleep(120);
    for (const name of ['a', 'b', 'c']) assert.strictEqual(peers[name].fault, null, `${name} handshake`);
    assert.deepEqual([peers.a.seat, peers.b.seat, peers.c.seat].sort(), [0, 1, 2]);
  });

  await test("a join names one seat: 'j' only to that seat, 'n' to every other seat", async () => {
    // One join message broadcast to everyone (the "I cannot see the other player" bug) handed an already-seated
    // browser a stranger's seat number, and it then built a body for its own seat: a capsule around its own camera.
    const order = ['a', 'b', 'c']; // they joined in this order, so a seat can only hear 'n' about later arrivals
    for (let i = 0; i < order.length; i++) {
      const p = peers[order[i]];
      assert.strictEqual(p.joins.length, 1, `${order[i]} heard ${p.joins.length} messages about its own seat`);
      assert.strictEqual(p.joins[0][1], p.seat, `${order[i]} was handed a stranger's seat number`);
      const want = order.slice(i + 1).map((o) => peers[o].seat).sort();
      assert.deepEqual(p.newseats.map((m) => m[1]).sort(), want, `${order[i]} heard 'n' about the wrong seats`);
    }
  });

  await test('all three see the same relay ticks, one per tick, no gaps', async () => {
    for (const p of Object.values(peers)) p.say(['h']);
    await sleep(700); // ~40 relay ticks
    assert.strictEqual(Object.keys(peers).length, 3, 'the three seats are not all here');
    for (const name of ['a', 'b', 'c']) {
      const seen = peers[name].unique();
      assert.ok(seen.length > 25, `${name} heard ${seen.length} stamps`);
      for (let i = 1; i < seen.length; i++) assert.strictEqual(seen[i], seen[i - 1] + 1, `${name} gap at ${i}`);
    }
    const lo = Math.max(...['a', 'b', 'c'].map((n) => peers[n].unique()[0]));
    const hi = Math.min(...['a', 'b', 'c'].map((n) => peers[n].unique().at(-1)));
    assert.ok(hi - lo > 20, `window too small: ${lo}..${hi}`);
    for (const name of ['a', 'b', 'c']) {
      const seen = new Set(peers[name].unique());
      for (let t = lo; t <= hi; t++) assert.ok(seen.has(t), `${name} missed tick ${t}`);
    }
    console.log(`    ticks ${lo}..${hi} (${hi - lo + 1} of them) heard by all three seats`);
  });

  await test("a seat's input reaches the other two and never its own socket", async () => {
    for (const p of Object.values(peers)) p.inputs.length = 0;
    peers.a.say(['i', [1, 0, 1, 0.4, -0.2]]);
    await sleep(150);
    for (const name of ['a', 'b', 'c']) {
      const own = peers[name].inputs.filter((m) => m[2] === peers.a.seat);
      if (name === 'a') assert.strictEqual(own.length, 0, 'seat a heard its own input');
      else {
        assert.strictEqual(own.length, 1, `${name} heard ${own.length} copies`);
        assert.deepEqual(own[0][3], [1, 0, 1, 0.4, -0.2], `${name} payload`);
        assert.ok(own[0][1] >= 0 && own[0][1] <= relay.tick, `${name} tick is not the relay clock`);
      }
    }
  });

  await test('a late joiner is told where everyone already is', async () => {
    const pose = [-8, 1, -10, 0.5, 0, 0, 0.79];
    peers.a.say(['p', pose]);
    await sleep(60);
    peers.late = new Sock(port);
    await peers.late.opened;
    await sleep(120);
    assert.strictEqual(peers.late.seat, 3, `seat ${peers.late.seat}`);
    const seeded = new Map(peers.late.joins[0][3]);
    assert.deepEqual(seeded.get(peers.a.seat), pose, 'seed pose');
    for (const name of ['a', 'b', 'c']) {
      const named = peers[name].newseats.map((m) => m[1]);
      assert.ok(named.includes(peers.late.seat), `${name} never heard that seat 3 came aboard`);
      assert.ok(!named.includes(peers[name].seat), `${name} heard 'n' about its own seat`);
    }
    assert.ok(!peers.late.newseats.some((m) => m[1] === peers.late.seat), 'the joiner was also told about itself');
    console.log(`    seat 3 joined already knowing seat ${peers.a.seat}'s pose`);
  });

  await test('a fifth client is turned away, and a hang-up frees its seat for the next one', async () => {
    const fifth = new Sock(port);
    await sleep(200);
    assert.strictEqual(fifth.rejected, 'full', `rejected with ${fifth.rejected}`);
    assert.strictEqual(await Promise.race([fifth.closed, sleep(500).then(() => 'still open')]), 'closed',
      'the turned-away socket was left open');
    peers.b.quit();
    await peers.b.closed;
    await sleep(120);
    for (const name of ['a', 'c', 'late']) {
      assert.ok(peers[name].leaves.some((m) => m[1] === peers.b.seat), `${name} never heard the leave`);
    }
    peers.next = new Sock(port);
    await sleep(200);
    assert.strictEqual(peers.next.seat, peers.b.seat, `freed seat was ${peers.next.seat}`);
  });

  await test('the link opens in net mode, and a path outside the served folder is refused', async () => {
    const hit = await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual' });
    assert.strictEqual(hit.status, 302, `status ${hit.status}`);
    assert.strictEqual(hit.headers.get('location'), '/?net=1');
    const miss = await fetch(`http://127.0.0.1:${port}/../etc/passwd`);
    assert.strictEqual(miss.status, 404, `status ${miss.status}`);
  });

  for (const p of Object.values(peers)) p.quit();
  relay.close();
  console.log(`\n${failures ? `${failures} failed` : 'all passed'} (relay reached tick ${relay.tick})`);
  process.exit(failures ? 1 : 0);
}

main();
