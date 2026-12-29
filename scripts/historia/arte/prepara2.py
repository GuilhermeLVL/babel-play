"""Cenas 4 a 8 e a porta: da gravura para as camadas pintáveis (t = traço/destaque/sólido, c = cor, m = tom da tinta).
Mesma saída do prepara.py (cenas 0 a 3, que não são tocadas aqui). Tudo em coordenadas de 2x (cena 1600x1076, porta 3780x1260).
t: R = tinta, G = destaque (o laranja da gravura), B = sólido (tapa o fundo). O m sai na metade da resolução de t e c."""
import os; RAIZ=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))
from PIL import Image, ImageDraw, ImageFilter
import numpy as np, os, sys
from scipy import ndimage as nd
OUT='site/arte'; ARTE=RAIZ+'/public/historias/alice-1/'
PELE='#f3cfb0'; AVENTAL='#fbf6ea'; MEIA='#f1efe6'; OURO='#dda63c'; VESTIDO='#1b3a63'; CABELO='#38211a'; SAPATO='#33211c'
hx=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],float)
rng=np.random.RandomState(11)
def ruido(h,w,s):
    r=rng.rand(int(h/s)+3,int(w/s)+3); return nd.zoom(r,s,order=3)[:h,:w]
def poli(H,W,p):
    m=Image.new('L',(W,H)); ImageDraw.Draw(m).polygon(p,fill=255); return np.array(m)>0
def elipse(H,W,x,y,rx,ry):
    yy,xx=np.mgrid[0:H,0:W]; return np.hypot((xx-x)/rx,(yy-y)/ry)
def le(a):
    """tinta e destaque em 2x, com borda macia"""
    a=a.astype(float); al=a[...,3]/255; lum=a[...,:3].mean(2)/255
    lar=((a[...,0]>150)&(a[...,2]<130)&(a[...,0]-a[...,2]>70)).astype(float); lar=nd.gaussian_filter(lar,.5)>.45
    tin=al*(1-np.clip(lum*1.15-.05,0,1))*(~lar); U=lambda m:np.clip(nd.zoom(m.astype(float),2,order=3),0,1); return U(tin),U(lar)
def limpa(ink,la,minimo=26):
    """tira a poeira do escaneado"""
    lb,n=nd.label(ink>.34); ar=np.bincount(lb.ravel()); ink=np.where((ar<minimo)[lb]&(lb>0),0,ink); return ink
def sem(ink,la,b): ink[b[1]:b[3],b[0]:b[2]]=0; la[b[1]:b[3],b[0]:b[2]]=0
def risco(ink,p,w):
    im=Image.new('L',(ink.shape[1],ink.shape[0])); ImageDraw.Draw(im).line(p,fill=255,width=w,joint='curve'); return np.maximum(ink,np.array(im.filter(ImageFilter.GaussianBlur(1)),float)/255)

class Cena:
    def __init__(s,n,ink,la):
        s.n=n; s.ink=ink; s.la=la; s.H,s.W=ink.shape; s.I=(ink>.38)&~(la>.5); s.L=la>.5; s.livre=~s.I&~s.L
        s.lb,s.k=nd.label(s.livre); s.reg=np.zeros((s.H,s.W),bool); s.rgb=np.zeros((s.H,s.W,3)); s.fundo_=s.lb[2,2]
        s.tom=Image.new('RGB',(s.W,s.H)); s.ab=np.zeros((s.H,s.W),bool)
    def tinta(s,*ps):
        for h,p in ps:
            q=(0,0,s.W,0,s.W,s.H,0,s.H) if p is None else p; ImageDraw.Draw(s.tom).polygon(q,fill=tuple(int(v) for v in hx(h)))
    def grosso(s,h,onde,r=8):
        """tom só para o que é maciço (pernas e saia da mesa), sem pegar os riscos finos do chão"""
        d=nd.distance_transform_edt(nd.binary_closing(s.I,iterations=9))>r; m=nd.distance_transform_edt(~d)<r+5; m&=onde; s.tom.paste(tuple(int(v) for v in hx(h)),(0,0),Image.fromarray((m*255).astype('uint8')))
    def fecha_tinta(s,b=2.5): s.M=np.array(s.tom.filter(ImageFilter.GaussianBlur(b)),float); s.M=np.clip(s.M*(1+.30*(ruido(s.H,s.W,60)-.5))[...,None],0,255)
    def padrao(s,k=.34):
        """riscos de brilho fechados dentro da tinta: o tom da tinta, mais claro"""
        m=(s.lb>0)&(s.lb!=s.fundo_); s.reg|=m; s.rgb[m]=(s.M*(1-k)+np.array([255,236,205])*k)[m]
    def pinta(s,h,pts=None,p=None,so=None):
        """h = cor ou imagem; pts = sementes (a mancha inteira sob cada uma); p = polígono; so = rótulo a que o polígono fica preso"""
        m=s.livre.copy()
        if pts: 
            ks=[]
            for x,y in pts:
                v=s.lb[y,x]
                if v==0:  # a semente caiu no traço: pega a mancha vizinha mais comum
                    j=s.lb[max(0,y-7):y+8,max(0,x-7):x+8]; j=j[(j>0)&(j!=s.fundo_)]; v=np.bincount(j).argmax() if len(j) else -1
                if v==s.fundo_ and p is None: print(f'  c{s.n}: semente {x},{y} caiu no fundo'); continue
                ks.append(v)
            m&=np.isin(s.lb,ks)
        if p is not None: m&=p if isinstance(p,np.ndarray) else poli(s.H,s.W,p)
        if so is not None: m&=s.lb==so
        s.rgb[m]=h[m] if isinstance(h,np.ndarray) else hx(h); s.reg|=m; return m
    def abre(s,pts):
        for x,y in pts: s.reg&=s.lb!=s.lb[y,x]
    def mistura(s,m,h,f):
        f=np.clip(f,0,1)*m; s.rgb=s.rgb*(1-f[...,None])+(h if isinstance(h,np.ndarray) else hx(h))*f[...,None]
    def cora(s,x,y,rx,ry,m,f=.42,h='#ea8a7c'): s.mistura(m,h,f*np.exp(-elipse(s.H,s.W,x,y,rx,ry)**2*1.6))
    def dobra(s,m,h='#c9c3cf',f=.34,luz=(-.6,-.8)):
        """sombra suave de volume: o lado contrário à luz escurece"""
        d=np.minimum(nd.distance_transform_edt(m),34.); a=nd.gaussian_filter(d,7); gy,gx=np.gradient(a); k=np.clip((gx*luz[0]+gy*luz[1])*1.3,0,1); s.mistura(m,h,k*f*2)
    def sai(s,nome=None,q=1,grao=1.,fecha=2):
        n=s.n if nome is None else nome; H,W=s.H,s.W; reg=s.reg&s.livre; idx=nd.distance_transform_edt(~(reg|s.L),return_distances=False,return_indices=True); rgb=s.rgb[idx[0],idx[1]]
        d=nd.distance_transform_edt(reg)/2; borda=np.exp(-d/2.6)*reg; man=ruido(H,W,92)*.6+ruido(H,W,26)*.4; rgb=rgb*(1-(.13*borda+.12*(man-.5)*grao)*(~s.L))[...,None]
        so=nd.binary_closing(np.pad(reg|s.I|s.L,8),iterations=fecha*2)[8:-8,8:-8]&~(s.livre&~nd.binary_dilation(reg,iterations=3)&~s.ab); so=nd.gaussian_filter(so.astype(float),1.)
        T=(np.clip(np.dstack([s.ink*(~s.L),s.la,so]),0,1)*255).astype('uint8')
        Image.fromarray(T).save(f'{OUT}/t{n}.webp',quality=90,method=6); Image.fromarray(np.clip(rgb,0,255).astype('uint8')).save(f'{OUT}/c{n}.webp',quality=88,method=6)
        Image.fromarray(s.M.astype('uint8')).resize((W//2,H//2),Image.LANCZOS).save(f'{OUT}/m{n}.webp',quality=88)
        t=((s.ink>.42)&~s.L)[...,None]; so=so[...,None]; pv=np.zeros((H,W,3))+hx('#efe9da'); pv=pv*(1-so)+rgb*so; pv=np.where(t,s.M,pv); Image.fromarray(np.clip(pv,0,255).astype('uint8')).save(f'leg/novo/pv{n}.png'); print(n,'ok')
A=np.array(Image.open(ARTE+'cenas.webp').convert('RGBA'))
def abre(c): x,y=(c%3)*800,(c//3)*538; return le(A[y:y+538,x:x+800])
quer=sys.argv[1:] or ['4','5','6','7','8','porta']
grad=lambda H,W,y0,y1,a,b:(lambda g:hx(a)*(1-g)+hx(b)*g)(np.repeat(np.clip((np.arange(H)-y0)/(y1-y0),0,1)[:,None,None],W,1))

if '4' in quer:  # o salão comprido
    ink,la=abre(4); ink=limpa(ink,la)
    ink[616:632,776:824]=0
    for x in(785,813): ink=np.maximum(ink,np.clip(1.6-elipse(1076,1600,x,624,3.3,4.3),0,1))   # os olhos eram dois pontinhos apagados
    s=Cena(4,ink,la)
    s.tinta(('#4a3225',None),('#6a4527',(0,1076,0,1000,120,1010,700,690,900,690,1500,1010,1600,1000,1600,1076)),
      *[('#6b4a35',p) for p in((330,170,640,30,640,60,420,170,370,250,385,330,340,330),(1270,170,960,30,960,60,1180,170,1230,250,1215,330,1262,330),(535,350,690,270,690,300,585,380,560,440,540,440),(1062,350,900,270,900,300,1015,380,1040,440,1060,440))],
      *[('#7a3323',p) for p in((114,330,130,270,185,240,240,265,275,340,280,915,116,996),(1486,330,1470,270,1412,240,1350,265,1322,340,1318,915,1482,996),(431,470,445,420,463,408,490,420,508,480,508,785,431,828),(1169,470,1155,420,1135,408,1108,420,1090,480,1090,785,1169,828),
         (589,530,605,498,627,530,627,722,589,740),(1009,530,993,498,973,530,973,722,1009,740),(675,560,685,545,697,560,697,684,675,692),(905,560,914,545,924,560,924,692,905,684))],
      ('#3a2c26',(725,20,875,20,875,325,725,325)),('#3a2c26',(775,345,825,345,825,540,775,540)),
      (VESTIDO,(735,655,865,655,890,800,880,895,720,895,712,800)),('#9a5f48',(712,770,742,770,742,800,712,800)),('#9a5f48',(858,770,886,770,886,800,858,800)),
      (CABELO,(755,580,845,580,845,658,825,662,800,656,775,662,755,658)),('#5a3428',(778,615,824,615,820,640,800,655,782,640)),(SAPATO,(760,893,840,893,840,972,760,972)),*[('#24130f',(x-5,618,x+5,618,x+5,630,x-5,630)) for x in(785,813)],
      ('#7b5230',(700,974,900,974,900,1076,700,1076)))
    s.fecha_tinta(); s.padrao(.42)
    s.pinta('#ead6a9',[(98,561),(1300,566),(424,582),(1174,588),(585,605),(971,650),(930,600)] )
    s.pinta('#e6b548',[(250,649),(264,633),(501,627),(619,626),(687,618),(1000,624),(1147,630),(1441,639),(1460,660)])
    s.pinta('#c08a55',[(360,850),(550,750),(1240,850)]); s.pinta('#c08a55',None,(1022,715,1074,745,1074,778,1022,748)); s.pinta('#d9ab72',[(1240,829)])
    s.pinta('#f3e4bd',[(375,297),(388,265),(563,422),(1225,297),(1208,267),(1038,428)]); s.pinta('#dcc08c',[(470,300),(615,430),(985,430)])
    s.pinta('#fff2b8',[(800,232),(770,235),(830,235)]); s.pinta('#ffe39a',[(745,201),(855,201)]); s.pinta('#ffe9a6',None,(789,507,810,507,807,533,792,533)); s.pinta('#ffe0a0',[(783,430)])
    s.abre([(778,138),(822,138),(799,34),(799,63)])
    pe=s.pinta(PELE,[(800,632),(799,659),(729,781),(869,781)]); s.cora(782,638,8,6,pe,.5); s.cora(818,638,8,6,pe,.5)
    av=s.pinta(AVENTAL,[(790,668),(808,667),(800,710),(800,800)]); s.pinta(MEIA,[(782,907),(817,907)]); s.dobra(av)
    s.cora(800,643,5,2.6,pe,1.3,'#c4574c')
    d=elipse(1076,1600,800,235,60,55); g=np.clip(1-d,0,1)[...,None]; s.rgb=np.where(s.L[...,None],hx('#f07f22')*(1-g)+hx('#ffc23a')*g,s.rgb); d=np.clip(1.2-elipse(1076,1600,800,440,26,26),0,1)[...,None]
    s.rgb=np.where((s.L&(np.mgrid[0:1076,0:1600][0]>380))[...,None],hx('#f0862a')*(1-d)+hx('#ffc84a')*d,s.rgb)
    s.sai()

def chave(s,p,topo):
    """a chave dourada, com fio de luz em cima"""
    m=s.L&poli(s.H,s.W,p); d=nd.distance_transform_edt(m); a=nd.gaussian_filter(np.minimum(d,8),1.5); gy=np.gradient(a)[0]; k=np.clip(.5+gy*1.1,0,1)[...,None]; s.rgb[m]=(hx('#d08a1e')*(1-k)+hx('#ffd24d')*k)[m]
VIDRO='#25555c'
if '5' in quer:  # a mesa de vidro
    ink,la=abre(5); ink=limpa(ink,la); s=Cena(5,ink,la); H,W=s.H,s.W; yy,xx=np.mgrid[0:H,0:W]
    s.tinta(('#5a3a28',None),(VIDRO,(300,0,1300,0,1300,540,1110,540,1080,400,500,400,480,540,300,540))); s.grosso(VIDRO,yy>300); s.tinta(('#6b4316',(640,118,830,78,850,42,950,42,955,140,860,140,775,160,765,192,690,192,645,160))); s.fecha_tinta(1.5); s.padrao(.3)
    s.pinta(OURO,[(400,275),(420,275),(430,280),(428,315),(380,420),(396,408),(420,470),(610,320),(715,330),(765,340),(830,340),(797,300),(880,330),(1040,318),(1133,300),(1180,470),(1200,405),(1235,420),(1210,370),(1215,455),(1195,265),(1187,285),(1178,300),(1178,258),(430,960),(1168,960),(402,948),(1192,945)])
    yy,xx=np.mgrid[0:H,0:W]; r=np.clip((xx-330)/940,0,1)[...,None]; tampo=hx('#bfe0e6')*(1-r)+hx('#e4f1ec')*r
    fx=np.zeros((H,W))
    for c0,w in((560,46),(655,16),(1060,60),(1165,18)): fx+=np.exp(-((xx+(yy-120)*1.9-c0)/w)**2)
    tampo=tampo*(1-.75*np.clip(fx,0,1)[...,None])+hx('#ffffff')*.75*np.clip(fx,0,1)[...,None]
    to=s.pinta(tampo,[(476,123),(893,91)]); som=elipse(H,W,810,150,190,34); s.mistura(to,'#7fb0b8',np.clip(1.15-som,0,1)*.55); s.mistura(to,'#8fc3cb',np.clip(elipse(H,W,800,120,468,92)-.86,0,1)*4*.5)
    ab=s.pinta('#a9d2d3',[(815,238)]); s.mistura(ab,'#e6f6f3',np.exp(-((xx-640)/120)**2)*.8)
    chave(s,(600,20,1000,20,1000,200,600,200),0); s.sai(fecha=1)

if '6' in quer:  # olhando pela portinha
    ink,la=abre(6); ink=limpa(ink,la); s=Cena(6,ink,la); H,W=s.H,s.W; f=s.fundo_; yy,xx=np.mgrid[0:H,0:W]
    JARD=(1200,380,1205,320,1230,270,1275,225,1340,202,1395,225,1430,275,1455,340,1457,745,1205,692)
    PORTA=(897,402,900,340,916,294,942,254,980,222,1030,205,1078,215,1115,244,1142,282,1158,330,1162,360,1162,704,1064,722,1063,662,1034,658,905,480)
    s.tinta(('#6e4a2c',None),('#6a4330',(740,60,1600,60,1600,800,1458,790,1458,340,1160,340,1160,700,890,700,890,480,740,480)),('#8a5a32',PORTA),('#5a3a28',(1156,340,1204,340,1204,700,1156,700)),('#5a3a28',(880,400,880,330,920,250,1000,200,1060,200,1000,226,940,270,912,340,908,400)),
      ('#2f6a35',(1205,380,1210,320,1235,272,1280,232,1340,212,1392,232,1426,278,1450,340,1452,728,1330,706,1205,682)),('#467fa0',(1335,350,1457,350,1457,600,1300,600,1300,530,1345,520)),('#5e9a55',(1205,385,1335,385,1335,510,1205,510)),('#8a7a52',(1360,590,1457,590,1457,712,1300,690,1340,640)),('#3f7a3a',(1410,660,1452,660,1452,740,1410,725)),
      (VESTIDO,(560,618,700,665,790,590,860,582,905,640,990,600,1000,650,1055,690,1062,820,905,838,880,790,735,800,690,745,430,812,430,850,265,850,265,790,300,720,390,650)),(SAPATO,(300,415,450,470,445,520,400,602,340,580,300,440)),(SAPATO,(30,670,215,670,215,712,190,760,150,795,30,808)),
      (CABELO,(790,395,1055,395,1055,488,1000,490,968,520,968,620,930,634,890,612,850,588,790,600)),('#5a3428',(966,505,1052,488,1052,612,970,612)),('#5a3428',(975,612,1050,560,1056,650,1000,650)),('#7a4a38',(1062,740,1165,740,1165,800,1062,800)))
    s.fecha_tinta(1.8); s.padrao(.3)
    s.abre([(200,776),(650,866)])
    s.pinta('#e6bd80',None,PORTA,f); s.pinta('#cc9c60',[(1180,456)]); s.pinta('#e0b04a',[(1165,370),(1165,392),(1165,411),(1165,576),(1165,597),(1165,617)])
    s.mistura(s.reg&poli(H,W,PORTA)&(s.lb==f),'#fff0c4',np.clip((xx-930)/230,0,1)*.45)
    # o jardim: céu, copas ao longe, gramado, fonte e caminho
    j=grad(H,W,200,470,'#62bbee','#dff5f0'); cop=lambda b,a,p,q:b-a*(.55*np.sin(xx/p+q)+.45*np.sin(xx/p*2.3+q*1.7))
    nu=np.minimum(elipse(H,W,1385,290,48,17),elipse(H,W,1350,300,36,13)); j=np.where((nu<1)[...,None],hx('#ffffff'),j)
    for b,a,p,q,c1 in((455,14,17,1.,'#a9d8b0'),(492,11,13,2.3,'#7fc37e')): j=np.where((yy>cop(b,a,p,q))[...,None],hx(c1)*(1-np.clip((yy-b)/90,0,1)[...,None]*.12),j)
    cerca=poli(H,W,(1200,402,1235,388,1262,384,1290,400,1298,432,1318,424,1330,450,1332,520,1200,520)); j=np.where(cerca[...,None],hx('#5fae58'),j)
    j=np.where((yy>522)[...,None],hx('#a6d86e'),j); cam=poli(H,W,(1300,600,1457,588,1457,760,1200,700,1262,668)); j=np.where(cam[...,None],hx('#f2dfae'),j)
    jd=s.pinta(j,[(1350,330)]); s.pinta(j,None,JARD,s.lb[330,1350]); s.pinta('#69b355',None,(1200,560,1262,540,1330,610,1345,640,1290,662,1200,690),s.lb[330,1350]); s.pinta('#8ccf6a',[(1245,648),(1265,660),(1240,665)])
    s.pinta('#8fd4ea',None,elipse(H,W,1402,556,86,20)<1,s.lb[330,1350]); s.pinta('#e9ecea',None,(1384,502,1412,502,1406,522,1418,546,1382,546,1392,522),s.lb[330,1350]); s.pinta('#e9ecea',[(1398,445),(1400,492)]); s.pinta('#8fd4ea',None,(1360,474,1442,474,1442,482,1360,482),s.lb[330,1350])
    s.pinta('#cfeaf5',None,poli(H,W,(1372,372,1425,372,1436,425,1362,425)),s.lb[330,1350])
    s.pinta('#8cbf5e',None,(1480,640,1595,640,1595,790,1480,790)); s.reg&=~((s.lb==f)&(xx>1470)&(yy>600))
    for c1,(x,y,rx,ry) in(('#e8395c',(1250,315,50,50)),('#ee4a34',(1241,522,34,34)),('#f0668e',(1284,562,30,34)),('#e8394a',(1245,578,18,18)),('#e8395c',(1312,604,26,28))):
        e=elipse(H,W,x,y,rx,ry); m=s.L&(e<1.2); s.rgb[m]=(hx(c1)*(.86+.2*np.clip(1-e,0,1)[...,None]))[m]; n=s.L&(e<.26); s.rgb[n]=hx('#ffd25a')
    m=s.L&(s.rgb.sum(2)==0); s.rgb[m]=hx('#ee4a34')
    pe=s.pinta(PELE,[(1000,560),(926,537),(1110,772)]); pe|=s.pinta(PELE,None,(975,607,1018,611,1032,590,1040,562,1050,585,1047,610,1031,640,1028,656,998,656,990,625),f)
    s.cora(1010,578,22,17,pe,.42); s.cora(1031,577,6,4,pe,.6,'#c4574c'); s.dobra(pe,'#d99a7c',.3,(.8,-.5))
    av=s.pinta(AVENTAL,[(1012,665),(1048,783),(820,775),(700,740),(560,812),(745,655),(605,650),(612,612),(670,645),(712,625),(912,640),(975,640),(941,650)]); s.dobra(av,'#c3bfce',.4,(.8,-.5))
    mm=s.pinta(MEIA,[(345,650),(250,745)]); s.dobra(mm,'#bdb6bd',.4); s.pinta('#8c6a50',[(345,441),(425,487),(130,692)])
    s.sai(fecha=1)

if '7' in quer:  # beba-me
    ink,la=abre(7); ink=limpa(ink,la); X=1212; esp=ink[770:,924:X][:,::-1]; ink[770:,X:]=0; ink[770:,X:X+esp.shape[1]]=esp   # a banqueta era cortada: completa por espelho
    for x0,x1 in((424,550),): ink[1040:,x0:x1]=np.maximum(ink[1040:,x0:x1],poli(1076,1600,(424,1030,436,1000,566,1000,552,1076,420,1076))[1040:,x0:x1])
    ink=risco(ink,(914,1050,922,1080),9); ink=risco(ink,(395,1016,428,1040),7)
    ink=risco(ink,(951,1035,947,1080),6); ink=risco(ink,(1002,1045,999,1080),6); ink=risco(ink,(2*X-951,1035,2*X-947,1080),6); ink=risco(ink,(2*X-1002,1045,2*X-999,1080),6)
    s=Cena(7,ink,la); H,W=s.H,s.W; f=s.fundo_; yy,xx=np.mgrid[0:H,0:W]
    s.tinta(('#54382a',None),(VESTIDO,(470,450,560,520,610,590,628,700,590,790,440,870,370,850,370,700,430,500)),(VESTIDO,(500,850,605,845,550,1076,415,1076,440,960)),(VESTIDO,(565,425,780,425,800,530,645,560)),(VESTIDO,(828,470,930,560,945,510,1050,500,1070,600,1050,712,1000,715,840,640)),
      (CABELO,(435,10,820,10,820,140,730,150,690,165,650,200,660,260,680,300,672,400,600,408,550,405,500,404,435,340)),(CABELO,(690,340,820,340,818,405,720,398)),('#5a3428',(692,172,790,150,803,170,822,260,830,320,690,345)),
      ('#7a4a38',(632,600,806,600,806,712,660,765,632,745)),('#7a4a38',(925,255,1040,280,1040,330,925,300)),('#7a4a38',(860,370,1020,440,1012,470,940,460)),('#6e5a4c',(845,250,1055,250,1055,440,990,440,842,350)),('#7a5a38',(845,130,1060,130,1060,255,900,255,860,275,845,260)),
      ('#6b4226',(920,790,1600,790,1600,1076,935,1076))); s.fecha_tinta(1.8); s.padrao(.3); s.abre([(1212,1010)]); s.reg&=~((s.lb==s.lb[440,880])&(yy<538))
    pe=s.pinta(PELE,[(740,240),(600,250),(670,680),(935,440),(944,274),(968,290),(988,302),(1012,320),(685,360),(665,380)]); s.dobra(pe,'#d99a7c',.34); s.cora(716,266,34,24,pe,.46); s.cora(797,300,9,16,pe,.55,'#c4574c')
    s.mistura(pe,'#d99a7c',np.clip(1.2-elipse(H,W,690,372,46,30),0,1)*.6)
    av=s.pinta(AVENTAL,None,(540,425,585,425,650,555,790,528,755,415,812,400,828,440,850,500,840,560,842,640,838,700,825,770,820,805,870,880,918,1055,922,1076,545,1076,605,848,520,862,440,918,408,870,425,858,590,812,600,790,625,745,628,640,600,560),f)
    av|=s.pinta(AVENTAL,[(555,505),(455,465),(625,440),(730,420),(610,745),(985,495),(420,980),(707,455),(716,483),(727,518),(810,450)]); s.dobra(av,'#c3bfce',.42)
    gl=s.pinta('#d3ebe6',[(815,285),(930,300),(1035,345),(990,432),(850,345)]); s.mistura(gl,'#ffffff',np.exp(-((xx-yy*.5-745)/14)**2)*.8)
    s.pinta('#e3bd72',[(880,245),(838,290)]); t=s.pinta('#fdf0cc',[(1000,190)]); s.dobra(t,'#d8bb85',.35)
    d=np.clip((yy-xx*.25-90)/110,0,1)[...,None]; s.rgb=np.where(s.L[...,None],hx('#f0552c')*(1-d)+hx('#c81e3a')*d,s.rgb); s.mistura(s.L,'#ff9a5c',np.clip(1-elipse(H,W,925,345,60,9),0,1)*.8)
    M=2*X; sel=(elipse(H,W,X,852,280,46)<1); ma=s.pinta('#e0b06e',None,sel,f); s.pinta('#e0b06e',[(1100,870)]) if s.lb[870,1100]!=f else None; s.mistura(sel&s.livre,'#fff0c8',np.clip(1-elipse(H,W,1120,835,190,24),0,1)*.6)
    lado=(yy>870)&(yy<955-52*np.abs((xx-X)/282.)**4)&(xx>930)&(xx<M-930)&~sel; s.pinta('#bd8448',None,lado)
    for p in((966,935,1018,945,1002,1076,948,1076),(1092,950,1140,950,1138,1040,1090,1040)): s.pinta('#a56d3a',None,p); s.pinta('#a56d3a',None,[M-v if i%2==0 else v for i,v in enumerate(p)])
    s.sai(fecha=1)

if '8' in quer:  # pequenina ao lado da mesa enorme
    ink,la=abre(8); ink[1040:,790:1000]=0; ink=limpa(ink,la); X=1157
    # a gravura cortava a mesa no enfeite do meio: a outra metade é o espelho desta, sem a chave e sem o pé de trás
    e=ink.copy(); e[40:132,838:1066]=0; e[70:92,690:810]=0; e[poli(1076,1600,(966,311,1000,320,1045,334,1092,333,1108,352,1157,362,1157,1076,966,1076))]=0; e[985:,800:]=0; e[1003:,783:]=0; e[1000:,:700]=0; e[900:,840:]=0; e[330:900,850:966]=0; e[:,:600]=0
    yy,xx=np.mgrid[0:1076,0:1600]; ink[:,X:]=e[:,2*X-1600+1:X+1][:,::-1]; la[:,X:]=0; ink=risco(ink,(1118,18,1157,16,1196,18),7)
    s=Cena(8,ink,la); H,W=s.H,s.W; f=s.fundo_
    s.tinta(('#5a3a28',None),(VIDRO,(600,0,1600,0,1600,360,1110,360,960,340,840,330,760,560,640,560,600,200))); s.grosso(VIDRO,(xx>630)&(yy>200)&~((xx>786)&(xx<1300)&(yy>975))&~((yy>921)&(xx>900)&(xx<1300))); s.tinta((VIDRO,(1478,0,1600,0,1600,1060,1478,1060))); s.tinta(('#6b4316',(838,92,965,62,985,36,1062,36,1064,104,985,104,925,122,880,132,845,112)),
      (VESTIDO,(425,645,540,642,585,775,570,780,590,920,570,945,420,950,380,915,440,760,415,800,383,795)),(CABELO,(415,525,520,525,542,640,505,640,520,560,470,560,468,640,415,645)),('#5a3428',(476,562,520,566,522,612,500,618,476,600)),('#9a5f48',(365,796,406,796,406,842,365,842)),('#9a5f48',(576,774,624,774,624,806,582,806)),(SAPATO,(435,994,565,985,565,1064,435,1064)),(SAPATO,(440,950,540,950,540,1000,440,1000)))
    s.fecha_tinta(1.5); s.padrao(.3); s.abre([(1590,780)]); M=2*X
    o=[(712,235),(725,230),(740,218),(735,262),(745,250),(748,278),(690,380),(705,376),(745,560),(787,250),(960,286),(1125,295),(1156,250),(1156,328),(745,955),(715,940)]; s.pinta(OURO,o+[(M-x,y) for x,y in o if 2*X-x<1600 and x!=1156])
    r=np.clip((xx-630)/1000,0,1)[...,None]; tampo=hx('#bfe0e6')*(1-r)+hx('#e4f1ec')*r; fx=np.clip(sum(np.exp(-((xx+(yy-85)*2-c0)/w)**2) for c0,w in((790,30),(850,10),(1190,40),(1270,12),(1480,36))),0,1)[...,None]; tampo=tampo*(1-.75*fx)+hx('#ffffff')*.75*fx
    to=s.pinta(tampo,[(700,95),(1017,67)]); s.mistura(to,'#7fb0b8',np.clip(1.15-elipse(H,W,955,98,130,24),0,1)*.55)
    ab=s.pinta('#a9d2d3',[(860,172),(1000,190)]); 
    pe=s.pinta(PELE,[(495,605),(388,812),(595,786)]); s.cora(484,598,9,7,pe,.45); s.cora(515,598,6,6,pe,.4)
    av=s.pinta(AVENTAL,[(480,653),(507,650),(505,830),(443,755),(395,792),(578,775)]); s.dobra(av,'#c3bfce',.4,(.8,-.6)); s.pinta(MEIA,[(457,972),(517,968)])
    chave(s,(830,30,1070,30,1070,140,830,140),0); s.sai(fecha=1)

if 'porta' in quer:  # moldura (célula 0), porta (célula 1) e chave (célula 2), em 2x: 3780x1260
    ink,la=le(np.array(Image.open(ARTE+'porta.webp').convert('RGBA'))); H,W=ink.shape; yy,xx=np.mgrid[0:H,0:W]
    ink[:,1500:2300]=np.clip((ink[:,1500:2300]-.30)*1.3,0,1); vao=((yy>=570)&(yy<1200)&(xx>300)&(xx<950))|((np.hypot(xx-629,yy-570)<322)&(yy<571)); vao&=~(ink>.5); lv,_=nd.label(vao); vao=lv==lv[640,629]; vao=nd.binary_opening(vao,iterations=2); vao=nd.binary_fill_holes(vao)
    la[:,:1260]=0; ink[vao]=0; ink=limpa(ink,la); s=Cena('porta',ink,la)
    s.tinta(('#463b3a',None),*[(h,(a,0,b,0,b,1260,a,1260)) for h,a,b in(('#7a4826',1560,1786),('#6b3f22',1786,1894),('#80502c',1894,2002),('#704325',2002,2300))],('#6b4316',(2700,0,3780,0,3780,1260,2700,1260))); s.fecha_tinta(1.5); s.padrao(.32); f=s.fundo_
    s.reg[:,:1260]=False; s.reg[:,2700:]=False; r=np.random.RandomState(5); ar=np.bincount(s.lb.ravel())
    for k in range(1,s.k+1):
        if k==f or ar[k]<30: continue
        y,x=np.argwhere(s.lb==k)[ar[k]//2]
        if x<1260 and not vao[y,x]: m=s.lb==k; c1=hx(['#c3b79f','#b2a896','#cbb78f','#a9a88f','#bba58c'][r.randint(5)]); s.rgb[m]=c1; s.reg|=m
    ped=s.reg.copy(); ped[:,1260:]=False; s.dobra(ped,'#75695f',.62); mu=np.clip((ruido(H,W,120)-.55)/.12,0,1)*np.clip((yy-700)/400,0.15,1); s.mistura(ped,'#7f9a58',mu*.65)
    [s.pinta('#d0b271',None,(1586,a,1870,a,1870,b,1586,b),f) for a,b in((576,664),(984,1076))]; s.pinta('#d0b271',[(2106,756),(2070,828),(2106,870)]); s.pinta('#e2c688',None,elipse(H,W,2106,756,30,26)<1)
    mad=s.reg&(xx>1500)&(xx<2300)
    # o jardim dentro do vão: céu, sol onde era o anel, colinas nas duas ondas da gravura, flores
    j=grad(H,W,260,860,'#58b2ee','#ffeab2'); sol=np.hypot(xx-750,yy-470); g=np.clip(1-(sol-70)/190,0,1)[...,None]*.65; j=j*(1-g)+hx('#fff0ae')*g; j=np.where((sol<74)[...,None],hx('#ffce4a'),j); j=np.where((sol<52)[...,None],hx('#ffe083'),j)
    for x,y,rx,ry in((450,520,72,24),(505,506,50,24),(560,650,60,17),(860,660,70,18)): j=np.where((elipse(H,W,x,y,rx,ry)<1)[...,None],hx('#ffffff'),j)
    o1=858-34*np.cos((xx-838)/76.); o2=982-28*np.cos((xx-535)/66.); o0=800-26*np.sin(xx/58.)
    for o,c1,c2 in((o0,'#a5d3bb','#c4e0b4'),(o1,'#86c670','#b6dc7e'),(o2,'#5aa651','#8ccb5b')): k=np.clip((yy-o)/170,0,1)[...,None]; j=np.where((yy>o)[...,None],hx(c1)*(1-k)+hx(c2)*k,j); j=np.where(((yy>o)&(yy<o+7))[...,None],hx(c2)*.5+hx('#fbffd8')*.5,j)
    cam=np.abs(xx-(629+60*np.sin(yy/70.)))<(yy-985)*.26+8; j=np.where((cam&(yy>o2+4))[...,None],hx('#f3deaa'),j)
    fl=[]; 
    for i in range(62):
        y=1000+190*r.rand()**.8; x=335+590*r.rand(); R=6+(y-990)/14*(.8+.4*r.rand())
        if abs(x-(629+60*np.sin(y/70.)))<(y-985)*.26+16+R or any(np.hypot(x-a,y-b)<(R+c)*1.02 for a,b,c in fl): continue
        fl.append((x,y,R)); c1=['#e8395c','#f0668e','#ee4a34','#ffffff','#f6b63a'][len(fl)%5]; t=np.arctan2(yy-y,xx-x); d=np.hypot(xx-x,yy-y)/R; j=np.where((d<.78+.22*np.cos(5*t+i))[...,None],hx(c1),j); j=np.where((d<.3)[...,None],hx('#ffd25a' if c1!='#f6b63a' else '#b5502a'),j)
    s.lb[vao]=s.k+1; s.pinta(j,None,vao); chave(s,(2700,0,3780,0,3780,1260,2700,1260),0)
    Image.fromarray((vao*255).astype('uint8')).save('leg/novo/vao.png'); s.sai(grao=.6,fecha=1)
