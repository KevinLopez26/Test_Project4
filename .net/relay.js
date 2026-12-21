/**
 * The server for Parry Arena 2's one shared game: one link, no rooms, no lobby.
 * Node built-ins only (`node:http`, `node:crypto`, `node:fs`, `node:path`, `node:url`) - no npm `ws`.
 * Run it: `node .net/relay.js` (optional second argument = the folder to serve, default `dist/`).
 * In `.net/`, not `net/`, on purpose (person, 2026-12-21): draum lints every `.js` in the folder it builds and its
 * import allowlist cannot take `node:*`, so a file named in the game's own folder made `draum check` fail and, worse,
 * `draum build` refuse to write `dist/` at all — which is the folder this relay serves. The checker skips dot-folders,
 * so this file is invisible to draum and the game's gates are clean; `net/README.md` (plain text, never linted) is the
 * human-facing home for the instructions.
 *
 * The relay owns the clock. Every number on the wire is stamped with the relay's own tick, never with
 * the tick a client believed it was at, so all seats agree about when something happened.
 *
 * Wire protocol (JSON arrays; `scripts/net.js` and this file are the only two readers):
 *   client -> relay   ['h']                            hello, asks for a stamp to bind the two clocks with
 *                     ['i', [mvx,mvy,jump,yaw,pitch]]  this seat's input for this tick
 *                     ['p', [x,y,z,vx,vy,vz,yaw]]      this seat's pose snapshot
 *   relay -> client   ['c', tick]                        the relay's tick
 *                     ['i', tick, seat, packed]        another seat's input (never back to its owner)
 *                     ['p', tick, seat, packed]        another seat's pose (never to its owner)
 *                     ['j', seat, seats, poses]        someone joined: my seat, who is aboard, where they are
 *                     ['l', seat, seats]               someone left
 *                     ['x', 'full']                    no seat free, this client is turned away
 * A seat is whichever socket sent the message, so a client cannot claim someone else's seat.
 */
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { net } from '../data/net.js';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'; // RFC 1006 constant the handshake needs
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ico': 'image/x-icon',
};

/* ---------- websocket framing (RFC 1006), so the relay needs no third-party socket library ---------- */

/** Server -> client frames are unmasked; one frame per message is enough for both sides. */
function frame(op, body) {
  const n = body.length;
  const head = n < 126 ? Buffer.alloc(2) : Buffer.alloc(4);
  head[0] = 0x80 | op;
  if (n < 126) head[1] = n;
  else { head[1] = 126; head.writeUInt16BE(n, 2); }
  return Buffer.concat([head, body]);
}

function textFrame(msg) {
  return frame(1, Buffer.from(JSON.stringify(msg), 'utf8'));
}

/** Browsers mask client -> server frames, so reading means unmasking with the frame's own 4-byte key. */
class Reader {
  constructor(onText, onPing, onClose) {
    this.buf = Buffer.alloc(0);
    this.onText = onText;
    this.onPing = onPing;
    this.onClose = onClose;
  }

  push(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    for (;;) {
      const b = this.buf;
      if (b.length < 2) return;
      const masked = (b[1] & 0x80) !== 0;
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
      const keyLen = masked ? 4 : 0;
      if (b.length < at + keyLen + len) return; // half a frame: wait for the next TCP chunk
      const pay = b.slice(at + keyLen, at + keyLen + len);
      if (masked) for (let i = 0; i < pay.length; i++) pay[i] ^= b[at + (i & 3)];
      this.buf = b.slice(at + keyLen + len);
      const op = b[0] & 0x0f;
      if (op === 1 || op === 0) this.onText(pay.toString('utf8'));
      else if (op === 9) this.onPing(pay);
      else if (op === 8) this.onClose();
    }
  }
}

/* ---------- one client socket ---------- */

class Client {
  constructor(socket, relay) {
    this.sock = socket;
    this.seat = -1; // the relay assigns it and says so in the 'j' message
    this.reader = new Reader(
      (text) => relay.handle(this, text),
      (pay) => socket.write(frame(0x0a, pay)), // pong
      () => socket.end(),
    );
    socket.on('data', (chunk) => this.reader.push(chunk));
    socket.on('error', () => socket.destroy());
  }

  send(msg) {
    try {
      this.sock.write(textFrame(msg));
    } catch (e) {
      /* the socket is already gone; the tick clock skips dead seats */
    }
  }
}

/* ---------- the relay ---------- */

export class Relay {
  constructor(cfg = net, root = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')) {
    this.cfg = cfg;
    this.root = resolve(root);
    this.tick = 0; // counts from process start; a late joiner maps onto it once, then follows it
    this.seats = []; // index = seat number, entry = Client or undefined
    this.poses = new Map(); // seat -> packed pose, latest seen; used to seed a late joiner
    this.server = createServer((req, res) => this.serve(req, res));
    this.server.on('upgrade', (req, socket) => this.upgrade(req, socket));
    this.clock = null;
  }

  /** The page and the socket come from one port, so friends only ever get one URL. */
  serve(req, res) {
    const clean = req.url.split('?')[0];
    if (clean !== '/' && clean !== '/index.html') {
      this.file(join(this.root, clean), res);
      return;
    }
    if (!/[?&]net=1/.test(req.url)) { // the link opens in net mode, offline play stays opt-out
      res.writeHead(302, { location: '/?net=1' });
      res.end();
      return;
    }
    this.file(join(this.root, 'index.html'), res);
  }

  file(target, res) {
    const full = resolve(target);
    if (!full.startsWith(this.root + sep)) {
      res.writeHead(403);
      res.end();
      return;
    }
    const type = TYPES[extname(full)] || 'application/octet-stream';
    const stream = createReadStream(full);
    stream.on('error', () => {
      res.writeHead(404);
      res.end();
    });
    stream.on('open', () => res.writeHead(200, { 'content-type': type }));
    stream.pipe(res);
  }

  upgrade(req, socket) {
    const path = (req.url || '').split('?')[0];
    if (path !== this.cfg.socketPath) {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }
    const key = req.headers['sec-websocket-key']; // node keeps the hyphenated header name, not underscores
    if (!key) {
      socket.destroy();
      return;
    }
    const accept = createHash('sha1').update(key + GUID).digest('base64');
    socket.write('HTTP/1.1 101 Upgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const client = new Client(socket, this);
    const seat = this.freeSeat();
    if (seat < 0) {
      client.send(['x', 'full']);
      socket.end();
      return;
    }
    client.seat = seat;
    this.seats[seat] = client;
    socket.on('close', () => this.vacate(client));
    this.tell(null, ['j', seat, this.aboard(), this.aboard().map((s) => [s, this.poses.get(s) || null])]);
  }

  freeSeat() {
    for (let s = 0; s < this.cfg.maxPlayers; s++) if (!this.seats[s]) return s;
    return -1;
  }

  aboard() {
    return this.seats.map((c, s) => (c ? s : -1)).filter((s) => s >= 0);
  }

  handle(client, text) {
    let msg;
    try {
      msg = JSON.parse(text);
    } catch (e) {
      return;
    }
    if (!Array.isArray(msg) || client.seat < 0) return;
    if (msg[0] === 'h') client.send(['c', this.tick]); // a stamp this client can pair with its own tick
    else if (msg[0] === 'i') this.tell(client, ['i', this.tick, client.seat, msg[1]]);
    else if (msg[0] === 'p') {
      this.poses.set(client.seat, msg[1]);
      this.tell(client, ['p', this.tick, client.seat, msg[1]]);
    }
  }

  /** Broadcast, re-stamped with the relay's tick, skipping the sender: a seat drives itself locally
   * and only ever hears about the other seats. */
  tell(skip, msg) {
    for (const c of this.seats) if (c && c !== skip) c.send(msg);
  }

  /** A seat that hangs up is freed for the next friend who connects. */
  vacate(client) {
    if (this.seats[client.seat] !== client) return;
    const seat = client.seat;
    this.seats[seat] = undefined;
    this.poses.delete(seat);
    this.tell(null, ['l', seat, this.aboard()]);
  }

  async listen(port = this.cfg.port) {
    const used = await new Promise((done) => this.server.listen(port, () => done(this.server.address().port)));
    this.clock = setInterval(() => {
      this.tick++;
      for (const c of this.seats) if (c) c.send(['c', this.tick]);
    }, 1000 / this.cfg.tickRate);
    return used;
  }

  close() {
    if (this.clock) clearInterval(this.clock);
    for (const c of this.seats) if (c) c.sock.destroy();
    this.seats = [];
    this.poses.clear();
    this.server.close();
  }
}

if (pathToFileURL(process.argv[1] || '').href === import.meta.url) {
  const relay = new Relay(net, process.argv[2] || undefined);
  relay.listen().then((port) => {
    console.log(`relay on http://localhost:${port}${net.socketPath} - ${net.tickRate} ticks/s, ` +
      `${net.maxPlayers} seats, serving ${relay.root}`);
  });
  process.on('SIGINT', () => process.exit(0));
}
