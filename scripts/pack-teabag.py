import base64,numpy as np,trimesh
S=3900.0; LIQ_Y=190.0
sc=trimesh.load('/mnt/user-data/uploads/Downloads/teabag/teabag2.glb')
out=['// Tea bag from the "Cup of tea" model in the user\'s Blender file (BlenderKit; source/licence to confirm).',
     '// Four parts, already in the tea cup\'s units (the bag hangs from the tea surface, at y = 190):',
     '// the bag, its paper tag, the string and a sprinkle of tea leaves. Positions are 16-bit steps inside each box.',
     '// Made with scripts/pack-teabag.py (copy kept next to pack-model.py). Do not edit by hand.']
b=lambda a: base64.b64encode(a.tobytes()).decode()
for key,name in [('TB_sack','sack'),('TB_tag','tag'),('TB_string','string'),('TB_seeds','seeds')]:
    g=sc.geometry[key].copy()
    g.vertices=g.vertices*S+np.array([0,LIQ_Y,0])
    g.merge_vertices()
    s=trimesh.graph.smooth_shade(g,angle=np.radians(40)) if hasattr(trimesh.graph,'smooth_shade') else g.smooth_shaded
    v=np.asarray(s.vertices);n=np.asarray(s.vertex_normals);f=np.asarray(s.faces)
    lo,hi=v.min(0),v.max(0)
    q=np.round((v-lo)/(hi-lo)*65535).astype('<u2'); nq=np.round(np.clip(n,-1,1)*127).astype('i1')
    idx=f.astype('<u2' if len(v)<65536 else '<u4')
    print(name,len(v),len(f),lo.round(1),hi.round(1),idx.dtype)
    out.append(f"export const teaBag{name.capitalize()} = {{\n  min: [{lo[0]:.4f}, {lo[1]:.4f}, {lo[2]:.4f}],\n  max: [{hi[0]:.4f}, {hi[1]:.4f}, {hi[2]:.4f}],\n  index32: {'true' if idx.dtype.itemsize==4 else 'false'},\n  positions: '{b(q)}',\n  normals: '{b(nq)}',\n  indices: '{b(idx)}',\n}};")
open('/home/user/wr/src/three/models/teabag.ts','w').write('\n'.join(out)+'\n')
