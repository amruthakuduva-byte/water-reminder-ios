// The physics behind the 3D glass: the drink sloshing, and the glass turning in your hand.

/** What the drink's surface is doing right now, in the glass's own frame. */
export type Surface = {
  level: number; // 0...1 of the way up the glass
  slopeX: number; // surface height change per unit across the glass (x)
  slopeZ: number; // ...and front to back (z)
  ring: number; // ripples spreading out from a pour (fraction of the radius)
  ringAge: number; // seconds since the last pour
  swirl: number; // a two-hump wave from turning the glass (fraction of the radius)
  swirlAngle: number; // which way the swirl faces
  time: number;
};

/**
 * The drink as a little physics toy. The surface always wants to stay level with the ground,
 * whichever way the glass is tipped. Moving the glass pushes the water, which overshoots,
 * sloshes back and forth and settles, like a pendulum with friction.
 * Tweak the numbers to change the feel.
 */
export class Slosh {
  static sloshHz = 1.9; // how fast the water rocks from side to side
  static sloshDamping = 0.07; // 0 = rocks forever, 1 = no rocking at all
  static pushFromTipping = 0.35; // how much tipping the glass throws the water
  static pushFromTurning = 0.03; // how much spinning the glass throws the water
  static swirlFromTurning = 0.0004; // how much spinning the glass stirs the edges
  static rippleFromPour = 0.9;
  static maxSlope = 0.55;

  private level = -1;
  private levelVelocity = 0;
  // How far the surface is off level, in the room's frame (not the glass's).
  private offX = 0;
  private offZ = 0;
  private offVX = 0;
  private offVZ = 0;
  private lastPitchV = 0;
  private lastYawV = 0;
  private lastPitch = 0;
  private lastYaw = 0;
  private ring = 0;
  private ringAge = 10;
  private swirl = 0;
  private swirlAngle = 0;
  private time = 0;

  /**
   * target: how full (0...1). pitch: how far the glass tips toward you. yaw: how far it's turned
   * (finger spin plus the idle sway), both in radians.
   */
  step(target: number, dt: number, pitch: number, yaw: number): Surface {
    dt = Math.min(Math.max(dt, 0), 1 / 30);
    this.time += dt;
    if (this.level < 0) {
      this.level = target;
      this.lastPitch = pitch;
      this.lastYaw = yaw;
    }
    if (dt > 0) {
      // Level: a soft spring. A quick change sends ripples out from the middle.
      const k = 60;
      const c = 13;
      const accel = k * (target - this.level) - c * this.levelVelocity;
      this.levelVelocity += accel * dt;
      this.level += this.levelVelocity * dt;
      const pour = Math.abs(this.levelVelocity) * dt * Slosh.rippleFromPour;
      if (pour > 0.0005) {
        this.ring = Math.min(this.ring + pour, 0.05);
        this.ringAge = Math.min(this.ringAge, 0.05);
      }

      // How the glass itself is moving.
      const pitchV = (pitch - this.lastPitch) / dt;
      const yawV = (yaw - this.lastYaw) / dt;
      const pitchA = (pitchV - this.lastPitchV) / dt;
      const yawA = (yawV - this.lastYawV) / dt;
      this.lastPitch = pitch;
      this.lastYaw = yaw;
      this.lastPitchV = pitchV;
      this.lastYawV = yawV;

      // The water lags behind the glass: a jolt pushes it the other way.
      const facing = yaw;
      const push = -pitchA * Slosh.pushFromTipping * dt;
      const turnPush = -yawA * Slosh.pushFromTurning * dt;
      // Tipping pushes front-to-back; turning pushes sideways (in the room's frame).
      const kickX = turnPush * Math.cos(facing);
      const kickZ = push + turnPush * Math.sin(facing);

      // A damped spring pulls the surface back to level.
      const w = 2 * Math.PI * Slosh.sloshHz;
      const z = Slosh.sloshDamping;
      this.offVX += (-w * w * this.offX - 2 * z * w * this.offVX) * dt + kickX;
      this.offVZ += (-w * w * this.offZ - 2 * z * w * this.offVZ) * dt + kickZ;
      this.offX += this.offVX * dt;
      this.offZ += this.offVZ * dt;

      // Spinning stirs a gentle two-hump wave that dies away.
      this.swirl = Math.min(this.swirl + Math.abs(yawA) * Slosh.swirlFromTurning * dt, 0.035);
      this.swirl *= Math.exp(-dt * 1.4);
      this.swirlAngle += dt * 4.5;
      this.ring *= Math.exp(-dt * 1.6);
      this.ringAge += dt;
    }

    // Level with the ground: work out which way is up from inside the tipped, turned glass.
    const t = Math.tan(pitch);
    const levelX = -t * Math.sin(yaw);
    const levelZ = t * Math.cos(yaw);
    // ...plus the slosh, turned from the room's frame into the glass's frame.
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const offX = this.offX * c - this.offZ * s;
    const offZ = this.offX * s + this.offZ * c;
    const clamp = (v: number) => Math.min(Math.max(v, -Slosh.maxSlope), Slosh.maxSlope);

    return {
      level: Math.min(Math.max(this.level, 0), 1.02),
      slopeX: clamp(levelX + offX),
      slopeZ: clamp(levelZ + offZ),
      ring: this.ring,
      ringAge: this.ringAge,
      swirl: this.swirl,
      swirlAngle: this.swirlAngle - yaw,
      time: this.time,
    };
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
