// The arena: everything about the room's shape, the view, and where players enter lives here. Scripts never hard-code
// these numbers.
export const view = {
  eye: 1.6, // camera height above the player's feet
  lookSpeed: 0.0026, // radians per pixel of pointer movement
  pitchLimit: 1.45, // how far the view tips up or down, radians
  startYaw: 0, // facing -Z at spawn
};

export const arena = {
  span: 26, // inner floor span, metres
  wallHeight: 5,
  wall: 1, // wall thickness
  floorColor: '#6a6f75',
  wallColor: '#8d8577',
  ledgeColor: '#9a9184',
  vaultColor: '#7d6f5c',
};

// Static bodies, in metres. `kind` only picks the colour; ledges and vaults are sized to be reachable with a jump,
// a double jump, or a wall bounce off the pillar next to them.
export const bodies = [
  { name: 'Floor', size: [26, 1, 26], pos: [0, -0.5, 0], kind: 'floor' },

  { name: 'WallN', size: [26, 5, 1], pos: [0, 2.5, -13], kind: 'wall' },
  { name: 'WallS', size: [26, 5, 1], pos: [0, 2.5, 13], kind: 'wall' },
  { name: 'WallW', size: [1, 5, 26], pos: [-13, 2.5, 0], kind: 'wall' },
  { name: 'WallE', size: [1, 5, 26], pos: [13, 2.5, 0], kind: 'wall' },

  // centre vault: breaks the long sightline and gives a shot something to bounce off
  { name: 'CentreVault', size: [5, 1.2, 5], pos: [0, 0.6, 0], kind: 'vault' },

  // the pillar is what a wall bounce kicks off; the shelf beside it is only reachable by that bounce
  { name: 'Pillar', size: [1.5, 4, 9], pos: [7, 2, 3], kind: 'wall' },
  { name: 'Shelf', size: [5, 1, 3], pos: [10.5, 2.5, 3], kind: 'ledge' },

  // a double jump reaches the ledge; the low vault next to it is cover
  { name: 'Ledge', size: [7, 1, 3], pos: [-8.5, 1.7, -5], kind: 'ledge' },
  { name: 'LowVault', size: [3, 0.9, 3], pos: [-5, 0.45, 6], kind: 'vault' },
];

// One per player, in the corners, backs to the wall, facing the centre vault.
// Yaw follows scripts/player.js: aim is (-sin yaw, -cos yaw), so each spawn looks down its own diagonal.
export const spawns = [
  { pos: [-10, 1, -10], yaw: -2.36 },
  { pos: [10, 1, -10], yaw: 2.36 },
  { pos: [-10, 1, 10], yaw: -0.79 },
  { pos: [10, 1, 10], yaw: 0.79 },
];
