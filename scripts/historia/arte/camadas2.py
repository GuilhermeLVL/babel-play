"""Cenas 4 a 8 e a porta em bolinhas (o par do camadas.py, que cuida das cenas 0 a 3 e não é tocado aqui).
Lê site/arte/{t,c,m}{n}.webp (feitos por prepara2.py), escreve pts/*.bin e chama ./pontilha para site/pontos/*.bin.
Camadas: 0 = fundo (de x -100 a 900 e y -40 a 600; na porta x -300 a 930 e y -60 a 690), 1 = a arte.
Na porta: 1 moldura, 2 porta, 3 chave, 4 jardim do vão, cada uma na sua célula original (1890x630)."""
from PIL import Image, ImageDraw
import numpy as np, struct, sys, subprocess
from scipy import ndimage as nd
TINTA,COR,CHEIO,CHAO,AGUA,FUNDO,BOCA,LUZ=range(8)
hx=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],float)
def grava(f,W,H,x0,y0,esc,rgb,esp,tipo,nx,ny,raio,camada):
    f.write(struct.pack('<iiffffi',W,H,x0,y0,esc,0,camada))
    for a,t in((np.clip(rgb,0,255).reshape(-1,3),'u1'),(esp,'f4'),(tipo,'u1'),(nx,'f4'),(ny,'f4'),(raio,'f4')): f.write(np.ascontiguousarray(a,dtype=t).tobytes())
def ruidoP(H,W,sy,sx,s=0):
    r=np.random.RandomState(100+s).rand(max(2,round(H/sy)),max(2,round(W/sx))); yy,xx=np.mgrid[0:H,0:W]; return nd.map_coordinates(r,[yy*r.shape[0]/H,xx*r.shape[1]/W],order=3,mode='grid-wrap')
def fbP(H,W,sy,sx,s=0): return sum(ruidoP(H,W,sy/2**i,sx/2**i,s+i*7)*.5**(i+1) for i in range(4))/.9375
# rostos e mãos: ali as bolinhas ficam mais miúdas (x, y, rx, ry, quanto)
ROSTOS={4:[(400,315,20,24,.42),(364,391,10,12,.4),(435,391,10,12,.4)],5:[(400,58,90,40,.18)],6:[(503,274,34,36,.36),(555,386,34,18,.32),(508,316,20,20,.32),(700,235,70,120,.16)],7:[(365,120,60,62,.28),(357,336,48,40,.24),(480,160,56,60,.2)],8:[(247,295,26,32,.44),(194,408,14,16,.4),(299,394,16,14,.4),(247,390,60,120,.2),(478,42,64,28,.2)],'porta':[(1510,310,100,40,.35)]}
def arte(f,c,masc,camada,q=1.,tipos=None,cheio0=1.9,vivo=None):
    T=np.array(Image.open(f'site/arte/t{c}.webp').convert('RGB')).astype(float)/255; H,W=T.shape[:2]
    up=lambda n:np.array(Image.open(f'site/arte/{n}{c}.webp').convert('RGB').resize((W,H),Image.BICUBIC)).astype(float)
    C,M=up('c'),up('m'); ac=T[...,1]>.5; ink=(T[...,0]>.42)&~ac; so=T[...,2]>.5
    if masc is not None: ink&=masc; ac&=masc; so&=masc
    di=nd.distance_transform_edt(ink)/2; da=nd.distance_transform_edt(ac)/2; ch=so&~ink&~ac; dc=nd.distance_transform_edt(ch)/2
    yy,xx=np.mgrid[0:H,0:W]; fino=np.ones((H,W))
    for(x,y,rx,ry,k)in ROSTOS.get(c,[]): fino=np.minimum(fino,1-k*np.clip(1.6-np.hypot((xx/2-x)/rx,(yy/2-y)/ry)*1.1,0,1))
    if q>1: fino=1-(1-fino)*1.15
    esp=np.zeros((H,W),'f4'); tipo=np.zeros((H,W),'u1'); rgb=C.copy()
    e=np.clip(1.30+.46*di,1.3,2.75)*fino*q; ok=ink&(di>.42*min(q,1.2)*np.sqrt(fino)); esp[ok]=e[ok]; rgb[ink]=M[ink]
    e=np.clip(1.35+.4*da,1.35,2.3)*q*fino; ok=ac&(da>.35); esp[ok]=e[ok]; tipo[ac]=COR
    e=np.clip(cheio0+.22*dc,cheio0,3.0)*fino*q; ok=ch&(dc>.55*fino); esp[ok]=e[ok]; tipo[ch]=CHEIO
    if tipos is not None: t=tipos(xx/2,yy/2,C); tipo=np.where(ch&(t>0),t,tipo).astype('u1')
    alt=nd.gaussian_filter(np.minimum(nd.distance_transform_edt(so|ink|ac)/2,16.),5); gy,gx=np.gradient(alt); m=np.hypot(gx,gy)+1e-6; k=np.minimum(m*1.9,.95)/m
    # leve variação de tom, bolinha a bolinha de longe, mancha a mancha de perto
    rgb=rgb*(1+.10*(ruidoP(H,W,14,14,40)-.5))[...,None]
    raio=np.where(tipo==TINTA,.475,np.where(tipo==COR,.47,.45))*esp
    if vivo is not None: raio=np.where(vivo&(tipo!=TINTA),.51*esp,raio)   # o jardim: bolinhas quase encostadas, para brilhar no escuro
    grava(f,W,H,0,0,.5,rgb,esp,tipo,-gx*k,-gy*k,raio,camada)

# ── fundos: um quadro de 1000x640 que começa em (-100,-40) ──
W0,H0,X0,Y0=1000,640,-100,-40
yy,xx=np.mgrid[0:H0,0:W0].astype(float); X=xx+X0; Y=yy+Y0
mix=lambda a,b,g:(hx(a) if isinstance(a,str) else a)*(1-g[...,None])+(hx(b) if isinstance(b,str) else b)*g[...,None]
luz=lambda x,y,rx,ry=None:np.exp(-(((X-x)/rx)**2+((Y-y)/(ry or rx))**2))
smo=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
def poe(rgb,m,c,k=1.): m=(m.astype(float) if m.dtype==bool else m)*k; return mix(rgb,c,m)
def arco(x,y0,y1,w):
    """porta em arco: x do meio, topo e chão, meia largura"""
    r=w; return ((np.abs(X-x)<w)&(Y>y0+r)&(Y<y1))|((np.hypot(X-x,Y-y0-r)<r)&(Y<=y0+r))
def beira(m,k=1): return m&~nd.binary_erosion(m,iterations=k)
def salao4():
    """o corredor em perspectiva: ponto de fuga em (400,302), paredes, abóbada, tábuas e poças de luz dos lampiões"""
    vx,vy=400.,302.; dx=np.abs(X-vx)+1e-3; dy=Y-vy; piso=dy>.547*dx+.2; teto=dy<-.835*dx; pare=~piso&~teto
    fim=(np.abs(X-vx)<41)&(Y>243+np.maximum(0,(np.abs(X-vx)-12))**2*.02)&(Y<341)
    prof=np.where(pare,dx,np.where(piso,dy/.547,-dy/.835)); perto=np.clip(prof/420,0,1)  # 0 = lá no fundo, 1 = aqui
    n=fbP(H0,W0,90,120,3)
    alt=dy/dx  # -0.835 no alto, 0.547 no rodapé
    p=mix('#e0ad5c','#c48c48',np.clip((alt+.835)/1.1,0,1)); p=mix(p,'#f2d590',(1-perto)*.5); verd=smo(.18,.2,alt); base=mix('#8fb7a4','#5f8f83',np.clip((alt-.2)/.35,0,1)*.7+.3*perto); p=mix(p,base,verd); fx=np.abs(alt-.19)<.012+.8/dx; p=np.where(fx[...,None],hx('#a8703c'),p)
    # painéis do lambri, que encolhem com a distância
    pn=np.abs((np.log(dx/20)*3.1)%1-.5)>.46; p=np.where((pn&(alt>.215)&(alt<.50))[...,None],p*.84,p); p=np.where((alt>.50)[...,None],hx('#a97842'),p)
    ang=np.arctan2(-dy,X-vx); t=mix('#f4dfae','#dcb878',perto*.8); t=mix(t,'#c7a56e',np.clip(np.abs(np.cos(ang))-.45,0,1)*1.1); 
    for a,b in((168,205),(97,118),(58,68)):  # as costelas da abóbada
        r=np.hypot((X-vx)*1.0,(dy)*.92); fa=(r>a*1.18)&(r<b*1.24); t=np.where(fa[...,None],hx('#fbf0d4')*(1-.12*perto[...,None]),t); t=np.where(((r>b*1.24)&(r<b*1.24+7+18*perto))[...,None],t*.80,t)
    u=(X-vx)/(np.maximum(dy,.5)); k=np.floor(u/.33); tab=np.random.RandomState(4).rand(64)[(k.astype(int))%64]; so=mix('#d99f55','#f0c27a',tab); so=mix(so,'#a86c37',np.clip(perto-.45,0,1)*.75); jun=np.abs((u/.33)%1-.5)>.5-.012-.35/np.maximum(dy,3)
    so*=(1-.10*(fbP(H0,W0,26,120,9)-.5)*2)[...,None]
    for x,y,rx,ry,k_ in((400,352,40,9,.8),(400,398,95,20,.75),(400,470,190,40,.5)): so=mix(so,'#ffe6a6',luz(x,y,rx,ry)*k_)
    so=mix(so,'#7e4f2c',luz(400,506,62,13)*.62); so=mix(so,'#8a5730',np.clip((dx*.547-dy)/-22+1,0,1)*.45*piso)
    rgb=np.where(piso[...,None],so,np.where(teto[...,None],t,p)); rgb=np.where(fim[...,None],mix('#f9e2ab','#e9bf7c',np.clip((Y-250)/90,0,1)),rgb)
    rgb*=(1-.16*(n-.5)*2)[...,None]
    for x,y,r,k_ in((400,118,130,.6),(400,222,70,.6),(400,262,34,.7)): rgb=np.where(piso[...,None],rgb,mix(rgb,'#fff1c0',luz(x,y,r)*k_))
    lim=(np.abs(dy-.547*dx)<1.1)|(np.abs(dy+.835*dx)<1.); esp=3.55+.85*perto; esp=np.where(piso,3.3+.8*perto,esp); esp=np.where(fim,2.9,esp); esp=np.where(lim|(jun&piso&(dy>16)),0,esp); tipo=np.where(piso,CHAO,FUNDO); return rgb,esp,tipo
def sala(hor,vx,vy,portas,brilho,parede=('#e2b873','#c08a4e'),piso_=('#e8bb74','#a96f3a'),larg=.36,sombras=(),clar=(),lambri=None):
    """parede com portas em arco apagadas ao fundo, rodapé e tábuas até o ponto de fuga"""
    piso=Y>hor; g=np.clip((Y+40)/(hor+40),0,1); p=mix(parede[0],parede[1],g*.6); n=fbP(H0,W0,110,130,5); esp=np.full((H0,W0),4.2)
    # papel de parede: listras largas, bem de leve
    p*=(1-.045*(np.sin(X/13.)>0))[...,None]
    if lambri: m=Y>lambri; p=mix(p,mix('#8fb5a3','#6a9689',np.clip((Y-lambri)/(hor-lambri),0,1)),m*.92); m=np.abs(Y-lambri)<2.6; p=np.where(m[...,None],hx('#a9743f'),p); m2=(np.abs((X/46.)%1-.5)>.475)&(Y>lambri+9)&(Y<hor-14); p=np.where(m2[...,None],p*.86,p); esp=np.where((Y>lambri-4)&(Y<lambri-2.6),0,esp)
    for x,y0,w in portas:
        fo=arco(x,y0-9,hor,w+9); de=arco(x,y0,hor,w); p=np.where(fo[...,None],hx('#ecd3a0'),p); ma=mix('#a95f42','#8a4632',np.clip((Y-y0)/(hor-y0),0,1)); p=np.where(de[...,None],ma,p); esp=np.where(beira(fo)|beira(de),0,esp); esp=np.where(de,3.8,esp)
        for sx in(-1,1):
            for a,b in((.12,.50),(.58,.92)): q=(np.abs(X-x-sx*w*.45)<w*.30)&(Y>y0+(hor-y0)*a+w*.35*(a<.3))&(Y<y0+(hor-y0)*b); p=np.where(q[...,None],p*1.13,p); esp=np.where(beira(q),0,esp)
        ma=np.hypot(X-x-w*.78,Y-(y0+(hor-y0)*.55))<max(2.6,w*.06); p=np.where(ma[...,None],hx('#f0c050'),p)
    ro=(Y>hor-9)&~piso; p=np.where((ro&~np.any([arco(x,y0-9,hor+9,w+9) for x,y0,w in portas]+[np.zeros_like(ro)],0))[...,None],hx('#a06a3a'),p)
    d=np.maximum(Y-vy,1.); u=(X-vx)/d; tab=np.random.RandomState(6).rand(97)[np.floor(u/larg).astype(int)%97]; so=mix('#d79c54','#efc27b',tab); so=mix(so,piso_[1],np.clip((Y-hor)/(600-hor),0,1)*.55); so*=(1-.13*(fbP(H0,W0,16,140,9)-.5)*2)[...,None]; jun=np.abs((u/larg)%1-.5)>.5-.85/(d*larg); topo=(np.abs(((d+900*tab)/(95+60*tab))%1-.5)>.5-.8/(95+60*tab))&(d>hor-vy+16); jun|=topo; so=np.where(jun[...,None],hx('#8a5630'),so)
    rgb=np.where(piso[...,None],so,p)*(1-.13*(n-.5)*2)[...,None]
    for x,y,rx,ry,k,c in brilho: rgb=mix(rgb,c,luz(x,y,rx,ry)*k)
    for x,y,rx,ry,k in sombras: rgb=mix(rgb,mix(rgb,'#5a3a2c',np.full_like(X,.8)),np.clip(1.25-np.hypot((X-x)/rx,(Y-y)/ry),0,1)*k)
    for m,k in clar: rgb=mix(rgb,mix(rgb,'#6a4a48',np.full_like(X,.75)),nd.gaussian_filter(m.astype(float),5)*k)
    esp=np.where(piso,3.5+.9*np.clip((Y-hor)/(600-hor),0,1),esp); esp=np.where(jun&piso,2.35,esp); esp=np.where(np.abs(Y-hor)<1.2,0,esp); return rgb,esp,np.where(piso,CHAO,FUNDO)
def fundo5(): return sala(338,400,150,[(80,60,58),(720,60,58),(-60,60,58),(860,60,58)],[(400,200,210,170,.72,'#ffe6a0'),(400,470,240,60,.35,'#ffe2a0')],sombras=[(405,445,95,13,.75),(232,512,100,13,.8),(570,512,100,13,.8),(400,492,250,40,.35)],lambri=238)
def fundo7(): return sala(470,330,250,[(66,120,52),(700,84,66),(-70,90,66)],[(560,130,210,210,.55,'#ffeab0'),(300,250,330,300,.22,'#ffe0a0')],parede=('#ebc583','#c98f55'),sombras=[(600,528,150,18,.6)],lambri=330)
def fundo8():
    s=[]; m=arco(150,70,436,60)*0>1  # sombras altas: a mesa projetada na parede
    pm=Image.new('L',(W0,H0)); d=ImageDraw.Draw(pm); P=lambda *v:[(a-X0) if i%2==0 else a-Y0 for i,a in enumerate(v)]
    d.ellipse(P(232,52,940,152),fill=255); d.polygon(P(262,120,900,120,900,176,560,186,470,172,330,196,268,190),fill=255); d.polygon(P(268,140,318,140,330,250,318,436,284,436,292,250),fill=255); d.polygon(P(438,140,482,140,486,436,452,436),fill=255); s=np.array(pm)>0
    return sala(436,250,330,[(92,-26,74),(590,-26,74),(-110,-26,74),(780,-26,74)],[(170,250,170,230,.42,'#ffe9ae'),(330,500,300,34,.35,'#ffe2a0'),(560,250,120,160,.25,'#ffe9ae')],parede=('#c9a06c','#d9ac68'),piso_=('#e8bb74','#9a6234'),larg=.62,sombras=[(520,468,90,10,.6),(420,517,120,12,.75),(236,522,60,9,.8),(620,500,330,30,.35)],clar=[(s,.95)])
def fundo6():
    """penumbra quente à esquerda; as tábuas correm para a portinha e a luz do jardim entra pelo chão"""
    lin=395-.115*np.clip(X-0,-100,540)+0; hor=np.where(X<540,lin,333+0*X); hor=np.where(X>600,346+(X-600)*.32,np.where(X>530,333.+(X-530)*.186,hor)); piso=Y>hor
    n=fbP(H0,W0,100,130,12); p=mix('#8d5f4a','#b98552',np.clip((X+100)/760,0,1)); p*=(1-.05*(np.sin(X/12.)>0))[...,None]; p=mix(p,'#6f4a45',np.clip((60-Y)/140,0,1)*.6); p=mix(p,'#e8b26a',luz(520,250,190,190)*.55)
    lam=lin-92; m=(Y>lam)&(X<470); p=np.where(m[...,None],mix('#6f8f80','#557669',np.clip((Y-lam)/90,0,1))*(1+.10*np.clip(X/400,0,1))[...,None],p); fx=(np.abs(Y-lam)<2.6)&(X<470); p=np.where(fx[...,None],hx('#8f5f38'),p); ro=(Y>hor-9)&~piso&(X<520); p=np.where(ro[...,None],hx('#8a5a34'),p)
    # tábuas: as mesmas inclinações da gravura (sobem para a direita)
    s_=Y+.30*X+.00012*(X-100)**2; k=np.floor(s_/46); tab=np.random.RandomState(8).rand(64)[k.astype(int)%64]; so=mix('#b9793f','#d79a56',tab); so=mix(so,'#80502f',np.clip((330-X)/430,0,1)*.62); so*=(1-.15*(fbP(H0,W0,14,130,13)-.5)*2)[...,None]
    # o clarão do jardim, que sai do vão (600..728, 350) e se abre pelo chão
    t=np.clip((Y-345)/230,0,1.2); cx=664-190*t; w=62+120*t; fe=np.exp(-((X-cx)/w)**4)*(1-.55*np.clip(t,0,1)); so=mix(so,'#fff0b4',np.clip(fe,0,1)*.80); so=mix(so,'#5e3a28',np.clip(1.2-np.hypot((X-300)/235,(Y-420+(X-300)*.08)/20),0,1)*.6)
    rgb=np.where(piso[...,None],so,p)*(1-.14*(n-.5)*2)[...,None]; esp=np.where(piso,3.6+.7*np.clip((Y-330)/260,0,1),4.2); esp=np.where((np.abs(Y-hor)<1.2)|(np.abs(Y-lam-3.6)<.8)&(X<470),0,esp); return rgb,esp,np.where(piso,CHAO,FUNDO)
FUNDOS={4:salao4,5:fundo5,6:fundo6,7:fundo7,8:fundo8}
def folhas(rgb,esp,nx,ny,H,W,x0,y0):
    """hera: ramos de folhinhas que descem pela parede, em volta da moldura"""
    r=np.random.RandomState(17); ty,tx=np.mgrid[0:H,0:W]; dentro=lambda x,y:((abs(x-315)<246)&(y>270))|((np.hypot(x-315,(y-285)*.98)<250)&(y<=290))
    for i in range(15):
        lado=-1 if i%2 else 1; x=315+lado*(255+r.rand()*330); y=y0+r.rand()*60; pas=r.randint(16,38)
        for j in range(pas):
            x+=r.uniform(-9,9)-lado*1.5; y+=r.uniform(12,19); px,py=x+r.uniform(-13,13),y
            if dentro(px,py) or not(x0-10<px<x0+W+10): continue
            R=r.uniform(7.5,13); a=r.uniform(0,6.28); X1,X2,Y1,Y2=[int(v) for v in(max(0,px-x0-R-2),min(W,px-x0+R+2),max(0,py-y0-R-2),min(H,py-y0+R+2))]
            if X2<=X1 or Y2<=Y1: continue
            u=tx[Y1:Y2,X1:X2]+x0-px; v=ty[Y1:Y2,X1:X2]+y0-py; d=np.hypot(u,v)/R; t=np.arctan2(v,u)-a; m=d<.72+.26*np.cos(3*t); m0=nd.binary_dilation(m,iterations=2); c1=hx(['#5f8f4a','#7aa655','#4c7d4c','#93b563'][r.randint(4)])
            esp[Y1:Y2,X1:X2][m0]=0; esp[Y1:Y2,X1:X2][m]=3.0; rgb[Y1:Y2,X1:X2][m]=(c1*(1.14-.36*d[...,None]))[m]; nx[Y1:Y2,X1:X2][m]=(u/R*.6)[m]; ny[Y1:Y2,X1:X2][m]=(v/R*.6)[m]
def muro(H,W,x0,y0):
    """parede de pedra em volta da moldura: fiadas arredondadas, mais escura que as pedras do arco"""
    lin=11; cel=H/lin; nc=round(W/112); r=np.random.RandomState(9); ty,tx=np.mgrid[0:H,0:W]; F1=np.full((H,W),1e9); F2=F1.copy(); idn=np.zeros((H,W))
    for j in range(-1,lin+1):
        for i in range(-1,nc+1):
            x=(i+(j%2)*.5+.5+r.uniform(-.17,.17))*W/nc; y=(j+.5+r.uniform(-.13,.13))*cel; k=r.rand(); ax=np.abs(tx-x)/(W/nc); ay=np.abs(ty-y)/cel; d=np.maximum(ax*.98,ay)*.72+np.hypot(ax,ay)*.36; m=d<F1; F2=np.where(m,F1,np.minimum(F2,d)); idn=np.where(m,k,idn); F1=np.where(m,d,F1)
    b=F2-F1; pe=b>.075; rgb=mix('#665b6a','#93796a',idn)*(.80+.40*fbP(H,W,40,40,4))[...,None]*(1.12-.45*F1)[...,None]; mus=np.clip((fbP(H,W,110,150,8)-.58)/.1,0,1); rgb=mix(rgb,'#64804b',mus*.6)
    esp=np.where(pe,np.clip(3.9+(b-.075)*8,3.9,5.4),0.); alt=nd.gaussian_filter(np.minimum(nd.distance_transform_edt(pe),14.),3); gy,gx=np.gradient(alt); return rgb,esp,-gx*.9,-gy*.9
if __name__=='__main__':
    quer=sys.argv[1:] or ['4','5','6','7','8','porta']
    for nome,q in(('fina',1.),('grande',1.55)):
        for c in quer:
            f=open(f'pts/{"c" if c!="porta" else ""}{c}-{nome}.bin','wb')
            if c!='porta':
                n=int(c); rgb,esp,tipo=FUNDOS[n](); e=(esp*q*(1+.14*(ruidoP(H0,W0,50,50,2)-.5))).astype('f4'); z=np.zeros_like(e); grava(f,W0,H0,X0,Y0,1.,rgb,e,tipo.astype('u1'),z,z,e*.45,0)
                agua=(lambda x,y,C:np.where((x>655)&(x<730)&(y>180)&(y<295)&(C[...,2]>C[...,0]+38)&(np.hypot((x-701)/43,(y-278)/10)<1),AGUA,0)) if n==6 else None
                arte(f,n,None,1,q,agua,cheio0=1.75 if n in(6,8) else 1.9,vivo=(np.mgrid[0:1076,0:1600][1]>1200)&(np.mgrid[0:1076,0:1600][1]<1458) if n==6 else None)
            else:
                H,W=750,1230; rgb,esp,nx,ny=muro(H,W,-300,-60); folhas(rgb,esp,nx,ny,H,W,-300,-60); e=(esp*q*1.08).astype('f4'); grava(f,W,H,-300,-60,1.,rgb,e,np.full((H,W),FUNDO,'u1'),nx,ny,e*.45,0)
                va=np.array(Image.open('leg/novo/vao.png'))>0; cx=np.mgrid[0:1260,0:3780][1]; arte(f,'porta',(cx<1260)&~va,1,q); arte(f,'porta',(cx>=1260)&(cx<2520),2,q*1.05); arte(f,'porta',cx>=2520,3,q); arte(f,'porta',va,4,q,cheio0=2.05,vivo=va)
            f.close(); nm=f'{"c" if c!="porta" else ""}{c}-{nome}.bin'; print(subprocess.check_output(['./pontilha','pts/'+nm,'site/pontos/'+nm],text=True).strip().replace('\n',' | ')); 
