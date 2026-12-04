import * as THREE from 'three';

/**
 * Water that slops over the rim when the glass is too full and you move it.
 * `Spill` works out how much has gone over; `Droplets` draws the splashes flying off.
 * Tweak the numbers to change the feel.
 */
export class Spill {
  static maxLoss = 0.07; // the most one glass can lose (fraction of a full glass)
  static rate = 0.35; // how fast water goes over the rim when it is well past it

  private loss = 0;
  private lastTarget = -1;

  /** How much of the glass has spilled so far (0...), reset when you pour a new amount. */
  get lost() {
    return this.loss;
  }

  /**
   * `over`: how far the highest part of the water is above the rim, as a fraction of the
   * glass's water height (negative = below the rim, nothing spills).
   * Returns how much was spilled this frame (a fraction of a full glass).
   */
  step(target: number, over: number, dt: number) {
    if (Math.abs(target - this.lastTarget) > 1e-4) {
      this.loss = 0;
      this.lastTarget = target;
    }
    if (over <= 0 || this.loss >= Spill.maxLoss) return 0;
    const amount = Math.min(over * Spill.rate * dt * 8, Spill.maxLoss - this.loss);
    this.loss += amount;
    return amount;
  }
}

type Drop = { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number };

/** A small pool of water drops that fly off the rim and fall. */
export class Droplets {
  static gravity = 3.2;
  private pool: Drop[] = [];
  private material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false });
  private geometry = new THREE.SphereGeometry(1, 10, 8);

  constructor(private scene: THREE.Scene, count = 28) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.geometry, this.material);
      mesh.visible = false;
      mesh.renderOrder = 20;
      this.scene.add(mesh);
      this.pool.push({ mesh, velocity: new THREE.Vector3(), life: 0 });
    }
  }

  setColor(color: string) {
    this.material.color.set(color);
  }

  /** Throws `n` drops from `from`, outwards along `out` (both in world space). */
  emit(from: THREE.Vector3, out: THREE.Vector3, n: number, size: number) {
    for (let i = 0; i < n; i++) {
      const drop = this.pool.find((d) => d.life <= 0);
      if (!drop) return;
      drop.life = 0.7 + Math.random() * 0.5;
      drop.mesh.visible = true;
      drop.mesh.position.copy(from);
      drop.mesh.scale.setScalar(size * (0.5 + Math.random() * 0.7));
      drop.velocity.set(
        out.x * (0.35 + Math.random() * 0.5) + (Math.random() - 0.5) * 0.12,
        0.25 + Math.random() * 0.35,
        out.z * (0.35 + Math.random() * 0.5) + (Math.random() - 0.5) * 0.12,
      );
    }
  }

  /** floorY: the height of the table; drops vanish when they land on it. */
  update(dt: number, floorY = -Infinity) {
    for (const d of this.pool) {
      if (d.life <= 0) continue;
      d.life -= dt;
      d.velocity.y -= Droplets.gravity * dt;
      d.mesh.position.addScaledVector(d.velocity, dt);
      if (d.life <= 0 || d.mesh.position.y < floorY) {
        d.life = 0;
        d.mesh.visible = false;
      }
    }
  }

  dispose() {
    for (const d of this.pool) this.scene.remove(d.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}
