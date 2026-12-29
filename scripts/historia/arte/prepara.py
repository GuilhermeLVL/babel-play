"""Da gravura para camadas pintáveis: traço nítido, regiões de cor, tom da tinta e máscara do que é sólido."""
import os; RAIZ=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
from scipy import ndimage as nd
import os
OUT='site/arte'; os.makedirs(OUT,exist_ok=True); os.makedirs('leg',exist_ok=True)
A=np.array(Image.open(RAIZ+'/public/historias/alice-1/cenas.webp').convert('RGBA'))
PELE='#f3cfb0'; AVENTAL='#fbf6ea'; CREME='#f4e8cd'; VERDE='#7fa35a'; PEDRA='#b9b3a6'; MADEIRA='#c08a55'; PELO='#fbf5ec'; MEIA='#f1efe6'
CENAS={
0:dict(cor={**{k:PELE for k in(169,243,355,398,570)},**{k:AVENTAL for k in(342,450,323,349,671)},505:PEDRA,576:PEDRA,687:'#a98f6b',
  38:VERDE,95:VERDE,55:VERDE,24:VERDE,37:VERDE,28:VERDE,41:VERDE,31:'#9fbf86',410:'#8a6a48',425:'#8fae5f'},fora=[0],
  tinta=[('#141210',None),('#2c3f3a',[0,150,150,150,165,262,0,262]),('#34524f',[500,170,800,170,800,300,500,300]),('#1f3a22',[0,0,180,0,170,150,0,150]),('#1f3a22',[370,0,800,0,800,146,440,146,420,80]),
   ('#35241a',[176,0,376,0,330,110,250,170,215,250,190,300,130,345,0,365,0,300,90,270,170,210]),('#28431f',[0,330,230,330,190,520,0,520]),('#28431f',[520,310,700,310,690,420,560,412]),('#2f4a26',[230,400,560,410,560,470,230,520]),
   ('#1d4656',[560,285,800,285,800,538,430,538,230,530,300,500,440,470,690,430]),
   ('#1b2f52',[222,238,340,270,345,330,300,440,130,456,70,466,72,400,150,372,192,318,212,272]),('#2a1712',[248,186,345,186,345,250,300,262,250,262]),('#231311',[352,115,445,115,445,170,360,200]),('#43203a',[372,200,440,200,500,285,560,412,420,418,350,330])]),
1:dict(cor={**{k:PELO for k in(2,42,74,87,95)},1:'#f0b9a8',12:'#fffdf6',18:'#dca545',61:'#dca545',52:'#fffdf6',32:'#c2453c',46:'#c2453c',41:'#fff7dc',117:VERDE,112:VERDE,122:VERDE,190:'#8d7a5e',192:'#a98a5e',225:'#a98a5e'},fora=[0,53],
  tinta=[('#141210',None),('#29461f',[0,170,215,170,215,538,0,538]),('#29461f',[540,250,800,250,800,440,540,440]),('#3a4a22',[190,405,540,405,540,500,190,500]),('#3f2a1a',[385,440,800,380,800,538,385,538]),
   ('#17365c',[240,165,420,160,470,220,560,250,545,300,460,330,380,300,300,310,240,260]),('#a52f3c',[474,138,504,138,504,168,474,168]),('#8c3b45',[520,180,546,180,546,206,520,206])],
  olho=True),
2:dict(cor={**{k:PELE for k in(114,517,553,532)},**{k:AVENTAL for k in(268,197,144,200,146,295,169,269,311)},483:MEIA,542:MEIA,545:MEIA,
  **{k:VERDE for k in(27,26,44,90,126,135,156,24,25)},5:'#a9c47a',104:'#8b6a49',120:'#c29d6e',155:'#c29d6e',19:'#8fae5f',152:'#7a5a3d',263:'#7a5a3d',259:'#7a5a3d',307:'#94734f',296:'#6b4e36',394:PEDRA,589:PEDRA,505:'#7a5a3d',587:'#7a5a3d'},fora=[0],
  tinta=[('#141210',None),('#29461f',[0,220,130,220,130,400,0,400]),('#223f20',[400,20,800,20,800,240,690,240,600,160,520,210,400,215]),('#2c2117',[430,170,690,150,720,330,640,420,470,400,400,340]),('#120b09',[555,235,650,215,672,320,630,385,560,360]),('#29461f',[715,330,800,330,800,460,715,460]),
   ('#1b2f52',[130,240,290,220,360,260,385,400,330,460,130,465]),('#2a1712',[288,140,442,140,442,212,372,240,345,268,290,232])]),
3:dict(cor={**{k:PELE for k in(86,101,190)},122:CREME,**{k:AVENTAL for k in(115,148,153,165,188)},168:'#f7efe2',191:MEIA,212:MEIA,51:MADEIRA,81:MADEIRA,159:MADEIRA,20:'#a6cbae',45:'#d88c4a',118:'#b9d5da',125:'#cf9048',139:CREME,
  38:'#ffe9a8',49:'#efe0bd',59:'#6e8f63',47:'#8a6aa0',57:'#d2a044',62:'#4f8f8c',68:'#b8473c',210:'#efdcae',211:'#d9bd84',129:'#c2453c',131:CREME,160:CREME},fora=[0],
  tinta=[('#141210',None),('#46301f',[100,60,290,60,290,200,100,200]),('#46301f',[95,220,255,220,255,372,95,372]),('#46301f',[520,100,690,100,690,245,520,245]),('#5a1f22',[288,18,384,18,384,112,288,112]),('#1f3f3a',[596,248,700,248,700,346,596,346]),
   ('#1b2f52',[230,250,460,230,585,310,600,400,470,500,380,500,340,400,255,370]),('#2a1712',[278,155,412,155,412,205,404,240,345,246,278,250])]),
}
hx=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],float)
rng=np.random.RandomState(11)
def ruido(h,w,s):
    r=rng.rand(int(h/s)+3,int(w/s)+3); return nd.zoom(r,s,order=3)[:h,:w]
W=H=0
for c,C in CENAS.items():
    x,y=(c%3)*800,(c//3)*538; a=A[y:y+538,x:x+800].astype(float); al=a[...,3]/255; lum=a[...,:3].mean(2)/255
    lar=((a[...,0]>150)&(a[...,2]<130)&(a[...,0]-a[...,2]>70)).astype(float)
    lar=nd.gaussian_filter(lar,.5)>.45
    tin=al*(1-np.clip(lum*1.15-.05,0,1))*(~lar); ac=al*lar
    lb=np.load(RAIZ+'/scripts/historia/arte/regioes.npz')[f'c{c}'].astype(int); n=lb.max()
    ink=(tin>.42)|lar
    # solido: tudo que nao e papel aberto
    papel=np.isin(lb,[k+1 for k in C['fora']])
    if c==1:  # os furinhos dos elos da corrente continuam furos
        for k in range(1,n+1):
            r=lb==k
            if 0<r.sum()<90 and lar[nd.binary_dilation(r,iterations=3)&~r].mean()>.45: papel|=r
    base=np.zeros((n+1,3))+hx('#f3ead6'); base[0]=hx('#f3ead6')
    for k,h in C['cor'].items(): base[k+1]=hx(h)
    rgb=base[lb]
    # a cor entra por baixo do traco: cada pixel de tinta pega a regiao mais perto
    reg=(lb>0)&~papel
    idx=nd.distance_transform_edt(~reg,return_distances=False,return_indices=True); rgb=rgb[idx[0],idx[1]]
    # pigmento: borda da mancha mais escura, grao e manchas largas
    d=nd.distance_transform_edt(reg); borda=np.exp(-d/2.6)*reg
    man=ruido(538,800,46)*.6+ruido(538,800,13)*.4
    rgb*= (1-.16*borda-.13*(man-.5))[...,None]
    solido=reg|(tin>.42)
    solido=nd.binary_closing(solido,iterations=2)&~(lar&~nd.binary_dilation(reg,iterations=2))&~papel
    solido=nd.gaussian_filter(solido.astype(float),.7)
    # tom da tinta
    tom=Image.new('RGB',(800,538))
    for h,p in C['tinta']:
        if p is None: tom.paste(tuple(int(v) for v in hx(h)),(0,0,800,538))
        else: ImageDraw.Draw(tom).polygon(p,fill=tuple(int(v) for v in hx(h)))
    tom=np.array(tom.filter(ImageFilter.GaussianBlur(5)),float)
    U=lambda m:np.clip(nd.zoom(m,2,order=3),0,1)
    # figura inflada: volume para a luz (altura pela distancia ao contorno)
    T=np.dstack([U(tin),U(ac),U(solido)]); T=(np.clip(T,0,1)*255).astype('uint8')
    Image.fromarray(T).save(f'{OUT}/t{c}.webp',quality=86,method=6)
    Image.fromarray(np.clip(rgb,0,255).astype('uint8')).save(f'{OUT}/c{c}.webp',quality=82,method=6)
    Image.fromarray(tom.astype('uint8')).resize((400,269)).save(f'{OUT}/m{c}.webp',quality=80)
    # previa
    t=tin[...,None]; pv=np.zeros((538,800,3))+[214,222,200]; s=solido[...,None]; pv=pv*(1-s)+rgb*s; pv=pv*(1-ac[...,None])+hx('#e4572e')*ac[...,None]; pv=pv*(1-t)+tom*t
    Image.fromarray(np.clip(pv,0,255).astype('uint8')).save(f'leg/pv{c}.png')
