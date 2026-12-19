// Verlet cloth: particles + distance constraints (structural, shear, bend).
import * as THREE from 'three';

export class Cloth {
  constructor(geometry, segX, segY) {
    this.geo = geometry;
    this.sx = segX;
    this.sy = segY;
    this.pos = geometry.attributes.position.array; // live positions, shared with the mesh
    this.prev = Float32Array.from(this.pos);
    this.rest = Float32Array.from(this.pos);
    this.pinned = new Uint8Array(this.pos.length / 3);
    this.links = [];
    const id = (x, y) => y * (segX + 1) + x;
    const link = (a, b) => {
      const d = Math.hypot(this.pos[a * 3] - this.pos[b * 3], this.pos[a * 3 + 1] - this.pos[b * 3 + 1], this.pos[a * 3 + 2] - this.pos[b * 3 + 2]);
      this.links.push(a, b, d);
    };
    for (let y = 0; y <= segY; y++) for (let x = 0; x <= segX; x++) {
      if (x < segX) link(id(x, y), id(x + 1, y));
      if (y < segY) link(id(x, y), id(x, y + 1));
      if (x < segX && y < segY) { link(id(x, y), id(x + 1, y + 1)); link(id(x + 1, y), id(x, y + 1)); }
      if (x < segX - 1) link(id(x, y), id(x + 2, y));
      if (y < segY - 1) link(id(x, y), id(x, y + 2));
    }
    this.links = Float32Array.from(this.links);
    this.grab = -1;
    this.grabTarget = new THREE.Vector3();
  }

  setPins(mode) {
    this.pinned.fill(0); // PlaneGeometry: row 0 is the top edge
    if (mode === 'top edge') for (let x = 0; x <= this.sx; x++) this.pinned[x] = 1;
    if (mode === 'corners') { this.pinned[0] = 1; this.pinned[this.sx] = 1; }
    if (mode === 'one corner') this.pinned[0] = 1;
  }

  reset() {
    this.pos.set(this.rest);
    this.prev.set(this.rest);
  }

  step(p, t, dt) {
    const { pos, prev, pinned } = this;
    const n = pos.length / 3;
    const g = -p.gravity * dt * dt;
    const damp = 1 - p.damping;
    for (let i = 0; i < n; i++) {
      if (pinned[i] || i === this.grab) continue;
      const k = i * 3;
      const x = pos[k], y = pos[k + 1], z = pos[k + 2];
      // wind: a gusty push along z, varying over the cloth
      const w = p.wind * dt * dt * (0.6 + 0.4 * Math.sin(t * 1.7 + x * 0.8 + y * 0.5)) * (1 + Math.sin(t * 0.43) * 0.5);
      pos[k] += (x - prev[k]) * damp;
      pos[k + 1] += (y - prev[k + 1]) * damp + g;
      pos[k + 2] += (z - prev[k + 2]) * damp + w;
      prev[k] = x; prev[k + 1] = y; prev[k + 2] = z;
    }
    if (this.grab >= 0) {
      const k = this.grab * 3;
      prev[k] = pos[k]; prev[k + 1] = pos[k + 1]; prev[k + 2] = pos[k + 2];
      pos[k] = this.grabTarget.x; pos[k + 1] = this.grabTarget.y; pos[k + 2] = this.grabTarget.z;
    }
    const L = this.links;
    for (let it = 0; it < p.iterations; it++) {
      for (let j = 0; j < L.length; j += 3) {
        const a = L[j] * 3, b = L[j + 1] * 3;
        const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const diff = ((d - L[j + 2]) / d) * p.stiffness;
        const fa = pinned[L[j]] || L[j] === this.grab ? 0 : pinned[L[j + 1]] || L[j + 1] === this.grab ? 1 : 0.5;
        const fb = pinned[L[j + 1]] || L[j + 1] === this.grab ? 0 : 1 - fa;
        pos[a] += dx * diff * fa; pos[a + 1] += dy * diff * fa; pos[a + 2] += dz * diff * fa;
        pos[b] -= dx * diff * fb; pos[b + 1] -= dy * diff * fb; pos[b + 2] -= dz * diff * fb;
      }
      if (p.floor) for (let k = 1; k < pos.length; k += 3) if (pos[k] < p.floorY) pos[k] = p.floorY;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
  }

  nearest(point) {
    let best = -1, bd = Infinity;
    for (let i = 0, k = 0; k < this.pos.length; i++, k += 3) {
      const d = (this.pos[k] - point.x) ** 2 + (this.pos[k + 1] - point.y) ** 2 + (this.pos[k + 2] - point.z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
}
