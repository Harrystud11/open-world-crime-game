import * as THREE from 'three';
import { buildHuman, animateWalk } from './chars.js';
import { clamp, damp, angleDelta } from './util.js';
import { isWater, BOUNDS, PLACES } from './city.js';

export const WEAPONS = [
  { id: 'fists', name: 'Fists', melee: true, dmg: 28 },
  { id: 'pistol', name: 'Solara 9', mag: 12, dmg: 34, rate: 0.27, spread: 0.008, reload: 1.2, auto: false },
  { id: 'smg', name: 'Breezer SMG', mag: 30, dmg: 17, rate: 0.085, spread: 0.03, reload: 1.65, auto: true },
];

function buildGun() {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.35, metalness: 0.7 });
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, 0.36), dark);
  slide.position.set(0, 0.06, 0.2);
  g.add(slide);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.17, 0.09), dark);
  grip.position.set(0, -0.04, 0.06);
  grip.rotation.x = 0.25;
  g.add(grip);
  return g;
}

export class Player {
  constructor(G) {
    this.G = G;
    this.camera = G.camera;
    this.rig = buildHuman({
      skin: 0xd39a6a,
      shirt: 0x0e8f8a,
      jacket: 0xf4efe4,
      pants: 0x2b3a55,
      shoes: 0x6a4326,
      hair: 0x15120f,
      glasses: true,
      scale: 0.96,
    });
    this.gun = buildGun();
    this.gun.position.set(0, -0.52, 0.08);
    this.gun.visible = false;
    this.rig.armR.add(this.gun);
    G.scene.add(this.rig.root);
    this.rig.root.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });

    this.pos = new THREE.Vector3(PLACES.start.x, 0, PLACES.start.z);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI / 2; // camera looks toward -X (the city skyline) at spawn
    this.pitch = -0.05;
    this.facing = -Math.PI / 2;
    this.onGround = true;
    this.inCar = false;
    this.radius = 0.42;
    this.walkPhase = 0;
    this.hp = 100;
    this.maxHp = 100;
    this.dead = false;
    this.lastHurt = -100;
    this.hurtFlash = 0;
    this.unlocked = [true, true, false];
    this.weaponIdx = 1;
    this.ammo = [0, 12, 0];
    this.reloadT = 0;
    this.fireCd = 0;
    this.meleeCd = 0;
    this.punchAnim = 0;
    this.aimT = 0;
    this.aiming = false;
    this.sprinting = false;
    this.camPos = new THREE.Vector3();
    this.camInit = false;
    this.camFov = 62;
    this.mapYaw = Math.PI / 2;
    this.shotsFired = 0;
    this.syncModel(0);
  }

  // ---------------------------------------------------------------
  spawn(x, z, yaw) {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = -0.05;
    this.facing = yaw + Math.PI;
    this.hp = this.maxHp;
    this.dead = false;
    this.inCar = false;
    this.onGround = true;
    this.camInit = false;
    this.reloadT = 0;
    this.fireCd = 0;
    this.aimT = 0;
    this.rig.root.visible = true;
    this.syncModel(0);
  }

  unlockWeapon(idx) {
    if (idx >= 0 && idx < this.unlocked.length) {
      this.unlocked[idx] = true;
      // A new gun comes loaded.
      if (!WEAPONS[idx].melee && this.ammo[idx] <= 0) this.ammo[idx] = WEAPONS[idx].mag;
    }
  }

  selectWeapon(idx) {
    if (!this.unlocked[idx] || idx === this.weaponIdx) return;
    this.weaponIdx = idx;
    this.reloadT = 0;
    this.fireCd = Math.max(this.fireCd, 0.15);
    this.G.hud.toast(WEAPONS[idx].name, 900);
  }

  cycleWeapon() {
    for (let k = 1; k <= 3; k++) {
      const i = (this.weaponIdx + k) % 3;
      if (this.unlocked[i]) {
        this.selectWeapon(i);
        return;
      }
    }
  }

  look(dx, dy) {
    const sens = 0.0023;
    this.yaw -= dx * sens;
    this.pitch = clamp(this.pitch - dy * sens, -0.95, 0.6);
  }

  forward3() {
    const cp = Math.cos(this.pitch);
    return { x: -Math.sin(this.yaw) * cp, y: Math.sin(this.pitch), z: -Math.cos(this.yaw) * cp };
  }

  reload() {
    const w = WEAPONS[this.weaponIdx];
    if (w.melee || this.reloadT > 0 || this.ammo[this.weaponIdx] >= w.mag) return;
    this.reloadT = w.reload;
  }

  shoot() {
    const G = this.G;
    const w = WEAPONS[this.weaponIdx];
    this.ammo[this.weaponIdx]--;
    this.fireCd = w.rate;
    this.aimT = 1.5;
    this.shotsFired++;
    const camF = this.forward3();
    const spread = w.spread * (this.sprinting ? 1.7 : 1);
    let dx = camF.x + (G.rng() - 0.5) * spread * 2;
    let dy = camF.y + (G.rng() - 0.5) * spread * 2;
    let dz = camF.z + (G.rng() - 0.5) * spread * 2;
    const dl = Math.hypot(dx, dy, dz);
    dx /= dl;
    dy /= dl;
    dz /= dl;
    const origin = this.camera.position;
    const res = G.fireBullet(origin, { x: dx, y: dy, z: dz }, w.dmg);
    // Muzzle in the world
    const fx = Math.sin(this.facing);
    const fz = Math.cos(this.facing);
    const rx = -fz;
    const rz = fx;
    const mx = this.pos.x + fx * 0.85 + rx * 0.25;
    const my = this.pos.y + 1.42;
    const mz = this.pos.z + fz * 0.85 + rz * 0.25;
    G.fx.tracer(mx, my, mz, res.point.x, res.point.y, res.point.z, 0xffe9a0);
    G.fx.flash(mx, my, mz, 0xffd27a, 0.34);
    this.pitch = clamp(this.pitch + 0.012 + G.rng() * 0.006, -0.95, 0.6);
    G.onPlayerShot(res);
    if (this.ammo[this.weaponIdx] <= 0) this.reload();
  }

  melee() {
    const G = this.G;
    this.meleeCd = 0.46;
    this.punchAnim = 1;
    this.aimT = 0.5;
    const fx = Math.sin(this.facing);
    const fz = Math.cos(this.facing);
    const targets = [...G.peds.targets(), ...G.police.targets()];
    let hitAny = false;
    for (const t of targets) {
      const dx = t.x - this.pos.x;
      const dz = t.z - this.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d < 2.4 && (dx * fx + dz * fz) / d > 0.25) {
        t.takeHit(28, fx, fz);
        G.fx.flash(t.x, 1.3, t.z, 0xffe08a, 0.36);
        hitAny = true;
        break;
      }
    }
    if (!hitAny) {
      // Punching a car sets off its alarm (a little chaos).
      for (const c of G.vehicles.cars) {
        if (Math.hypot(c.x - this.pos.x, c.z - this.pos.z) < c.spec.len * 0.5 + 1.0) {
          G.fx.flash(c.x - fx * 1.6, 1.0, c.z - fz * 1.6, 0xffe08a, 0.3);
          if (c.ai === 'traffic' || c.ai === 'occupied') G.peds.scare(c.x, c.z, 14, this.pos.x, this.pos.z);
          break;
        }
      }
    }
    G.onPlayerMelee();
  }

  takeDamage(dmg, fx, fz) {
    if (this.dead) return;
    if (this.G.state.godMode) return;
    if (this.inCar) dmg *= 0.55;
    this.hp -= dmg;
    this.lastHurt = this.G.time;
    this.hurtFlash = 1;
    this.G.hud.hurt();
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.G.onPlayerDeath();
    }
  }

  // ---------------------------------------------------------------
  update(dt) {
    const G = this.G;
    const input = G.input;
    const mouse = input.consumeMouse();
    if (this.dead) {
      this.updateCamera(dt);
      return;
    }
    if (this.inCar) {
      const car = G.vehicles.playerCar;
      if (car) {
        this.pos.set(car.x, car.y, car.z);
        this.facing = car.heading;
        this.mapYaw = car.heading;
      }
      this.updateCamera(dt);
      return;
    }

    // Camera look: mouse (pointer lock) + arrow keys (always available)
    this.look(mouse.dx, mouse.dy);
    const ak = 2.1 * dt;
    if (input.down('ArrowLeft')) this.yaw += ak;
    if (input.down('ArrowRight')) this.yaw -= ak;
    if (input.down('ArrowUp')) this.pitch = clamp(this.pitch + ak * 0.6, -0.95, 0.6);
    if (input.down('ArrowDown')) this.pitch = clamp(this.pitch - ak * 0.6, -0.95, 0.6);

    this.aiming = input.mouseDown('right') || this.aimT > 0;

    // Movement relative to the camera
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    let mx = 0;
    let mz = 0;
    if (input.down('KeyW')) {
      mx += fx;
      mz += fz;
    }
    if (input.down('KeyS')) {
      mx -= fx;
      mz -= fz;
    }
    if (input.down('KeyD')) {
      mx += rx;
      mz += rz;
    }
    if (input.down('KeyA')) {
      mx -= rx;
      mz -= rz;
    }
    const ml = Math.hypot(mx, mz);
    this.sprinting = !!(input.down('ShiftLeft') || input.down('ShiftRight')) && ml > 0 && !this.aiming;
    const maxSpeed = this.aiming ? 3.1 : this.sprinting ? 7.5 : 4.7;
    if (ml > 0) {
      mx /= ml;
      mz /= ml;
    }
    const accel = this.onGround ? 13 : 4.5;
    this.vel.x = damp(this.vel.x, mx * maxSpeed, accel, dt);
    this.vel.z = damp(this.vel.z, mz * maxSpeed, accel, dt);

    if (input.pressed('Space') && this.onGround) {
      this.vel.y = 7.4;
      this.onGround = false;
    }
    this.vel.y -= 22 * dt;

    let nx = this.pos.x + this.vel.x * dt;
    let nz = this.pos.z + this.vel.z * dt;
    nx = clamp(nx, BOUNDS.x0, BOUNDS.x1);
    nz = clamp(nz, BOUNDS.z0, BOUNDS.z1);
    if (isWater(nx, nz)) {
      nx = this.pos.x;
      nz = this.pos.z;
      this.vel.x = 0;
      this.vel.z = 0;
    } else {
      const rr = G.colliders.resolveCircle(nx, nz, this.radius);
      if (!isWater(rr.x, rr.z)) {
        nx = rr.x;
        nz = rr.z;
      }
    }
    this.pos.x = nx;
    this.pos.z = nz;
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= 0) {
      this.pos.y = 0;
      this.vel.y = 0;
      this.onGround = true;
    }

    // Facing
    const hsp = Math.hypot(this.vel.x, this.vel.z);
    let targetFacing = this.facing;
    if (this.aiming) targetFacing = Math.atan2(fx, fz);
    else if (hsp > 0.6) targetFacing = Math.atan2(this.vel.x, this.vel.z);
    this.facing += angleDelta(this.facing, targetFacing) * (1 - Math.exp(-14 * dt));
    this.mapYaw = this.facing;

    // Weapons
    if (input.pressed('Digit1')) this.selectWeapon(0);
    if (input.pressed('Digit2')) this.selectWeapon(1);
    if (input.pressed('Digit3')) this.selectWeapon(2);
    if (input.pressed('KeyQ')) this.cycleWeapon();
    if (this.fireCd > 0) this.fireCd -= dt;
    if (this.meleeCd > 0) this.meleeCd -= dt;
    if (this.aimT > 0) this.aimT -= dt;
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) this.ammo[this.weaponIdx] = WEAPONS[this.weaponIdx].mag;
    }
    const w = WEAPONS[this.weaponIdx];
    const wantFire = input.mouseDown('left') || input.wasClicked('left');
    if (w.melee) {
      if ((wantFire || input.pressed('KeyR')) && this.meleeCd <= 0) this.melee();
    } else {
      if (input.pressed('KeyR')) this.reload();
      if (wantFire && this.fireCd <= 0 && this.reloadT <= 0) {
        if (this.ammo[this.weaponIdx] > 0) this.shoot();
        else this.reload();
      }
    }

    // Health regen
    if (this.hp > 0 && this.hp < this.maxHp && G.time - this.lastHurt > 6) {
      this.hp = Math.min(this.maxHp, this.hp + 7 * dt);
    }
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.6);

    this.syncModel(dt);
    this.updateCamera(dt);
  }

  syncModel(dt) {
    const rig = this.rig;
    rig.root.visible = !this.inCar && !this.dead;
    rig.root.position.set(this.pos.x, this.pos.y, this.pos.z);
    rig.root.rotation.set(0, this.facing, 0);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    animateWalk(rig, this.onGround ? sp : 3, this.walkPhase, this.onGround);
    if (this.onGround) this.walkPhase += dt * sp * 2.1;
    const w = WEAPONS[this.weaponIdx];
    const moving = sp > 0.4 && this.onGround;
    if (w.melee) {
      rig.armR.rotation.z = damp(rig.armR.rotation.z, 0, 10, dt);
      rig.armL.rotation.z = damp(rig.armL.rotation.z, 0, 10, dt);
      if (this.punchAnim > 0) {
        this.punchAnim = Math.max(0, this.punchAnim - dt * 4.2);
        const k = Math.sin((1 - this.punchAnim) * Math.PI);
        rig.armR.rotation.x = -0.3 - k * 1.85;
        rig.armL.rotation.x = damp(rig.armL.rotation.x, -0.6, 10, dt);
      }
    } else {
      rig.armR.rotation.x = damp(rig.armR.rotation.x, this.aiming ? -1.5 : moving ? -0.95 : -1.25, 16, dt);
      rig.armR.rotation.z = damp(rig.armR.rotation.z, 0.04, 10, dt);
      rig.armL.rotation.x = damp(rig.armL.rotation.x, this.aiming ? -1.32 : moving ? -Math.sin(this.walkPhase) * 0.45 - 0.5 : -0.35, 12, dt);
      rig.armL.rotation.z = damp(rig.armL.rotation.z, this.aiming ? -0.34 : 0, 10, dt);
    }
    this.gun.visible = !w.melee && !this.inCar && !this.dead;
    this.gun.scale.set(1, 1, w.id === 'smg' ? 1.5 : 1);
  }

  updateCamera(dt) {
    const cam = this.camera;
    const G = this.G;
    let tx;
    let ty;
    let tz;
    let lx;
    let ly;
    let lz;
    let fovTarget;
    let k;
    if (this.inCar && G.vehicles.playerCar) {
      const car = G.vehicles.playerCar;
      const h = car.heading;
      const fx = Math.sin(h);
      const fz = Math.cos(h);
      const speedK = Math.min(1, Math.abs(car.speed) / car.spec.maxSpeed);
      const dist = 7.4 + speedK * 1.6;
      const height = 3.1 + speedK * 0.2;
      tx = car.x - fx * dist;
      tz = car.z - fz * dist;
      ty = car.y + height;
      // Pull the camera in if a wall is behind the car.
      for (let s = 1; s <= 8; s++) {
        const tt = s / 8;
        const cx = car.x + (tx - car.x) * tt;
        const cz = car.z + (tz - car.z) * tt;
        if (G.colliders.pointBlocked(cx, cz, 0.35)) {
          const back = Math.max(0.25, (s - 1) / 8 - 0.03);
          tx = car.x + (tx - car.x) * back;
          tz = car.z + (tz - car.z) * back;
          break;
        }
      }
      lx = car.x + fx * 4;
      ly = car.y + 1.35;
      lz = car.z + fz * 4;
      fovTarget = 64 + speedK * 10;
      k = 7.5;
    } else {
      const f = this.forward3();
      const aiming = this.aiming && !this.dead;
      const dist = aiming ? 3.0 : 5.3;
      const shoulder = aiming ? 0.72 : 0.45;
      const height = aiming ? 1.72 : 2.15;
      const rx = Math.cos(this.yaw);
      const rz = -Math.sin(this.yaw);
      const hx = this.pos.x;
      const hy = this.pos.y + height;
      const hz = this.pos.z;
      tx = hx - f.x * dist + rx * shoulder;
      ty = hy - f.y * dist;
      tz = hz - f.z * dist + rz * shoulder;
      // Camera collision: march from the player head to the target.
      let tt = 1;
      for (let s = 1; s <= 10; s++) {
        const u = s / 10;
        const cx = hx + (tx - hx) * u;
        const cz = hz + (tz - hz) * u;
        if (G.colliders.pointBlocked(cx, cz, 0.3)) {
          tt = Math.max(0.12, (s - 1) / 10 - 0.03);
          break;
        }
      }
      tx = hx + (tx - hx) * tt;
      ty = hy + (ty - hy) * tt;
      tz = hz + (tz - hz) * tt;
      if (ty < this.pos.y + 0.45) ty = this.pos.y + 0.45;
      lx = tx + f.x;
      ly = ty + f.y;
      lz = tz + f.z;
      fovTarget = aiming ? 50 : 62;
      k = aiming ? 20 : 15;
    }
    if (!this.camInit) {
      this.camInit = true;
      this.camPos.set(tx, ty, tz);
      this.camFov = fovTarget;
    } else {
      this.camPos.x = damp(this.camPos.x, tx, k, dt);
      this.camPos.y = damp(this.camPos.y, ty, k, dt);
      this.camPos.z = damp(this.camPos.z, tz, k, dt);
    }
    if (this.camPos.y < 0.5) this.camPos.y = 0.5;
    cam.position.copy(this.camPos);
    cam.lookAt(lx, ly, lz);
    this.camFov = damp(this.camFov, fovTarget, 8, dt);
    if (Math.abs(cam.fov - this.camFov) > 0.05) {
      cam.fov = this.camFov;
      cam.updateProjectionMatrix();
    }
  }
}
