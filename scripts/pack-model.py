import sys, base64, numpy as np, trimesh
src, out_ts, out_glb = sys.argv[1:4]
name = sys.argv[4] if len(sys.argv) > 4 else 'frenchGlass'
credit = sys.argv[5] if len(sys.argv) > 5 else '"French Water Glass" by deadlygeek, CC BY 4.0 (credited in Settings).'
source = sys.argv[6] if len(sys.argv) > 6 else 'glass-french.usdz (3 units tall, base at 0)'
t = trimesh.load(src, force='mesh')
s = trimesh.graph.smooth_shade(t, angle=np.radians(35)) if hasattr(trimesh.graph,'smooth_shade') else t.smooth_shaded
s.export(out_glb)
v = np.asarray(s.vertices, dtype=np.float64); n = np.asarray(s.vertex_normals); f = np.asarray(s.faces)
lo, hi = v.min(0), v.max(0)
q = np.round((v - lo) / (hi - lo) * 65535).astype('<u2')
nq = np.round(np.clip(n, -1, 1) * 127).astype('i1')
idx = f.astype('<u2' if len(v) < 65536 else '<u4')
print(len(v), len(f), lo, hi, idx.dtype)
b = lambda a: base64.b64encode(a.tobytes()).decode()
with open(out_ts, 'w') as o:
    o.write(f'// {credit}\n')
    o.write(f'// Converted from {source} and packed small:\n')
    o.write('// positions are 16-bit steps inside the box below, normals are 8-bit.\n')
    o.write('// Regenerate with scripts/pack-model.py. Do not edit by hand.\n')
    o.write(f'export const {name} = {{\n  min: [{lo[0]:.5f}, {lo[1]:.5f}, {lo[2]:.5f}],\n  max: [{hi[0]:.5f}, {hi[1]:.5f}, {hi[2]:.5f}],\n  index32: {"true" if idx.dtype.itemsize==4 else "false"},\n')
    o.write(f"  positions: '{b(q)}',\n  normals: '{b(nq)}',\n  indices: '{b(idx)}',\n}};\n")
