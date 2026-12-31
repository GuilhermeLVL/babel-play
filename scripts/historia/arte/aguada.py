"""As aguadas do chão, da água e do mato: manchas de aquarela com a borda mais escura, presas ao desenho."""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
from scipy import ndimage as nd
hx=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],float)
rng=np.random.RandomState(5); H,W=538,800
def ruido(s): 
    r=rng.rand(int(H/s)+4,int(W/s)+4); return nd.zoom(r,s,order=3)[:H,:W]-.5
def mancha(p,h1,h2,ang=0,var=.2,onda=16):
    m=Image.new('L',(W,H)); ImageDraw.Draw(m).polygon(p,fill=255); m=np.array(m)/255.
    yy,xx=np.mgrid[0:H,0:W]; dx=ruido(38)*onda*2+ruido(11)*onda*.7; dy=ruido(38)*onda*2+ruido(11)*onda*.7
    m=nd.map_coordinates(m,[yy+dy,xx+dx],order=1,mode='nearest'); d=nd.distance_transform_edt(m>.5)
    a=nd.gaussian_filter((m>.5).astype(float),.9)
    g=np.clip((yy*np.cos(ang)+xx*np.sin(ang)-min(p[1::2]))/(max(p[1::2])-min(p[1::2])+1),0,1)[...,None]
    c=hx(h1)*(1-g)+hx(h2)*g
    pig=1-.20*np.exp(-d/3.2)-var*(ruido(60)+.6*ruido(22)+.35*ruido(7))
    return c*pig[...,None],a*np.clip(.86+.3*ruido(45),.6,1)
def junta(L,arq):
    C=np.zeros((H,W,3)); A=np.zeros((H,W))
    for c,a in L: C=C*(1-a[...,None])+c*a[...,None]; A=A*(1-a)+a
    rgb=np.where(A[...,None]>.003,C/np.maximum(A,.003)[...,None],200)
    idx=nd.distance_transform_edt(A<.02,return_distances=False,return_indices=True); rgb=rgb[idx[0],idx[1]]
    Image.fromarray(np.dstack([np.clip(rgb,0,255),A*255]).astype('uint8')).save(arq,quality=84,method=6)
junta([
 mancha([-30,245,150,232,235,300,520,292,520,300,-30,330],'#a9c3a4','#c9d6a4'),
 mancha([500,284,830,284,830,560,180,560,280,508,430,494,560,462,690,412,640,330,520,312],'#9cc7cf','#3f8a9c',var=.28,onda=9),
 mancha([-30,300,130,330,240,312,340,330,540,300,640,330,695,418,570,470,440,498,300,512,220,560,-30,560],'#c4d583','#6f9a4c'),
 mancha([60,452,300,436,560,418,540,440,300,468,90,480],'#5f8a45','#4d7a3c',var=.3)],'site/arte/w0.webp')
junta([
 mancha([-30,400,300,440,480,370,830,420,830,560,-30,560],'#dcc592','#b58f58'),
 mancha([-30,330,140,360,130,450,-30,470],'#a9c47a','#7fa35a'),
 mancha([410,190,470,120,600,60,800,20,830,480,700,470,640,420,520,410,450,370],'#6d5237','#4a3524',var=.35),
 mancha([540,40,830,-20,830,220,700,240,600,150,520,190,420,220,400,120],'#7fa35a','#4d7a3c',var=.35),
 mancha([560,235,650,215,672,320,630,385,555,360,530,300],'#2a1a12','#0d0705',var=.2,onda=5)],'site/arte/w2.webp')
