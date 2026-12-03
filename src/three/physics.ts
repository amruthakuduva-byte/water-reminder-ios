// Two tiny physics steps used by the 3D glass. Tweak the numbers to change the feel.

/**
 * The drink level springs toward the target, and quick changes make the surface
 * tilt and wobble before it settles.
 */
export class Slosh {
  private level = -1;
  private velocity = 0;
  private tilt = 0;
  private tiltVelocity = 0;

  step(target: number, dt: number) {
    if (this.level < 0) {
      this.level = target;
      return { level: target, tilt: 0, ripple: 0.8 };
    }
    dt = Math.min(Math.max(dt, 0), 1 / 30);

    // Level: a soft spring.
    const k = 70;
    const c = 13;
    const accel = k * (target - this.level) - c * this.velocity;
    this.velocity += accel * dt;
    this.level += this.velocity * dt;

    // Tilt: pushed by the pour, then wobbles back to flat.
    const kt = 110;
    const ct = 3.2;
    const tiltAccel = -kt * this.tilt - ct * this.tiltVelocity - accel * 0.012;
    this.tiltVelocity += tiltAccel * dt;
    this.tilt = Math.min(Math.max(this.tilt + this.tiltVelocity * dt, -0.22), 0.22);

    const ripple = 0.8 + Math.min(Math.abs(this.tiltVelocity) * 1.6, 3.5);
    return { level: Math.min(Math.max(this.level, 0), 1.02), tilt: this.tilt, ripple };
  }
}

/**
 * The finger turn: while you drag, the glass follows your finger (with a soft limit so it
 * never flips right over); let go and it springs back to the front with a little overshoot.
 */
export class Spin {
  static pointsPerTurn = 110; // drag this far for about one radian (57°)
  static maxYaw = 1.5; // soft limit, side to side (radians)
  static maxPitch = 0.35; // soft limit, tipping towards you
  static stiffness = 90; // higher = snaps back faster
  static damping = 9; // lower = more wobble when it lands

  drag: { x: number; y: number } | null = null;
  yaw = 0;
  pitch = 0;
  private yawVelocity = 0;
  private pitchVelocity = 0;

  step(dt: number) {
    dt = Math.min(Math.max(dt, 0), 1 / 30);
    if (dt <= 0) return { yaw: this.yaw, pitch: this.pitch, speed: 0 };
    if (this.drag) {
      const targetYaw = Spin.maxYaw * Math.tanh(this.drag.x / Spin.pointsPerTurn / Spin.maxYaw);
      const targetPitch = Spin.maxPitch * Math.tanh(this.drag.y / Spin.pointsPerTurn / Spin.maxPitch);
      const follow = Math.min(dt * 22, 1);
      const newYaw = this.yaw + (targetYaw - this.yaw) * follow;
      const newPitch = this.pitch + (targetPitch - this.pitch) * follow;
      this.yawVelocity = (newYaw - this.yaw) / dt;
      this.pitchVelocity = (newPitch - this.pitch) / dt;
      this.yaw = newYaw;
      this.pitch = newPitch;
    } else {
      // Spring back to rest, keeping the speed it was let go with.
      this.yawVelocity += (-Spin.stiffness * this.yaw - Spin.damping * this.yawVelocity) * dt;
      this.pitchVelocity += (-Spin.stiffness * this.pitch - Spin.damping * this.pitchVelocity) * dt;
      this.yaw += this.yawVelocity * dt;
      this.pitch += this.pitchVelocity * dt;
      if (Math.abs(this.yaw) < 0.0005 && Math.abs(this.yawVelocity) < 0.001) this.yaw = this.yawVelocity = 0;
      if (Math.abs(this.pitch) < 0.0005 && Math.abs(this.pitchVelocity) < 0.001) this.pitch = this.pitchVelocity = 0;
    }
    return { yaw: this.yaw, pitch: this.pitch, speed: Math.abs(this.yawVelocity) + Math.abs(this.pitchVelocity) };
  }
}
