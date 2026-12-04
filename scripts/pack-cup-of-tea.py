import base64,numpy as np,trimesh
S=4500.0
sc=trimesh.load('/mnt/user-data/uploads/Downloads/teabag/teacup4.glb')
keys=list(sc.geometry.keys()); print(keys)
out=['// "Cup of tea-01" by jhon maycon from BlenderKit (royalty free; credited in Settings), taken from the user\'s Blender file.',
     '// The saucer, the tea, the bubbles on top and the tea bag with its tea leaves, string and tag, exactly where they are in Blender.',
     '// Units: 1 metre = 4500, the bottom of the saucer at y = 0. Positions are 16-bit steps inside each box, normals are 8-bit.',
     '// Made with scripts/pack-cup-of-tea.py. Do not edit by hand.']
b=lambda a: base64.b64encode(a.tobytes()).decode()
for pre,name in [('TB_tea','teaLiquid'),('TB_saucer','teaSaucer'),('TB_bubbles','teaBubbles'),('TB_sack','teaBagSack'),('TB_tag','teaBagTag'),('TB_string','teaBagString'),('TB_seeds','teaBagSeeds')]:
    k=[x for x in keys if x.startswith(pre)][0]
    g=sc.geometry[k].copy()
    g.vertices=g.vertices*S
    g.merge_vertices()
    s=trimesh.graph.smooth_shade(g,angle=np.radians(40)) if hasattr(trimesh.graph,'smooth_shade') else g.smooth_shaded
    v=np.asarray(s.vertices);n=np.asarray(s.vertex_normals);f=np.asarray(s.faces)
    lo,hi=v.min(0),v.max(0)
    q=np.round((v-lo)/(hi-lo)*65535).astype('<u2'); nq=np.round(np.clip(n,-1,1)*127).astype('i1')
    idx=f.astype('<u2' if len(v)<65536 else '<u4')
    print(name,len(v),len(f),lo.round(1),hi.round(1),idx.dtype)
    out.append(f"export const {name} = {{\n  min: [{lo[0]:.4f}, {lo[1]:.4f}, {lo[2]:.4f}],\n  max: [{hi[0]:.4f}, {hi[1]:.4f}, {hi[2]:.4f}],\n  index32: {'true' if idx.dtype.itemsize==4 else 'false'},\n  positions: '{b(q)}',\n  normals: '{b(nq)}',\n  indices: '{b(idx)}',\n}};")
open('/home/user/wr/src/three/models/cupOfTea.ts','w').write('\n'.join(out)+'\n')
