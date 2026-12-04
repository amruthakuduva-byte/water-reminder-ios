import * as THREE from 'three';
import { decodeModel } from './glassShapes';
import { teaBagSack, teaBagSeeds, teaBagString, teaBagTag, teaBubbles, teaLiquid } from './models/cupOfTea';
import { teacup } from './models/teacup';

// The tea scene from the user's Blender file ("Cup of tea-01" by jhon maycon, BlenderKit, royalty free),
// kept as it is there: the tea, the bubbles on top, and the tea bag with its tea leaves, string and tag.
// Nothing about them is moved or recoloured; the tea stays at the level it has in Blender.
// The tea sits in the clear glass cup and saucer from Amrutha's Cup.blend (stretched a little to fit the tea).

/** How big the scene is, for fitting it in the card (the saucer is the widest part). */
export const CUP_OF_TEA = { height: 230, radius: 240 };

/** The glass cup is stretched to wrap the tea (a bit narrower, taller), and the tea scene is lifted to sit in it. */
const CUP_SCALE = new THREE.Vector3(0.9, 1.18, 0.9);
const TEA_LIFT = 32;

let cupCache: THREE.BufferGeometry | null = null;

const phong = (params: THREE.MeshPhongMaterialParameters) =>
  new THREE.MeshPhongMaterial({ shininess: 40, specular: '#ffffff', side: THREE.DoubleSide, ...params });

export function makeCupOfTea(glassMaterial: THREE.Material, drinkMaterial: THREE.Material) {
  const group = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, order: number, parent: THREE.Object3D = scene) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };
  // Everything from the Blender file, lifted to sit in the cup.
  const scene = new THREE.Group();
  scene.position.y = TEA_LIFT;
  group.add(scene);

  // The tea. Its top faces get the glossy "surface" look in the drink shader.
  const tea = decodeModel(teaLiquid, 1);
  const pos = tea.getAttribute('position') as THREE.BufferAttribute;
  const nor = tea.getAttribute('normal') as THREE.BufferAttribute;
  const top = new Float32Array(pos.count);
  let floorY = Infinity;
  let topY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    top[i] = nor.getY(i) > 0.8 ? 1 : 0;
    floorY = Math.min(floorY, pos.getY(i));
    topY = Math.max(topY, pos.getY(i));
  }
  tea.setAttribute('aTop', new THREE.BufferAttribute(top, 1));
  add(tea, drinkMaterial, 0);

  // The tea bag sits inside the tea: its leaves and bag are drawn first, so the tea is in front of them.
  add(decodeModel(teaBagSeeds, 1), phong({ color: '#F0B552', transparent: true, depthWrite: false }), -2);
  add(decodeModel(teaBagSack, 1), phong({ color: '#EEEEEE', shininess: 20, transparent: true, opacity: 0.75, depthWrite: false }), -1);

  // Bubbles on the tea, and the glass cup with its saucer.
  add(decodeModel(teaBubbles, 1), phong({ color: '#FFFFFF', shininess: 120, transparent: true, opacity: 0.35, depthWrite: false }), 8);
  const cup = add((cupCache ??= decodeModel(teacup, 157.5)), glassMaterial, 10, group);
  cup.scale.copy(CUP_SCALE);

  // The string and the tag, above the rim.
  add(decodeModel(teaBagString, 1), phong({ color: '#D9CFBF', shininess: 20 }), 20);
  add(decodeModel(teaBagTag, 1), phong({ color: '#E7E7E7', shininess: 25, specular: '#666666' }), 20);

  return { group, floorY, topY };
}
