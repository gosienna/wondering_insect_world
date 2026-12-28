"""Bake four distant oak silhouettes as one offline RGBA image."""
import base64, io, math, random
from pathlib import Path
from PIL import Image, ImageDraw

size=512
atlas=Image.new('RGBA',(size*2,size*2))
for variant in range(4):
    rng=random.Random(177+variant)
    image=Image.new('RGBA',(size,size))
    draw=ImageDraw.Draw(image)
    branches=[]
    sprays=[]
    def branch(x,y,dx,dy,width,depth):
        # Crooked wood, with a sweep and a small upward turn before each fork.
        bend=rng.uniform(-.15,.15)
        mx=x+.48*dx+dy*bend
        my=y+.48*dy-dx*bend
        end=(x+dx,y+dy)
        branches.append(([(x,y),(mx,my),end],width))
        if depth<=2:
            sprays.append((*end,rng.uniform(6,13)*(1+.15*depth)))
        if depth:
            for sign in (-1,1):
                a=sign*rng.uniform(.33,.85)
                length=rng.uniform(.59,.76)
                vx=length*(dx*math.cos(a)-dy*math.sin(a))
                vy=length*(dx*math.sin(a)+dy*math.cos(a))
                branch(*end,vx,vy-1,width*.56,depth-1)
    trunk=rng.uniform(-7,7)
    branches.append(([(256,501),(256+trunk,436),(250+trunk,353),(256,283)],23))
    for k in range(15):
        t=k/14
        direction=(-1 if k%2 else 1)
        branch(254+trunk*(1-t),410-127*t,
               direction*rng.uniform(55,82)*(1-.72*t),
               -rng.uniform(25,49)-44*t,10-5*t,5)
    for points,w in branches:
        draw.line(points,fill=(60,58,40,255),width=max(1,int(w)),joint='curve')
        if w>5:draw.line([(x-w*.27,y) for x,y in points],fill=(99,89,61,255),width=max(1,int(w*.21)))
    rng.shuffle(sprays)
    for x,y,r in sprays:
        tone=rng.uniform(-12,12)+.08*(275-y)
        for _ in range(60):
            a=rng.random()*math.tau
            d=r*rng.random()**.5
            px=x+d*math.cos(a);py=y+d*.72*math.sin(a)
            light=tone+rng.uniform(-14,16)-.85*(py-y)
            col=tuple(int(max(0,min(255,c+light))) for c in (66,94,36))
            sz=rng.uniform(1,3)
            draw.ellipse((px-sz,py-sz*.75,px+sz,py+sz*.75),fill=(*col,255))
    bounds=image.getbbox()
    image=image.crop(bounds)
    image.thumbnail((504,504),Image.Resampling.LANCZOS)
    atlas.paste(image,(variant%2*size+(size-image.width)//2,variant//2*size+size-2-image.height))
buf=io.BytesIO()
atlas.save(buf,'WEBP',quality=90,method=6)
(Path(__file__).resolve().parents[1]/'assets/meadow-oaks.js').write_text("const meadowOakImage='data:image/webp;base64,"+base64.b64encode(buf.getvalue()).decode()+"'\n")
