import { node, Node3D, StaticBody3D, CollisionShape3D, MeshInstance3D, DirectionalLight3D, WorldEnvironment, Camera3D } from 'draum';
import { Player } from '../scripts/player.js';
import { Link } from '../scripts/net.js';
import { view, arena, bodies, spawns } from '../data/arena.js';

const colorOf = { floor: arena.floorColor, wall: arena.wallColor, ledge: arena.ledgeColor, vault: arena.vaultColor };

// one body per row of data/arena.js bodies
export const walls = bodies.map(
  (b) =>
    node(StaticBody3D, { name: b.name, position: b.pos }, [
      node(CollisionShape3D, { shape: 'box', size: b.size }),
      node(MeshInstance3D, { mesh: { shape: 'box', size: b.size }, material: { color: colorOf[b.kind], roughness: 0.85 } }),
    ]),
);

const first = spawns[0];

export default node(Node3D, { name: 'Main' }, [
  node(WorldEnvironment, { background: ['#8ec5f0', '#e8f2fa'], ambientEnergy: 0.85 }),
  // rakes the walls instead of only lighting the tops of horizontal faces
  node(DirectionalLight3D, { energy: 2.6, direction: [0.45, -0.5, 0.74], shadows: false }),

  ...walls,

  node(Player, { name: 'Player', position: first.pos, rotation: [0, first.yaw, 0] }, [
    node(CollisionShape3D, { shape: 'capsule', radius: 0.4, height: 1.6 }),
    node(MeshInstance3D, { mesh: { shape: 'capsule', radius: 0.4, height: 1.6 }, material: { color: '#4a7bd0', roughness: 0.5 } }),
    node(Camera3D, { name: 'Eyes', position: [0, view.eye, 0] }),
  ]),

  // the page's one line to the relay; peers are added under it as seats arrive
  node(Link, { name: 'Net' }),
]);
