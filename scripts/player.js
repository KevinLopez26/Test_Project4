import { CharacterBody3D, Input } from 'draum';
import { view } from '../data/arena.js';

/** First-person: the pointer turns the view, movement is relative to where the view faces. */
export class Player extends CharacterBody3D {
  speed = 6;
  jumpSpeed = 7.5;
  yaw = 0;
  pitch = 0;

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
    this.velocity.x = c * dir.x + s * dir.y;
    this.velocity.z = -s * dir.x + c * dir.y;
    this.velocity.x *= this.speed;
    this.velocity.z *= this.speed;
    if (this.isOnFloor()) {
      if (Input.isActionJustPressed('jump')) {
        this.velocity.y = this.jumpSpeed;
        this.tree.playSound('jump');
      }
    } else {
      this.velocity.y += this.tree.gravity * dt;
    }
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
