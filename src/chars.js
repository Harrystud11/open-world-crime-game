import * as THREE from 'three';

// Low-poly humanoid rig shared by the player, pedestrians, gang members and cops.
// The model faces +Z. Limb groups pivot at the hip / shoulder so rotation.x swings them.

const matCache = new Map();
export function lam(color) {
  let m = matCache.get(color);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color });
    m.userData.baseColor = new THREE.Color(color);
    matCache.set(color, m);
  }
  return m;
}

// A material that is NOT shared, so a single character can flash when hit.
function ownMat(color) {
  return new THREE.MeshLambertMaterial({ color, emissive: 0x000000, emissiveIntensity: 0 });
}

const geoCache = new Map();
function geo(key, make) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

export function buildHuman(cfg = {}) {
  const skin = ownMat(cfg.skin ?? 0xd9a066);
  const shirt = ownMat(cfg.shirt ?? 0x2de2e6);
  const pants = ownMat(cfg.pants ?? 0x2b3a55);
  const shoes = ownMat(cfg.shoes ?? 0x23252d);
  const hair = ownMat(cfg.hair ?? 0x1c1a1a);
  const dark = ownMat(0x15161c);
  const white = lam(0xffffff);

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.scale.setScalar(cfg.scale ?? 0.95);

  // ---- Legs ----
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  legL.position.set(-0.14, 0.92, 0);
  legR.position.set(0.14, 0.92, 0);
  const legGeo = geo('leg', () => new THREE.CapsuleGeometry(0.115, 0.46, 4, 10));
  const footGeo = geo('foot', () => new THREE.BoxGeometry(0.2, 0.13, 0.32));
  for (const leg of [legL, legR]) {
    const shin = new THREE.Mesh(legGeo, pants);
    shin.position.y = -0.36;
    shin.castShadow = true;
    leg.add(shin);
    const foot = new THREE.Mesh(footGeo, shoes);
    foot.position.set(0, -0.85, 0.06);
    leg.add(foot);
  }
  body.add(legL, legR);

  // ---- Torso ----
  const torso = new THREE.Mesh(geo('torso', () => new THREE.CapsuleGeometry(0.27, 0.42, 6, 14)), shirt);
  torso.position.y = 1.28;
  torso.scale.set(1.06, 1, 0.74);
  torso.castShadow = true;
  body.add(torso);

  // Belt / hips
  const hips = new THREE.Mesh(geo('hips', () => new THREE.BoxGeometry(0.5, 0.2, 0.33)), pants);
  hips.position.y = 0.95;
  body.add(hips);

  // Open jacket panels (optional, for the player and cops)
  let rigJacket = null;
  if (cfg.jacket !== undefined) {
    rigJacket = ownMat(cfg.jacket);
    const panelGeo = geo('panel', () => new THREE.BoxGeometry(0.19, 0.66, 0.36));
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(panelGeo, rigJacket);
      p.position.set(s * 0.2, 1.28, 0.02);
      p.castShadow = true;
      body.add(p);
    }
  }

  // ---- Arms ----
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  armL.position.set(-0.35, 1.52, 0);
  armR.position.set(0.35, 1.52, 0);
  const sleeveGeo = geo('sleeve', () => new THREE.CapsuleGeometry(0.09, 0.36, 4, 10));
  const handGeo = geo('hand', () => new THREE.SphereGeometry(0.095, 10, 8));
  const sleeveMat = cfg.jacket !== undefined ? ownMat(cfg.jacket) : shirt;
  for (const arm of [armL, armR]) {
    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.position.y = -0.24;
    arm.add(sleeve);
    const hand = new THREE.Mesh(handGeo, skin);
    hand.position.y = -0.5;
    arm.add(hand);
  }
  body.add(armL, armR);

  // ---- Head ----
  const head = new THREE.Group();
  head.position.y = 1.82;
  body.add(head);
  const skull = new THREE.Mesh(geo('skull', () => new THREE.SphereGeometry(0.235, 16, 12)), skin);
  skull.scale.set(1, 1.05, 0.96);
  skull.castShadow = true;
  head.add(skull);
  const hairCap = new THREE.Mesh(
    geo('hair', () => new THREE.SphereGeometry(0.248, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    hair
  );
  hairCap.position.set(0, 0.02, -0.02);
  hairCap.rotation.x = -0.18;
  head.add(hairCap);
  // Eyes
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(geo('eye', () => new THREE.SphereGeometry(0.03, 8, 6)), dark);
    eye.position.set(s * 0.085, 0.02, 0.215);
    head.add(eye);
  }
  if (cfg.glasses) {
    const band = new THREE.Mesh(geo('shades', () => new THREE.BoxGeometry(0.4, 0.09, 0.08)), dark);
    band.position.set(0, 0.03, 0.2);
    head.add(band);
  }
  if (cfg.cap) {
    const capMat = ownMat(cfg.cap);
    const top = new THREE.Mesh(
      geo('capTop', () => new THREE.SphereGeometry(0.255, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45)),
      capMat
    );
    top.position.y = 0.05;
    head.add(top);
    const brim = new THREE.Mesh(geo('capBrim', () => new THREE.BoxGeometry(0.34, 0.035, 0.26)), capMat);
    brim.position.set(0, 0.09, 0.26);
    head.add(brim);
  }
  if (cfg.beard) {
    const beard = new THREE.Mesh(geo('beard', () => new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.35)), hair);
    beard.position.set(0, 0.0, 0.05);
    head.add(beard);
  }

  const flashMats = [skin, shirt, pants, shoes, hair, rigJacket].filter(Boolean);

  return { root, body, legL, legR, armL, armR, head, torso, skin, shirt, pants, shoes, flashMats };
}

// Shared walk cycle for rigs. speed in m/s, phase advances outside.
export function animateWalk(rig, speed, phase, onGround = true) {
  const moving = speed > 0.25 && onGround;
  const amp = Math.min(1, speed / 6) * (onGround ? 0.85 : 0);
  const swing = moving ? Math.sin(phase) * amp : 0;
  rig.legL.rotation.x = onGround ? swing : -0.45;
  rig.legR.rotation.x = onGround ? -swing : 0.35;
  rig.armL.rotation.x = onGround ? -swing * 0.85 : -0.6;
  rig.body.position.y = moving ? Math.abs(Math.sin(phase)) * 0.06 * amp : 0;
  rig.body.rotation.x = moving ? 0.05 + Math.min(1, speed / 8) * 0.08 : 0;
}
