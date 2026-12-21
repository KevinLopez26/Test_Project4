import { CharacterBody3D, Input } from 'draum';
import { view } from '../data/arena.js';
import { run, jump } from '../data/movement.js';

/** First-person: the pointer turns the view, movement is relative to where the view faces. */
export class Player extends CharacterBody3D {
  yaw = 0;
  pitch = 0;
  jumpsUsed = 0;
  airTime = 0;

  ready() {
    this.yaw = this.rotation.y;
    const canvas = this.tree.canvas;
    this.onCanvas = (e) => {
      this.yaw -= e.movementX * view.lookSpeed;
      this.pitch = Math.max(-view.pitchLimit, Math.min(view.pitchLimit, this.pitch - e.movementY * view.lookSpeed));
    };
    canvas.addEventListener('pointermove', this.onCanvas);
    this.onLock = () => {
      if (document.pointerLockElement !== canvas) canvas.requestPointerLock();
    };
    canvas.addEventListener('pointerdown', this.onLock);
  }

  physicsProcess(dt) {
    const dir = Input.getVector('left', 'right', 'forward', 'back');
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    const onFloor = this.isOnFloor();
    const steer = onFloor ? 1 : run.airControl;
    this.velocity.x = (c * dir.x + s * dir.y) * run.speed * steer;
    this.velocity.z = (-s * dir.x + c * dir.y) * run.speed * steer;

    if (onFloor) {
      this.jumpsUsed = 0;
      this.airTime = 0;
    } else {
      this.airTime += dt;
    }
    if (Input.isActionJustPressed('jump')) {
      if (this.jumpsUsed === 0) {
        this.velocity.y = jump.impulse;
        this.jumpsUsed = 1;
        this.tree.playSound('jump');
      } else if (this.jumpsUsed < jump.maxJumps && this.airTime <= jump.airWindow) {
        this.velocity.y = jump.doubleImpulse;
        this.jumpsUsed += 1;
        this.tree.playSound('jump');
      }
    }
    if (!onFloor) this.velocity.y += this.tree.gravity * dt;
    this.moveAndSlide();

    this.rotation.y = this.yaw;
    const eyes = this.$('Eyes');
    eyes.rotation.x = this.pitch;
    eyes.rotation.y = 0;
  }

  /** Where the view points, for aiming the revolver in T7. */
  aimDir() {
    const c = Math.cos(this.pitch);
    return { x: -c * Math.sin(this.yaw), y: Math.sin(this.pitch), z: -c * Math.cos(this.yaw) };
  }
}
