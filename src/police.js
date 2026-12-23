import { isWater, PLACES } from './city.js';

// Wanted level, police spawns (cruisers + officers), losing the cops.
export class Police {
  constructor(G) {
    this.G = G;
    this.stars = 0;
    this.heat = 0;
    this.spawnT = 0;
    this.footT = 0;
    this.cars = [];
    this.copPeds = [];
    this.radarT = 0;
    this.lastCrimeT = -100;
    this.crimeFlash = 0;
  }

  crime(n, reason) {
    const G = this.G;
    if (G.player.dead) return;
    if (G.state.godMode) return;
    const before = this.stars;
    this.stars = Math.min(5, this.stars + n);
    this.heat = 0;
    this.crimeFlash = 1.2;
    if (this.stars > before) {
      G.hud.toast(reason ? `${reason}  ★${this.stars}` : `Wanted level ${this.stars}`, 1800);
      if (this.stars === 1) G.hud.bigToast('WANTED', 'The cops are on their way. Break line of sight to lose them.');
    }
  }

  setStars(n) {
    this.stars = Math.max(0, Math.min(5, n));
    this.heat = 0;
    if (this.stars < 2) this._retreatCops();
  }

  clear(removeCars = false) {
    this.stars = 0;
    this.heat = 0;
    for (const car of this.cars) {
      if (car.removed) continue;
      if (car.ai === 'chase') {
        if (removeCars) this.G.vehicles.remove(car);
        else {
          car.ai = 'none';
          car.leaving = true;
        }
      }
    }
    if (removeCars) this.cars = [];
    for (const p of this.copPeds) {
      if (p.alive) p.retreat = true;
    }
  }

  _retreatCops() {
    for (const p of this.copPeds) {
      if (p.alive && !p.retreat) {
        p.retreat = true;
        p.retreatT = 5 + Math.random() * 2;
      }
    }
    for (const car of this.cars) {
      if (!car.removed && car.ai === 'chase') {
        car.ai = 'none';
        car.leaving = true;
      }
    }
  }

  onCopDown() {
    this.crime(2, 'Officer down!');
  }

  onPoliceCarStolen(car) {
    const G = this.G;
    if (car.occupied && car.deployed === 0) {
      // Pull the officer out and let them fight on foot.
      const rx = Math.cos(car.heading) * 2.2;
      const rz = -Math.sin(car.heading) * 2.2;
      const cop = G.peds.spawnCop(car.x + rx, car.z + rz);
      if (cop) this.copPeds.push(cop);
      G.police.crime(2, 'Carjacking a cop!');
    } else {
      G.police.crime(1, 'Stealing a police car!');
    }
    car.deployed = 2;
    car.tag = null;
    car.leaving = false;
  }

  targets() {
    const out = [];
    for (const p of this.copPeds) {
      if (p.alive) {
        out.push({
          kind: 'cop',
          ped: p,
          x: p.x,
          y: 1.05,
          z: p.z,
          r: 0.58,
          takeHit: (dmg, dx, dz) => this.G.peds.hit(p, dmg, 'player', dx, dz),
        });
      }
    }
    return out;
  }

  _spawnCopNear(px, pz, minD, maxD) {
    const G = this.G;
    const wps = G.city.pedWaypoints;
    const cands = [];
    for (let i = 0; i < 60; i++) {
      const w = wps[Math.floor(G.rng() * wps.length)];
      const d = Math.hypot(w.x - px, w.z - pz);
      if (d >= minD && d <= maxD && !isWater(w.x, w.z)) cands.push(w);
    }
    if (!cands.length) return null;
    const w = cands[Math.floor(G.rng() * cands.length)];
    const cop = G.peds.spawnCop(w.x, w.z);
    if (cop) this.copPeds.push(cop);
    return cop;
  }

  update(dt) {
    const G = this.G;
    const pl = G.player;
    const v = G.vehicles;
    const pc = v.playerCar;
    const px = pl.inCar && pc ? pc.x : pl.pos.x;
    const pz = pl.inCar && pc ? pc.z : pl.pos.z;

    if (this.crimeFlash > 0) this.crimeFlash -= dt;

    // Cleanup lists
    this.cars = this.cars.filter((c) => !c.removed);
    this.copPeds = this.copPeds.filter((p) => !p.gone);

    // Remove police cars that gave up and drove far away.
    for (const car of this.cars) {
      if (car.leaving && Math.hypot(car.x - px, car.z - pz) > 75) v.remove(car);
    }

    // ---- Losing / lowering the wanted level ----
    if (this.stars > 0) {
      let seen = false;
      for (const p of this.copPeds) {
        if (p.alive && !p.retreat && Math.hypot(p.x - px, p.z - pz) < 46) {
          seen = true;
          break;
        }
      }
      if (!seen) {
        for (const car of this.cars) {
          if ((car.ai === 'chase' || car.deployed === 0) && !car.removed && Math.hypot(car.x - px, car.z - pz) < 50) {
            seen = true;
            break;
          }
        }
      }
      if (seen) {
        this.heat = 0;
      } else {
        this.heat += dt;
        const limit = 9 + this.stars * 2.5;
        if (this.heat > limit) {
          this.heat = 0;
          this.stars -= 1;
          if (this.stars === 0) {
            G.hud.toast('You lost the cops!', 2200);
            G.hud.bigToast('HEAT CLEARED', 'The heat is off... for now.');
            this._retreatCops();
          } else {
            G.hud.toast(`Wanted level down  ★${this.stars}`, 1600);
            if (this.stars < 2) this._retreatCops();
          }
        }
      }
    }

    // ---- Spawning ----
    this.spawnT -= dt;
    this.footT -= dt;
    if (this.stars > 0) {
      const chaseCars = this.cars.filter((c) => !c.removed && c.ai === 'chase');
      const wantCars = Math.min(3, this.stars);
      if (chaseCars.length < wantCars && this.spawnT <= 0) {
        const p = v.roadPointNear(px, pz, 50, 92);
        if (p) {
          const car = v.spawn({ type: 'police', color: 0xf2f3f6, x: p.x, z: p.z, heading: p.heading, ai: 'chase', occupied: true, tag: 'police' });
          car.sirenT = 0;
          this.cars.push(car);
          this.spawnT = 3.2;
        } else this.spawnT = 0.6;
      }
      const aliveCops = this.copPeds.filter((p) => p.alive && !p.retreat).length;
      const wantFoot = Math.min(4, this.stars + 1);
      if (aliveCops < wantFoot && this.footT <= 0) {
        const cop = this._spawnCopNear(px, pz, 26, 46);
        if (cop) this.footT = 2.6 + G.rng() * 2.4;
        else this.footT = 0.8;
      }
    }

    // ---- Cruiser behaviour: deploy officers when close enough ----
    for (const car of this.cars) {
      if (car.removed || car.ai !== 'chase') continue;
      const d = Math.hypot(car.x - px, car.z - pz);
      // keep very distant cruisers in the fight
      if (d > 165) {
        const p = v.roadPointNear(px, pz, 55, 85);
        if (p) {
          car.x = p.x;
          car.z = p.z;
          car.heading = Math.atan2(px - p.x, pz - p.z);
          car.speed = 8;
        }
      }
      const slowPlayer = !pl.inCar || (pc && Math.abs(pc.speed) < 5.5);
      if (d < 14 && Math.abs(car.speed) < 6.5 && slowPlayer && car.deployed < 2 && pl.pos.y < 1.2) {
        car.deployed = 2;
        car.ai = 'none';
        car.occupied = false;
        const rx = Math.cos(car.heading) * 2.1;
        const rz = -Math.sin(car.heading) * 2.1;
        for (const s of [1, -1]) {
          const cop = G.peds.spawnCop(car.x + rx * s, car.z + rz * s);
          if (cop) this.copPeds.push(cop);
        }
      }
    }
  }
}
