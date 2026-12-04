import * as THREE from 'three';
import { DRINKS, DrinkId } from '../drinks';
import { glassGeometry, liquidGeometry, LiquidShape, liquidShapeFor, modelFor, PROFILES } from './glassShapes';
import { makeGlassMaterial } from './glassMaterial';
import { makeLiquidMaterial, setLiquidLook } from './liquidMaterial';
import { Slosh, Spin } from './physics';
import { makeStudioEnv } from './studioEnv';
import { disposeGroup, makeOrangeSlice } from './garnish';
import { CUP_OF_TEA, makeCupOfTea } from './cupOfTea';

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
  private extras: THREE.Object3D[] = []; // things on the glass: the tea bag, the orange slice
  private shape: LiquidShape | null = null;
  private slosh = new Slosh();
  private rimY = 1; // height of the rim, in the glass's own units
  private drink: DrinkId | null = null;
  private time = 0;

  // The little studio the glass and the drink reflect (see studioEnv.ts).
  private env = makeStudioEnv();
  // Clear glass with bright edges and the studio mirrored in it (see glassMaterial.ts).
  private glassMaterial = makeGlassMaterial(this.env);
  // The drink: see-through, glossy on top, deeper colour lower down (see liquidMaterial.ts).
  private drinkMaterial = makeLiquidMaterial(this.env);
  // Solid glossy plastic for coloured parts such as a bottle cap.
  private solidMaterial = new THREE.MeshPhongMaterial({ color: '#2F6FE0', shininess: 90, specular: '#ffffff', side: THREE.DoubleSide, transparent: true, opacity: 1 });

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

    for (const part of this.parts) {
      this.turntable.remove(part);
      if (part.userData.own) part.geometry.dispose();
    }
    this.parts = [];
    for (const extra of this.extras) {
      this.turntable.remove(extra);
      disposeGroup(extra, [this.glassMaterial, this.drinkMaterial]);
    }
    this.extras = [];
    this.slosh = new Slosh();

    this.liquid.visible = true;
    if (drink === 'tea') {
      // The tea scene from Blender, as it is there (see cupOfTea.ts). The tea stays at its level in Blender.
      const cup = makeCupOfTea(this.glassMaterial, this.drinkMaterial);
      this.camera.position.y = 1.8;
      this.camera.lookAt(0, 0.05, 0);
      this.glassMaterial.uniforms.uEdge.value = 1;
      this.glassMaterial.uniforms.uFrost.value = 0.8;
      this.drinkMaterial.uniforms.uFloor.value = cup.floorY;
      this.drinkMaterial.uniforms.uTop.value = cup.topY;
      // Orange like the tea in Blender, and see-through enough to see the bag in it.
      (this.drinkMaterial.uniforms.uDeep.value as THREE.Color).set('#E06208');
      (this.drinkMaterial.uniforms.uShallow.value as THREE.Color).set('#F58A1C');
      (this.drinkMaterial.uniforms.uSurface.value as THREE.Color).set('#FBA83C');
      this.drinkMaterial.uniforms.uClarity.value = 0.65;
      this.liquid.visible = false;
      this.addExtra(cup.group, null); // each part keeps its own draw order
      this.fit(0.86 / Math.max(CUP_OF_TEA.height, 2 * CUP_OF_TEA.radius * 0.78), CUP_OF_TEA.height, 0);
      this.holder.position.y += 0.1;
      this.shape = null;
      this.rimY = CUP_OF_TEA.height;
      return;
    }
    const model = modelFor(drink);
    // Models can ask to be seen from a bit higher up (the tea cup, so you look into it).
    this.camera.position.y = model?.cameraY ?? 0.78;
    this.camera.lookAt(0, model?.cameraY ? 0.05 : -0.03, 0);
    this.glassMaterial.uniforms.uEdge.value = model?.edge ?? 0;
    this.glassMaterial.uniforms.uFrost.value = model?.frost ?? 0;
    if (model) {
      // The downloaded glass (kept in memory for next time).
      this.addPart(model.geometry(), 0, 0, false);
      if (model.solid) {
        // A solid coloured part (the carton's cap), glossy plastic.
        const solid = new THREE.Mesh(model.solid.geometry(), this.solidMaterial);
        this.solidMaterial.color.set(model.solid.color);
        solid.renderOrder = 20; // after the glass, so the glass haze never washes it out
        solid.userData.own = false;
        this.parts.push(solid);
        this.turntable.add(solid);
      }
      this.fit((0.86 * (model.zoom ?? 1)) / Math.max(model.height, 2 * model.radius * 0.78), model.height, 0);
      this.holder.position.y += model.lift ?? 0;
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
    if (drink === 'juice') this.addExtra(makeOrangeSlice(p.radius(p.top), height), 20);
  }

  /** Moves everything on by `dt` seconds. */
  update(dt: number, fill: number, spin: Spin) {
    dt = Math.min(Math.max(dt, 0), 1 / 30);
    this.time += dt;
    const turned = spin.step(dt);
    this.spinner.rotation.set(turned.pitch, turned.yaw, 0);

    if (!this.shape) return;
    // The water keeps level with the ground and sloshes as you tip and turn the glass.
    const surface = this.slosh.step(fill, dt, turned.pitch, turned.yaw);
    const { topY, floorY } = liquidGeometry(this.shape, surface, this.liquid.geometry);
    this.drinkMaterial.uniforms.uFloor.value = floorY;
    this.drinkMaterial.uniforms.uTop.value = topY;
    this.drinkMaterial.uniforms.uArtR.value = this.shape.inner(topY);
  }

  dispose() {
    for (const extra of this.extras) disposeGroup(extra, [this.glassMaterial, this.drinkMaterial]);
    for (const part of this.parts) if (part.userData.own) part.geometry.dispose();
    this.liquid.geometry.dispose();
    this.glassMaterial.dispose();
    this.drinkMaterial.dispose();
    this.solidMaterial.dispose();
    this.env.dispose();
  }

  private addExtra(group: THREE.Object3D, order: number | null) {
    if (order !== null) group.traverse((o) => (o.renderOrder = order));
    this.extras.push(group);
    this.turntable.add(group);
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
