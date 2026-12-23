import * as THREE from 'three';
import { buildHuman, animateWalk } from './chars.js';
import { clamp, damp, angleDelta } from './util.js';
import { isWater } from './city.js';

const CIV_LOOKS = [
  { skin: 0xd9a066, shirt: 0xff5f8f, pants: 0xe9e4d8, hair: 0x2a1c14 },
  { skin: 0x8a5a3a, shirt: 0x2de2e6, pants: 0x2b3a55, hair: 0x151515 },
  { skin: 0xf0c29a, shirt: 0xffd23f, pants: 0x4a6b8a, hair: 0x6b3e1f },
  { skin: 0xc98e62, shirt: 0xf4f1e8, pants: 0x3a7d5c, hair: 0x1c1a1a },
  { skin: 0xe8b88a, shirt: 0xb56bff, pants: 0x2a2d3a, hair: 0x3d2b1f },
  { skin: 0x9a6844, shirt: 0xff7a1a, pants: 0xe6dccb, hair: 0x151515 },
  { skin: 0xf2cfa8, shirt: 0x5dff9b, pants: 0x33415c, hair: 0x8a5a2b, cap: 0xff3d9a },
  { skin: 0x7a4e33, shirt: 0xf2a6c0, pants: 0x2b3a55, hair: 0x151515 },
];

export class Peds {
  constructor(G) {
    this.G = G;
    this.scene = G.scene;
    this.list = [];
    this.rng = G.rng;
    this._spawnCivilians(21);
  }

  // ---------------------------------------------------------------
  // Spawning
  // ---------------------------------------------------------------
  _pickSpawn() {
    const G = this.G;
    const rings = G.city.pedRings;
    const px = G.player.pos.x;
    const pz = G.player.pos.z;
    for (let k = 0; k < 40; k++) {
      const ring = rings[Math.floor(this.rng() * rings.length)];
      const idx = Math.floor(this.rng() * ring.length);
      const [x, z] = ring[idx];
      if (Math.hypot(x - px, z - pz) < 28) continue;
      if (this.list.some((p) => p.alive && Math.hypot(p.x - x, p.z - z) < 5)) continue;
      return { ring, idx, x, z };
    }
    const ring = rings[0];
    const [x, z] = ring[0];
    return { ring, idx: 0, x, z };
  }

  _base(kind, x, z, look, opts = {}) {
    const rig = buildHuman({ ...look, scale: opts.scale ?? 0.95 });
    rig.root.position.set(x, 0, z);
    this.scene.add(rig.root);
    const p = {
      kind,
      rig,
      x,
      z,
      heading: opts.heading ?? this.rng() * Math.PI * 2,
      hp: opts.hp ?? 80,
      maxHp: opts.hp ?? 80,
      alive: true,
      gone: false,
      state: kind === 'civ' ? 'walk' : 'fight',
      phase: this.rng() * 6,
      speed: 0,
      ring: opts.ring || null,
      wpIdx: opts.wpIdx ?? 0,
      nextIdx: opts.nextIdx ?? 1,
      scareT: 0,
      threatX: 0,
      threatZ: 0,
      fleeTurn: 0,
      downT: 0,
      shootT: 0.6 + this.rng() * 0.7,
      flash: 0,
      boss: !!opts.boss,
      name: opts.name || null,
    };
    this.list.push(p);
    return p;
  }

  _spawnCivilians(n) {
    const G = this.G;
    for (let i = 0; i < n; i++) {
      const s = this._pickSpawn();
      const look = CIV_LOOKS[Math.floor(this.rng() * CIV_LOOKS.length)];
      const len = s.ring.length;
      const dir = this.rng() < 0.5 ? 1 : -1;
      const p = this._base('civ', s.x, s.z, look, {
        hp: 80,
        ring: s.ring,
        wpIdx: s.idx,
        nextIdx: (s.idx + dir + len) % len,
      });
      p.heading = Math.atan2(s.ring[p.nextIdx][0] - s.x, s.ring[p.nextIdx][1] - s.z);
      void G;
    }
  }

  spawnFleeing(x, z) {
    const r = this.G.colliders.resolveCircle(x, z, 0.45);
    if (isWater(r.x, r.z)) return;
    const look = CIV_LOOKS[Math.floor(this.rng() * CIV_LOOKS.length)];
    const p = this._base('civ', r.x, r.z, look, { hp: 80, ring: this.G.city.pedRings[0], wpIdx: 0, nextIdx: 1 });
    p.state = 'flee';
    p.scareT = 9;
    p.threatX = this.G.player.pos.x;
    p.threatZ = this.G.player.pos.z;
    p.heading = Math.atan2(p.x - p.threatX, p.z - p.threatZ);
  }

  spawnEnemy(x, z, opts = {}) {
    const look = opts.boss
      ? { skin: 0xb07a4e, shirt: 0x1a1a22, pants: 0x2a1a1a, hair: 0x101010, glasses: true, jacket: 0xb3261e, scale: 1.04 }
      : { skin: [0xd9a066, 0x8a5a3a, 0xc98e62][Math.floor(this.rng() * 3)], shirt: 0xb3261e, pants: 0x23252d, hair: 0x151515, cap: 0x7a1414 };
    const p = this._base('enemy', x, z, look, {
      hp: opts.hp ?? 55,
      boss: !!opts.boss,
      name: opts.name || null,
      scale: opts.boss ? 1.05 : 0.95,
    });
    p.heading = Math.atan2(this.G.player.pos.x - x, this.G.player.pos.z - z);
    p.maxHp = p.hp;
    return p;
  }

  spawnCop(x, z) {
    const r = this.G.colliders.resolveCircle(x, z, 0.45);
    if (isWater(r.x, r.z)) return null;
    const look = { skin: [0xd9a066, 0x8a5a3a, 0xf0c29a, 0xc98e62][Math.floor(this.rng() * 4)], shirt: 0x3b6fd4, pants: 0x1b2a4a, hair: 0x1c1a1a, cap: 0x1e3a8a, jacket: 0x1e3a8a };
    const p = this._base('cop', r.x, r.z, look, { hp: 70 });
    p.heading = Math.atan2(this.G.player.pos.x - p.x, this.G.player.pos.z - p.z);
    return p;
  }

  aliveEnemies() {
    return this.list.filter((p) => p.kind === 'enemy' && p.alive).length;
  }

  aliveCops() {
    return this.list.filter((p) => p.kind === 'cop' && p.alive).length;
  }

  enemies() {
    return this.list.filter((p) => p.kind === 'enemy' && p.alive);
  }

  // ---------------------------------------------------------------
  // Damage
  // ---------------------------------------------------------------
  hit(p, dmg, srcKind, dirx = 0, dirz = 0) {
    if (!p.alive) return;
    const G = this.G;
    p.hp -= dmg;
    p.flash = 0.14;
    if (p.hp <= 0) {
      this.kill(p, srcKind, dirx, dirz);
      return;
    }
    if (p.kind === 'civ') {
      p.state = 'flee';
      p.scareT = 9;
      p.fleeTurn = 0;
      p.threatX = G.player.pos.x;
      p.threatZ = G.player.pos.z;
      if (srcKind === 'player' || srcKind === 'car_player') {
        G.police.crime(1, 'Assault!');
        G.hud.toast('Witnesses called the cops!');
      }
    }
  }

  kill(p, srcKind, dirx = 0, dirz = 0) {
    if (!p.alive) return;
    const G = this.G;
    p.alive = false;
    p.state = 'down';
    p.downT = 0;
    p.hp = 0;
    p.kx = dirx;
    p.kz = dirz;
    if (p.kind === 'civ') {
      if (srcKind === 'player') G.police.crime(2, 'Murder!');
      else if (srcKind === 'car_player') G.police.crime(2, 'Hit and run!');
    } else if (p.kind === 'cop') {
      if (srcKind === 'player' || srcKind === 'car_player') G.police.onCopDown(p);
    } else if (p.kind === 'enemy') {
      G.onEnemyDown(p);
    }
  }

  scare(x, z, radius, threatX = x, threatZ = z) {
    for (const p of this.list) {
      if (!p.alive || p.kind !== 'civ') continue;
      if (Math.hypot(p.x - x, p.z - z) > radius) continue;
      if (p.state === 'flee' && p.scareT > 3) continue;
      p.state = 'flee';
      p.scareT = 7 + this.rng() * 3;
      p.fleeTurn = 0;
      p.threatX = threatX;
      p.threatZ = threatZ;
      p.heading = Math.atan2(p.x - threatX, p.z - threatZ);
    }
  }

  onGunshot(x, z) {
    this.scare(x, z, 27, x, z);
  }

  // Bullet targets for the player's gun.
  targets() {
    const out = [];
    for (const p of this.list) {
      if (!p.alive) continue;
      out.push({
        kind: p.kind,
        ped: p,
        x: p.x,
        y: 1.05,
        z: p.z,
        r: p.boss ? 0.68 : 0.56,
        takeHit: (dmg, dx, dz) => this.hit(p, dmg, 'player', dx, dz),
      });
    }
    return out;
  }

  // ---------------------------------------------------------------
  // Car vs pedestrian
  // ---------------------------------------------------------------
  checkCarHits(vehicles) {
    for (const car of vehicles.cars) {
      const sp = Math.abs(car.speed);
      if (sp < 4.2 || car.airborne) continue;
      const fx = Math.sin(car.heading);
      const fz = Math.cos(car.heading);
      const isPlayer = car.driver === 'player';
      for (const p of this.list) {
        if (!p.alive) continue;
        const dx = p.x - car.x;
        const dz = p.z - car.z;
        if (Math.abs(dx) > 5.5 || Math.abs(dz) > 5.5) continue;
        const lf = dx * fx + dz * fz;
        const lr = dx * -fz + dz * fx;
        if (Math.abs(lf) < car.spec.len * 0.5 + 0.5 && Math.abs(lr) < car.spec.wid * 0.5 + 0.22) {
          const dmg = sp * 3.0;
          this.hit(p, dmg, isPlayer ? 'car_player' : 'car', fx * Math.sign(car.speed), fz * Math.sign(car.speed));
          if (p.alive && p.kind === 'civ') {
            p.x += fx * 1.2;
            p.z += fz * 1.2;
            this.G.colliders.resolveCircle(p.x, p.z, 0.42);
          }
          car.speed *= 0.86;
        }
      }
    }
  }

  // ---------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------
  update(dt, time) {
    const G = this.G;
    const pl = G.player;
    const car = G.vehicles.playerCar;
    const px = pl.inCar && car ? car.x : pl.pos.x;
    const pz = pl.inCar && car ? car.z : pl.pos.z;

    for (const p of this.list) {
      if (p.flash > 0) {
        p.flash -= dt;
        const on = p.flash > 0;
        for (const m of p.rig.flashMats) {
          m.emissive.setHex(on ? 0xff2222 : 0x000000);
          m.emissiveIntensity = on ? 0.9 : 0;
        }
      }
      if (!p.alive) {
        this._updateDown(p, dt, px, pz);
        continue;
      }
      if (p.kind === 'civ') this._updateCiv(p, dt);
      else this._updateFighter(p, dt, px, pz, pl);
    }
    // drop gone peds
    if (this.list.some((p) => p.gone)) this.list = this.list.filter((p) => !p.gone);

    // car vs people (uses the player position resolved above)
    this.checkCarHits(G.vehicles);
  }

  _updateDown(p, dt, px, pz) {
    p.downT += dt;
    p.speed = 0;
    const rig = p.rig;
    rig.root.position.set(p.x, damp(rig.root.position.y, 0.26, 9, dt), p.z);
    rig.root.rotation.x = damp(rig.root.rotation.x, -Math.PI / 2, 11, dt);
    rig.legL.rotation.x = damp(rig.legL.rotation.x, 0.12, 8, dt);
    rig.legR.rotation.x = damp(rig.legR.rotation.x, -0.1, 8, dt);
    rig.armL.rotation.x = damp(rig.armL.rotation.x, -0.4, 8, dt);
    rig.armR.rotation.x = damp(rig.armR.rotation.x, 0.5, 8, dt);
    if (p.downT > 11) {
      if (p.kind === 'civ') {
        // Respawn somewhere far from the player.
        const s = this._pickSpawn();
        const ring = s.ring;
        const len = ring.length;
        p.x = s.x;
        p.z = s.z;
        p.ring = ring;
        p.wpIdx = s.idx;
        p.nextIdx = (s.idx + 1) % len;
        p.alive = true;
        p.state = 'walk';
        p.hp = p.maxHp;
        p.scareT = 0;
        p.downT = 0;
        rig.root.position.set(p.x, 0, p.z);
        rig.root.rotation.set(0, p.heading, 0);
        void px;
        void pz;
      } else {
        rig.root.visible = false;
        p.gone = true;
      }
    }
  }

  _updateCiv(p, dt) {
    const G = this.G;
    if (p.state === 'flee') {
      p.scareT -= dt;
      if (p.scareT <= 0) {
        p.state = 'walk';
        p.fleeTurn = 0;
        // join the nearest ring
        let best = null;
        let bd = 1e9;
        for (const ring of G.city.pedRings) {
          for (let i = 0; i < ring.length; i++) {
            const d = Math.hypot(ring[i][0] - p.x, ring[i][1] - p.z);
            if (d < bd) {
              bd = d;
              best = { ring, i };
            }
          }
        }
        if (best) {
          p.ring = best.ring;
          p.wpIdx = best.i;
          p.nextIdx = (best.i + 1) % best.ring.length;
        }
      } else {
        // keep the threat updated to the player if they are close
        const dpl = Math.hypot(p.x - G.player.pos.x, p.z - G.player.pos.z);
        if (dpl < 18) {
          p.threatX = G.player.pos.x;
          p.threatZ = G.player.pos.z;
        }
        const sp = 5.0;
        let ang = Math.atan2(p.x - p.threatX, p.z - p.threatZ) + p.fleeTurn;
        for (let k = 0; k < 4; k++) {
          const mx = Math.sin(ang);
          const mz = Math.cos(ang);
          const nx = p.x + mx * sp * dt;
          const nz = p.z + mz * sp * dt;
          if (!isWater(nx, nz)) {
            const r = G.colliders.resolveCircle(nx, nz, 0.42);
            const moved = Math.hypot(r.x - p.x, r.z - p.z);
            if (moved > sp * dt * 0.45) {
              p.x = r.x;
              p.z = r.z;
              p.heading = ang;
              p.speed = sp;
              p.phase += sp * dt * 1.8;
              break;
            }
          }
          ang += 1.15;
          p.fleeTurn += 1.15;
        }
        this._animate(p, dt);
        return;
      }
    }
    // Walk around the block ring
    const ring = p.ring;
    if (!ring) return;
    const tgt = ring[p.nextIdx];
    const dx = tgt[0] - p.x;
    const dz = tgt[1] - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.5) {
      p.wpIdx = p.nextIdx;
      const len = ring.length;
      p.nextIdx = (p.wpIdx + (this.rng() < 0.5 ? 1 : len - 1)) % len;
      p.speed = 0;
    } else {
      const sp = 1.45;
      p.x += (dx / d) * sp * dt;
      p.z += (dz / d) * sp * dt;
      const th = Math.atan2(dx, dz);
      p.heading += angleDelta(p.heading, th) * (1 - Math.exp(-6 * dt));
      p.speed = sp;
      p.phase += sp * dt * 2.2;
    }
    this._animate(p, dt);
  }

  _updateFighter(p, dt, px, pz, pl) {
    const G = this.G;
    // Officers give up and walk away once the heat is gone.
    if (p.retreat) {
      p.retreatT -= dt;
      const ax = p.x - px;
      const az = p.z - pz;
      const ad = Math.hypot(ax, az) || 1;
      const nx = p.x + (ax / ad) * 4.2 * dt;
      const nz = p.z + (az / ad) * 4.2 * dt;
      p.heading = Math.atan2(ax, az);
      if (!isWater(nx, nz)) {
        const r = G.colliders.resolveCircle(nx, nz, 0.44);
        if (Math.hypot(r.x - p.x, r.z - p.z) > 0.01) {
          p.x = r.x;
          p.z = r.z;
          p.speed = 4.2;
          p.phase += 4.2 * dt * 1.9;
        }
      }
      if (p.retreatT <= 0) {
        p.gone = true;
        p.rig.root.visible = false;
      }
      this._animate(p, dt);
      return;
    }
    const dx = px - p.x;
    const dz = pz - p.z;
    const d = Math.hypot(dx, dz) || 0.001;
    const targetH = Math.atan2(dx, dz);
    p.heading += angleDelta(p.heading, targetH) * (1 - Math.exp(-8 * dt));
    const los = d < 34 && !G.colliders.segmentBlocked(p.x, p.z, px, pz, 0);
    const isCop = p.kind === 'cop';

    // Movement
    let wantMove = false;
    if (isCop) wantMove = d > 11 || (!los && d > 4);
    else wantMove = d > 13 || (!los && d > 3);
    p.speed = 0;
    if (wantMove && d > 1.5) {
      const sp = isCop ? 4.5 : (p.boss ? 1.3 : 2.1);
      const mx = dx / d;
      const mz = dz / d;
      const nx = p.x + mx * sp * dt;
      const nz = p.z + mz * sp * dt;
      if (!isWater(nx, nz)) {
        const r = G.colliders.resolveCircle(nx, nz, 0.44);
        const moved = Math.hypot(r.x - p.x, r.z - p.z);
        if (moved > sp * dt * 0.3) {
          p.x = r.x;
          p.z = r.z;
          p.speed = sp;
          p.phase += sp * dt * 1.9;
        }
      }
    }

    // Shooting / melee
    const shootRange = isCop ? 13.5 : 27;
    p.shootT -= dt;
    if (p.shootT <= 0 && d < shootRange && los && !pl.dead) {
      if (isCop && d < 2.3) {
        p.shootT = 0.85;
        pl.takeDamage(9, p.x, p.z);
        G.fx.flash(p.x + Math.sin(p.heading) * 0.6, 1.3, p.z + Math.cos(p.heading) * 0.6, 0x9fd0ff, 0.3);
      } else {
        p.shootT = (isCop ? 0.95 : p.boss ? 0.58 : 1.05) + this.rng() * 0.35;
        this._fireAtPlayer(p, px, pz, d, pl);
      }
    }
    this._animate(p, dt);
  }

  _fireAtPlayer(p, px, pz, d, pl) {
    const G = this.G;
    const isCop = p.kind === 'cop';
    const dmg = p.boss ? 11 : isCop ? 8 : 7;
    const mx = p.x + Math.sin(p.heading) * 0.55;
    const mz = p.z + Math.cos(p.heading) * 0.55;
    const my = 1.3;
    let chance = isCop ? 0.5 - d * 0.014 : 0.56 - d * 0.012;
    chance = clamp(chance, 0.1, 0.55);
    if (pl.inCar) chance *= 0.5;
    if (pl.sprinting) chance *= 0.82;
    const hit = this.rng() < chance;
    const tx = px + (hit ? 0 : (this.rng() - 0.5) * 3.0);
    const ty = 1.1 + (hit ? 0 : (this.rng() - 0.5) * 1.6);
    const tz = pz + (hit ? 0 : (this.rng() - 0.5) * 3.0);
    G.fx.tracer(mx, my, mz, tx, ty, tz, isCop ? 0x9fd0ff : 0xffb36b);
    G.fx.flash(mx, my, mz, 0xffd27a, 0.32);
    if (hit) pl.takeDamage(dmg, p.x, p.z);
  }

  _animate(p, dt) {
    const rig = p.rig;
    rig.root.position.set(p.x, 0, p.z);
    rig.root.rotation.set(0, p.heading, 0);
    animateWalk(rig, p.speed, p.phase, true);
    if (p.kind !== 'civ' && !p.retreat) {
      // armed pose: right arm raised forward
      rig.armR.rotation.x = damp(rig.armR.rotation.x, p.speed > 0.3 ? -0.9 : -1.45, 12, dt);
      rig.armL.rotation.x = damp(rig.armL.rotation.x, -0.9, 10, dt);
    }
    void dt;
  }
}
