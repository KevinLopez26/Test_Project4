import { test } from 'draum/test';

test('the player stands on the arena floor and draws from the eye camera', async (t) => {
  await t.wait(1);
  const p = t.find('Player');
  t.expect(p.isOnFloor()).toBe(true);
  t.expect(p.position.y).toBeCloseTo(0.8 + 0.02, 1);
  // the drawing camera is the player's Eyes node: eye height above the feet, and it is the current camera
  const eyes = t.find('Eyes');
  t.expect(eyes.position.y).toBeCloseTo(1.6, 2);
  // the camera that draws is this node's lens: the node's own fov, not a default camera
  t.expect(t.tree.camera.fov).toBe(70);
});

test('the pointer turns the view', async (t) => {
  t.pointer(640, 360);
  await t.wait(0.1);
  const before = t.find('Player').yaw;
  t.pointer(740, 360); // 100 px right, lookSpeed 0.0026
  await t.wait(0.1);
  t.expect(t.find('Player').yaw).toBeCloseTo(before - 0.26, 2);
});

test('a spawn looks at the centre vault and the floor is walkable', async (t) => {
  const s = t.find('Player').position;
  const sx = s.x;
  const sz = s.z;
  t.hold('forward');
  await t.wait(4);
  const p = t.find('Player');
  // walked down the diagonal, and the centre vault stopped it before the far wall
  t.expect(Math.hypot(p.position.x - sx, p.position.z - sz) > 8).toBe(true);
  t.expect(Math.hypot(p.position.x, p.position.z) < 6).toBe(true);
  t.expect(p.isOnFloor()).toBe(true);
});

test('the walls hold the player in', async (t) => {
  t.hold('back');
  await t.wait(6);
  const p = t.find('Player');
  t.expect(p.isOnFloor()).toBe(true);
  t.expect(Math.abs(p.position.x) < 12.5).toBe(true);
  t.expect(Math.abs(p.position.z) < 12.5).toBe(true);
});
