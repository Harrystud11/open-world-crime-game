import * as THREE from 'three';
import { clamp, damp, angleDelta } from './util.js';
import { isWater, BOUNDS, AI_VROADS, AI_HROADS, PLACES } from './city.js';

export const CAR_SPECS = {
  sedan: { len: 4.4, wid: 1.86, maxSpeed: 24, accel: 10.5, brake: 26, name: 'Solara Sedan' },
  sport: { len: 4.5, wid: 1.96, maxSpeed: 34, accel: 15.5, brake: 30, name: 'Coral GT' },
  van: { len: 5.2, wid: 2.1, maxSpeed: 19.5, accel: 8.6, brake: 24, name: 'Breeze Van' },
  pickup: { len: 4.9, wid: 1.96, maxSpeed: 22, accel: 9.6, brake: 25, name: 'Hauler Pickup' },
  taxi: { len: 4.4, wid: 1.86, maxSpeed: 25, accel: 11, brake: 26, name: 'Solara Cab' },
  police: { len: 4.6, wid: 1.92, maxSpeed: 30, accel: 13.5, brake: 30, name: 'Police Cruiser' },
};

const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12);
wheelGeo.rotateZ(Math.PI / 2);
const darkMat = new THREE.MeshLambertMaterial({ color: 0x14151b });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x16283a, transparent: true, opacity: 0.72, roughness: 0.08, metalness: 0.55 });
const unitBox = new THREE.BoxGeometry(1, 1, 1);

function part(parent, w, h, d, x, y, z, mat, shadow = true) {
  const m = new THREE.Mesh(unitBox, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  parent.add(m);
  return m;
}

function buildCarMesh(type, color) {
  const s = CAR_SPECS[type];
  const { len, wid } = s;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.35 });
  const paintDark = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.55), roughness: 0.6, metalness: 0.3 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });

  const isVan = type === 'van';
  const isSport = type === 'sport';
  const isPickup = type === 'pickup';
  const isPolice = type === 'police';
  const isTaxi = type === 'taxi';

  const clearance = isSport ? 0.4 : isVan ? 0.46 : 0.36;
  const chassisH = isSport ? 0.44 : isVan ? 0.62 : 0.52;
  const chassisY = clearance + chassisH / 2;
  part(body, wid, chassisH, len, 0, chassisY, 0, paint);

  // Bumpers
  part(body, wid * 1.02, 0.2, 0.22, 0, clearance + 0.1, len / 2 + 0.02, darkMat, false);
  part(body, wid * 1.02, 0.2, 0.22, 0, clearance + 0.1, -len / 2 - 0.02, darkMat, false);

  let driverPos = [-(wid * 0.23), 1.1, -0.15];
  let glassMesh = null;

  if (isVan) {
    const cargoH = 1.55;
    part(body, wid * 0.97, cargoH, len * 0.74, 0, chassisY + chassisH / 2 + cargoH / 2 - 0.02, -len * 0.11, paint);
    // windshield + side cab windows
    glassMesh = part(body, wid * 0.84, 0.56, 0.08, 0, 1.86, len * 0.265, glassMat, false);
    glassMesh.rotation.x = -0.14;
    part(body, 0.06, 0.46, 0.85, -wid * 0.487, 1.9, len * 0.19, glassMat, false);
    part(body, 0.06, 0.46, 0.85, wid * 0.487, 1.9, len * 0.19, glassMat, false);
    part(body, wid * 0.985, 0.12, len * 0.75, 0, 1.38, -len * 0.11, paintDark);
    driverPos = [-(wid * 0.24), 1.55, len * 0.14];
  } else if (isPickup) {
    const cabH = 0.56;
    part(body, wid * 0.86, cabH, len * 0.36, 0, chassisY + chassisH / 2 + cabH / 2, len * 0.06, paint);
    glassMesh = part(body, wid * 0.88, 0.32, len * 0.37, 0, chassisY + chassisH / 2 + cabH / 2 - 0.02, len * 0.06, glassMat, false);
    part(body, wid * 0.9, 0.14, len * 0.38, 0, chassisY + chassisH / 2 + 0.04, -len * 0.29, paintDark);
  } else if (isSport) {
    const cabH = 0.42;
    part(body, wid * 0.8, cabH, len * 0.42, 0, chassisY + chassisH / 2 + cabH / 2, -0.28, paint);
    glassMesh = part(body, wid * 0.82, 0.27, len * 0.43, 0, chassisY + chassisH / 2 + cabH / 2 - 0.02, -0.28, glassMat, false);
    // rear spoiler
    part(body, wid * 0.92, 0.07, 0.34, 0, chassisY + chassisH / 2 + 0.28, -len / 2 + 0.25, paintDark);
    driverPos = [-(wid * 0.23), 0.95, -0.2];
  } else {
    const cabH = 0.52;
    part(body, wid * 0.84, cabH, len * 0.46, 0, chassisY + chassisH / 2 + cabH / 2, -0.22, paint);
    glassMesh = part(body, wid * 0.86, 0.32, len * 0.47, 0, chassisY + chassisH / 2 + cabH / 2 - 0.02, -0.22, glassMat, false);
  }

  // Lights
  const fz = len / 2 + 0.02;
  const ly = isVan ? 0.86 : clearance + chassisH * 0.62;
  part(body, 0.36, 0.13, 0.06, -wid * 0.3, ly, fz, headMat, false);
  part(body, 0.36, 0.13, 0.06, wid * 0.3, ly, fz, headMat, false);
  part(body, 0.34, 0.12, 0.06, -wid * 0.3, ly, -fz, tailMat, false);
  part(body, 0.34, 0.12, 0.06, wid * 0.3, ly, -fz, tailMat, false);

  // Type extras
  let lightRed = null;
  let lightBlue = null;
  if (isTaxi) {
    part(body, 0.62, 0.2, 0.28, 0, chassisY + chassisH / 2 + 0.52 + 0.34, -0.2, new THREE.MeshBasicMaterial({ color: 0xfff0a0 }), false);
    part(body, wid + 0.02, 0.1, len * 0.86, 0, clearance + chassisH * 0.5, 0, darkMat, false);
  }
  if (isPolice) {
    part(body, wid + 0.03, 0.22, len * 0.62, 0, clearance + chassisH * 0.42, 0, new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 }), false);
    part(body, wid * 0.72, 0.3, 0.14, 0, clearance + 0.28, len / 2 + 0.14, darkMat, false);
    const barY = chassisY + chassisH / 2 + 0.52 + 0.08;
    part(body, 0.94, 0.06, 0.3, 0, barY, -0.2, darkMat);
    lightRed = new THREE.MeshBasicMaterial({ color: 0xff1f3d });
    lightBlue = new THREE.MeshBasicMaterial({ color: 0x2f6bff });
    part(body, 0.4, 0.15, 0.26, -0.24, barY + 0.1, -0.2, lightRed, false);
    part(body, 0.4, 0.15, 0.26, 0.24, barY + 0.1, -0.2, lightBlue, false);
  }

  // Driver silhouette (visible through the glass while an NPC drives)
  const driver = new THREE.Group();
  const dTorso = new THREE.Mesh(unitBox, new THREE.MeshLambertMaterial({ color: 0x3b4252 }));
  dTorso.scale.set(0.42, 0.5, 0.28);
  dTorso.position.y = 0.2;
  driver.add(dTorso);
  const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshLambertMaterial({ color: 0xd9a066 }));
  dHead.position.y = 0.64;
  driver.add(dHead);
  driver.position.set(driverPos[0], driverPos[1] - 0.45, driverPos[2]);
  driver.visible = false;
  root.add(driver);

  // Wheels
  const wheels = [];
  const frontPivots = [];
  const wx = wid / 2 - 0.04;
  const wz = len * 0.31;
  for (const [sx, isFront] of [[-1, true], [1, true], [-1, false], [1, false]]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * wx, 0.36, isFront ? wz : -wz);
    const w = new THREE.Mesh(wheelGeo, darkMat);
    pivot.add(w);
    root.add(pivot);
    wheels.push(w);
    if (isFront) frontPivots.push(pivot);
  }

  // Blob shadow under the car (cheap and always visible)
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(wid + 0.7, len + 0.6),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.035;
  root.add(blob);

  return { root, body, wheels, frontPivots, driver, lightRed, lightBlue, blob };
}

export class Car {
  constructor(mgr, o) {
    this.mgr = mgr;
    this.type = o.type || 'sedan';
    this.spec = CAR_SPECS[this.type];
    this.color = o.color ?? 0xd94f4f;
    this.x = o.x ?? 0;
    this.z = o.z ?? 0;
    this.y = 0;
    this.heading = o.heading ?? 0;
    this.speed = 0;
    this.steer = 0;
    this.vy = 0;
    this.airborne = false;
    this.airTime = 0;
    this.onRamp = null;
    this.pitch = 0;
    this.wheelSpin = 0;
    this.ai = o.ai || 'none'; // 'none' | 'traffic' | 'chase' | 'occupied'
    this.driver = null; // 'player' when the player drives
    this.tag = o.tag || null;
    this.cruise = 9.5 + Math.random() * 3.8;
    this.stuck = 0;
    this.sirenT = Math.random() * 3;
    this.removed = false;
    this.lane = o.lane || null;
    this.deployed = 0; // police officers that got out
    this.mesh = buildCarMesh(this.type, this.color);
    this.root = this.mesh.root;
    this.halfLen = this.spec.len * 0.31;
    this.colR = this.spec.wid * 0.52;
    this.laneOffset = 0;
    mgr.scene.add(this.root);
    this.sync(0);
  }

  sync(dt) {
    const m = this.mesh;
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.set(this.pitch, this.heading, 0);
    this.mesh.body.rotation.z = -this.steer * 0.035 * Math.min(1, Math.abs(this.speed) / 10);
    // wheels
    this.wheelSpin += (this.speed * dt) / 0.36;
    for (const w of m.wheels) w.rotation.x = this.wheelSpin;
    for (const p of m.frontPivots) p.rotation.y = this.steer * 0.42;
    m.driver.visible = this.occupied && this.driver !== 'player';
    m.blob.position.y = 0.035 - this.y * 0 + (this.airborne ? -this.y + 0.035 : 0);
    m.blob.material.opacity = this.airborne ? Math.max(0.08, 0.3 - this.y * 0.08) : 0.3;
    m.blob.scale.setScalar(1 + (this.airborne ? this.y * 0.06 : 0));
    if (this.ai === 'chase' || (m.lightRed && this.tag === 'police')) {
      this.sirenT += dt;
      const ph = Math.floor(this.sirenT * 5) % 2;
      m.lightRed.color.setHex(ph ? 0xff1f3d : 0x3a0a12);
      m.lightBlue.color.setHex(ph ? 0x0a1240 : 0x2f6bff);
    }
  }
}

export class Vehicles {
  constructor(G) {
    this.G = G;
    this.scene = G.scene;
    this.colliders = G.colliders;
    this.cars = [];
    this.playerCar = null;
    this.roadCandidates = [];
    this._buildRoadCandidates();
  }

  _buildRoadCandidates() {
    for (const road of AI_VROADS) {
      for (const dir of [-1, 1]) {
        for (let z = -168; z <= 168; z += 12) {
          this.roadCandidates.push({ x: road - 3.2 * dir, z, heading: dir > 0 ? 0 : Math.PI });
          this.roadCandidates.push({ x: road + 3.2 * dir, z, heading: dir > 0 ? Math.PI : 0 });
        }
      }
    }
    for (const road of AI_HROADS) {
      for (const dir of [-1, 1]) {
        for (let x = -168; x <= 108; x += 12) {
          this.roadCandidates.push({ x, z: road + 3.2 * dir, heading: dir > 0 ? Math.PI / 2 : -Math.PI / 2 });
          this.roadCandidates.push({ x, z: road - 3.2 * dir, heading: dir > 0 ? -Math.PI / 2 : Math.PI / 2 });
        }
      }
    }
  }

  spawn(o) {
    const car = new Car(this, o);
    this.cars.push(car);
    return car;
  }

  remove(car) {
    if (car.removed) return;
    car.removed = true;
    this.scene.remove(car.root);
    const i = this.cars.indexOf(car);
    if (i >= 0) this.cars.splice(i, 1);
    if (this.playerCar === car) this.playerCar = null;
  }

  // ------------------------------------------------------------------
  // World population
  // ------------------------------------------------------------------
  populate() {
    // Parked cars (stealable at any time)
    const parked = [
      { type: 'sedan', color: 0x3d7bd9, x: -144.6, z: -112, heading: 0 },
      { type: 'taxi', color: 0xf7c531, x: -144.6, z: 10, heading: 0 },
      { type: 'pickup', color: 0x3aa66a, x: -144.6, z: 86, heading: 0 },
      { type: 'sedan', color: 0xd94f4f, x: -95.4, z: -42, heading: Math.PI },
      { type: 'sport', color: 0x2de2e6, x: -95.4, z: 104, heading: Math.PI },
      { type: 'sedan', color: 0x9b59b6, x: -24.6, z: -104, heading: 0 },
      { type: 'van', color: 0xf0ede4, x: -35.4, z: 70, heading: Math.PI },
      { type: 'taxi', color: 0xf7c531, x: 35.4, z: -20, heading: Math.PI },
      { type: 'sedan', color: 0xeeeeee, x: 24.6, z: 108, heading: 0 },
      { type: 'sport', color: 0xff4fa3, x: 84.6, z: -55, heading: 0 },
      { type: 'pickup', color: 0xe07a2e, x: 95.4, z: 42, heading: Math.PI },
      { type: 'van', color: 0x4a6fa5, x: 95.4, z: -20, heading: Math.PI },
      { type: 'sedan', color: 0x2f8f5b, x: 46, z: 46, heading: 0 },
      { type: 'sedan', color: 0xf2c14e, x: 46, z: 60, heading: 0 },
      { type: 'pickup', color: 0x7d8a97, x: 46, z: 74, heading: 0 },
      { type: 'sedan', color: 0x53c7c1, x: -111, z: -69, heading: Math.PI / 2 },
      { type: 'van', color: 0xf2a6c0, x: -111, z: -48, heading: Math.PI / 2 },
      { type: 'pickup', color: 0xc0392b, x: -106, z: 74, heading: 0.2 },
    ];
    for (const p of parked) this.spawn({ ...p, ai: 'none' });

    // Traffic
    const colors = [0xd94f4f, 0x3d7bd9, 0xf0ede4, 0x2f8f5b, 0xf2c14e, 0x8a8f98, 0x9b59b6, 0x2de2e6, 0xf28ab0, 0xe07a2e];
    const types = ['sedan', 'sedan', 'sedan', 'taxi', 'pickup', 'van', 'sport', 'taxi'];
    const rng = this.G.rng;
    const used = [];
    const farEnough = (x, z) => used.every((u) => Math.hypot(u.x - x, u.z - z) > 16);
    const tryTraffic = (x, z, heading) => {
      if (!farEnough(x, z)) return false;
      if (Math.hypot(x - PLACES.start.x, z - PLACES.start.z) < 40) return false;
      const type = types[Math.floor(rng() * types.length)];
      const color = type === 'taxi' ? 0xf7c531 : colors[Math.floor(rng() * colors.length)];
      const car = this.spawn({ type, color, x, z, heading, ai: 'traffic', occupied: true });
      car.lane = { heading };
      used.push({ x, z });
      return true;
    };
    for (const road of AI_VROADS) {
      for (const dir of [-1, 1]) {
        for (let k = 0; k < 14; k++) {
          const z = -160 + rng() * 320;
          if (tryTraffic(road - 3.2 * dir, z, dir > 0 ? 0 : Math.PI)) break;
        }
      }
    }
    for (const road of AI_HROADS) {
      for (const dir of [-1, 1]) {
        for (let k = 0; k < 14; k++) {
          const x = -165 + rng() * 265;
          if (tryTraffic(x, road + 3.2 * dir, dir > 0 ? Math.PI / 2 : -Math.PI / 2)) break;
        }
      }
    }
  }

  // ------------------------------------------------------------------
  // Ramp height query
  // ------------------------------------------------------------------
  rampAt(x, z) {
    for (const r of this.G.city.ramps) {
      const dx = x - r.x;
      const dz = z - r.z;
      const s = Math.sin(r.h);
      const c = Math.cos(r.h);
      const lf = dx * s + dz * c;
      const lr = dx * c - dz * s;
      if (Math.abs(lr) <= r.halfW && lf >= -r.halfL && lf <= r.halfL) {
        return { y: ((lf + r.halfL) / (2 * r.halfL)) * r.height, slope: r.height / (2 * r.halfL), ramp: r };
      }
    }
    return null;
  }

  // Find a road lane point a given distance from (px, pz).
  roadPointNear(px, pz, minD, maxD) {
    let best = null;
    let bs = 1e9;
    for (let i = 0; i < 26; i++) {
      const c = this.roadCandidates[Math.floor(this.G.rng() * this.roadCandidates.length)];
      const d = Math.hypot(c.x - px, c.z - pz);
      if (d < minD || d > maxD) continue;
      if (this.cars.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 7)) continue;
      let score = Math.abs(d - (minD + maxD) / 2) + this.G.rng() * 10;
      if (score < bs) {
        bs = score;
        best = c;
      }
    }
    if (!best) {
      // relax the distance limits
      for (let i = 0; i < 40; i++) {
        const c = this.roadCandidates[Math.floor(this.G.rng() * this.roadCandidates.length)];
        const d = Math.hypot(c.x - px, c.z - pz);
        if (d < 30 || d > 220) continue;
        if (this.cars.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 7)) continue;
        best = c;
        break;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------
  // Player enter / exit
  // ------------------------------------------------------------------
  nearestCar(x, z, extra = 2.3) {
    let best = null;
    let bd = 1e9;
    for (const c of this.cars) {
      if (c.removed || c.airborne || c.y > 0.6) continue;
      // distance to the nearest point of the car's centre line, minus half a car width
      const d = Math.hypot(c.x - x, c.z - z) - c.spec.len * 0.25 - c.spec.wid * 0.4;
      if (d < extra && d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  enter(car) {
    if (car.driver === 'player') return;
    const G = this.G;
    const wasOccupied = car.occupied;
    const wasPolice = car.ai === 'chase' || car.tag === 'police';
    if (wasPolice) {
      G.police.onPoliceCarStolen(car);
    } else if (wasOccupied) {
      // Yank the driver out; they run away.
      const rx = Math.cos(car.heading);
      const rz = -Math.sin(car.heading);
      G.peds.spawnFleeing(car.x + rx * 2.2, car.z + rz * 2.2, G);
      G.police.crime(1, 'Grand theft auto!');
    }
    car.occupied = false;
    car.ai = 'none';
    car.driver = 'player';
    car.lane = null;
    car.stuck = 0;
    this.playerCar = car;
    G.onEnterCar(car);
  }

  exit() {
    const car = this.playerCar;
    if (!car) return;
    const G = this.G;
    car.driver = null;
    car.ai = 'none';
    car.speed *= 0.1;
    this.playerCar = null;
    // Pick a clear side to step out onto.
    const rx = Math.cos(car.heading);
    const rz = -Math.sin(car.heading);
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    const tries = [[-rx, -rz], [rx, rz], [-fx * 1.2 - rx, -fz * 1.2 - rz], [-fx * 1.2 + rx, -fz * 1.2 + rz]];
    let px = car.x - rx * 2.0;
    let pz = car.z - rz * 2.0;
    for (const [ox, oz] of tries) {
      const tx = car.x + ox * 2.0;
      const tz = car.z + oz * 2.0;
      if (isWater(tx, tz)) continue;
      const r = this.colliders.resolveCircle(tx, tz, 0.45);
      if (!r.hit) {
        px = tx;
        pz = tz;
        break;
      }
    }
    G.onExitCar(car, px, pz);
  }

  // ------------------------------------------------------------------
  // Driving
  // ------------------------------------------------------------------
  _playerDrive(car, dt) {
    const input = this.G.input;
    const up = input.down('KeyW') || input.down('ArrowUp');
    const down = input.down('KeyS') || input.down('ArrowDown');
    const left = input.down('KeyA') || input.down('ArrowLeft');
    const right = input.down('KeyD') || input.down('ArrowRight');
    const hand = input.down('Space');
    const spec = car.spec;
    const throttle = (up ? 1 : 0) - (down ? 1 : 0);
    if (!car.airborne) {
      if (throttle > 0) {
        if (car.speed < -0.4) car.speed = Math.min(0, car.speed + spec.brake * dt);
        else car.speed += spec.accel * dt * (1 - 0.65 * clamp(car.speed / spec.maxSpeed, 0, 1));
      } else if (throttle < 0) {
        if (car.speed > 0.4) car.speed = Math.max(0, car.speed - spec.brake * dt);
        else car.speed -= spec.accel * 0.62 * dt;
      } else {
        car.speed = damp(car.speed, 0, 0.85, dt);
      }
      if (hand) car.speed = damp(car.speed, 0, 2.3, dt);
      car.speed = clamp(car.speed, -9, spec.maxSpeed);
      const spAbs = Math.abs(car.speed);
      const steerIn = (left ? 1 : 0) - (right ? 1 : 0);
      if (spAbs > 0.2) {
        const f = Math.min(1, spAbs / 5) * (1 - 0.5 * Math.min(1, spAbs / spec.maxSpeed));
        car.heading += steerIn * Math.sign(car.speed) * (hand ? 2.5 : 1.6) * f * dt;
      }
      car.steer = damp(car.steer, steerIn * (hand ? 1 : 0.7), 9, dt);
    } else {
      car.steer = damp(car.steer, 0, 4, dt);
    }
    car.speed = clamp(car.speed, -9, spec.maxSpeed);
  }

  _trafficDrive(car, dt) {
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    let blocked = false;
    for (const o of this.cars) {
      if (o === car) continue;
      const dx = o.x - car.x;
      const dz = o.z - car.z;
      if (Math.abs(dx) > 16 || Math.abs(dz) > 16) continue;
      const ahead = dx * fx + dz * fz;
      const lat = dx * -fz + dz * fx;
      const reach = 6.5 + Math.abs(o.speed) * 0.25 + (o.driver === 'player' ? 2.0 : 0);
      if (ahead > 0 && ahead < reach && Math.abs(lat) < 2.15) {
        blocked = true;
        break;
      }
    }
    const pl = this.G.player;
    if (!blocked && !pl.inCar) {
      const dx = pl.pos.x - car.x;
      const dz = pl.pos.z - car.z;
      const ahead = dx * fx + dz * fz;
      const lat = dx * -fz + dz * fx;
      if (ahead > 0 && ahead < 7.5 && Math.abs(lat) < 1.9) blocked = true;
    }
    const target = blocked ? 0 : car.cruise;
    car.speed = damp(car.speed, target, blocked ? 7 : 1.5, dt);
    car.steer = damp(car.steer, 0, 6, dt);
  }

  _chaseDrive(car, dt) {
    const G = this.G;
    const pl = G.player;
    const tx = pl.inCar && this.playerCar ? this.playerCar.x : pl.pos.x;
    const tz = pl.inCar && this.playerCar ? this.playerCar.z : pl.pos.z;
    const dx = tx - car.x;
    const dz = tz - car.z;
    const d = Math.hypot(dx, dz);
    const desired = Math.atan2(dx, dz);
    const diff = angleDelta(car.heading, desired);
    const turnRate = 1.55 + Math.min(0.65, car.speed * 0.03);
    car.heading += clamp(diff * 3.2, -1, 1) * turnRate * dt;
    const stopDist = pl.inCar ? 11 : 10;
    let targetSpeed;
    if (d < stopDist) targetSpeed = 0;
    else if (Math.abs(diff) > 0.75) targetSpeed = 10;
    else targetSpeed = car.spec.maxSpeed * 0.92;
    // Do not run over the player on foot at full speed: brake when very close.
    if (!pl.inCar && d < 16) targetSpeed = Math.min(targetSpeed, Math.max(0, (d - 7) * 1.6));
    car.speed = damp(car.speed, targetSpeed, targetSpeed < car.speed ? 3.4 : 1.9, dt);
    car.steer = damp(car.steer, clamp(diff * 1.3, -1, 1), 8, dt);
    if (Math.abs(car.speed) < 0.8 && d > 14) {
      car.stuck += dt;
      if (car.stuck > 2.4) {
        car.stuck = 0;
        const p = this.roadPointNear(tx, tz, 38, 58);
        if (p) {
          car.x = p.x;
          car.z = p.z;
          car.heading = Math.atan2(tx - p.x, tz - p.z);
          car.speed = 6;
        }
      }
    } else {
      car.stuck = 0;
    }
  }

  _moveCar(car, dt) {
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    let nx = car.x + fx * car.speed * dt;
    let nz = car.z + fz * car.speed * dt;

    if (car.ai === 'traffic' && car.lane) {
      // travel along the lane; wrap around at the ends of the road
      const along = car.lane.heading === 0 || car.lane.heading === Math.PI ? 'z' : 'x';
      // teleport wrap handled after collision
      void along;
    }

    // World bounds
    if (nx < BOUNDS.x0 + 1) {
      nx = BOUNDS.x0 + 1;
      car.speed *= 0.4;
    } else if (nx > BOUNDS.x1 - 1) {
      nx = BOUNDS.x1 - 1;
      car.speed *= 0.4;
    }
    if (nz < BOUNDS.z0 + 1) {
      nz = BOUNDS.z0 + 1;
      car.speed *= 0.4;
    } else if (nz > BOUNDS.z1 - 1) {
      nz = BOUNDS.z1 - 1;
      car.speed *= 0.4;
    }

    // Water: stop at the shoreline with a splash
    if (isWater(nx, nz)) {
      nx = car.x;
      nz = car.z;
      if (Math.abs(car.speed) > 2.5) {
        this.G.onSplash(car);
        car.speed = -car.speed * 0.2;
      } else car.speed = 0;
    }

    // Solid obstacles (front and rear circles)
    let hit = false;
    let nxSum = 0;
    let nzSum = 0;
    for (const off of [car.halfLen, -car.halfLen]) {
      const cx = nx + fx * off;
      const cz = nz + fz * off;
      const r = this.colliders.resolveCircle(cx, cz, car.colR);
      if (r.hit) {
        nx += r.x - cx;
        nz += r.z - cz;
        hit = true;
        nxSum += r.nx;
        nzSum += r.nz;
      }
    }
    if (hit) {
      const dir = Math.sign(car.speed) || 1;
      const into = -(nxSum * fx + nzSum * fz) * dir;
      if (into > 0.25) {
        if (Math.abs(car.speed) > 10) {
          car.speed = -car.speed * 0.2;
          if (car.driver === 'player') this.G.onCarCrash(car);
        } else car.speed *= 0.25;
      } else {
        car.speed *= 0.9;
      }
    }
    car.x = nx;
    car.z = nz;
  }

  _trafficWrap(car) {
    // After moving, wrap traffic that reaches the end of its road.
    if (car.ai !== 'traffic' || !car.lane) return;
    const h = car.lane.heading;
    const G = this.G;
    const pl = G.player;
    const px = pl.inCar && this.playerCar ? this.playerCar.x : pl.pos.x;
    const pz = pl.inCar && this.playerCar ? this.playerCar.z : pl.pos.z;
    if (h === 0 || h === Math.PI) {
      const dir = h === 0 ? 1 : -1;
      const end = dir > 0 ? 172 : -172;
      const start = -end;
      if ((dir > 0 && car.z > end) || (dir < 0 && car.z < end)) {
        if (Math.hypot(car.x - px, start - pz) > 75) {
          car.z = start;
        } else {
          car.z = end;
          car.speed = 0;
          car.cruise = 0; // will never move again, but it is far from the player anyway
        }
      }
    } else {
      const dir = h === Math.PI / 2 ? 1 : -1;
      const end = dir > 0 ? 170 : -170;
      const start = -end;
      if ((dir > 0 && car.x > end) || (dir < 0 && car.x < end)) {
        if (Math.hypot(start - px, car.z - pz) > 75) {
          car.x = start;
        } else {
          car.x = end;
          car.speed = 0;
          car.cruise = 0;
        }
      }
    }
  }

  _vertical(car, dt) {
    if (car.airborne) {
      car.airTime += dt;
      car.vy -= 22 * dt;
      car.y += car.vy * dt;
      const gh = 0;
      if (car.y <= gh) {
        car.y = gh;
        car.airborne = false;
        const t = car.airTime;
        car.airTime = 0;
        car.vy = 0;
        if (car.driver === 'player') this.G.onCarLand(car, t);
        car.speed *= 0.92;
      }
      return;
    }
    const rh = this.rampAt(car.x, car.z);
    if (rh) {
      car.y = rh.y;
      car.onRamp = rh;
      car.vy = car.speed * rh.slope * 1.55;
      car.pitch = -Math.atan(rh.slope);
    } else if (car.onRamp) {
      const v = car.vy;
      car.onRamp = null;
      if (car.y > 0.35 && v > 2.5) {
        car.airborne = true;
        car.airTime = 0;
        car.vy = v;
      } else {
        car.vy = 0;
        car.y = 0;
        car.pitch = 0;
      }
    } else {
      if (car.y > 0) car.y = Math.max(0, car.y - 7 * dt);
    }
    if (!car.onRamp) {
      if (car.airborne) car.pitch = damp(car.pitch, clamp(-car.vy * 0.032, -0.32, 0.26), 5, dt);
      else car.pitch = damp(car.pitch, 0, 12, dt);
    }
  }

  _carCarCollisions() {
    const cars = this.cars;
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        const cdx = b.x - a.x;
        const cdz = b.z - a.z;
        if (Math.abs(cdx) > 7 || Math.abs(cdz) > 7) continue;
        if (Math.abs(a.y - b.y) > 1.4) continue;
        const afx = Math.sin(a.heading), afz = Math.cos(a.heading);
        const bfx = Math.sin(b.heading), bfz = Math.cos(b.heading);
        let bestPen = 0;
        let bnx = 0;
        let bnz = 0;
        for (const oa of [a.halfLen, -a.halfLen]) {
          for (const ob of [b.halfLen, -b.halfLen]) {
            const ax = a.x + afx * oa, az = a.z + afz * oa;
            const bx = b.x + bfx * ob, bz = b.z + bfz * ob;
            const dx = bx - ax, dz = bz - az;
            const min = a.colR + b.colR - 0.12;
            const d2 = dx * dx + dz * dz;
            if (d2 < min * min) {
              const d = Math.sqrt(d2) || 0.001;
              const pen = min - d;
              if (pen > bestPen) {
                bestPen = pen;
                bnx = dx / d;
                bnz = dz / d;
              }
            }
          }
        }
        if (bestPen > 0) {
          const push = Math.min(bestPen, 0.5);
          const aStatic = a.ai !== 'traffic' && a.ai !== 'chase' && a.driver !== 'player';
          const bStatic = b.ai !== 'traffic' && b.ai !== 'chase' && b.driver !== 'player';
          const wa = aStatic ? 0.15 : bStatic ? 1 : 0.5;
          const wb = bStatic ? 0.15 : aStatic ? 1 : 0.5;
          a.x -= bnx * push * wa;
          a.z -= bnz * push * wa;
          b.x += bnx * push * wb;
          b.z += bnz * push * wb;
          const rel = Math.abs(a.speed - b.speed);
          a.speed *= 0.86;
          b.speed *= 0.86;
          if (rel > 8) {
            if (a.driver === 'player') this.G.onCarCrash(a);
            if (b.driver === 'player') this.G.onCarCrash(b);
          }
          if (aStatic) this.colliders.resolveCircle(a.x, a.z, a.colR);
          if (bStatic) this.colliders.resolveCircle(b.x, b.z, b.colR);
        }
      }
    }
  }

  update(dt) {
    const G = this.G;
    const input = G.input;
    for (const car of this.cars) {
      if (car.driver === 'player') {
        this._playerDrive(car, dt);
      } else if (car.ai === 'traffic') {
        this._trafficDrive(car, dt);
      } else if (car.ai === 'chase') {
        this._chaseDrive(car, dt);
      } else {
        car.speed = damp(car.speed, 0, 8, dt);
        if (Math.abs(car.speed) < 0.02) car.speed = 0;
        car.steer = damp(car.steer, 0, 8, dt);
      }
    }
    for (const car of this.cars) {
      if (Math.abs(car.speed) > 0.001) this._moveCar(car, dt);
    }
    for (const car of this.cars) this._trafficWrap(car);
    this._carCarCollisions();
    for (const car of this.cars) {
      this._vertical(car, dt);
      car.sync(dt);
    }
    void input;
  }

  // Targets for the player's bullets.
  targets() {
    const out = [];
    for (const c of this.cars) {
      out.push({
        kind: 'car',
        car: c,
        x: c.x,
        y: c.y + 0.85,
        z: c.z,
        r: 1.45,
        takeHit: () => {
          c.speed *= 0.85;
        },
      });
    }
    return out;
  }
}
