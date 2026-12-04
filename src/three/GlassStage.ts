import * as THREE from 'three';
import { DRINKS, DrinkId } from '../drinks';
import { glassGeometry, liquidGeometry, LiquidShape, liquidShapeFor, modelFor, PROFILES } from './glassShapes';
import { makeGlassMaterial } from './glassMaterial';
import { makeLiquidMaterial, setLiquidLook } from './liquidMaterial';
import { Slosh, Spin, Surface } from './physics';
import { Droplets, Spill } from './spill';
import { Stream } from './stream';
import { makeStudioEnv } from './studioEnv';

/** Which side of the glass the pour runs over (radians around it: 0 = right, a little towards you). */
const POUR_SIDE = 0.4;

/**
 * The 3D scene for one glass: lights, the glass, and the drink inside.
 * Plain three.js, so it runs the same on the phone (expo-gl) and in the browser.
 */
export class GlassStage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(24, 1, 0.05, 50);

  private spinner = new THREE.Group(); // turns with your finger, springs back
  private holder = new THREE.Group(); // scales the glass to fit
  private turntable = new THREE.Group(); // holds the glass and the drink together
  private liquid = new THREE.Mesh(new THREE.BufferGeometry());
  private parts: THREE.Mesh[] = [];
  private shape: LiquidShape | null = null;
  private slosh = new Slosh();
  private spill = new Spill();
  private droplets = new Droplets(this.scene);
  private stream = new Stream();
  private streamAngle = POUR_SIDE; // pours over the right-hand edge of the glass, so you see it run down the outside
  private rimY = 1; // height of the rim, in the glass's own units
  private drink: DrinkId | null = null;
  private time = 0;

  // The little studio the glass and the drink reflect (see studioEnv.ts).
  private env = makeStudioEnv();
  // Clear glass with bright edges and the studio mirrored in it (see glassMaterial.ts).
  private glassMaterial = makeGlassMaterial(this.env);
  // The drink: see-through, glossy on top, deeper colour lower down (see liquidMaterial.ts).
  private drinkMaterial = makeLiquidMaterial(this.env);

  constructor() {
    this.camera.position.set(0, 0.78, 3.9);
    this.camera.lookAt(0, -0.03, 0);

    // A soft studio: a key light, a fill, and lights behind for the bright edges of the glass.
    const light = (x: number, y: number, z: number, intensity: number) => {
      const l = new THREE.DirectionalLight(0xffffff, intensity);
      l.position.set(x, y, z);
      this.scene.add(l);
    };
    light(-2.5, 3, 2, 2.2);
    light(3, 1, 1.5, 0.8);
    light(2, 2, -3, 1.4);
    light(-3, 0.5, -2, 0.8);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb8bcc8, 1.1));

    this.liquid.material = this.drinkMaterial;
    this.liquid.renderOrder = 0;
    this.liquid.frustumCulled = false;
    this.turntable.add(this.liquid);
    this.turntable.add(this.stream.mesh);
    this.holder.add(this.turntable);
    this.spinner.add(this.holder);
    this.scene.add(this.spinner);
  }

  setSize(width: number, height: number) {
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  }

  /** Shows the glass for a drink (does nothing if it's already showing). */
  setDrink(drink: DrinkId) {
    if (drink === this.drink) return;
    this.drink = drink;
    const d = DRINKS[drink];
    setLiquidLook(this.drinkMaterial, d.liquid);
    this.droplets.setColor(d.liquid.shallow);
    this.stream.setColor(d.liquid.deep);

    for (const part of this.parts) {
      this.turntable.remove(part);
      if (part.userData.own) part.geometry.dispose();
    }
    this.parts = [];
    this.slosh = new Slosh();
    this.spill = new Spill();

    const model = modelFor(drink);
    if (model) {
      // The downloaded glass (kept in memory for next time).
      this.addPart(model.geometry(), 0, 0, false);
      this.fit(0.86 / Math.max(model.height, 2 * model.radius * 0.95), model.height, 0);
      this.shape = model.liquid;
      this.rimY = model.height;
      this.buildStream();
      return;
    }

    const p = PROFILES[drink];
    const height = p.bottom - p.top;
    let maxR = 0;
    for (let i = 0; i <= 40; i++) maxR = Math.max(maxR, p.radius(p.top + (height * i) / 40));
    // How far the glass reaches left and right (a mug handle sticks out on the right).
    const ring = p.handle ? (p.handle[1] - p.handle[0]) * 0.34 : 0;
    const handleReach = p.handle ? p.radius((p.handle[0] + p.handle[1]) / 2) + 2 * ring - 6 + 4.5 : maxR;
    this.addPart(glassGeometry(p), 0, 0, true);
    if (p.handle) {
      // A mug handle: a ring half sunk into the side.
      const mid = (p.handle[0] + p.handle[1]) / 2;
      this.addPart(new THREE.TorusGeometry(ring, 4.5, 24, 64), p.radius(mid) + ring - 6, p.bottom - mid, true);
    }
    this.fit(1 / Math.max(height, (maxR + handleReach) * 0.95), height, (maxR - handleReach) / 2);
    this.shape = liquidShapeFor(p);
    this.rimY = height;
    this.buildStream();
  }

  /** Moves everything on by `dt` seconds. */
  update(dt: number, fill: number, spin: Spin, over = 0) {
    dt = Math.min(Math.max(dt, 0), 1 / 30);
    this.time += dt;
    const turned = spin.step(dt);
    this.spinner.rotation.set(turned.pitch, turned.yaw, 0);

    if (!this.shape) return;
    // The water keeps level with the ground and sloshes as you tip and turn the glass.
    // If the glass is too full and you move it, the water slops over the rim (see spill.ts).
    // Pouring past the rim lifts the water up to the lip (a little domed), and it runs over.
    const rise = this.shape ? ((this.rimY - this.shape.full) / (this.shape.full - this.shape.floor)) * Math.min(over, 1) : 0;
    const surface = this.slosh.step(Math.max(fill - this.spill.lost, 0) + rise, dt, turned.pitch, turned.yaw);
    this.spillOver(fill, dt, surface, over);
    const { topY, floorY } = liquidGeometry(this.shape, surface, this.liquid.geometry);
    this.drinkMaterial.uniforms.uFloor.value = floorY;
    this.drinkMaterial.uniforms.uTop.value = topY;
  }

  /** Builds the sheet of water that runs over the rim and down the outside of this glass. */
  private buildStream() {
    const shape = this.shape!;
    const outer = shape.outer ?? ((y: number) => shape.inner(y) + 8);
    this.stream.build(this.rimY, shape.inner(this.rimY), outer);
  }

  /**
   * Works out whether water is going over the rim: because you are pouring past it (`over`), or
   * because the glass is tipped or sloshed so the water heaps up over one side. Then it runs
   * down the outside as a sheet (see stream.ts) and splashes where it lands.
   */
  private spillOver(fill: number, dt: number, surface: Surface, over: number) {
    const shape = this.shape!;
    const span = shape.full - shape.floor;
    const topY = shape.floor + Math.min(surface.level, 1.08) * span;
    const radius = shape.inner(Math.min(topY, this.rimY));
    const slope = Math.hypot(surface.slopeX, surface.slopeZ);
    const highest = topY + radius * slope;
    const tiltOver = (highest - this.rimY) / span;
    const spilled = this.spill.step(fill, tiltOver, dt);
    // Tipping spills over the side the water is heaped towards; pouring spills over the front.
    const tilt = tiltOver > 0 && slope > 1e-4 ? Math.min(tiltOver * 8 + spilled * 40, 1) : 0;
    const pour = Math.min(over * 1.4, 1);
    // Pouring past the rim always spills over the same (right-hand) side, so it never jumps about
    // with the small wobbles of your finger. Only a clearly tipped glass picks its own side.
    if (over < 0.05 && slope > 0.12 && tilt > 0) this.streamAngle = Math.atan2(surface.slopeZ, surface.slopeX);
    else if (over >= 0.05) this.streamAngle = POUR_SIDE;
    const landing = this.stream.update(dt, Math.max(tilt, pour), this.streamAngle);
    if (landing) {
      // A few splashes where the water hits the table.
      this.turntable.updateWorldMatrix(true, false);
      const world = this.turntable.localToWorld(new THREE.Vector3(landing.x, 3, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.streamAngle));
      const centre = this.turntable.localToWorld(new THREE.Vector3(0, 3, 0));
      const out = world.clone().sub(centre).setY(0).normalize();
      if (Math.random() < dt * 22) this.droplets.emit(world, out, 1, this.holder.scale.x * 3.2);
    }
    // Drops vanish when they land on the table (the glass stands at holder.position.y).
    this.droplets.update(dt, this.holder.position.y);
  }

  dispose() {
    this.droplets.dispose();
    this.stream.dispose();
    for (const part of this.parts) if (part.userData.own) part.geometry.dispose();
    this.liquid.geometry.dispose();
    this.glassMaterial.dispose();
    this.drinkMaterial.dispose();
    this.env.dispose();
  }

  private addPart(geometry: THREE.BufferGeometry, x: number, y: number, own: boolean) {
    const mesh = new THREE.Mesh(geometry, this.glassMaterial);
    mesh.position.set(x, y, 0);
    mesh.renderOrder = 10;
    mesh.userData.own = own;
    this.parts.push(mesh);
    this.turntable.add(mesh);
  }

  /** Scales the glass into a 1 x 1 box in the middle of the view. */
  private fit(scale: number, height: number, shiftX: number) {
    this.holder.scale.setScalar(scale);
    this.holder.position.set(shiftX * scale, -0.5 * height * scale, 0);
  }
}
