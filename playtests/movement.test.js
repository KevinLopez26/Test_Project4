import { test } from 'draum/test';
import { jump } from '../data/movement.js';

/** velocity.y of the Player, one sample per tick, only the frames where he is off the floor. */
async function airVelocity(t, vy, ticks) {
  for (let i = 0; i < ticks; i++) {
    const p = t.find('Player');
    if (!p.isOnFloor()) vy.push(p.velocity.y);
    await t.ticks(1);
  }
}

/** A jump impulse shows as velocity.y leaping up; gravity only nudges it down each tick. */
function kicks(vy) {
  return vy.filter((v, i) => i > 0 && v - vy[i - 1] > 0.5).length;
}

test('a second jump in the air lifts higher than one jump', async (t) => {
  const peak = async (ticks) => {
    let top = 0;
    for (let i = 0; i < ticks; i++) {
      top = Math.max(top, t.find('Player').position.y);
      await t.ticks(1);
    }
    return top;
  };

  await t.wait(0.3);
  t.press('jump');
  const single = await peak(150);
  await t.until(() => t.find('Player').isOnFloor(), { within: 5 });

  await t.start('scenes/main.scene.js');
  await t.wait(0.3);
  t.press('jump');
  await t.wait(0.3);
  t.press('jump');
  const double = await peak(150);

  t.log('single peak', single.toFixed(2), '· double peak', double.toFixed(2));
  t.expect(double).toBeGreaterThan(single + 0.5);
});

test('the air window takes one double jump and no third', async (t) => {
  const vy = [];
  await t.wait(0.2);
  t.press('jump');
  await airVelocity(t, vy, 12);
  t.press('jump');
  await airVelocity(t, vy, 12);
  t.press('jump');
  await airVelocity(t, vy, 90);

  t.log('air frames', vy.length, '· kicks', kicks(vy));
  t.expect(kicks(vy)).toBe(1);
  t.expect(t.tree.find('Player').jumpsUsed).toBeLessThanOrEqual(jump.maxJumps);
});

test('a jump pressed after the air window is ignored', async (t) => {
  await t.wait(0.2);
  t.press('jump');
  await t.wait(jump.airWindow + 0.5);
  t.press('jump');
  const vy = [];
  await airVelocity(t, vy, 60);

  t.log('late press, air frames', vy.length, '· kicks', kicks(vy));
  t.expect(vy.length).toBeGreaterThan(0);
  t.expect(kicks(vy)).toBe(0);
});

test('steering still works in the air', async (t) => {
  await t.wait(0.2);
  t.press('jump');
  t.hold('right');
  await t.until(() => !t.find('Player').isOnFloor(), { within: 1 });
  const x = t.find('Player').position.x;
  await t.until(() => Math.abs(t.find('Player').position.x - x) > 1, { within: 2 });
  t.expect(t.find('Player').isOnFloor()).toBeFalsy();
});
