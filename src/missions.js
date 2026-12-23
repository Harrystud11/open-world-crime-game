import * as THREE from 'three';
import { PLACES } from './city.js';
import { money } from './util.js';

// The story: five short jobs for Rico Vega in Solara Bay.
export const MISSIONS = [
  {
    id: 'first-shift',
    title: 'First Shift',
    giver: 'Marisol Cruz',
    giverPos: PLACES.club,
    where: 'Tidal Club · Beach Strip',
    brief: 'Marisol has a van waiting at the Casa Luna Motel. Bring it to the Tidal Club without scratching the paint.',
    reward: 400,
    steps: [
      {
        type: 'stealCar',
        vehicle: { type: 'van', color: 0x14b3a6, x: PLACES.casa.x, z: PLACES.casa.z, heading: Math.PI / 2, name: 'Teal Breeze van' },
        text: 'Steal the teal van at the Casa Luna Motel',
      },
      { type: 'deliverCar', x: PLACES.clubDrop.x, z: PLACES.clubDrop.z, r: 7.5, text: 'Drive the van to the Tidal Club' },
    ],
  },
  {
    id: 'repo-run',
    title: 'Repo Run',
    giver: 'Dex Moreno',
    giverPos: PLACES.garage,
    where: "Dex's Garage · West Side",
    brief: 'A courier is parked downtown in a coral-orange sports car. Dex wants it back. Take it, lose the cops, park it outside the garage.',
    reward: 600,
    steps: [
      {
        type: 'stealCar',
        vehicle: { type: 'sport', color: 0xff7a1a, x: 35.4, z: -58, heading: Math.PI, occupied: true, name: 'Coral GT' },
        text: 'Take the orange sports car downtown (the driver will not like it)',
      },
      { type: 'loseWanted', text: 'Lose the cops' },
      { type: 'deliverCar', x: PLACES.garageDrop.x, z: PLACES.garageDrop.z, r: 8, text: "Park the car outside Dex's Garage" },
    ],
  },
  {
    id: 'dock-shakedown',
    title: 'Dock Shakedown',
    giver: 'Tito Salas',
    giverPos: PLACES.docks,
    where: 'Solara Docks · Container Yard',
    brief: 'The Red Marlin crew is leaning on Tito at the container yard. Tito lends you a Breezer SMG. Clear them out.',
    reward: 800,
    steps: [
      { type: 'giveWeapon', idx: 2, msg: 'Tito slides you a Breezer SMG. Press 3 to switch to it.' },
      { type: 'goto', x: PLACES.yardEntry.x, z: PLACES.yardEntry.z, r: 4.5, text: 'Go to the container yard', spawnEnemies: 'm3' },
      { type: 'killTargets', text: 'Take out the Red Marlin crew at the yard' },
    ],
  },
  {
    id: 'hot-cargo',
    title: 'Hot Cargo',
    giver: 'Marisol Cruz',
    giverPos: PLACES.club,
    where: 'Tidal Club · Beach Strip',
    brief: 'A cargo van is sitting in the container yard. The Marlins will call the cops the second it moves. Bring it to the drop on South Beach.',
    reward: 1200,
    steps: [
      {
        type: 'stealCar',
        vehicle: { type: 'van', color: 0xf2efe6, x: 60, z: 113, heading: Math.PI, name: 'White cargo van' },
        text: 'Take the white cargo van from the container yard',
        onStolenStars: 2,
        onStolenMsg: 'The Marlins called the cops!',
      },
      { type: 'deliverCar', x: PLACES.beachDrop.x, z: PLACES.beachDrop.z, r: 8.5, text: 'Deliver the van to the drop on South Beach' },
    ],
  },
  {
    id: 'last-tide',
    title: 'Last Tide',
    giver: 'Marisol Cruz',
    giverPos: PLACES.club,
    where: 'Tidal Club · Beach Strip',
    brief: 'Vince Corzo, boss of the Red Marlin crew, is hiding at the container yard. Marisol wants him gone tonight. This one gets loud.',
    reward: 5000,
    steps: [
      { type: 'giveWeapon', idx: 2, msg: 'Marisol hands you a Breezer SMG. Press 3 to switch to it.' },
      { type: 'goto', x: PLACES.yardEntry.x, z: PLACES.yardEntry.z, r: 4.5, text: 'Go to the container yard', spawnEnemies: 'm5' },
      { type: 'killTargets', text: 'Take down Vince Corzo and his crew' },
      { type: 'goto', x: PLACES.escape.x, z: PLACES.escape.z, r: 7.5, text: 'Reach the getaway point on Ocean Drive', clearWanted: true },
    ],
  },
];

const ENEMY_GROUPS = {
  m3: [
    { x: 56, z: 116 },
    { x: 65, z: 124 },
    { x: 59, z: 132 },
    { x: 68, z: 114 },
  ],
  m5: [
    { x: 55, z: 116 },
    { x: 66, z: 116 },
    { x: 55, z: 129 },
    { x: 67, z: 130 },
    { x: 62, z: 126 },
    { x: 62, z: 134, boss: true, name: 'Vince Corzo' },
  ],
};

class Marker {
  constructor(scene) {
    this.group = new THREE.Group();
    this.color = 0xffd23f;
    this.mat = new THREE.MeshBasicMaterial({ color: this.color });
    this.ringMat = new THREE.MeshBasicMaterial({ color: this.color, transparent: true, opacity: 0.9, depthWrite: false });
    this.beamMat = new THREE.MeshBasicMaterial({
      color: this.color,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.13, 8, 28), this.ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    this.ring = ring;
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), this.mat);
    diamond.position.y = 3.4;
    diamond.scale.y = 1.35;
    this.diamond = diamond;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.3, 30, 14, 1, true), this.beamMat);
    beam.position.y = 15;
    this.beam = beam;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 30, 6), this.ringMat);
    pole.position.y = 15;
    pole.visible = false;
    this.group.add(ring, diamond, beam);
    this.group.visible = false;
    scene.add(this.group);
  }

  show(x, z, color, time, y = 0) {
    this.group.visible = true;
    this.group.position.set(x, y, z);
    if (color !== this.color) {
      this.color = color;
      this.mat.color.setHex(color);
      this.ringMat.color.setHex(color);
      this.beamMat.color.setHex(color);
    }
    this.diamond.rotation.y = time * 1.8;
    this.diamond.position.y = 3.3 + Math.sin(time * 2.4) * 0.25;
    const s = 1 + Math.sin(time * 3) * 0.08;
    this.ring.scale.setScalar(s);
  }

  hide() {
    this.group.visible = false;
  }
}

export class Missions {
  constructor(G) {
    this.G = G;
    this.idx = 0; // next story mission to unlock
    this.completed = MISSIONS.map(() => false);
    this.active = null; // { def, stepIdx }
    this.missionCar = null;
    this.spawnedEnemies = [];
    this.marker = new Marker(G.scene);
    this.markerInfo = null;
    this.finished = false;
  }

  giverPos(i) {
    return MISSIONS[i].giverPos;
  }

  // Marker data for HUD / minimap. Returns null when nothing to show.
  getMarker() {
    if (this.active) {
      const step = this.active.def.steps[this.active.stepIdx];
      if (!step) return null;
      if (step.type === 'stealCar') {
        if (this.missionCar && !this.missionCar.removed) {
          return { x: this.missionCar.x, z: this.missionCar.z, type: 'car', color: 0xffd23f, label: step.vehicle.name, y: this.missionCar.y };
        }
        return { x: step.vehicle.x, z: step.vehicle.z, type: 'car', color: 0xffd23f, label: step.vehicle.name };
      }
      if (step.type === 'deliverCar') {
        const G = this.G;
        const driving = this.missionCar && G.vehicles.playerCar === this.missionCar;
        if (!driving && this.missionCar && !this.missionCar.removed) {
          return { x: this.missionCar.x, z: this.missionCar.z, type: 'car', color: 0xffd23f, label: step.vehicleName || 'Mission car', y: this.missionCar.y };
        }
        return { x: step.x, z: step.z, type: 'drop', color: 0x2de2e6, label: 'Drop zone' };
      }
      if (step.type === 'goto') {
        return { x: step.x, z: step.z, type: 'objective', color: 0x2de2e6, label: this.active.def.title };
      }
      if (step.type === 'killTargets') {
        const alive = this.spawnedEnemies.filter((p) => p.alive);
        if (!alive.length) return null;
        const G = this.G;
        const pl = G.player.pos;
        let best = alive[0];
        let bd = 1e9;
        for (const p of alive) {
          const d = Math.hypot(p.x - pl.x, p.z - pl.z);
          if (d < bd) {
            bd = d;
            best = p;
          }
        }
        return { x: best.x, z: best.z, type: 'enemy', color: 0xff4a4a, label: best.name || 'Red Marlin' };
      }
      return null;
    }
    if (this.idx < MISSIONS.length) {
      const m = MISSIONS[this.idx];
      return { x: m.giverPos.x, z: m.giverPos.z, type: 'start', color: 0xffd23f, label: `${m.title} — ${m.giver}`, mission: this.idx };
    }
    return null;
  }

  currentObjective() {
    if (!this.active) return null;
    const step = this.active.def.steps[this.active.stepIdx];
    return step ? step.text : null;
  }

  updateMarker(time) {
    const info = this.getMarker();
    this.markerInfo = info;
    if (info) this.marker.show(info.x, info.z, info.color, time, info.y || 0);
    else this.marker.hide();
  }

  // Can the player start a mission right now?
  canStart() {
    if (this.active || this.idx >= MISSIONS.length || this.G.player.inCar) return false;
    const m = MISSIONS[this.idx];
    const pl = this.G.player.pos;
    return Math.hypot(pl.x - m.giverPos.x, pl.z - m.giverPos.z) < 4.2;
  }

  start(i) {
    const G = this.G;
    if (this.active) return;
    i = i ?? this.idx;
    if (i !== this.idx || i >= MISSIONS.length) return;
    const def = MISSIONS[i];
    this.active = { def, stepIdx: 0 };
    this.spawnedEnemies = [];
    G.hud.missionStart(def);
    this._enterStep();
  }

  _enterStep() {
    const G = this.G;
    const act = this.active;
    while (act) {
      const step = act.def.steps[act.stepIdx];
      if (!step) {
        this._complete();
        return;
      }
      if (step.type === 'giveWeapon') {
        G.player.unlockWeapon(step.idx);
        G.hud.toast(step.msg || 'New weapon!', 2600);
        G.hud.bigToast('NEW WEAPON', step.msg || '');
        act.stepIdx++;
        continue;
      }
      if (step.type === 'stealCar') {
        // Remove any leftover mission car
        if (this.missionCar && !this.missionCar.removed) G.vehicles.remove(this.missionCar);
        const v = step.vehicle;
        this.missionCar = G.vehicles.spawn({
          type: v.type,
          color: v.color,
          x: v.x,
          z: v.z,
          heading: v.heading,
          ai: v.occupied ? 'occupied' : 'none',
          occupied: !!v.occupied,
          tag: 'mission',
        });
        this.missionCar.tag = 'mission';
      }
      const cur = act.def.steps[act.stepIdx];
      if (cur && cur.text) G.hud.toast('Objective: ' + cur.text, 2600);
      break;
    }
  }

  _spawnEnemies(group) {
    const G = this.G;
    const list = ENEMY_GROUPS[group] || [];
    this.spawnedEnemies = [];
    for (const e of list) {
      const p = G.peds.spawnEnemy(e.x, e.z, { hp: e.boss ? 170 : 55, boss: !!e.boss, name: e.name || null });
      this.spawnedEnemies.push(p);
    }
    const hasBoss = list.some((e) => e.boss);
    G.hud.toast(hasBoss ? 'Vince Corzo and his crew are here!' : 'Red Marlin crew spotted!', 2200);
  }

  _nextStep() {
    this.active.stepIdx++;
    this._enterStep();
  }

  _complete() {
    const G = this.G;
    const def = this.active.def;
    const i = this.idx;
    this.completed[i] = true;
    this.idx++;
    this.active = null;
    G.money += def.reward;
    G.missionsDone = (G.missionsDone || 0) + 1;
    G.hud.bigToast('MISSION PASSED', `${def.title}  ·  +${money(def.reward)}`);
    if (this.missionCar && !this.missionCar.removed) {
      this.missionCar.tag = null;
      this.missionCar.ai = 'none';
      this.missionCar = null;
    }
    this.spawnedEnemies = [];
    if (this.idx >= MISSIONS.length) {
      this.finished = true;
      setTimeout(() => {
        G.hud.bigToast('KINGPIN OF SOLARA BAY', 'You finished the story! Free roam, side jobs and collectibles are all yours.', 6500);
      }, 3600);
    }
  }

  fail(reason) {
    const G = this.G;
    if (!this.active) return;
    const def = this.active.def;
    this.active = null;
    this.spawnedEnemies = [];
    if (this.missionCar && !this.missionCar.removed) {
      G.vehicles.remove(this.missionCar);
      this.missionCar = null;
    }
    G.hud.bigToast('MISSION FAILED', `${reason} Go back to ${def.giver} to try again.`);
  }

  update(dt) {
    const G = this.G;
    if (!this.active) return;
    const act = this.active;
    const step = act.def.steps[act.stepIdx];
    if (!step) return;
    const pl = G.player;
    const pc = G.vehicles.playerCar;
    const inMissionCar = !!this.missionCar && pc === this.missionCar && pl.inCar;

    if (step.type === 'stealCar') {
      if (inMissionCar) {
        if (step.onStolenStars) {
          G.police.setStars(step.onStolenStars);
          G.hud.bigToast('WANTED', step.onStolenMsg || 'The cops are after you!');
        }
        G.hud.toast('Vehicle stolen! ' + (step.onStolenStars ? 'Now lose the cops.' : 'Now deliver it.'), 2200);
        this._nextStep();
      }
    } else if (step.type === 'deliverCar') {
      if (inMissionCar) {
        const d = Math.hypot(this.missionCar.x - step.x, this.missionCar.z - step.z);
        if (d < step.r) this._complete();
      }
    } else if (step.type === 'goto') {
      const x = pl.inCar && pc ? pc.x : pl.pos.x;
      const z = pl.inCar && pc ? pc.z : pl.pos.z;
      if (Math.hypot(x - step.x, z - step.z) < step.r) {
        if (step.clearWanted) {
          G.police.clear(false);
          G.hud.toast('The heat is off!', 1800);
        }
        if (step.spawnEnemies) this._spawnEnemies(step.spawnEnemies);
        this._nextStep();
      }
    } else if (step.type === 'killTargets') {
      if (this.spawnedEnemies.length && this.spawnedEnemies.every((p) => !p.alive)) {
        G.hud.toast('All targets down!', 1800);
        this._nextStep();
      }
    } else if (step.type === 'loseWanted') {
      if (G.police.stars === 0) this._nextStep();
    }
  }
}
