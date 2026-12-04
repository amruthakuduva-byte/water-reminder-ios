import * as THREE from 'three';
import { DRINKS, DrinkId } from '../drinks';
import { glassGeometry, liquidGeometry, LiquidShape, liquidShapeFor, modelFor, PROFILES } from './glassShapes';
import { makeLiquidMaterial, setLiquidLook } from './liquidMaterial';
import { Slosh, Spin, Surface } from './physics';
import { Droplets, Spill } from './spill';
import { makeStudioEnv } from './studioEnv';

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
  private rimY = 1; // height of the rim, in the glass's own units
  private drink: DrinkId | null = null;
  private time = 0;

  // The little studio the glass and the drink reflect (see studioEnv.ts).
  private env = makeStudioEnv();
  // Clear glass: a light blue-grey tint so it reads on white, see-through, with crisp highlights
  // and the studio mirrored in it. (A "Phong" material with a plain cube map: works on every phone.)
  private glassMaterial = new THREE.MeshPhongMaterial({
    envMap: this.env,
    combine: THREE.MixOperation,
    reflectivity: 0.16,
    color: new THREE.Color('#e4ecf6'),
    specular: new THREE.Color('#ffffff'),
    shininess: 220,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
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
      this.fit(1 / Math.max(model.height, 2 * model.radius * 0.95), model.height, 0);
      this.shape = model.liquid;
      this.rimY = model.height;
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
  }

  /** Moves everything on by `dt` seconds. */
  update(dt: number, fill: number, spin: Spin) {
    dt = Math.min(Math.max(dt, 0), 1 / 30);
    this.time += dt;
    const turned = spin.step(dt);
    this.spinner.rotation.set(turned.pitch, turned.yaw, 0);

    if (!this.shape) return;
    // The water keeps level with the ground and sloshes as you tip and turn the glass.
    // If the glass is too full and you move it, the water slops over the rim (see spill.ts).
    const surface = this.slosh.step(Math.max(fill - this.spill.lost, 0), dt, turned.pitch, turned.yaw);
    this.spillOver(fill, dt, surface);
    const { topY, floorY } = liquidGeometry(this.shape, surface, this.liquid.geometry);
    this.drinkMaterial.uniforms.uFloor.value = floorY;
    this.drinkMaterial.uniforms.uTop.value = topY;
  }

  /** Works out whether the water has risen above the rim, and throws drops if so. */
  private spillOver(fill: number, dt: number, surface: Surface) {
    const shape = this.shape!;
    const span = shape.full - shape.floor;
    const topY = shape.floor + Math.min(surface.level, 1.01) * span;
    const radius = shape.inner(Math.min(topY, shape.full));
    const slope = Math.hypot(surface.slopeX, surface.slopeZ);
    const highest = topY + radius * slope;
    const over = (highest - this.rimY) / span;
    const spilled = this.spill.step(fill, over, dt);
    if (spilled > 0 && slope > 1e-4) {
      // The drops leave from the lowest-lying edge of the rim, the side the water is heaped towards.
      const dx = surface.slopeX / slope;
      const dz = surface.slopeZ / slope;
      this.turntable.updateWorldMatrix(true, false);
      const from = this.turntable.localToWorld(new THREE.Vector3(dx * radius, this.rimY, dz * radius));
      const centre = this.turntable.localToWorld(new THREE.Vector3(0, this.rimY, 0));
      const out = from.clone().sub(centre).setY(0).normalize();
      const size = this.holder.scale.x * 5;
      this.droplets.emit(from, out, Math.max(1, Math.round(spilled * 220)), size);
    }
    this.droplets.update(dt);
  }

  dispose() {
    this.droplets.dispose();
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
