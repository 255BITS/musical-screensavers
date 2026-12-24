# name x0 y0 x1 y1 cap/width -> data/nave/set/NAME.png with capitals 38 px high
from PIL import Image
from pathlib import Path
Image.MAX_IMAGE_PIXELS=None
L='''raw/024 .17 .12 .85 .90 .062
raw/025 .07 .13 .88 .88 .055
raw/026 .14 .17 .87 .85 .065
raw/027 .12 .14 .90 .84 .055
raw/028 .19 .18 .84 .80 .075
raw/029 .19 .17 .83 .83 .105
raw/035 .25 .24 .75 .74 .045
raw/049 .19 .15 .83 .75 .09
more/241931 .14 .09 .85 .53 .058
more/241932 .16 .29 .96 .78 .044
more/241950 .42 .16 .87 .80 .07
more/252471 .21 .10 .66 .78 .032
more/252472 .05 .10 .82 .80 .075
more/252473 .22 .20 .70 .80 .035
more/252475 .23 .19 .75 .63 .037'''
out=Path('data/nave/set'); out.mkdir(exist_ok=True)
for l in L.split('\n'):
    n,*v=l.split(); x0,y0,x1,y1,cap=map(float,v)
    im=Image.open('data/nave/'+n+'.jpg').convert('RGB'); w,h=im.size
    k=38/(cap*w)
    im=im.crop((int(w*x0),int(h*y0),int(w*x1),int(h*y1)))
    im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS)
    im.save(out/(n.split('/')[1]+'.png')); print(n,im.size)
