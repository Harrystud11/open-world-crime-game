import * as THREE from 'three';
import { mulberry32, money } from './util.js';
import { isWater } from './city.js';

// Cash bundles and neon flamingo collectibles scattered around Solara Bay.
export class Pickups {
  constructor(G) {
    this.G = G;
    this.scene = G.scene;
    this.cash = [];
    this.flamingos = [];
    this.cashTotal = 0;
    this.totalCashFound = 0;
    const rng = mulberry32(24680);

    // Cash bundles: spread over pedestrian waypoints and a few beach spots.
    const spots = [];
    const wps = G.city.pedWaypoints.slice();
    // deterministic shuffle
    for (let i = wps.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [wps[i], wps[j]] = [wps[j], wps[i]];
    }
    for (const w of wps) {
      if (spots.length >= 26) break;
      if (isWater(w.x, w.z)) continue;
      if (spots.some((s) => Math.hypot(s[0] - w.x, s[1] - w.z) < 24)) continue;
      spots.push([w.x, w.z]);
    }
    const billMat = new THREE.MeshStandardMaterial({ color: 0x3fc35a, emissive: 0x1f8a35, emissiveIntensity: 0.55, roughness: 0.5 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.6 });
    for (const [x, z] of spots) {
      const g = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.3), billMat);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.28), billMat);
      b2.position.y = 0.1;
      b2.rotation.y = 0.12;
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.34), bandMat);
      band.position.y = 0.05;
      g.add(b1, b2, band);
      g.position.set(x, 1.0, z);
      this.scene.add(g);
      const amount = 50 + Math.floor(rng() * 12) * 10;
      this.cash.push({ x, z, amount, mesh: g, taken: false, phase: rng() * 6 });
      this.cashTotal++;
    }

    // Ten neon flamingos.
    const fPos = [
      [150, -75], [170, -45], [144, 20], [158, 80], [122, 116],
      [-104, -75], [-100.5, 16], [-45, 102], [54, 102], [101, -9.5],
    ];
    for (const [x, z] of fPos) {
      const mesh = makeFlamingo();
      mesh.position.set(x, 0, z);
      this.scene.add(mesh);
      this.flamingos.push({ x, z, mesh, taken: false, phase: rng() * 6 });
    }
  }

  update(dt, time, px, pz, onCash, onFlamingo) {
    for (let i = 0; i < this.cash.length; i++) {
      const c = this.cash[i];
      if (c.taken) continue;
      c.mesh.rotation.y = time * 2.2 + c.phase;
      c.mesh.position.y = 1.0 + Math.sin(time * 2.4 + c.phase) * 0.16;
      if (Math.hypot(px - c.x, pz - c.z) < 1.9) {
        c.taken = true;
        c.mesh.visible = false;
        this.G.money += c.amount;
        this.totalCashFound += c.amount;
        onCash(c);
      }
    }
    for (let i = 0; i < this.flamingos.length; i++) {
      const f = this.flamingos[i];
      if (f.taken) continue;
      f.mesh.rotation.y = time * 1.1 + f.phase;
      f.mesh.position.y = 0.15 + Math.sin(time * 1.8 + f.phase) * 0.12;
      if (Math.hypot(px - f.x, pz - f.z) < 2.1) {
        f.taken = true;
        f.mesh.visible = false;
        this.G.money += 150;
        onFlamingo(f);
      }
    }
  }

  flamingosFound() {
    return this.flamingos.filter((f) => f.taken).length;
  }

  markers(nearX, nearZ) {
    const out = [];
    for (const c of this.cash) {
      if (c.taken) continue;
      if (Math.hypot(c.x - nearX, c.z - nearZ) > 70) continue;
      out.push({ x: c.x, z: c.z, type: 'cash' });
    }
    for (const f of this.flamingos) {
      if (!f.taken) out.push({ x: f.x, z: f.z, type: 'flamingo' });
    }
    return out;
  }
}

function makeFlamingo() {
  const g = new THREE.Group();
  const pink = new THREE.MeshStandardMaterial({ color: 0xff5fa8, emissive: 0xff2f8f, emissiveIntensity: 0.65, roughness: 0.35 });
  const deep = new THREE.MeshStandardMaterial({ color: 0xff2f8f, emissive: 0xd91a6e, emissiveIntensity: 0.5, roughness: 0.4 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.5 });
  const black = new THREE.MeshLambertMaterial({ color: 0x1b1b22 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), pink);
  body.scale.set(1.3, 0.85, 0.8);
  body.position.set(0, 1.0, 0);
  g.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.45, 8), deep);
  tail.position.set(-0.62, 1.1, 0);
  tail.rotation.z = Math.PI / 2 + 0.35;
  g.add(tail);
  const wing = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), deep);
  wing.scale.set(1.1, 0.5, 0.35);
  wing.position.set(-0.05, 1.1, 0.24);
  g.add(wing);
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.42, 1.12, 0),
    new THREE.Vector3(0.62, 1.45, 0),
    new THREE.Vector3(0.42, 1.72, 0),
    new THREE.Vector3(0.58, 1.9, 0),
  ]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 12, 0.065, 6, false), pink);
  g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), pink);
  head.position.set(0.62, 1.92, 0);
  g.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 6), yellow);
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.8, 1.88, 0);
  g.add(beak);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.1, 6), black);
  tip.rotation.z = -Math.PI / 2;
  tip.position.set(0.93, 1.86, 0);
  g.add(tip);
  for (const z of [-0.1, 0.1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.92, 6), yellow);
    leg.position.set(0, 0.46, z);
    g.add(leg);
  }
  g.scale.setScalar(1.2);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}

export function cashLabel(n) {
  return money(n);
}
