import { CharacterBody3D, CollisionShape3D, MeshInstance3D } from 'draum';
import { net } from '../data/net.js';
import { run, jump } from '../data/movement.js';

/**
 * Another seat's body, as seen from this machine. Nothing here is local: it walks on an input record that reached
 * this page `net.inputDelay` ticks ago, and every `net.snapshotEvery` ticks its owner says where it really got to,
 * which this body then chases. Chasing rather than copying is what hides the drift between two machines' Rapier runs
 * — the local player's own body is never touched by any of this.
 *
 * The movement math repeats scripts/player.js on purpose: pulling it into one shared script would mean a 4th file
 * for this task, and any mistake it makes is bounded by the chase below, which re-corrects every snapshot.
 */
export class Remote extends CharacterBody3D {
  seat = -1;
  yaw = 0;
  jumpsUsed = 0;
  airTime = 0;
  radius = 0.4; // same capsule as the local player's, so peers take the same gaps
  bodyHeight = 1.6;

  constructor() {
    super();
    // Shape and skin are built here, before the body enters: a CharacterBody3D that enters without a CollisionShape3D
    // child collides with nothing and falls through the floor, and a MeshInstance3D that enters without a mesh throws.
    // Class fields are already set at this point; a scene prop lands after the constructor, so ready() re-applies them.
    this.shape = new CollisionShape3D();
    this.shape.shape = 'capsule';
    this.shape.radius = this.radius;
    this.shape.height = this.bodyHeight;
    this.addChild(this.shape);

    // Primitive placeholder body, same note as the arena's walls: the art repo replaces it in the rig pass.
    this.skin = new MeshInstance3D();
    this.skin.mesh = { shape: 'capsule', radius: this.radius, height: this.bodyHeight };
    this.skin.material = { color: peerColor, roughness: 0.5 };
    this.addChild(this.skin);
  }

  ready() {
    this.shape.radius = this.radius;
    this.shape.height = this.bodyHeight;
    this.skin.mesh = { shape: 'capsule', radius: this.radius, height: this.bodyHeight };
    this.skin.material = { color: peerColor, roughness: 0.5 };

    this.mvx = 0; // the input this body is walking on; a record arrives every tick from the relay
    this.mvy = 0;
    this.snapshot = null; // the latest pose its owner sent
    this.snapAge = 0; // how many relay ticks ago that pose was true
    this.due = null; // set by the net node before this body's own tick runs
  }

  /** Where the owner says it is. `age` is how long that truth is stale, so it is projected forward before chasing. */
  setPose(pose, age = 0) {
    this.snapshot = pose;
    this.snapAge = age;
  }

  physicsProcess(dt) {
    const got = this.due;
    this.due = null;
    if (got) {
      this.mvx = got.mvx;
      this.mvy = got.mvy;
      this.yaw = got.yaw;
    }

    const onFloor = this.isOnFloor();
    const steer = onFloor ? 1 : run.airControl;
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    this.velocity.x = (c * this.mvx + s * this.mvy) * run.speed * steer;
    this.velocity.z = (-s * this.mvx + c * this.mvy) * run.speed * steer;

    if (onFloor) {
      this.jumpsUsed = 0;
      this.airTime = 0;
    } else {
      this.airTime += dt;
    }
    if (got && got.jump) {
      if (this.jumpsUsed === 0) this.velocity.y = jump.impulse;
      else if (this.jumpsUsed < jump.maxJumps && this.airTime <= jump.airWindow) this.velocity.y = jump.doubleImpulse;
      this.jumpsUsed += 1;
    }
    if (!onFloor) this.velocity.y += this.tree.gravity * dt;
    this.moveAndSlide();
    this.rotation.y = this.yaw;
  }

  /** Pull toward the truth. Under `teleportPast` metres it is a lean; further than that the owner teleported or
   * this client stalled, and snapping is cheaper than running through the wall on the way there. */
  process(dt) {
    const p = this.snapshot;
    if (!p) return;

    const ahead = this.snapAge / net.tickRate;
    const dx = p.x + p.vx * ahead - this.position.x;
    const dy = p.y + p.vy * ahead - this.position.y;
    const dz = p.z + p.vz * ahead - this.position.z;
    const off = Math.sqrt(dx * dx + dy * dy + dz * dz);

    if (off > net.teleportPast) {
      this.position.set(p.x + p.vx * ahead, p.y + p.vy * ahead, p.z + p.vz * ahead);
      this.velocity.x = p.vx;
      this.velocity.y = p.vy;
      this.velocity.z = p.vz;
      this.snapAge = 0;
      return;
    }
    if (off < 0.001) return;

    this.position.set(this.position.x + dx * net.chaseLerp, this.position.y + dy * net.chaseLerp, this.position.z + dz * net.chaseLerp);
    this.snapAge += 1;
  }
}

/** Placeholder tint for every peer until the HUD gives seats colours of their own (T9). */
export const peerColor = '#c8553e';
