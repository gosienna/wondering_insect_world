"""Build the oak atlas from the three source GLBs in ridges, rugged, ancient order."""
import base64
from pathlib import Path
import subprocess
import sys
import tempfile
import numpy as np

tools=Path(__file__).resolve().parent
sources=sys.argv[1:]
if len(sources)!=3:
    raise SystemExit('Usage: combine_bark.py ridges.glb rugged.glb ancient.glb')

with tempfile.TemporaryDirectory() as directory:
    samples=[]
    for i,(source,crop) in enumerate(zip(sources,[1.68,.72,1.0])):
        target=Path(directory)/f'{i}.npz'
        subprocess.run([sys.executable,str(tools/'bake_bark.py'),source,'--crop',
                        str(crop),'--tile',str(target)]+(['--curved'] if i else []),check=True)
        with np.load(target) as tile:
            samples.append(dict(tile))

lines=['// Generated from three bark GLBs by tools/combine_bark.py.']
for key in samples[0]:
    result=np.stack([sample[key] for sample in samples])
    packed=np.uint8(np.rint(np.clip(result,0,1)*255))
    encoded=base64.b64encode(packed.tobytes()).decode()
    lines.append(f"const {key}=Uint8Array.from(atob('{encoded}'),c=>c.charCodeAt(0))")
lines.append("if(typeof module!=='undefined')module.exports={oakHeight,oakBarkColor,oakBarkDetail}")
(tools.parent/'assets/oak-height.js').write_text('\n'.join(lines)+'\n')
