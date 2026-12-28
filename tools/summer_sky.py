"""Bake an equirectangular summer sky for the offline Three.js game."""
from pathlib import Path
from io import BytesIO
import base64
import numpy as np
from PIL import Image

width,height=2048,1024
rng=np.random.default_rng(42)
lattice=rng.random((128,128),dtype=np.float32)
def noise(x,z):
    i,j=np.floor(x).astype(int),np.floor(z).astype(int)
    u,v=x-i,z-j
    u=u*u*(3-2*u)
    v=v*v*(3-2*v)
    def row(k):
        return lattice[k%128,i%128]*(1-u)+lattice[k%128,(i+1)%128]*u
    return row(j)*(1-v)+row(j+1)*v

def billows(x,z):
    return sum(w*noise(x*f+n*9,z*f-n*13) for n,(f,w) in enumerate(
        [(1,.52),(2.1,.255),(4.3,.128),(8.9,.060),(17.8,.027),(35,.010)]))

# Keep in step with sunDirection in world.js.
sun=np.array([.07,1,-.06])
sun/=np.linalg.norm(sun)
phi=((np.arange(width)+.5)/width-.5)*2*np.pi
image=np.empty((height,width,3),dtype=np.uint8)
for start in range(0,height,16):
    theta=(.5-(np.arange(start,start+16)+.5)/height)*np.pi
    y=np.sin(theta)[:,None]
    x=np.cos(theta)[:,None]*np.cos(phi)
    z=np.cos(theta)[:,None]*np.sin(phi)
    dot=np.clip(x*sun[0]+y*sun[1]+z*sun[2],-1,1)
    t=np.maximum(0,y)**.55
    sky=(1-t[:,:,None])*[207,232,242]+t[:,:,None]*[65,151,222]
    sky=sky+np.exp((dot-1)*25)[:,:,None]*[51,33,12]
    disk=np.clip((dot-.99995)*50000,0,1)[:,:,None]
    sky=sky*(1-disk)+np.array([255,253,231])*disk
    if y.max()>.015:
        h=np.maximum(.025,y)
        px,pz=x/h*1.85+16,z/h*1.85+8
        # Sample successive horizontal slices, from the cloud tops to their bases.
        for level in np.linspace(1,0,11):
            cx,cz=px*(1+.25*level),pz*(1+.25*level)
            value=billows(cx,cz)
            cutoff=.52+.13*(2*level-1)**2
            opacity=np.clip((value-cutoff)*6,0,.60)*np.clip((y-.015)/.085,0,1)
            light=np.clip(.53+level*.38+3.3*(value-billows(cx+.09,cz-.08)),0,1)
            cloud=np.array([176,195,214])+light[:,:,None]*[79,59,35]
            sky=sky*(1-opacity[:,:,None])+cloud*opacity[:,:,None]
    # The overhead sun burns through the thin cloud in front of it.
    glare=np.clip(.62*np.exp((dot-1)*38)+.75*np.exp((dot-1)*650),0,1)[:,:,None]
    sky=sky*(1-glare)+np.array([255,251,229])*glare
    image[start:start+16]=np.uint8(np.clip(sky,0,255))
buf=BytesIO()
Image.fromarray(image).save(buf,'WEBP',quality=91)
out=Path(__file__).resolve().parents[1]/'assets/summer-sky.js'
out.write_text("const summerSkyImage='data:image/webp;base64,"+base64.b64encode(buf.getvalue()).decode()+"'\n")
