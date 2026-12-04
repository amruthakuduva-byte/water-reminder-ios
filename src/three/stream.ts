import * as THREE from 'three';

// Water pouring over the rim of an overfull glass: a sheet of water that rolls over the lip,
// runs down the outside of the glass and lands on the table, where a puddle slowly grows.
// It is one ribbon whose shape follows the glass; a shader animates it (a front that runs down,
// streaks that keep flowing, a tail that drains away when you stop pouring).
// Tweak the numbers to change the feel.

const vertexShader = /* glsl */ `
  attribute float aU; // 0...1 across the ribbon
  attribute float aV; // 0...1 along the ribbon, from the rim to the table
  uniform float uWidth; // how wide the sheet is (radians), grows with the flow
  varying float vU;
  varying float vV;
  varying vec3 vNormal;
  void main() {
    // position holds (radius, height, side) of each point; spread the sides around the glass.
    float a = position.z * uWidth;
    vec3 p = vec3(position.x * cos(a), position.y, position.x * sin(a));
    vU = aU;
    vV = aV;
    vNormal = normalize(normalMatrix * vec3(cos(a), 0.0, sin(a)));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uFront; // how far down the water has got
  uniform float uBack; // how far the tail has drained
  uniform float uFlow; // 0...1 strength
  varying float vU;
  varying float vV;
  varying vec3 vNormal;
  void main() {
    float edge = smoothstep(0.0, 0.22, vU) * smoothstep(1.0, 0.78, vU);
    // The head of the flow and its draining tail, with soft edges.
    float head = smoothstep(uFront, uFront - 0.06, vV);
    float tail = smoothstep(uBack - 0.02, uBack + 0.06, vV);
    // Streaks that keep running down, bending a little as they go.
    float run = vV * 26.0 - uTime * 7.0;
    float streak = 0.5 + 0.5 * sin(vU * 14.0 + sin(run * 0.25) * 0.6);
    float ripple = 0.5 + 0.5 * sin(run + vU * 6.0);
    // A little thicker (more solid) where it rolls over the lip.
    float lip = smoothstep(0.22, 0.0, vV);
    vec3 color = mix(uColor * 0.92, vec3(1.0), 0.18 + 0.6 * streak * ripple);
    float rimLight = smoothstep(0.55, 0.0, vU) + smoothstep(0.45, 1.0, vU);
    color = mix(color, vec3(1.0), 0.45 * clamp(rimLight, 0.0, 1.0));
    float alpha = (0.55 + 0.2 * streak + 0.15 * lip) * edge * head * tail * mix(0.75, 1.0, uFlow);
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

export class Stream {
  static speed = 1.9; // how fast the water runs down (ribbon lengths per second)
  static drain = 1.5; // how fast the tail drains once you stop
  static widthMin = 0.14; // half-width of a trickle, in radians
  static widthMax = 0.26; // ...and of a full flow

  readonly mesh = new THREE.Group();
  private ribbon = new THREE.Mesh();
  private puddle: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private puddleMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false });
  private front = 0;
  private back = 0;
  private time = 0;
  private puddleSize = 0;
  private angle = 0;
  private foot = new THREE.Vector3();

  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color('#bcd9ee') },
        uTime: { value: 0 },
        uFront: { value: 0 },
        uBack: { value: 0 },
        uFlow: { value: 0 },
        uWidth: { value: Stream.widthMin },
      },
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ribbon.material = this.material;
    this.ribbon.frustumCulled = false;
    this.ribbon.renderOrder = 15;
    this.puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 40), this.puddleMaterial);
    this.puddle.rotation.x = -Math.PI / 2;
    this.puddle.renderOrder = 5;
    this.puddle.visible = false;
    this.mesh.add(this.ribbon, this.puddle);
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(this.beadGeometry, this.beadMaterial);
      mesh.visible = false;
      mesh.renderOrder = 16;
      this.mesh.add(mesh);
      this.beads.push({ mesh, y: -1, speed: 0, z: 0 });
    }
  }

  setColor(color: string) {
    (this.material.uniforms.uColor.value as THREE.Color).set(color);
    this.puddleMaterial.color.set(color);
  }

  /**
   * Builds the ribbon for a glass: over the lip, down the outside, to the table.
   * rim: height of the rim. inside: radius just inside the rim. outside(y): outside radius.
   */
  build(rim: number, inside: number, outside: (y: number) => number) {
    // (radius, height) points along the water's path.
    const path: [number, number][] = [
      [inside - 14, rim - 6],
      [inside - 2, rim + 1],
      [outside(rim) + 2, rim + 5],
      [outside(rim) + 5, rim - 3],
    ];
    for (let y = rim - 14; y > 12; y -= 14) path.push([outside(y) + 3, y]);
    path.push([outside(6) + 4, 4]);
    // Cumulative length, so the streaks are evenly spaced.
    const lengths = [0];
    for (let i = 1; i < path.length; i++) {
      lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    }
    this.outside = outside;
    this.rim = rim;
    const total = lengths[lengths.length - 1];
    const across = 12;
    const position: number[] = [];
    const aU: number[] = [];
    const aV: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < path.length; i++) {
      for (let j = 0; j <= across; j++) {
        const u = j / across;
        position.push(path[i][0], path[i][1], u * 2 - 1);
        aU.push(u);
        aV.push(lengths[i] / total);
      }
    }
    for (let i = 0; i < path.length - 1; i++) {
      for (let j = 0; j < across; j++) {
        const a = i * (across + 1) + j;
        const b = a + 1;
        const c = a + across + 1;
        const d = c + 1;
        index.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('aU', new THREE.Float32BufferAttribute(aU, 1));
    g.setAttribute('aV', new THREE.Float32BufferAttribute(aV, 1));
    g.setIndex(index);
    this.ribbon.geometry.dispose();
    this.ribbon.geometry = g;
    this.foot.set(outside(6) + 10, 1, 0);
    this.puddleScale = Math.max(outside(6), 40) * 0.45;
  }

  private puddleScale = 50;

  // Small beads of water that run down the outside next to the sheet, like real drips.
  private beads: { mesh: THREE.Mesh; y: number; speed: number; z: number }[] = [];
  private beadGeometry = new THREE.SphereGeometry(1, 10, 8);
  private beadMaterial = new THREE.MeshBasicMaterial({ color: '#d8ebf8', transparent: true, opacity: 0.6 });
  private outside: (y: number) => number = () => 100;
  private rim = 300;
  private beadTimer = 0;

  /**
   * Moves the water on. flow: 0...1 how strongly it is pouring over. angle: which side of the
   * glass it pours over (radians around the glass, 0 = +x). Returns where it lands (the glass's
   * own frame) while water is landing, otherwise null.
   */
  update(dt: number, flow: number, angle: number): THREE.Vector3 | null {
    this.time += dt;
    // Turn smoothly towards the new side so the sheet never jumps around.
    const turn = Math.atan2(Math.sin(angle - this.angle), Math.cos(angle - this.angle));
    this.angle += turn * Math.min(dt * 6, 1);
    this.mesh.rotation.y = -this.angle;

    const pouring = flow > 0.02;
    if (pouring) {
      this.back = 0;
      this.front = Math.min(this.front + dt * Stream.speed, 1.05);
    } else if (this.front > 0) {
      // Stopped: the tail runs down and the sheet empties.
      this.back = Math.min(this.back + dt * Stream.drain, 1.1);
      if (this.back >= 1.05) this.front = this.back = 0;
    }
    const u = this.material.uniforms;
    u.uTime.value = this.time;
    u.uFront.value = this.front;
    u.uBack.value = this.back;
    u.uFlow.value = flow;
    const target = Stream.widthMin + (Stream.widthMax - Stream.widthMin) * Math.min(flow, 1);
    u.uWidth.value += (target - u.uWidth.value) * Math.min(dt * 5, 1);
    this.ribbon.visible = this.front > 0;

    // The puddle grows while water lands on the table and slowly dries up.
    const landing = pouring && this.front >= 1;
    this.puddleSize = landing ? Math.min(this.puddleSize + dt * 0.1 * (0.4 + flow), 1) : Math.max(this.puddleSize - dt * 0.12, 0);
    this.puddle.visible = this.puddleSize > 0.01;
    if (this.puddle.visible) {
      const r = this.puddleScale * (0.35 + this.puddleSize);
      this.puddle.position.set(this.foot.x + r * 0.55, 1, 0);
      this.puddle.scale.set(r, r * 0.8, 1);
      this.puddleMaterial.opacity = 0.18 + 0.4 * Math.min(this.puddleSize * 2, 1);
    }
    this.updateBeads(dt, flow, pouring);
    return landing ? this.foot.clone() : null;
  }

  private updateBeads(dt: number, flow: number, pouring: boolean) {
    this.beadTimer += dt;
    if (pouring && this.front > 0.15 && this.beadTimer > 0.05 / (0.3 + flow)) {
      this.beadTimer = 0;
      const bead = this.beads.find((b) => b.y < 0);
      if (bead) {
        bead.y = this.rim - 4;
        bead.speed = 10 + Math.random() * 20;
        // Beads run at the edges of the sheet, so they read as separate drips.
        const side = Math.random() < 0.5 ? -1 : 1;
        bead.z = side * this.outside(this.rim) * (0.12 + Math.random() * 0.3) * this.material.uniforms.uWidth.value * 2.2;
        bead.mesh.scale.setScalar(2 + Math.random() * 2.5);
        bead.mesh.visible = true;
      }
    }
    for (const b of this.beads) {
      if (b.y < 0) continue;
      // They creep off the lip, then pick up speed as they run down.
      b.speed = Math.min(b.speed + dt * 190, 210);
      b.y -= b.speed * dt;
      if (b.y < 8) {
        b.y = -1;
        b.mesh.visible = false;
        continue;
      }
      b.mesh.position.set(this.outside(b.y) + 5, b.y, b.z);
      b.mesh.scale.y = b.mesh.scale.x * (1.6 + b.speed / 90); // stretch as they speed up
    }
  }

  dispose() {
    this.ribbon.geometry.dispose();
    this.puddle.geometry.dispose();
    this.material.dispose();
    this.puddleMaterial.dispose();
    this.beadGeometry.dispose();
    this.beadMaterial.dispose();
  }
}
