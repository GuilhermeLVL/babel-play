"""Prepara, para cada cena, as camadas que viram bolinhas: cor, espaçamento, tipo e volume de cada lugar do desenho."""
import os; RAIZ=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))
from PIL import Image, ImageDraw
import numpy as np, struct, sys, re, json
from scipy import ndimage as nd
rng=np.random.RandomState(21)
TINTA,COR,CHEIO,CHAO,AGUA,FUNDO,BOCA,LUZ=range(8)
hx=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],float)
def grava(f,W,H,x0,y0,esc,rgb,esp,tipo,nx,ny,raio,camada):
    f.write(struct.pack('<iiffffi',W,H,x0,y0,esc,0,camada))
    for a,t in((rgb.reshape(-1,3),'u1'),(esp,'f4'),(tipo,'u1'),(nx,'f4'),(ny,'f4'),(raio,'f4')): f.write(np.ascontiguousarray(a,dtype=t).tobytes())
def ruidoP(H,W,sy,sx,s=0):
    r=np.random.RandomState(100+s).rand(max(2,round(H/sy)),max(2,round(W/sx)))
    yy,xx=np.mgrid[0:H,0:W]; return nd.map_coordinates(r,[yy*r.shape[0]/H,xx*r.shape[1]/W],order=3,mode='grid-wrap')
def fbP(H,W,sy,sx,s=0): return sum(ruidoP(H,W,sy/2**i,sx/2**i,s+i*7)*.5**(i+1) for i in range(4))/.9375
def poli(ps,W=800,H=538,k=2,folga=0):
    m=Image.new('L',(W*k,H*k)); d=ImageDraw.Draw(m)
    for p in ps:
        q=[v*k for v in p]; d.polygon(q,fill=255)
        if folga: d.line(q+q[:2],fill=255,width=int(folga*k),joint='curve')
    return np.array(m)>0
# contornos das peças, lidos do motor da história
import subprocess
J=json.loads(subprocess.check_output(['node','--input-type=module','-e','''
import {CENAS} from "'''+RAIZ+'''/src/lib/historia/motor/cenas.js";const f=(b)=>Array.isArray(b.p[0])?b.p:[b.p];
console.log(JSON.stringify({coelho:[...CENAS.c1.atras,...CENAS.c1.ps.filter(b=>!b.chao).flatMap(f)],alice3:CENAS.c3.atras}))''']))
OBJ=dict(prat1=[128,58,288,198],prat2=[98,222,252,372],prat3=[522,104,688,244],mapa=[176,408,356,537],livro1=[288,18,382,112],livro2=[596,248,700,346],lamp=[440,0,517,154])
ROSTOS={0:[(311,240,34,30),(405,165,30,34)],1:[(500,150,62,70),(572,238,36,40)],2:[(402,232,36,34)],3:[(358,210,36,34),(486,205,22,26),(262,380,24,24)]}
def arte(f,c,masc,camada,lava=False,q=1.):
    """q = quanto a bolinha cresce (1 fina, 1.5 grande)."""
    T=np.array(Image.open(f'site/arte/t{c}.webp').convert('RGB')).astype(float)/255; H,W=T.shape[:2]
    up=lambda n:np.array(Image.open(f'site/arte/{n}{c}.webp').convert('RGB').resize((W,H),Image.BICUBIC)).astype(float)
    C,M=up('c'),up('m'); ink=T[...,0]>.5; ac=(T[...,1]>.5)&~ink; so=T[...,2]>.5
    if masc is None: masc=np.ones((H,W),bool)
    ink&=masc; ac&=masc; so&=masc
    di=nd.distance_transform_edt(ink)/2; da=nd.distance_transform_edt(ac)/2; ch=so&~ink&~ac; dc=nd.distance_transform_edt(ch)/2
    perto=np.zeros((H,W)); yy,xx=np.mgrid[0:H,0:W]
    for(x,y,rx,ry)in ROSTOS[c]: perto=np.maximum(perto,np.clip(1.6-np.hypot((xx/2-x)/rx,(yy/2-y)/ry)*1.1,0,1))
    fino=1-.30*perto
    esp=np.zeros((H,W),'f4'); tipo=np.zeros((H,W),'u1'); rgb=C.copy()
    # tinta: miudinha na borda, gorda no miolo
    e=np.clip(1.30+.46*di,1.3,2.75)*fino*q; ok=ink&(di>.42*np.minimum(q,1.2)); esp[ok]=e[ok]; rgb[ink]=M[ink]
    e=np.clip(1.35+.4*da,1.35,2.3)*q; ok=ac&(da>.35); esp[ok]=e[ok]; tipo[ac]=COR; rgb[ac]=hx('#e4572e')*.88+C[ac]*.12
    e=np.clip(1.9+.22*dc,1.9,3.0)*fino*q; ok=ch&(dc>.7); esp[ok]=e[ok]; tipo[ch]=CHEIO
    if lava:
        w=np.array(Image.open(f'site/arte/w{c}.webp').convert('RGBA').resize((W,H),Image.BICUBIC)).astype(float); a=w[...,3]>120; l=a&~ink&~ac&~so&masc; dl=nd.distance_transform_edt(l)/2
        ag=(w[...,2]-w[...,0])>14; e=np.where(ag,3.3,3.1)*q; ok=l&(dl>.8); esp[ok]=(e*(1+.18*(ruidoP(H,W,60,60,3)-.5)))[ok]; tipo[l]=np.where(ag,AGUA,CHAO)[l]; rgb[l]=w[...,:3][l]
    # volume: a figura inflada dá o lado que pega a luz
    alt=nd.gaussian_filter(np.minimum(nd.distance_transform_edt(so|ink|ac)/2,16.),5); gy,gx=np.gradient(alt); m=np.hypot(gx,gy)+1e-6; k=np.minimum(m*1.9,.95)/m
    raio=np.where(tipo==TINTA,.475,np.where(tipo==COR,.47,np.where(tipo==CHEIO,.44,.40)))*esp
    grava(f,W,H,0,0,.5,np.clip(rgb,0,255),esp,tipo,-gx*k,-gy*k,raio,camada)
def fundo(f,rgb,esp,x0,y0,camada,tipo=FUNDO,k=.42):
    H,W=esp.shape; z=np.zeros((H,W),'f4'); grava(f,W,H,x0,y0,1.,np.clip(rgb,0,255),esp,np.full((H,W),tipo,'u1'),z,z,esp*k,camada)
def ceu(H,W,topo,baixo,s,q,nuvem=.5):
    yy=np.mgrid[0:H,0:W][0]/H; g=yy[...,None]; rgb=hx(topo)*(1-g)+hx(baixo)*g; n=fbP(H,W,90,210,s); nv=np.clip((n-nuvem)/.10,0,1)
    esp=(4.0+3.0*yy)*q; esp=np.where(nv>.55,0,esp*(1+.35*nv)); borda=(nv>.30)&(nv<=.55); esp[borda]=3.2*q; rgb=rgb*(1-.10*borda[...,None]); return rgb,esp.astype('f4')
SERRAS={}
def serra(W,base,alto,passo,h1,h2,s,q,H=538,e0=2.6,e1=4.2):
    r=np.random.RandomState(300+s); x=np.arange(W); h=sum(np.interp(x*n/W,np.arange(n+1),np.r_[v,v[:1]])*a for n,a in((round(W/passo),.55),(round(W/passo*2.6),.28),(round(W/passo*7),.17)) for v in[r.rand(n)])
    h=nd.gaussian_filter1d(h,3,mode='wrap'); yy=np.mgrid[0:H,0:W][0]; d=yy-(base-alto*h)[None]; g=np.clip(d/(alto*1.15),0,1)[...,None]; rgb=hx(h1)*(1-g)+hx(h2)*g; rgb*=(1-.22*(fbP(H,W,40,60,s)-.5))[...,None]
    esp=np.where(d>1.2,np.clip(e0+d*.03,e0,e1),0)*q; SERRAS[(s,W)]=[round(float(v),1) for v in (base-alto*h)[::8]]; return rgb,esp.astype('f4')
def poco(H,W,q):
    """a parede do poço: pedras arredondadas que se repetem de cima a baixo"""
    lin=11; cel=H/lin; pts=[]; r=np.random.RandomState(9)
    for j in range(lin):
        n=9; o=(j%2)*.5
        for i in range(-1,n+1): pts.append(((i+o+.5+r.uniform(-.17,.17))*W/n,(j+.5+r.uniform(-.13,.13))*cel,r.rand()))
    P=np.array(pts); yy,xx=np.mgrid[0:H,0:W]; F1=np.full((H,W),1e9); F2=F1.copy(); idn=np.zeros((H,W))
    for x,y,k in P:
        for dy in(-H,0,H):
            if y+dy<-80 or y+dy>H+80: continue
            ax=np.abs(xx-x)/ (W/9)*1.0; ay=np.abs(yy-y-dy)/cel; d=np.maximum(ax*.98,ay)*.72+np.hypot(ax,ay)*.36; m=d<F1; F2=np.where(m,F1,np.minimum(F2,d)); idn=np.where(m,k,idn); F1=np.where(m,d,F1)
    b=F2-F1; pedra=b>.075; rgb=hx('#6d6270')*(1-idn[...,None])+hx('#b08f74')*idn[...,None]; rgb*=(.74+.5*fbP(H,W,40,40,4))[...,None]; rgb*=(1.12-.5*F1)[...,None]
    mus=np.clip((fbP(H,W,110,150,8)-.56)/.1,0,1)[...,None]; rgb=rgb*(1-mus*.75)+hx('#6f8f4e')*mus*.75
    x=(xx/W*2-1); pr=np.sqrt(np.clip(1-(x*.93)**2,.05,1)); rgb*=(.45+.62*pr)[...,None]
    esp=np.where(pedra,np.clip(2.7+(b-.075)*7,2.7,4.3),0)*q; dp=nd.distance_transform_edt(pedra); alt=nd.gaussian_filter(np.minimum(dp,14.),3,mode='wrap'); gy,gx=np.gradient(alt); return rgb,esp.astype('f4'),-gx*.9,-gy*.9
for nome,q in(('fina',1.),('grande',1.55)):
    f=open(f'pts/c0-{nome}.bin','wb'); W=1000
    r,e=ceu(420,W,'#86b8cf','#f6dfae',1,q); r2,e2=serra(W,292,64,170,'#8fb9bd','#cfdccb',2,q); r3,e3=serra(W,306,40,90,'#7fae95','#bcd0a0',3,q)
    y=np.arange(420)[:,None]
    def soma(b,t): (r,e),(R,E)=b,t; m=E>0; m2=nd.binary_dilation(m,iterations=2); r=np.where(m[...,None],R,r); e=np.where(m,E,np.where(m2,0,e)); return r,e
    b=(r,e)
    for t in((r2[:420],e2[:420]),(r3[:420],e3[:420])): b=soma(b,t)
    fundo(f,*b,-100,-40+0,0)
    arte(f,0,None,1,True,q); f.close()
    f=open(f'pts/c1-{nome}.bin','wb'); W=1600
    r,e=ceu(430,W,'#6fb0d4','#fbe3b4',2,q,.47); fundo(f,r,e,-100,-60,0)
    for i,a in enumerate(((345,120,230,'#93bacb','#c9d8d0',5),(384,92,140,'#76ae96','#b9cf97',6),(420,92,62,'#477f55','#93b767',7))): r,e=serra(W,*a[:3],a[3],a[4],a[5],q); fundo(f,r,e,-100,0,1+i)
    r,e=serra(880,436,12,110,'#a9c266','#5f9a48',8,q,e0=2.6,e1=3.7); fundo(f,r,e,-45,0,4,CHAO)
    co=poli(J['coelho'],folga=6); yy,xx=np.mgrid[0:co.shape[0],0:co.shape[1]]/2.; co&=~((xx<262)&(yy>452-np.clip((xx-222)*.32,0,6))); arte(f,1,~co,5,False,q); arte(f,1,co,6,False,q)
    mato=poli([[0,168,222,168,222,335,205,420,205,460,0,480]]); arte(f,1,mato,7,False,q*2.3); f.close()
    f=open(f'pts/c2-{nome}.bin','wb'); W=1000
    r,e=ceu(420,W,'#9cc8c8','#f3e6b8',4,q); b=(r,e)
    for a in((330,120,150,'#9cc4a4','#cfdfb0',11),(352,170,80,'#7fae7c','#b9d08e',12),(382,150,60,'#548a57','#93b56a',13)): R,E=serra(W,*a[:3],a[3],a[4],a[5],q); b=soma(b,(R[:420],E[:420]))
    fundo(f,*b,-100,-20,0); arte(f,2,None,1,True,q); f.close()
    f=open(f'pts/c3-{nome}.bin','wb'); r,e,nx,ny=poco(700,1000,q); H,W=e.shape; grava(f,W,H,-100,-95,1.,np.clip(r,0,255),e,np.full((H,W),FUNDO,'u1'),nx,ny,e*.45,0)
    for i,(n,b) in enumerate(OBJ.items()): arte(f,3,poli([[b[0],b[1],b[2],b[1],b[2],b[3],b[0],b[3]]]),1+i,False,q)
    arte(f,3,poli(J['alice3'],folga=6),8,False,q); f.close()
    print(nome,'ok')

