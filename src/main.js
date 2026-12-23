import * as THREE from 'three';
import './style.css';
import { Input } from './input.js';
import { Colliders } from './collision.js';
import { buildCity, PLACES, isWater, BOUNDS } from './city.js';
import { Vehicles } from './vehicles.js';
import { Peds } from './peds.js';
import { Police } from './police.js';
import { Pickups } from './pickups.js';
import { Fx } from './fx.js';
import { Player, WEAPONS } from './player.js';
import { Missions, MISSIONS } from './missions.js';
import { Hud } from './hud.js';
import { clamp, mulberry32, money } from './util.js';

const COL = {
  dayTop: new THREE.Color(0x1e78d6),
  dayBot: new THREE.Color(0xa9dcff),
  dayFog: new THREE.Color(0xa9d4f0),
  duskTop: new THREE.Color(0x35246e),
  duskBot: new THREE.Color(0xff8c52),
  duskFog: new THREE.Color(0xd9846a),
  nightTop: new THREE.Color(0x040817),
  nightBot: new THREE.Color(0x101a38),
  nightFog: new THREE.Color(0x0d1528),
  hemiDay: new THREE.Color(0xbfe3ff),
  hemiNight: new THREE.Color(0x3a4a8a),
  groundDay: new THREE.Color(0x6a5a48),
  groundNight: new THREE.Color(0x1a1f33),
};

function createSky(scene) {
  const geo = new THREE.SphereGeometry(1200, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x1e78d6) },
      bottomColor: { value: new THREE.Color(0xa9dcff) },
      sunDir: { value: new THREE.Vector3(0.4, 0.5, 0.3).normalize() },
      night: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      uniform float night;
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(bottomColor, topColor, pow(h, 1.25));
        float sd = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.82, 0.58) * (pow(sd, 380.0) * 2.4 + pow(sd, 9.0) * 0.36) * (1.0 - night * 0.85);
        vec3 sp = floor(dir * 260.0);
        float st = step(0.9978, fract(sin(dot(sp, vec3(12.9898, 78.233, 37.719))) * 43758.5453));
        col += vec3(st) * night * smoothstep(0.02, 0.35, dir.y) * 0.95;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  return sky;
}

class Game {
  constructor() {
    this.rng = mulberry32(11235813);
    this.params = new URLSearchParams(location.search);
    this.state = { started: false, mode: 'title', paused: false, godMode: this.params.has('god') };
    this.time = 0;
    this.dayTime = 17.12 * 60;
    this.DAY_SECONDS = 420;
    this.isNight = false;
    this.money = 250;
    this.missionsDone = 0;
    this.stuntDone = [false, false, false, false];
    this.shake = 0;
    this.deadT = 0;
    this._splashT = 0;
    this.fpsEstimate = 0;
    this._fpsAcc = 0;
    this._fpsFrames = 0;

    // ---------- Renderer ----------
    const app = document.getElementById('app');
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    app.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xa9d4f0, 150, 520);
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 1800);
    this.camera.position.set(170, 9, 20);

    // ---------- Lights ----------
    this.hemi = new THREE.HemisphereLight(0xbfe3ff, 0x6a5a48, 0.9);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -70;
    sc.right = 70;
    sc.top = 70;
    sc.bottom = -70;
    sc.near = 10;
    sc.far = 420;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.7;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.2);
    this.scene.add(this.ambient);

    this.sky = createSky(this.scene);

    // ---------- World & systems ----------
    this.colliders = new Colliders();
    this.city = buildCity(this.scene, this.colliders);
    this.fx = new Fx(this.scene);
    this.hud = new Hud(this);
    this.player = new Player(this);
    this.vehicles = new Vehicles(this);
    this.vehicles.populate();
    this.peds = new Peds(this);
    this.police = new Police(this);
    this.pickups = new Pickups(this);
    this.missions = new Missions(this);
    this.input = new Input(this.renderer.domElement, { nolock: this.params.has('nolock') });

    // ---------- UI wiring ----------
    this.hud.el.startBtn.addEventListener('click', () => this.start());
    document.getElementById('resume-btn').addEventListener('click', () => this.setPaused(false));
    document.getElementById('missions-btn2').addEventListener('click', () => {
      this.hud.showPause(false);
      this.openMissions();
    });
    document.getElementById('abandon-btn').addEventListener('click', () => {
      if (this.missions.active) this.missions.fail('Mission abandoned.');
      this.setPaused(false);
    });
    this.renderer.domElement.addEventListener('mousedown', () => {
      if (this.state.started && this.state.mode === 'play' && !this.input.locked && !this.input.nolock) this.input.requestLock();
    });
    this.input.onLockChange = (locked) => {
      if (!locked && this.state.started && this.state.mode === 'play' && !this.input.nolock) this.setPaused(true);
    };
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.applyTimeOfDay();
    this.updateTitleCamera();
    this.hud.enableStart('Start Game');

    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ================================================================
  // Time of day
  // ================================================================
  applyTimeOfDay() {
    const p = this.player;
    const car = this.vehicles.playerCar;
    const px = this.state.started && p.inCar && car ? car.x : p.pos.x;
    const pz = this.state.started && p.inCar && car ? car.z : p.pos.z;
    const t = this.dayTime / 1440;
    const ang = (t - 0.25) * Math.PI * 2;
    const sunH = Math.sin(ang);
    const sx = Math.cos(ang);
    const day = clamp((sunH + 0.12) / 0.42, 0, 1);
    const dusk = clamp(1 - Math.abs(sunH) / 0.34, 0, 1);
    const night = 1 - day;
    this.isNight = night > 0.55;

    this.sun.position.set(px + sx * 95, Math.max(sunH, 0.06) * 150 + 12, pz + 60);
    this.sun.target.position.set(px, 0, pz);
    this.sun.intensity = 0.05 + day * 2.35;
    this.hemi.intensity = 0.3 + day * 0.68;
    this.ambient.intensity = 0.15 + day * 0.1;
    this.hemi.color.copy(COL.hemiNight).lerp(COL.hemiDay, day);
    this.hemi.groundColor.copy(COL.groundNight).lerp(COL.groundDay, day);

    const u = this.sky.material.uniforms;
    u.topColor.value.copy(COL.nightTop).lerp(COL.dayTop, day).lerp(COL.duskTop, dusk * 0.62);
    u.bottomColor.value.copy(COL.nightBot).lerp(COL.dayBot, day).lerp(COL.duskBot, dusk * 0.8);
    u.sunDir.value.set(sx, Math.max(sunH, 0.03), 0.35).normalize();
    u.night.value = night;

    this.scene.fog.color.copy(COL.nightFog).lerp(COL.dayFog, day).lerp(COL.duskFog, dusk * 0.7);
    this.city.setNight(night, dusk);
  }

  updateTitleCamera() {
    const t = this.time;
    const a = t * 0.06 + 0.5;
    const cx = 116;
    const cz = 4;
    this.camera.position.set(cx + Math.cos(a) * 52, 8.5 + Math.sin(t * 0.22) * 1.6 | 0, cz + Math.sin(a) * 34 + 8);
    this.camera.lookAt(cx + 6, 12, cz - 2);
    if (this.camera.fov !== 58) {
      this.camera.fov = 58;
      this.camera.updateProjectionMatrix();
    }
  }

  // ================================================================
  // Start / pause / menus
  // ================================================================
  start() {
    if (this.state.started) return;
    this.state.started = true;
    this.state.mode = 'play';
    this.dayTime = 17.15 * 60;
    this.hud.hideStart();
    this.hud.showHud();
    this.player.spawn(PLACES.start.x, PLACES.start.z, Math.PI / 2);
    this.input.enabled = true;
    this.input.reset();
    this.input.requestLock();
    this.applyTimeOfDay();
    this.hud.updateHud();
    setTimeout(() => {
      if (this.state.started && !this.missions.active && this.missions.idx === 0) {
        this.hud.bigToast('NEON TIDE', 'You are Rico Vega. Walk to the yellow marker at the Tidal Club and press E to start "First Shift".', 5200);
      }
    }, 650);
    setTimeout(() => {
      if (this.state.started) this.hud.toast('Tip: press Tab for the mission list.', 3000);
    }, 6400);
  }

  setPaused(v) {
    if (!this.state.started) return;
    if (v) {
      if (this.state.mode !== 'play') return;
      this.state.mode = 'pause';
      this.state.paused = true;
      this.input.enabled = false;
      this.input.reset();
      this.input.exitLock();
      this.hud.setPrompt(null);
      this.hud.showPause(true, 'Take a breath. Solara Bay will wait.');
    } else {
      this.state.mode = 'play';
      this.state.paused = false;
      this.hud.showPause(false);
      this.hud.showMissions(false);
      this.input.enabled = true;
      this.input.reset();
      if (!this.input.nolock) this.input.requestLock();
    }
  }

  openMissions() {
    this.state.mode = 'missions';
    this.input.enabled = false;
    this.input.reset();
    this.input.exitLock();
    this.hud.setPrompt(null);
    this.hud.showMissions(true);
  }

  closeMissions() {
    this.hud.showMissions(false);
    this.state.mode = 'play';
    this.input.enabled = true;
    this.input.reset();
    if (!this.input.nolock) this.input.requestLock();
  }

  // ================================================================
  // Car / interact
  // ================================================================
  toggleCar() {
    const p = this.player;
    if (p.dead) return;
    if (p.inCar) {
      this.vehicles.exit();
    } else {
      const car = this.vehicles.nearestCar(p.pos.x, p.pos.z, 2.6);
      if (car) this.vehicles.enter(car);
    }
  }

  interact() {
    if (this.missions.canStart()) {
      this.missions.start();
      return;
    }
    if (!this.player.inCar) {
      const car = this.vehicles.nearestCar(this.player.pos.x, this.player.pos.z, 2.6);
      if (car) this.vehicles.enter(car);
    }
  }

  updatePrompt() {
    const p = this.player;
    let text = null;
    if (!p.dead && this.missions.canStart()) {
      const m = MISSIONS[this.missions.idx];
      text = `<b>E</b> Start job: ${m.title} — ${m.giver}`;
    } else if (!p.dead && !p.inCar) {
      const car = this.vehicles.nearestCar(p.pos.x, p.pos.z, 2.6);
      if (car) {
        if (car.ai === 'chase' || car.tag === 'police') text = '<b>F</b> Steal the police cruiser';
        else if (car.occupied) text = `<b>F</b> Carjack the ${car.spec.name}`;
        else if (car.tag === 'mission') text = `<b>F</b> Steal the ${car.spec.name}`;
        else text = `<b>F</b> Enter the ${car.spec.name}`;
      }
    }
    this.hud.setPrompt(text);
  }

  // ================================================================
  // Vehicle callbacks
  // ================================================================
  onEnterCar(car) {
    const p = this.player;
    p.inCar = true;
    p.aimT = 0;
    p.reloadT = 0;
    p.aiming = false;
    p.rig.root.visible = false;
    p.camInit = false;
    this.input.consumeMouse();
    this.hud.setPrompt(null);
  }

  onExitCar(car, px, pz) {
    const p = this.player;
    p.inCar = false;
    p.pos.set(px, 0, pz);
    p.vel.set(0, 0, 0);
    p.yaw = car.heading + Math.PI;
    p.pitch = -0.05;
    p.facing = car.heading;
    p.mapYaw = car.heading;
    p.aimT = 0;
    p.camInit = false;
    p.rig.root.visible = true;
    p.syncModel(0);
  }

  onSplash(car) {
    if (car.driver === 'player' && this.time > this._splashT) {
      this._splashT = this.time + 2.5;
      this.hud.toast('Splash! Too deep — turn back.', 1500);
      this.shake = Math.max(this.shake, 0.2);
    }
  }

  onCarCrash() {
    this.shake = Math.max(this.shake, 0.4);
  }

  onCarLand(car, airTime) {
    this.shake = Math.max(this.shake, 0.32);
    if (airTime > 0.45) {
      // nearest ramp
      let bi = 0;
      let bd = 1e9;
      this.city.ramps.forEach((r, i) => {
        const d = Math.hypot(car.x - r.x, car.z - r.z);
        if (d < bd) {
          bd = d;
          bi = i;
        }
      });
      if (!this.stuntDone[bi]) {
        this.stuntDone[bi] = true;
        this.money += 300;
        this.hud.toast('Stunt Jump complete! +$300', 2600);
        this.hud.bigToast('STUNT JUMP', `Big air: ${airTime.toFixed(2)}s  ·  +$300`, 2800);
      } else {
        this.hud.toast(`Stunt jump again! (${airTime.toFixed(2)}s air)`, 1500);
      }
    } else if (car.driver === 'player') {
      this.hud.toast('Rough landing!', 1000);
    }
  }

  // ================================================================
  // Combat
  // ================================================================
  _wallPoint(origin, dir, maxT) {
    for (let t = 1.2; t < maxT; t += 0.5) {
      const x = origin.x + dir.x * t;
      const z = origin.z + dir.z * t;
      if (x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1 || isWater(x, z) || this.colliders.pointBlocked(x, z, 0)) {
        return new THREE.Vector3(x, Math.max(0.05, origin.y + dir.y * t), z);
      }
    }
    return new THREE.Vector3(origin.x + dir.x * maxT, Math.max(0.05, origin.y + dir.y * maxT), origin.z + dir.z * maxT);
  }

  fireBullet(origin, dir, dmg) {
    const targets = [...this.peds.targets(), ...this.police.targets(), ...this.vehicles.targets()];
    let best = null;
    let bestT = 72;
    for (const t of targets) {
      const ox = origin.x - t.x;
      const oy = origin.y - t.y;
      const oz = origin.z - t.z;
      const b = ox * dir.x + oy * dir.y + oz * dir.z;
      const c = ox * ox + oy * oy + oz * oz - t.r * t.r;
      const disc = b * b - c;
      if (disc < 0) continue;
      const tt = -b - Math.sqrt(disc);
      if (tt > 0.4 && tt < bestT) {
        bestT = tt;
        best = t;
      }
    }
    let point;
    if (best) {
      const hx = origin.x + dir.x * bestT;
      const hz = origin.z + dir.z * bestT;
      if (this.colliders.segmentBlocked(origin.x, origin.z, hx, hz, 0)) {
        point = this._wallPoint(origin, dir, bestT);
        best = null;
      } else {
        point = new THREE.Vector3(hx, origin.y + dir.y * bestT, hz);
        best.takeHit(dmg, dir.x, dir.z);
        if (best.kind === 'car') point.set(best.x, 0.9, best.z);
      }
    } else {
      point = this._wallPoint(origin, dir, 55);
    }
    return { point, target: best };
  }

  onPlayerShot(res) {
    const p = this.player;
    if (res.point) this.fx.flash(res.point.x, res.point.y, res.point.z, res.target ? 0xffb36b : 0xdfe8ff, res.target ? 0.4 : 0.28);
    this.peds.onGunshot(p.pos.x, p.pos.z);
    if (this.state.godMode) return;
    const px = p.pos.x;
    const pz = p.pos.z;
    const copNear =
      this.peds.list.some((q) => q.alive && q.kind === 'cop' && !q.retreat && Math.hypot(q.x - px, q.z - pz) < 38) ||
      this.police.cars.some((c) => !c.removed && c.ai === 'chase' && Math.hypot(c.x - px, c.z - pz) < 44);
    const civNear = this.peds.list.some((q) => q.alive && q.kind === 'civ' && Math.hypot(q.x - px, q.z - pz) < 24);
    // Shooting an enemy at the docks has no civilian witnesses, so it stays quiet.
    if (this.missions.active && this.missions.active.def.steps[this.missions.active.stepIdx]?.type === 'killTargets') {
      if (!copNear && this.police.stars === 0) return;
    }
    if (copNear) {
      if (this.police.stars < 2) this.police.crime(2, 'Shots fired at police!');
    } else if (civNear && this.police.stars === 0) {
      this.police.crime(1, 'Firing a weapon in public!');
    }
  }

  onPlayerMelee() {
    // Punching near people spooks them a little.
    this.peds.scare(this.player.pos.x, this.player.pos.z, 4, this.player.pos.x, this.player.pos.z);
  }

  onEnemyDown(p) {
    if (p && p.boss) this.hud.toast('Vince Corzo is down!', 2400);
  }

  onPlayerDeath() {
    this.state.mode = 'dead';
    this.deadT = 0;
    this.input.enabled = false;
    this.input.reset();
    this.input.exitLock();
    this.hud.setPrompt(null);
    this.hud.showDead(true, 'You got taken down. Solara General is patching you up…');
    this.police.clear(true);
    if (this.missions.active) this.missions.fail('You were taken down.');
  }

  respawn() {
    const fee = Math.min(this.money, 250);
    this.money -= fee;
    this.police.clear(true);
    this.hud.showDead(false);
    this.player.spawn(PLACES.start.x, PLACES.start.z, Math.PI / 2);
    this.player.hp = this.player.maxHp;
    this.player.camInit = false;
    this.state.mode = 'play';
    this.input.enabled = true;
    this.input.reset();
    if (!this.input.nolock) this.input.requestLock();
    this.hud.bigToast('SOLARA GENERAL', fee ? `Patched up. The hospital bill took ${money(fee)}.` : 'Patched up. Try to stay out of trouble.', 3400);
  }

  updateDead(dt) {
    this.deadT += dt;
    this.player.update(dt);
    this.vehicles.update(dt);
    this.peds.update(dt, this.time);
    this.fx.update(dt);
    this.missions.updateMarker(this.time);
    this.applyTimeOfDay();
    this.hud.updateHud();
    if (this.deadT > 3.4) this.respawn();
  }

  // ================================================================
  // Main play update
  // ================================================================
  update(dt) {
    const input = this.input;
    this.time += dt;
    this.dayTime = (this.dayTime + (dt * 1440) / this.DAY_SECONDS) % 1440;

    this.player.update(dt);
    if (input.pressed('KeyF')) this.toggleCar();
    if (input.pressed('KeyE')) this.interact();

    this.vehicles.update(dt);
    this.peds.update(dt, this.time);
    this.police.update(dt);

    const p = this.player;
    const car = this.vehicles.playerCar;
    const px = p.inCar && car ? car.x : p.pos.x;
    const pz = p.inCar && car ? car.z : p.pos.z;
    this.pickups.update(
      dt,
      this.time,
      px,
      pz,
      (c) => this.hud.toast(`+${money(c.amount)}`, 1100),
      () => {
        const n = this.pickups.flamingosFound();
        this.hud.toast(`Neon Flamingo ${n}/${this.pickups.flamingos.length}! +$150`, 2200);
        if (n === this.pickups.flamingos.length) {
          this.money += 1000;
          this.hud.bigToast('ALL FLAMINGOS FOUND', 'Bonus +$1,000');
        }
      }
    );
    this.missions.update(dt);
    this.missions.updateMarker(this.time);
    this.fx.update(dt);
    this.updatePrompt();
    this.applyTimeOfDay();
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.4);
    this.hud.updateHud();

    if (input.pressed('Escape')) this.setPaused(true);
    else if (input.pressed('Tab') || input.pressed('KeyM')) this.openMissions();
  }

  // ================================================================
  // Frame loop
  // ================================================================
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const raw = Math.max(0.0001, (now - this.last) / 1000);
    const dt = Math.min(0.05, raw);
    this.last = now;
    this._fpsAcc += raw;
    this._fpsFrames++;
    if (this._fpsAcc >= 0.5) {
      this.fpsEstimate = this._fpsFrames / this._fpsAcc;
      this._fpsAcc = 0;
      this._fpsFrames = 0;
    }
    const input = this.input;

    if (!this.state.started) {
      this.time += dt;
      this.applyTimeOfDay();
      this.updateTitleCamera();
      this.vehicles.update(dt);
      this.peds.update(dt, this.time);
      this.fx.update(dt);
      this.missions.updateMarker(this.time);
    } else if (this.state.mode === 'pause') {
      if (input.pressed('Escape')) this.setPaused(false);
    } else if (this.state.mode === 'missions') {
      if (input.pressed('Escape') || input.pressed('Tab') || input.pressed('KeyM')) this.closeMissions();
    } else if (this.state.mode === 'play') {
      this.update(dt);
    } else if (this.state.mode === 'dead') {
      this.time += dt;
      this.updateDead(dt);
    }

    if (this.shake > 0.01 && this.state.started) {
      this.camera.position.x += (this.rng() - 0.5) * this.shake * 0.55;
      this.camera.position.y += (this.rng() - 0.5) * this.shake * 0.55;
    }
    this.sky.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);
    input.endFrame();
  }

  // ================================================================
  // Debug snapshot (used by the automated play test and the console)
  // ================================================================
  debugState() {
    const p = this.player;
    const c = this.vehicles.playerCar;
    const act = this.missions.active;
    const step = act ? act.def.steps[act.stepIdx] : null;
    return {
      mode: this.state.mode,
      started: this.state.started,
      locked: this.input.locked,
      time: +this.time.toFixed(2),
      money: this.money,
      hp: +p.hp.toFixed(0),
      dead: p.dead,
      inCar: p.inCar,
      px: +p.pos.x.toFixed(2),
      py: +p.pos.y.toFixed(2),
      pz: +p.pos.z.toFixed(2),
      yaw: +p.yaw.toFixed(3),
      pitch: +p.pitch.toFixed(3),
      facing: +p.facing.toFixed(3),
      cam: { x: +this.camera.position.x.toFixed(2), y: +this.camera.position.y.toFixed(2), z: +this.camera.position.z.toFixed(2) },
      weapon: WEAPONS[p.weaponIdx].id,
      ammo: p.ammo[p.weaponIdx],
      shots: p.shotsFired,
      aiming: p.aiming,
      reloading: p.reloadT > 0,
      car: c
        ? {
            x: +c.x.toFixed(2),
            z: +c.z.toFixed(2),
            y: +c.y.toFixed(2),
            heading: +c.heading.toFixed(3),
            speed: +c.speed.toFixed(2),
            tag: c.tag,
            ai: c.ai,
            type: c.type,
          }
        : null,
      cars: this.vehicles.cars.length,
      stars: this.police.stars,
      heat: +this.police.heat.toFixed(1),
      cops: this.peds.list.filter((q) => q.alive && q.kind === 'cop' && !q.retreat).length,
      copCars: this.police.cars.filter((q) => !q.removed && q.ai === 'chase').length,
      civilians: this.peds.list.filter((q) => q.alive && q.kind === 'civ').length,
      mission: act ? { title: act.def.title, step: act.stepIdx, type: step ? step.type : null, objective: this.missions.currentObjective() } : null,
      missionIdx: this.missions.idx,
      completed: this.missions.completed.slice(),
      marker: this.missions.markerInfo,
      enemies: this.peds.enemies().map((e) => ({ x: +e.x.toFixed(1), z: +e.z.toFixed(1), hp: e.hp, boss: !!e.boss })),
      prompt: this.hud.lastPrompt,
      day: +(this.dayTime / 60).toFixed(2),
      stuntDone: this.stuntDone.slice(),
      flamingos: this.pickups.flamingosFound(),
      fps: +this.fpsEstimate.toFixed(0),
    };
  }
}

const game = new Game();
window.__game = game;
window.__THREE = THREE;
