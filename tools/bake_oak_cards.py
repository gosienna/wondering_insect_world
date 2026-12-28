"""Rasterize the same Blender triangles used by close foliage into an alpha atlas."""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw
src,destination=map(Path,sys.argv[1:])
data=json.loads(src.read_text())
pos=data['pos']
tile=160
atlas=Image.new('RGBA',(tile*11,tile*3))
cards=[]
for axis,(u,v,d) in enumerate(((2,1,0),(0,2,1),(0,1,2))):
    row=[]
    for group in range(11):
        tris=[tri for tri in data['tris'] if group==10 or tri[4]==group]
        points=[pos[i] for tri in tris for i in tri[:3]]
        x=min(p[u] for p in points); y=min(p[v] for p in points)
        width=max(p[u] for p in points)-x; height=max(p[v] for p in points)-y
        depth=sum(p[d] for p in points)/len(points)
        card=Image.new('RGBA',(tile,tile))
        draw=ImageDraw.Draw(card)
        for *ids,tint,_ in sorted(tris,key=lambda t:sum(pos[i][d] for i in t[:3])):
            coords=[(2+(tile-5)*(pos[i][u]-x)/width,tile-3-(tile-5)*(pos[i][v]-y)/height) for i in ids]
            rgb=tuple(round(255*(1.055*c**(1/2.4)-.055)) for c in data['palette'][tint])
            draw.polygon(coords,fill=rgb+(255,))
        atlas.paste(card,(group*tile,axis*tile))
        row.append([x,y,width,height,depth])
    cards.append(row)
import io,base64
buf=io.BytesIO()
atlas.save(buf,format='PNG',optimize=True)
(destination/'oak-cards.js').write_text('const oakCards='+json.dumps(cards)+'\nconst oakCardImage="data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()+'"\n')
