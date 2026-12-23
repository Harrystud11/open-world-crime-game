import * as THREE from 'three';

// Pooled bullet tracers and muzzle / impact flashes.
export class Fx {
  constructor(scene) {
    this.scene = scene;
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.tracerPool = [];
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 1, depthWrite: false }));
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.tracerPool.push({ m, t: 0, life: 0.06 });
    }
    this.ti = 0;
    this.flashPool = [];
    const sphere = new THREE.SphereGeometry(1, 8, 6);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xffc04a, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.visible = false;
      scene.add(m);
      this.flashPool.push({ m, t: 0, life: 0.09, size: 0.4 });
    }
    this.fi = 0;
  }

  tracer(x0, y0, z0, x1, y1, z1, color = 0xffe08a) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.4) return;
    const t = this.tracerPool[this.ti++ % this.tracerPool.length];
    t.m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    t.m.lookAt(x1, y1, z1);
    t.m.scale.set(0.05, 0.05, len);
    t.m.material.color.setHex(color);
    t.m.material.opacity = 0.95;
    t.m.visible = true;
    t.t = t.life;
  }

  flash(x, y, z, color = 0xffc04a, size = 0.4) {
    const f = this.flashPool[this.fi++ % this.flashPool.length];
    f.m.position.set(x, y, z);
    f.m.material.color.setHex(color);
    f.m.material.opacity = 1;
    f.size = size;
    f.m.scale.setScalar(size * 0.6);
    f.m.visible = true;
    f.t = f.life;
  }

  update(dt) {
    for (const t of this.tracerPool) {
      if (t.t > 0) {
        t.t -= dt;
        if (t.t <= 0) t.m.visible = false;
        else t.m.material.opacity = (t.t / t.life) * 0.95;
      }
    }
    for (const f of this.flashPool) {
      if (f.t > 0) {
        f.t -= dt;
        if (f.t <= 0) f.m.visible = false;
        else {
          const k = 1 - f.t / f.life;
          f.m.material.opacity = 1 - k;
          f.m.scale.setScalar(f.size * (0.6 + k * 1.1));
        }
      }
    }
  }
}
