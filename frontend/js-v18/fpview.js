// First person hands: a separate view model fixed to the camera, like most first person games
import * as THREE from 'three';
import { holdFlower, viewArm, snowball, curve, RELEASE } from './mixamo.js';
import { bloom, wither, wilted } from './flowers.js';
let flower = null, flowerType, held = null, rightArm;

let root, arms, kind, roll = 0;
export let fpBall;
let w = 0, run = 0, lag = 0, lastYaw = 0, phase = 0;
// rotation that takes a direction and palm normal to new ones
function frame(dir, palm) {
  const x = dir.clone().normalize(), y = palm.clone().addScaledVector(x, -palm.dot(x)).normalize();
  return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y));
}
function build(me, scene, camera) {
  if (root) camera.remove(root);
  held = flower = null; flowerType = undefined; root = new THREE.Group(); camera.add(root); scene.add(camera); kind = me.modelKey;
  fpBall = snowball(); root.add(fpBall);
  arms = [['Left', -1], ['Right', 1]].map(([side, s]) => {
    const { model, wrist, along } = viewArm(kind, side), g = new THREE.Group(), turn = new THREE.Group();
    model.position.sub(wrist); turn.add(model); g.add(turn); root.add(g); // g sits at the wrist
    const to = frame(new THREE.Vector3(-s * .11, .17, -.27), new THREE.Vector3(-s * .8, -.6, 0)); // palms turned inward
    turn.quaternion.setFromRotationMatrix(to.multiply(frame(along, new THREE.Vector3(0, -1, 0)).transpose()));
    if (s > 0) rightArm = model;
    return { g, s };
  });
}
export function updateHands(me, show, scene, camera, t, dt, yaw, has, u, type, end) {
  if (show && kind !== me.modelKey) build(me, scene, camera);
  if (root) root.visible = show;
  if (!show) { lastYaw = yaw; return; }
  if (type !== flowerType) {
    held?.open(); flower?.removeFromParent(); held = flower = null; flowerType = type;
    if (type !== undefined) { flower = new THREE.Group(); flower.add(bloom(type)); held = holdFlower(rightArm, kind, flower, new THREE.Vector3(.2, 0, .98)); }
  }
  roll += (((has && !flower) || u !== null ? 1 : 0) - roll) * (1 - Math.exp(-12 * dt));
  fpBall.visible = has && (!flower || u !== null);
  const moving = me.state === 'walk' || me.state === 'run', k = 1 - Math.exp(-8 * dt);
  w += ((moving ? 1 : 0) - w) * k;
  run += ((me.state === 'run' ? 1 : 0) - run) * k;
  const a = moving && me.actions?.[me.state]; // step with the legs
  if (a) phase = a.time / a.getClip().duration * Math.PI * 2;
  // hands trail slightly behind the camera when you turn
  const turned = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)); lastYaw = yaw;
  lag += (THREE.MathUtils.clamp(turned * .5, -.035, .035) - lag) * k;
  const sin = Math.sin(phase), dip = Math.abs(Math.cos(phase)), breathe = Math.sin(t * 1.8) * .004;
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * .45 * camera.aspect; // fits narrow phones too
  const x = Math.min(.25, half * .74);
  root.position.set(w * sin * .012 * (1 - run) + lag, breathe - w * dip * (.015 + .012 * run) - (me.state === 'jump' ? .03 : 0), 0);
  for (const { g, s } of arms) {
    const pump = s * sin * w, far = pump * (.018 + .055 * run);
    g.position.set(s * (x - run * .02), -.235 + run * .025 + pump * (.008 + .035 * run), -.41 - far);
    g.rotation.set(pump * (.03 + .12 * run), 0, 0);
    if (s < 0) continue;
    if (u !== null) { // wind up, snap forward, recover
      g.position.y += curve(u, [[0, 0], [.35, .12], [RELEASE, .09], [1, 0]]);
      g.position.z += curve(u, [[0, 0], [.35, .1], [RELEASE, -.17], [1, 0]]);
      g.rotation.x += curve(u, [[0, 0], [.35, .9], [RELEASE, -.3], [.75, -.6], [1, 0]]);
    }
    if (flower) { g.position.x -= .03; g.position.y += .03; }
    const dir = new THREE.Vector3(-.11, .17, -.27).normalize().applyQuaternion(g.quaternion);
    g.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(dir, 1.7 * roll)); // palm up to hold the ball
    fpBall.position.copy(g.position).addScaledVector(dir, .08); fpBall.position.x -= .015; fpBall.position.y += .048;
  }
  if (!flower) return;
  held.close(); flower.visible = u === null; wither(flower.children[0], wilted(end));
  // keep the stem upright on screen, leaning a little toward the middle and away from you
  const hand = flower.parent; hand.updateWorldMatrix(true, false);
  flower.quaternion.copy(hand.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(camera.getWorldQuaternion(new THREE.Quaternion()))
    .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.3, 0, .28)));
}
