"""quick look: orthographic z-buffer of points with normals. look.py OUT name:yaw[:crop y0 y1] ..."""
import sys,numpy as np,torch
from PIL import Image,ImageDraw
def shot(p,n,yaw,S=300,rad=1,up=1):
    d="cuda"; p=torch.tensor(p,device=d); n=torch.tensor(n,device=d); a=np.radians(yaw)
    R=torch.tensor([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]],device=d,dtype=torch.float32)
    p=p@R.T; n=n@R.T
    img=torch.full((S*S,),-1e9,device=d); x=((p[:,0]*.48+.5)*S).long(); y=((.5-p[:,1]*.48)*S).long()
    ok=(x>=rad)&(x<S-rad)&(y>=rad)&(y<S-rad); x,y,z,n=x[ok],y[ok],p[ok,2],n[ok]
    acc=torch.zeros(S*S,3,device=d)
    X=torch.cat([x+i for i in range(-rad,rad+1) for j in range(-rad,rad+1)]); Y=torch.cat([y+j for i in range(-rad,rad+1) for j in range(-rad,rad+1)]); k=(2*rad+1)**2
    Z=z.repeat(k); N=n.repeat(k,1); q=Y*S+X
    img.scatter_reduce_(0,q,Z,"amax"); w=(Z>img[q]-.02).float()[:,None]; acc.index_add_(0,q,N*w)
    m=torch.nn.functional.normalize(acc,dim=1); L=torch.nn.functional.normalize(torch.tensor([-.6,.7,.5],device=d),dim=0); c=.12+.88*(m@L).clamp(0)+.25*(m@torch.tensor([.9,.1,.2],device=d)).clamp(0); c[img<-1e8]=.04
    return (c.clamp(0,1)**.6*255).byte().view(S,S).cpu().numpy()
