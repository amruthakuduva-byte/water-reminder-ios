import * as THREE from 'three';
import { decodeModel } from './glassShapes';
import { teaBagSack, teaBagSeeds, teaBagString, teaBagTag, teaBubbles, teaLiquid, teaSaucer } from './models/cupOfTea';

// The tea scene from the user's Blender file ("Cup of tea-01" by jhon maycon, BlenderKit, royalty free),
// kept as it is there: the saucer, the tea, the bubbles on top, and the tea bag with its tea leaves,
// string and tag. Nothing is moved or recoloured; the tea stays at the level it has in Blender.

/** How big the scene is, for fitting it in the card (the saucer is the widest part). */
export const CUP_OF_TEA = { height: 200, radius: 232 };

const phong = (params: THREE.MeshPhongMaterialParameters) =>
  new THREE.MeshPhongMaterial({ shininess: 40, specular: '#ffffff', side: THREE.DoubleSide, ...params });

export function makeCupOfTea(glassMaterial: THREE.Material, drinkMaterial: THREE.Material) {
  const group = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, order: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };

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

  // Bubbles on the tea, and the glass saucer.
  add(decodeModel(teaBubbles, 1), phong({ color: '#FFFFFF', shininess: 120, transparent: true, opacity: 0.35, depthWrite: false }), 8);
  add(decodeModel(teaSaucer, 1), glassMaterial, 10);

  // The string and the tag, above the rim.
  add(decodeModel(teaBagString, 1), phong({ color: '#D9CFBF', shininess: 20 }), 20);
  add(decodeModel(teaBagTag, 1), phong({ color: '#E7E7E7', shininess: 25, specular: '#666666' }), 20);

  return { group, floorY, topY };
}
