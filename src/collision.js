// 2D colliders (axis-aligned boxes + circles) stored in a spatial grid.
// Used by the player on foot, cars, bullets and the camera.

const CELL = 16;

export class Colliders {
  constructor() {
    this.cells = new Map();
    this.boxes = [];
    this.circles = [];
    this.stamp = 1;
  }

  _key(cx, cz) {
    return (cx + 1024) * 4096 + (cz + 1024);
  }

  _insert(obj, x0, z0, x1, z1) {
    const cx0 = Math.floor(x0 / CELL);
    const cx1 = Math.floor(x1 / CELL);
    const cz0 = Math.floor(z0 / CELL);
    const cz1 = Math.floor(z1 / CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = this._key(cx, cz);
        let arr = this.cells.get(k);
        if (!arr) {
          arr = [];
          this.cells.set(k, arr);
        }
        arr.push(obj);
      }
    }
  }

  addBox(x0, z0, x1, z1, tag = 'wall') {
    const b = {
      box: true,
      x0: Math.min(x0, x1),
      x1: Math.max(x0, x1),
      z0: Math.min(z0, z1),
      z1: Math.max(z0, z1),
      tag,
      _s: 0,
    };
    this.boxes.push(b);
    this._insert(b, b.x0 - 4, b.z0 - 4, b.x1 + 4, b.z1 + 4);
    return b;
  }

  addCircle(x, z, r, tag = 'prop') {
    const c = { box: false, x, z, r, tag, _s: 0 };
    this.circles.push(c);
    this._insert(c, x - r - 4, z - r - 4, x + r + 4, z + r + 4);
    return c;
  }

  _near(x, z, r) {
    this.stamp++;
    const st = this.stamp;
    const out = [];
    const cx0 = Math.floor((x - r) / CELL);
    const cx1 = Math.floor((x + r) / CELL);
    const cz0 = Math.floor((z - r) / CELL);
    const cz1 = Math.floor((z + r) / CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const arr = this.cells.get(this._key(cx, cz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const o = arr[i];
          if (o._s === st) continue;
          o._s = st;
          out.push(o);
        }
      }
    }
    return out;
  }

  // Push a circle (px, pz, r) out of everything. Returns { x, z, hit, nx, nz }.
  resolveCircle(px, pz, r) {
    let hit = false;
    let nx = 0;
    let nz = 0;
    const arr = this._near(px, pz, r + 0.5);
    for (let i = 0; i < arr.length; i++) {
      const c = arr[i];
      if (c.box) {
        const qx = Math.max(c.x0, Math.min(px, c.x1));
        const qz = Math.max(c.z0, Math.min(pz, c.z1));
        let dx = px - qx;
        let dz = pz - qz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = r - d;
          nx = dx / d;
          nz = dz / d;
          px += nx * push;
          pz += nz * push;
        } else {
          // Centre is inside the box: exit through the nearest side.
          const dl = px - c.x0;
          const dr = c.x1 - px;
          const dn = pz - c.z0;
          const df = c.z1 - pz;
          const m = Math.min(dl, dr, dn, df);
          if (m === dl) {
            px = c.x0 - r;
            nx = -1;
            nz = 0;
          } else if (m === dr) {
            px = c.x1 + r;
            nx = 1;
            nz = 0;
          } else if (m === dn) {
            pz = c.z0 - r;
            nx = 0;
            nz = -1;
          } else {
            pz = c.z1 + r;
            nx = 0;
            nz = 1;
          }
        }
      } else {
        let dx = px - c.x;
        let dz = pz - c.z;
        const min = c.r + r;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        hit = true;
        const d = Math.sqrt(d2) || 0.0001;
        dx /= d;
        dz /= d;
        px += dx * (min - d);
        pz += dz * (min - d);
        nx = dx;
        nz = dz;
      }
    }
    return { x: px, z: pz, hit, nx, nz };
  }

  // True if the point is inside / very near any collider.
  pointBlocked(x, z, margin = 0) {
    const arr = this._near(x, z, margin + 1.5);
    for (let i = 0; i < arr.length; i++) {
      const c = arr[i];
      if (c.box) {
        if (x > c.x0 - margin && x < c.x1 + margin && z > c.z0 - margin && z < c.z1 + margin) return true;
      } else {
        const dx = x - c.x, dz = z - c.z;
        const rr = c.r + margin;
        if (dx * dx + dz * dz < rr * rr) return true;
      }
    }
    return false;
  }

  // Walk a segment in small steps; returns true if a wall blocks it.
  segmentBlocked(x0, z0, x1, z1, margin = 0) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(len / 0.7));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (this.pointBlocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, margin)) return true;
    }
    return false;
  }
}
