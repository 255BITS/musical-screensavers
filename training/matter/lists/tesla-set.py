# one look for every picture: the discharge alone, its sky or room taken away
# python -I tesla-set.py data/tesla lists/tesla.txt OUT
import sys, os
import numpy as np
from PIL import Image
from scipy.ndimage import grey_opening, grey_dilation, gaussian_filter
Image.MAX_IMAGE_PIXELS=None
root, boxes, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
for line in open(boxes):
    if line.startswith('#'): continue
    name,*b=line.split(); x0,y0,x1,y1=map(float,b)
    path=next((p for p in (f'{root}/spark/{name}', f'{root}/raw/{name}') if os.path.exists(p)), None)
    if not path: print('missing',name); continue
    im=Image.open(path).convert('RGB'); W=1500
    im=im.resize((W, round(im.size[1]*W/im.size[0])), Image.LANCZOS)
    w,h=im.size
    a=np.asarray(im.crop((int(w*x0),int(h*y0),int(w*x1),int(h*y1))),np.float32)/255
    # the background: what an opening wider than any channel leaves
    a=a@np.array((.3,.45,.25),np.float32)   # the light alone: the scene gives it its color
    bg=gaussian_filter(grey_opening(a,size=(17,17)),6)
    light=np.clip(a-bg-0.035,0,None)
    top=max(0.12,float(np.quantile(light,0.996)))
    v=np.clip(grey_dilation(light,size=(3,3))/top,0,1)**0.8
    v=np.repeat(v[...,None],3,-1)
    Image.fromarray(np.uint8(v*255+.5)).save(f'{out}/{os.path.splitext(name)[0]}.png')
    print(name, v.shape, round(top,2), flush=True)
