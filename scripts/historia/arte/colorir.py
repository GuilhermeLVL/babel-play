"""Colore os 66 desenhos soltos (gravura preta + laranja) e transforma cada um em bolinhas.

Uso:  python3 colorir.py            gera tudo (bins, indice.json, folhas)
      python3 colorir.py 12 40      só mostra esses desenhos em tmp/amostra.png (não grava os bins)

Cada desenho tem uma receita em D: as ações são aplicadas em ordem, a última vence.
  ação   (camadas, cor, forma, forma...)
  camadas  t = tinta (o preto; a cor dada é a do MIOLO, o contorno sai dela mais escura)
           o = o laranja original          l = área clara fechada
           f = preenche o que estava aberto para fora      x = vira vazio (só a área clara)
           X = apaga tudo dentro da forma
  cor      '#rrggbb', ou '#a>#b' = degradê de cima para baixo dentro da forma
  forma    (x,y) = a área ligada que passa nesse ponto; [x0,y0,x1,y1] = retângulo;
           [6 números ou mais] = polígono; ('e',cx,cy,rx,ry) = elipse; nada = tudo
Coordenadas em pontos da célula original (0 a 196)."""
import os; RAIZ=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))
from PIL import Image, ImageDraw
import numpy as np, json, os, sys, ctypes, subprocess
from scipy import ndimage as nd
from multiprocessing import Pool
AQUI=os.path.dirname(os.path.abspath(__file__)); TMP=AQUI+'/tmp'; os.makedirs(TMP,exist_ok=True)
FONTE=RAIZ+'/public/historias/alice-1/desenhos.webp'
Z=3; N=196*Z
FORA,TINTA,COR,CLARO=0,1,2,3                 # classes de cada pixel
TIPO={TINTA:0,COR:1,CLARO:2}                 # tipos das cenas: TINTA, COR, CHEIO

# ------------------------------------------------------------------ paleta
PELE='#f3cfb0'; PELE2='#d9a27c'; PELESC='#c98a62'; BRANCO='#fffaf0'; CREME='#fbf1d9'; PAPEL='#fdf3dc'
AZUL='#3a74ad'; NOITE='#2f5690'; JEANS='#4f73ac'; AGUA='#8fd0e6'; CEU='#7ec3e0'; VIDRO='#c4e6e4'
CORAL='#ef6a4c'; VERM='#d8342f'; VINHO='#a52f3c'; VINHO2='#7d1f2e'; ROSA='#ef9aa0'
OURO='#dca545'; OURO2='#b07c2a'; OUROC='#f3d27a'; AMAR='#f7cf4a'; SOL='#ffe28a'
VERDE='#5f9a48'; VERDE2='#4a8a3e'; VERDEC='#a4d07c'
MAD='#9a6236'; MADC='#d09a5c'; MADE='#7a4a2a'; CABELO='#8a5230'; CASTANHO='#6f4226'; METAL='#c3ced8'; METALE='#66788e'; PRETO='#2a1a18'

def gente(cx,cy,rx,ry,cab,pele):             # cabeça vista de frente: rosto e cabelo
    return [('t',pele,('e',cx,cy,rx+1.5,ry+1.5)),('t',cab,[cx-rx-2,cy-ry-2,cx+rx+2,cy-ry*.15])]

D={
0:dict(nome='livro aberto',t='#a83a42',l='#ecd6a4',o=VERM,a=[('t','#7a5a40',[16,22,178,22,184,42,184,148,130,146,96,152,60,146,12,148,12,42,20,34]),
  ('l','#fff6e0',(80,90),(145,115)),('l','#dcc08a',(104,100)),('t','#4f94b8',[35,40,58,77]),('t',VINHO,[111,154,132,172])]),
1:dict(nome='quadro de paisagem',t='#9a6236',l='#e2ac4c',o='#5fb2de>#ffd9a0',a=[('x','',(97,30)),('l','#bfe2ee',[27,62,170,135]),('l','#ffe68a',('e',113,95,17,17)),('l','#fff6e8',[27,76,60,92]),
  ('t','#5f82a8>#4c6f8f',[27,95,169,95,169,166,27,166]),('t','#6fa552>#4a8a3e',[27,146,60,140,100,148,130,143,169,146,169,166,27,166]),('l','#fbfdff',(65,112),(140,125),(112,133)),('t','#8a8f98',('e',98,12,8,8))]),
2:dict(nome='balões de conversa',t='#2f6796',l='#cdeaf3',a=[('t','#1f4a78',[28,44,118,100]),('t','#ea6a4a',[143,64,196,64,196,180,110,180,70,140,72,129,100,124,125,112,138,95,143,80]),('l','#fff3dc',(153,111),(150,130))]),
3:dict(nome='buquê',t=VERDE2,l=VERDEC,o=CORAL,a=[
  ('t','#b5402c',('e',87,30,24,22)),('l','#ffc9a8',('e',87,30,22,20)),
  ('t','#a02c58',('e',56,84,22,24)),('o','#e64c7c',('e',56,84,22,24)),('l','#ffc2d6',('e',56,84,22,24)),
  ('t','#3f6ea8',('e',142,53,19,20)),('l','#a4cdf2',('e',142,53,19,20)),('t','#a08a6a',('e',104,78,23,23)),('l','#fffaf0',('e',104,78,24,24)),
  ('t','#6f58a8',('e',141,92,17,17)),('l','#cdb8f0',('e',141,92,17,17)),
  ('t','#a8407a',[118,0,148,28],[158,60,186,90]),('ol','#f08cc0',[118,0,148,28],[158,60,186,90]),
  ('tl','#ffcf4a',('e',87,30,6,6),('e',56,84,6,6),('e',142,53,5,5),('e',104,78,7,7),('e',141,92,4.5,4.5)),
  ('o',VERM,[58,125,142,180]),('l','#f7a6a0',[58,125,142,160]),('l','#f7a6a0',[56,155,86,180],[112,155,144,180]),('t',VINHO,[58,124,142,152],[56,150,86,182],[112,150,144,182]),('t',VERDE2,[86,152,112,196])]),
4:dict(nome='cabeça com cérebro',t='#4a8cb8',l='#8a2440',o='#8a2440',a=[('t','#f0a0a4',[52,45,60,28,80,18,100,15,130,20,145,35,158,58,155,80,143,98,130,104,129,120,118,120,105,100,80,90,72,78,55,70,48,60])]),
5:dict(nome='coelho',t='#a87449',l='#f7e8d2',o='#ecc79c',a=[('o','#f2a9a0',[78,0,102,50]),('l','#fbd9c8',[66,0,102,58]),('x','',(97,150)),('l','#fffaf0',(163,165)),('t',PRETO,('e',52,69,5.5,5.5)),('t','#c8736a',('e',29,85,4,4))]),
6:dict(nome='paletó',t='#3a639c',l='#9fc0e4',o=VERM,a=[('t','#a4b0c2',[84,0,110,23]),('t','#27466f',[80,24,115,37]),('l',BRANCO,(85,42),(97,40),(108,45),(88,70),(107,70)),('t',VINHO,[90,48,104,48,106,104,88,104]),('l','#ef8a7c',[90,48,104,48,106,104,88,104]),
  ('l',CORAL,(128,82)),('l',AMAR,(100,127)),('x','',(97,175))]),
7:dict(nome='relógio de pulso',t=OURO2,l='#f0cb70',a=[('t','#a8643a',[62,0,124,0,122,46,64,46],[64,146,122,146,124,196,62,196]),('l','#f3d9a8',[70,0,116,38],[70,156,116,196]),('l','#fffbee',(60,100)),('t','#2f5690',('e',93,98,43,43)),('l',AMAR,('e',93,98,4,4))]),
8:dict(nome='túnel com trilhos',t='#7a6458',l='#cbb097',o='#e0894c',varia=.13,a=[('t','#8a7f5a',[0,140,196,196]),('t','#4e4a72>#2f2f55',[46,140,46,75,55,52,75,36,97,31,120,36,140,52,150,75,150,140]),('l','#6a6590',[46,140,46,78,55,56,75,40,97,35,120,40,140,56,150,78,150,140]),('l','#fff0b8>#bfe6f5',(97,95)),
  ('f','#c2ccd6',[89,114,95,114,51,190,35,190],[104,114,111,114,160,190,146,190]),('t','#8a5a34',[44,137,152,137,162,180,32,180]),('l','#c48e58',[28,130,168,180]),('l','#c2ccd6',[89,112,95,112,53,190,33,190],[104,112,111,112,162,190,144,190]),('t','#5a6472',[84,114,89,114,37,188,31,188],[95,114,99,114,55,190,48,190],[101,114,105,114,149,190,142,190],[110,114,114,114,164,188,157,188]),
  ('ol','#ea4a3a',[175,68,196,106,156,106]),('t','#7a1f22',[175,68,196,106,156,106]),('t','#6a5a50',[168,104,182,160]),('l','#f2c078',(97,12)),]),
9:dict(nome='mapa',t='#7a5a3a',l='#f6e2ae',o=VERM,a=[('l','#a9cf8f',[98,46,143,28,180,38,180,76,166,80,160,90,166,112,150,122,135,120,122,108,112,84,98,76]),('l',AGUA,[180,76,166,80,160,90,166,112,160,120,143,121,143,146,180,160]),('l',AGUA,[74,38,98,48,98,76,84,68,74,56]),('l','#a9cf8f',(68,47)),('l','#bcd694',[14,122,38,118,44,128,66,134,82,116,98,118,98,158,52,146,14,158]),('l','#e6c98c',(186,60)),('t',VINHO2,[126,48,160,98]),('l','#fff5e8',('e',143,65,9,9))]),
10:dict(nome='pote de geleia',t='#6a5560',l='#d3ecec',o='#f0556a',a=[('l','#f0cc78',[30,0,145,44]),('t','#96702e',[30,0,145,50]),('l','#f08a7c',(60,62)),('l','#f08a7c',[85,46,150,72]),('t','#b8374e>#8f2440',[37,66,142,66,142,102,37,102],[37,146,142,146,140,172,125,180,52,180,38,172]),('l','#e8788a',[60,75,90,88],[125,150,142,180]),
  ('l','#fff5dc',(70,120)),('l','#ffd0d0',[40,72,64,88]),('t','#a8763a',[142,14,178,14,178,95,150,90,133,80,133,120,118,122,120,75,98,64,98,42,125,40]),('l','#e8bd72',[138,18,172,45],[98,48,122,62])]),
11:dict(nome='laranja',t='#c25f16',l='#fff0cc',o='#f7912a>#e06c14',a=[('l','#ffedbc',(100,150)),('o','#ffb040>#f8901f',[70,120,90,92,120,78,155,76,172,92,170,118,150,150,115,166,82,162,68,145]),('t','#4a8a3e',[72,30,100,2,150,-2,140,42,84,40]),('l','#a4d07c',[78,0,146,40]),('t','#7a7a35',[56,16,84,62]),('l','#b8b06a',(70,30)),('l','#b8b06a',[60,46,82,60])]),
12:dict(nome='menino e leão',t='#8a4c22',l='#fbe3b4',o='#f0b048',a=[('t','#3f84bc',[0,88,58,133]),('t','#a07a4a',[8,132,58,172]),('t','#7a4028',[8,171,58,186]),('t',CASTANHO,[8,56,50,86]),('l',PELE,[0,58,58,136]),('x','',(18,116),(43,115)),
  ('o','#dd7a30',[58,12,148,12,152,60,142,95,118,122,88,122,62,95,58,60]),('o','#f3b950',('e',97,50,16,20)),('t','#a4562a',[58,10,155,10,156,98,140,95,122,130,85,126,62,95,58,60]),('t','#4a2a1c',[76,46,108,66],[70,60,92,72],[74,82,98,88])]),
13:dict(nome='casa',t='#8a5a3c',l=CREME,o='#d06a4a',a=[('X','',[128,8,160,28]),('t','#cc5644>#a83c38',[62,42,160,44,190,113,110,114,90,85]),('l','#e58a74',[70,48,180,108]),('l','#fff3dc',(50,82)),('l','#fff3dc',[110,108,180,116]),('l','#fbe3a6',(50,120)),('t','#d6a468>#b98650',[107,116,175,116,175,165,107,184]),
  ('t','#3f8794',[50,125,76,176]),('l','#ffdc78',[29,125,48,152],[80,127,100,155],[53,86,72,112],[116,125,136,153],[145,123,166,148]),('l',AMAR,(69,153)),('t','#5f9a48',[0,150,24,150,24,178,0,178],[108,184,112,170,128,161,150,168,172,150,196,158,196,186]),('t','#5f9a48',[0,170,106,181,106,186,0,180]),
  ('f','#bfe08c',('e',138,172,11,9)),('t','#8a4030',[112,36,144,74]),('l','#eba58c',[114,38,142,74])]),
14:dict(nome='Terra',t='#3a8ac8>#2a68a8',l='#7dbb5c',o='#e0a858',a=[('l','#8cc8ea',[62,38,112,118],[0,105,40,165],[98,120,122,180]),('l','#7dbb5c',(35,55),(65,130)),('l','#f6fafc',(92,25)),('ol','#f6fafc',[70,177,140,196]),]),
15:dict(nome='fita métrica',t='#8a5f24',l='#f9d64e',o=VERM,a=[('l','#f3b93c',(30,45),(75,30)),('l','#fbe58a',(40,95)),('l','#e8c04a',[90,8,195,75]),('l','#8a5a34',('e',75,49,22,9)),('x','',(155,65))]),
16:dict(nome='lousa',t='#8a5a34',l='#d59a58',o='#ffe28a',a=[('t','#3f8464>#2f6b52',[22,34,176,34,176,122,22,122]),('l','#fff6dc',[50,48,144,106]),('l','#f4a090',(145,124)),('l','#fff6dc',(170,126))]),
17:dict(nome='escola',t='#a85a44',l='#fbe6b8',o='#dc6a4a',a=[('t','#6482ae>#4c678f',[2,78,72,78,66,112,0,113],[122,78,188,78,198,112,130,112],[74,16,120,42]),('t','#7a4a3c',[94,0,98,18]),('o','#e23b2e',[95,0,115,18]),('l','#f7b0a0',[98,0,115,18]),
  ('l','#a6d6ea',[12,120,56,146],[12,151,56,173],[139,120,182,146],[139,151,182,173],[70,114,126,137],[70,150,80,173],[115,150,126,173]),('l','#a6d6ea',[84,44,112,66]),('o','#3f8794',[86,155,110,182]),('t','#5f9a48',[0,184,70,196],[122,184,196,196])]),
18:dict(nome='globo',t='#b07838',l='#8fd0e6',a=[('t','#3a7fae',('e',104,82,66,66)),('t','#66a24c',('e',104,82,59,59)),('l','#e6cf8c',('e',130,55,26,18)),('l','#8fd0e6',(80,60),(52,90),(165,95)),('l','#f3cf70',(38,70)),('l','#e8bd72',[60,155,145,192])]),
19:dict(nome='bússola',t='#33689f',l='#fbeec8',o=VERM,a=[('l','#e6b04c',('e',97,98,82,82)),('l','#cfe6e6',('e',97,98,68,68)),('l','#fdf3d6',('e',97,98,45,45)),('t','#8a6428',('e',97,98,82,82)),('t','#33689f',('e',97,98,67,67)),('l','#fffaf0',(140,92),(60,102),(103,130),(72,75),(118,118),(74,122),(121,73)),('l',AMAR,(86,98)),('l','#fffaf0',(97,98)),
  ('t','#33689f',[88,0,106,40],[88,155,106,196],[0,88,40,106],[155,88,196,106])]),
20:dict(nome='pessoa andando',t='#4f9a9a',l='#f7c48a',o='#ea6238',a=[('t',PELE2,[86,0,124,37]),('t',CABELO,[86,0,122,0,121,10,108,13,104,24,97,30,86,30]),('t',PELE2,[126,90,146,106],[50,97,70,116]),('t',JEANS,[72,97,122,97,122,108,160,140,196,196,0,196,0,122,72,118]),('t','#8a4a30',[38,172,72,172,72,196,38,196],[118,176,160,172,160,196,118,196]),
  ('t','#a83a2c',[46,30,80,30,64,60,62,92,46,92])]),
21:dict(nome='multidão',t='#5a7a9a',l='#fff3dc',o='#ec5a3c',a=[('t','#7aa04c',[84,28,110,46]),('t','#c8903e',[124,29,148,50]),('t','#9468a8',[30,43,54,70]),('t','#4484b8',[62,49,86,80]),('t','#c8683e',[144,43,166,76]),('t','#4f9e90',[108,53,134,85]),
  *[g for c in((61,21,5,6),(97,20,6,7),(134,22,6,7),(42,34,6,7),(73,39,7,8),(154,34,6.5,7.5),(121,43,7,9)) for g in gente(*c,(CABELO,'#5a4048','#b8803c')[int(c[0])%3],PELE2)],
  ('t','#3f8f9c',[0,68,40,68,40,120,0,120]),('t','#6a6f96',[0,118,40,118,40,162,0,162]),('t','#c05878',[33,73,72,73,72,122,33,122]),('t',JEANS,[33,121,72,121,72,172,33,172]),
  ('t','#6aa450',[156,68,196,68,196,120,156,120]),('t','#8a7050',[156,118,196,118,196,162,156,162]),('t','#8f70b8',[122,74,156,74,156,92,158,96,161,105,163,146,122,146]),('t',PELESC,[122,145,163,145,163,164,122,164]),('t','#7a4038',[120,163,160,172]),
  *gente(22,57,7,9,CASTANHO,PELE2),('t','#b8803c',[42,49,66,72]),('t',PELE2,('e',54,63,5.5,8)),*gente(141,64,8,10,'#5a4048',PELESC),*gente(173,57,7,9,'#b8803c',PELE2),
  ('t','#a83028',[84,64,110,64,125,74,127,108,119,113,119,145,75,145,75,113,69,108,73,74]),('t','#56709c',[76,146,120,186]),*gente(97,53,9,11,CABELO,PELE2)]),
22:dict(nome='canguru',t='#c07e4c',l='#f8dfba',a=[('x','',(127,165)),('f','#e6b888',[126,100,150,100,158,136,146,150,124,154,127,128]),('t','#8a5232',[130,112,153,140]),('t',PRETO,('e',159,37,4,3.5),('e',180,49,4,4)),('l','#f3b8a4',[130,0,152,34])]),
23:dict(nome='gata',t='#8d84a4',l='#cfc6dc',o=VERM,a=[('l','#f3b0a8',[108,10,122,28],[148,10,164,28]),('l','#c8ec70',[114,36,158,49]),('l','#f3a0a0',[130,50,146,66]),('t','#241c2c',[122,38,127,46],[149,38,154,46]),('l','#ffb89a',[108,64,160,84])]),
24:dict(nome='leite e copo',t='#4a7aa8',l='#fdfaf0',o='#4a9ad8',a=[('l','#dcebf4',(90,75),(90,150),(110,130)),('l','#7dbce8',[46,0,104,27]),('l','#ea5a4a',(90,34),(85,44)),('l','#c4dcec',[25,28,66,62]),('l','#fffdf6',(140,150)),('o','#fffdf6',[112,104,126,124]),('l','#d6eef4',(140,98)),('l','#f3f8f8',[122,114,162,128])]),
25:dict(nome='rato com queijo',t='#948c9c',l='#d8d0d4',o='#e98f88',a=[('l','#f3c4b4',(82,30)),('l','#f7ddd0',(92,122)),('l','#f3beb0',[140,55,170,78],[125,100,142,116],[60,148,132,166]),('t','#a8705f',[0,137,28,137,28,196,0,196],[26,168,156,196]),('ol','#f3b4a2',[0,138,30,196],[20,168,156,196]),('o','#f3a898',[0,138,30,170]),
  ('o','#f8c63c',[125,80,196,152]),('l','#fdeaa0',[128,80,196,152]),('t','#b87c1e',[143,82,196,82,196,154,160,154,140,141,126,135,126,120,138,118,143,108,132,96]),('l','#f3beb0',(134,110)),('l','#ffffff',(127,51)),('t',PRETO,('e',134,51,5.5,5.5)),('l','#f7ddd0',(122,92))]),
26:dict(nome='morcego',t='#8568a8',l='#dcc2ea',a=[('t','#a06a58',[70,76,82,88,95,90,97,70,106,72,107,96,110,120,106,155,84,140,78,115]),('l','#f0c0a8',[70,72,110,105]),('t','#ffe68a',('e',84,97,2.4,2.4),('e',93,97,2.4,2.4))]),
27:dict(nome='interrogação',t='#2f9aa4',l='#8fd8d8',o=CORAL,a=[('t','#a83c30',[70,148,122,196]),('l','#ffd0a8',[70,148,122,196])]),
28:dict(nome='lua',t='#b87c30',l='#fbe08c',o='#ffd24a',a=[('l','#eec468',(43,49),(75,165)),('t','#e0a232',[93,15,196,15,196,110,150,135,118,135,95,100]),('l','#fff0b0',[93,15,196,15,196,110,150,135,118,135,95,100])]),
29:dict(nome='folhas',esc=.75,t='#8aaccf',l='#b6d078',o='#e2582c',a=[('t','#6a8a38',[14,5,60,65]),('t','#a03a20',[75,40,100,28,108,14,150,0,175,0,188,72,172,90,162,118,88,118]),('l','#ffc08a',[75,40,100,28,108,14,150,0,175,0,188,72,172,90,162,118,88,118]),('t','#8aaccf',[172,86,196,86,196,130,158,130]),('t','#dc9a30',[2,90,18,90,60,100,86,125,86,170,40,181,0,184]),('l','#ffedb8',[2,90,18,90,60,100,86,125,86,184,0,184]),('ol','#f0ac38',[115,137,182,194]),('t','#a8661c',[128,146,150,146,172,136,182,138,176,170,150,188,114,188])]),
30:dict(nome='árvore ao vento',t='#9a6a40',l='#f2b050',o='#ea7a38',esc=.8,a=[('l','#cf9c68',[30,90,75,175]),('t','#7a9a4a',[0,172,150,196],[14,158,32,178],[92,158,112,178]),('t','#8a5c38',[32,120,72,120,72,180,36,180]),
  ('t','#6fa040',*[('e',x,y,r,s) for x,y,r,s in((62,21,6,9),(28,40,6,10),(41,44,8,8),(108,17,8,6),(70,46,8,6),(132,49,10,7),(42,81,8,6),(14,94,9,6),(139,100,9,5),(177,110,12,7))]),
  ('t','#b5562a',*[('e',x,y,r,s) for x,y,r,s in((95,11,8,8),(135,17,8,8),(131,31,8,4),(21,67,5,9),(85,66,9,7),(112,76,8,6),(136,82,8,6),(151,87,9,6),(105,119,7,7),(120,116,7,5),(184,70,12,8),(132,157,12,7))]),
  ('o','#7fb8dc',[140,28,181,28,181,58,164,66,140,66],[75,115,170,115,170,147,75,147])]),
31:dict(nome='cronômetro',t='#c08a34',l='#f7da8a',o=VERM,a=[('x','',(82,24)),('l','#fffaea',(60,100)),('t','#33507a',('e',97,121,51,51)),('l','#f7da8a',[84,20,110,52])]),
32:dict(nome='chave',t='#b8822e',l='#f6d272',o='#e8a836',a=[('x','',(120,35),(160,28),(125,65))]),
33:dict(nome='porta',t='#a86c3c',l='#dcab6c',o='#ffdf80>#fbb84a',a=[('t','#3f8f86>#2f7470',[54,20,118,34,118,174,54,192]),('l','#a0d4c4',[60,30,110,172]),('l',AMAR,(113,106)),('o','#ffd878',[66,176,120,196]),('f','#ffcf6a',[116,158,130,162,138,182,138,189,112,189,117,176]),('t','#8a5a38',[14,188,70,196],[136,186,182,196])]),
34:dict(nome='cadeado',t='#c8923a>#a87428',l='#fae09a',o='#eeb040',a=[('x','',(97,55)),('t',METALE,[45,0,148,76]),('l','#d3dde6',[45,0,148,76]),('l','#d3dde6',(58,60),(138,60)),('l','#f9dc8c',(97,85)),('l','#4a2f1c',(97,125))]),
35:dict(nome='cortina',t='#8f2838',l='#d64c54',varia=.10,a=[('l','#b83a48',(28,70),(172,60)),('t','#94682c',[0,0,196,21]),('l','#ecc060',[0,0,196,24]),('l','#ecc060',(35,112),(160,110)),('t','#94682c',[17,102,50,120],[146,102,180,120])]),
36:dict(nome='cabeça de perfil',t='#dba074',l='#f8dcbc',o='#c4704a',a=[('t','#94603a>#6f4426',[30,0,165,0,175,60,170,90,160,112,148,127,136,130,130,112,137,92,131,78,117,74,106,82,104,98,96,98,92,80,84,72,80,55,83,48,62,43,40,48,30,40]),('o','#d99a58',[30,0,165,0,165,65,100,65,82,48,36,46]),('l','#e8bd84',[30,0,165,0,165,65,100,65,92,52,36,46],[125,108,148,130]),
  ('t','#4a2a1c',('e',49,79,4.5,2.6),[42,68,57,65,58,68,43,71]),('t','#b8544a',[36,121,50,124,50,127,37,128]),('t','#4a84b4',[80,196,84,186,110,172,150,160,160,170,160,196])]),
37:dict(nome='mão no ombro',t='#4a8abf',l='#a8d0ea',o='#e39a74',tampa=[[10,168,58,196],[148,119,172,113],[172,113,180,98]],a=[('l',PELE,(110,110)),('o','#8fc0e2',[14,80,60,134]),('t',CABELO,[30,0,130,0,130,38,92,38,84,30,40,30]),('t','#dba074',[34,28,88,28,90,46,80,48,60,58,45,54,32,48]),('l','#f3c8a4',[60,18,110,68]),('o','#eab08a',[60,5,108,72]),('o','#8fc0e2',[152,112,178,112,178,162,160,162]),('l','#bfdcf0',[148,112,178,162]),
  ('t','#a8623f',[92,60,128,60,160,63,176,70,180,96,174,114,136,113,130,98,118,90,95,94]),('f','#4a8abf',[172,102,179,100,184,190,179,190,175,160])]),
38:dict(nome='telescópio',esc=.66,t='#5f88ba',l='#cfe0ea',o='#d8583c',a=[('x','',(82,140),(112,140)),('l','#f0c868',(85,65)),('l','#8fc0e0',(120,45)),('l','#8fc0e0',(55,78)),('t','#3f689c',[128,0,190,62]),('l','#c8f0fa',(172,27)),('l','#7faad4',[135,12,160,36]),('t','#8a5a34',[40,112,84,112,60,196,40,196],[110,108,150,108,150,196,130,196],[92,108,104,182]),('l','#d8a566',[44,112,86,112,60,190,44,190],[108,112,150,190]),('l',AMAR,(58,91),(96,92))]),
39:dict(nome='cartola',t='#6a5c9c',l='#b4a6dc',o=VERM,a=[('l','#f08068',[40,111,130,131]),('l','#ffd65a',(115,118)),('t','#7a4a30',[80,75,88,58,178,-4,196,-4,196,16,98,78]),('l','#c08a5c',[100,12,170,60]),('l','#fff6dc',(95,64),(178,10)),('l','#ffe28a',[40,33,60,60]),('t','#e0a232',[40,33,60,60]),('f','#ffe28a',[49,37,52,43,56,45,52,47,49,53,46,47,42,45,46,43]),('f','#ffec9c',[70,66,82,63,88,72,108,66,112,74,106,82,86,86,70,78]),('f','#b4a6dc',('e',85,83,46,13)),('t','#3f3468',('e',85,83,43,11))]),
40:dict(nome='garrafa',t='#3f7a78',l=VIDRO,o='#f3cf80',a=[('t','#8a5ab8>#643c96',[62,74,134,74,136,108,60,108],[60,150,134,150,132,184,64,184]),('l','#cdaae8',[78,82,130,92],[66,154,130,180]),('ol','#e0a868',[78,0,116,23]),('t','#94603a',[78,0,116,23]),('l',VIDRO,(95,60))]),
41:dict(nome='etiqueta',t='#a86c3c',l='#f7d898',o=VERM,a=[('x','',(168,30)),('l','#fffaf0',(125,68)),('t','#c2453c',[128,50,130,38,150,0,196,0,196,45,150,56,137,66,130,60])]),
42:dict(nome='homem com lampião',t='#c0504a',l='#ffe9a0',o='#e8ac3a',a=[('X','',[94,55,127,118],[172,60,192,82]),('t',PELE2,[64,0,97,37],[136,28,154,46],[18,98,38,116]),('t',CABELO,[64,0,98,0,97,10,84,12,80,24,74,32,64,30]),('t','#5a7ab0',[42,101,196,101,196,196,0,196,0,122,42,122]),('t','#8a4a30',[12,174,30,174,46,196,12,196],[92,180,128,176,128,196,92,196]),('f','#ffe88c',('e',145,87,13,19)),('o','#ff7a2a',[137,82,153,105]),('t','#8a7a5a',[134,42,158,58])]),
43:dict(nome='caveira com X',t='#84685a',l='#fcf0d2',o=VERM,a=[('l','#f3dfb0',[0,10,48,60],[150,10,196,60],[0,120,58,190],[138,120,196,190]),('l','#fffdf4',[74,130,124,154]),('t','#5a3450',('e',76,92,16,15),('e',121,92,16,15),[88,98,108,124])]),
44:dict(nome='castelo sobre livro',t='#8a6450',l='#fff3d8',o='#e0523e',a=[('l','#eed3a0',(64,100),(131,100),(98,65)),('l','#dcb884',(80,105)),('l','#f7e2b8',[50,70,80,84],[116,70,146,84],[82,48,114,63]),('t','#b83c40',[82,22,112,53],[54,50,77,73],[120,50,144,73]),('l','#f3a08c',[84,22,110,51],[56,50,76,71],[122,50,142,71]),('ot','#d8342f',[99,8,118,20],[67,37,81,46],[133,37,147,46]),('t','#a83a42',[0,112,24,112,34,120,18,160,30,172,166,172,178,160,164,116,176,112,196,176,196,190,0,190]),('l','#e8c98c',(60,168),(140,168)),('ol','#9a5f38',[90,106,106,130])]),
45:dict(nome='fogueira',t='#9a6238',l='#e2b478',o='#ea4a26>#ffa62e',a=[('t','#c23c22',[40,0,155,0,155,132,140,143,58,143,40,130]),('l','#ffd98a',[40,0,155,0,155,135,140,143,58,143,40,130]),('l','#ffcf4a>#fff2a8',(97,125))]),
46:dict(nome='lobo',t='#7c8aa4',l='#f3ece0',o='#d8b08c',a=[('x','',(103,146),(112,165)),('o','#f7b62e',[128,27,144,38]),('l','#f3b8ac',[98,34,120,48]),('t','#3a3444',('e',161,8,6,5)),('t','#a83c40',[155,20,168,34])]),
47:dict(nome='dedo com laço',t='#dfa67e',l='#fff',o=VERM,a=[('x','',(120,20),(160,47)),('f','#fae0c4',[78,73,110,67,125,67,140,72,141,92,146,98,146,118,130,138,108,140,92,120,68,145,76,118,80,100,92,90,110,88]),('t','#4a86c0',[0,150,30,128,84,170,52,200,30,200]),('t','#f0bc96',('e',160,27,10,6))]),
48:dict(nome='mão',t='#a8623f',l=PELE,o='#e39a74',tampa=[[73,190,137,190]],a=[]),
49:dict(nome='faca',t='#66809c',l='#dbe6ee',a=[('t','#b06c3c>#8a4a28',[4,150,66,112,78,122,98,120,60,192,4,196]),('l','#e8b484',[4,120,84,196]),('l','#f7d878',(65,128),(46,149),(24,173)),('l','#ecc060',(80,112))]),
50:dict(nome='braço com queimadura',t='#a8623f',l=PELE,o='#a81c28',a=[('l','#f0a084',[30,128,66,96,92,86,120,110,96,150,76,164]),('l','#e8604c',(75,112),(85,140)),('l',PELE,(150,60),(45,150))]),
51:dict(nome='cerejas',t='#a81e36',l='#ffd4cc',o='#e02c40>#c41c34',a=[('x','',(80,85)),('t','#8a8a3c',[98,0,122,0,120,100,128,122,114,122,96,34,60,122,50,120,60,80]),('l','#c8c46a',[50,0,130,124]),('t','#569a44',[118,26,192,26,192,98,150,90,124,70]),('l','#c0e296',[120,30,186,90]),('l','#ffd4cc',(33,126),(113,140))]),
52:dict(nome='tigela fumegante',t='#3f80bc>#2c6098',l='#a4cce8',o='#8fb8d0',tampa=[[64,70,84,69],[88,69,111,69],[115,69,132,70]],a=[('l','#eef5f8',(95,78),(98,114)),('l','#bcd6e8',[36,66,160,66,160,93,36,93]),('t','#d07a30',[22,84,176,84,172,108,140,116,60,116,26,106]),('l','#f8cc6c',[45,92,150,112])]),
53:dict(nome='abacaxi',t='#b8741e',l='#ffe07a',o='#f0a22a',a=[('t','#569a44',[45,0,150,0,150,88,45,88]),('l','#acd880',[45,0,150,88])]),
54:dict(nome='frango assado',t='#a4582a',l='#f9cc80',o='#e8963c>#c86a26',a=[('t','#5f8cb0',[0,106,24,108,34,130,60,146,100,152,150,146,176,118,176,108,196,110,196,180,0,180]),('l','#e6f0f6',(100,156)),('l','#b4d2e4',[45,158,150,170]),('l','#fff6e0',(140,35),(172,58)),('t','#8a6a4a',[127,20,156,48],[158,40,190,68])]),
55:dict(nome='chocolate e bala',t='#8a4e2c',l='#c48a58',o='#d29a66',varia=.05,a=[('t','#c2414c>#9a2c3c',[0,118,45,78,66,92,98,94,120,112,72,190,0,150]),('l','#f7cf6a',[0,75,100,170]),('t','#8a8088',[36,48,64,48,72,94,60,92,48,76,34,70],[72,90,134,90,124,122,96,112]),('l','#eee8e0',(58,65),(110,100)),
  ('t','#a02c44',[86,145,112,138,116,122,150,114,158,92,200,92,200,140,150,168,125,168,118,196,86,196]),('l','#fff3e6',[90,95,196,188]),('o','#ea4458',[90,95,196,188])]),
56:dict(nome='pão',t='#9c5a28',l='#fbe6b4',o='#eaa850>#cc7630',a=[('l','#e0a868',[60,140,190,165],[150,90,185,125])]),
57:dict(nome='vela',t='#b88a50',l='#fff3d2',o='#ff9a2e>#f2602a',tampa=[[78,62,96,62]],a=[('t','#5a4030',[82,46,90,73]),('t','#c8923a>#a0702a',[20,140,56,138,62,162,112,164,113,138,136,138,148,122,175,122,175,196,20,196]),('l','#fbe09a',[22,136,60,190],[112,120,175,190],[60,165,150,185]),('x','',(152,142)),('f','#ffe88c',[78,46,82,34,86,29,91,34,96,48,87,51])]),
58:dict(nome='espelho',t='#b0782c',l='#f7d47a',a=[('l','#c4e6f4',(75,98)),('l','#fdeeb8',(49,98)),('t','#6fa8c8',('e',97,98,41,56))]),
59:dict(nome='orelha',t='#b0663f',l=PELE,o='#e48e6c',tampa=[[38,58,44,85],[44,85,47,120],[47,120,45,160]],a=[]),
60:dict(nome='bola',t='#4a94d4>#2f6cb0',l='#bfe0f6',o='#fbcc44>#f0a52e',a=[('l','#f3faff',(60,48)),('t','#e25444>#b83438',[196,30,176,56,166,98,130,142,90,166,44,172,60,200,196,200]),('l','#fff0b8',[145,25,178,60,178,80,160,120,120,150,90,164,18,170,18,132,60,130,110,110,140,70]),('l','#f7b0a4',[136,138,175,172],[178,75,190,108])]),
61:dict(nome='duas meninas',t='#a05c40',l=PELE,o='#ea4458',a=[('t',VINHO,[12,0,64,40]),('t','#a8623a',[10,42,30,20,64,20,95,40,97,88,72,84,40,84,10,88]),('t','#6a4860',[104,14,184,14,184,88,160,82,126,82,104,88]),('l','#d8986a',[30,28,82,48]),('l','#9a7890',[115,28,170,48]),('t','#4a2a20',('e',56,64,19,13),('e',142,64,19,13)),
  ('l',PELE,(56,55)),('l','#eebf98',(142,55)),('l','#eebf98',(112,118),(172,115),(133,166),(155,166)),('l','#80c4e4',(50,105)),('l',AMAR,(55,140)),('t','#4f80c4',[110,84,125,84,142,90,160,84,184,105,176,115,170,160,112,160,120,120,110,110]),('l',BRANCO,(135,92),(152,92),(142,86),(134,178),(155,178)),('l',AMAR,(143,104),(143,115)),('t','#b83440',[26,180,86,196],[118,180,172,196])]),
62:dict(nome='caixa aberta',t='#a4703c',l='#eec48a',o='#c08a4e',a=[('l','#e2b074',(60,120)),('t','#8a5a30',[28,46,98,40,98,90,30,68]),('t','#c08a50>#a06c38',[99,96,128,118,168,102,168,150,99,178]),('o',CORAL,[48,138,150,165])]),
63:dict(nome='bolo',t='#94562e',l='#fbd0d4',o='#e83c50',a=[('t','#5f8cb0',[0,95,38,98,38,150,150,132,165,118,165,95,196,105,196,182,0,182]),('l','#dcebf4',(20,130),(100,155),(100,170)),('l','#fff0cc',(60,107)),('l','#fffaf0',(140,48)),('t','#c8788a',[118,30,160,30,162,60,130,55]),('t','#b02036',[76,26,112,26,118,62,80,64]),('o','#ea3440',[78,28,115,62]),('t','#569a44',[96,14,124,14,124,34,112,36]),('l','#acd880',[96,14,124,36])]),
64:dict(nome='cerca com flores',t='#569a44',l='#fff6e2',o=CORAL,esc=.7,a=[('t','#4a8a5a',[0,98,196,172]),('l','#acd880',[25,65,185,96]),('t','#b04a34',('e',31,67,15,15),('e',73,46,21,20)),('l','#ffc4a0',('e',31,67,15,15)),('ol','#f7a040',('e',31,67,15,15)),('ol','#f0608c',('e',73,46,21,20)),('t','#a83060',('e',73,46,21,20)),('ol','#b48ae0',('e',127,51,17,15)),('t','#7a50a8',('e',127,51,17,15)),('ol','#f06a4c',('e',169,66,14,15)),('t','#b04a34',('e',169,66,14,15)),('tol','#ffdc5a',('e',31,67,4,4),('e',73,46,5.5,5.5),('e',169,66,4,4))]),
65:dict(nome='troféu',t='#c08a2a',l='#fff0b4',o='#f7c844>#e09c26',a=[('x','',(32,50),(152,50)),('t','#a4562f>#80402a',[40,137,145,137,145,196,40,196]),('l','#dc9a6c',[40,140,145,196]),('l','#f9dc8c',(90,165))]),
}

# ------------------------------------------------------------------ empacotador (C): encosta cada bolinha nas vizinhas e nas bordas
C_SRC=r'''
#include <stdlib.h>
#include <math.h>
typedef struct{float s;int i;}No;
static No*H;static long nh,cap;
static void poe(float s,int i){if(nh==cap){cap*=2;H=realloc(H,cap*sizeof(No));}long k=nh++;while(k>0){long p=(k-1)/2;if(H[p].s<=s)break;H[k]=H[p];k=p;}H[k].s=s;H[k].i=i;}
static No tira(void){No t=H[0],u=H[--nh];long k=0;for(;;){long c=2*k+1;if(c>=nh)break;if(c+1<nh&&H[c+1].s<H[c].s)c++;if(H[c].s>=u.s)break;H[k]=H[c];k=c;}H[k]=u;return t;}
/* W,H px; z px por ponto; r raio desejado; par folga até a borda da área; rmin; saída x,y,r */
int empacota(int W,int Hh,float z,const float*r,const float*par,const float*jit,float rmin,float*sai,int max){
 int n=W*Hh,m=0;cap=1<<20;nh=0;H=malloc(cap*sizeof(No));float*a=malloc(n*4),*b=malloc(n*4);const float tol=.10f;
 for(int i=0;i<n;i++){a[i]=par[i];b[i]=9;}
#define NOTA(i) ((a[i]-r[i])+.8f*fminf(b[i]-r[i],3.f)+jit[i])
 for(int i=0;i<n;i++)if(r[i]>0&&a[i]>=r[i]-tol)poe(NOTA(i),i);
 for(int fase=0;fase<2;fase++){
  if(fase){nh=0;for(int i=0;i<n;i++)if(r[i]>0&&a[i]>=rmin)poe(-a[i],i);}
  while(nh&&m<max){No t=tira();int i=t.i;float R=r[i];
   if(!fase){if(a[i]<R-tol)continue;if(t.s>NOTA(i)+1e-4f)continue;}
   else{if(a[i]<rmin)continue;if(-t.s>a[i]+1e-4f){poe(-a[i],i);continue;}R=fminf(a[i],r[i]*1.05f);}
   int x=i%W,y=i/W;sai[m*3]=(x+.5f)/z;sai[m*3+1]=(y+.5f)/z;sai[m*3+2]=R;m++;
   int q=(int)((R+(fase?2.6f:4.4f))*z)+1;
   for(int Y=y-q;Y<=y+q;Y++){if(Y<0||Y>=Hh)continue;for(int X=x-q;X<=x+q;X++){if(X<0||X>=W)continue;int j=Y*W+X;if(r[j]<=0)continue;
     float d=hypotf(X-x,Y-y)/z-R;if(d>=b[j])continue;if(d<a[j]){b[j]=a[j];a[j]=d;}else b[j]=d;
     if(!fase&&a[j]>=r[j]-tol)poe(NOTA(j),j);}}}}
 free(H);free(a);free(b);return m;}
'''
def lib():
    so=TMP+'/empacota.so'
    L=ctypes.CDLL(so); f=np.ctypeslib.ndpointer('f4',flags='C'); L.empacota.argtypes=[ctypes.c_int,ctypes.c_int,ctypes.c_float,f,f,f,ctypes.c_float,f,ctypes.c_int]; return L

hx=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],float) if len(h)==7 else np.array([int(c*2,16) for c in h[1:]],float)
suave=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
FOLHA=None
def celula(d):
    """a célula ampliada 3x: alfa e cor (pré-multiplicada, para não sujar a borda)"""
    global FOLHA
    if FOLHA is None: FOLHA=np.array(Image.open(FONTE).convert('RGBA')).astype('f4')
    c=FOLHA[d//10*196:d//10*196+196,d%10*196:d%10*196+196]; al=c[...,3:]/255; P=np.dstack([c[...,:3]*al,c[...,3]])
    P=np.dstack([np.array(Image.fromarray(P[...,k]).resize((N,N),Image.BICUBIC)) for k in range(4)]); al=np.clip(P[...,3]/255,0,1)
    return al,np.clip(P[...,:3]/np.maximum(al,.02)[...,None],0,255)
def forma(f):
    m=Image.new('L',(N,N)); g=ImageDraw.Draw(m)
    if isinstance(f,tuple) and f[0]=='e': _,x,y,a,b=f; g.ellipse([(x-a)*Z,(y-b)*Z,(x+a)*Z,(y+b)*Z],fill=1)
    elif len(f)==4: g.rectangle([v*Z for v in f],fill=1)
    else: g.polygon([v*Z for v in f],fill=1)
    return np.array(m)>0
def limpa(m,area):
    lb,n=nd.label(m); s=nd.sum(m,lb,np.arange(n+1)); return m&(s[lb]>=area)
YY,XX=np.mgrid[0:N,0:N].astype('f4')/Z
def pinta(d):
    """devolve classe de cada pixel, id da mancha (para as bordas) e a cor"""
    R=D[d]; al,rgb=celula(d); lum=rgb.mean(2); vivo=al>.42
    lar=vivo&(rgb[...,0]>140)&(rgb[...,0]-rgb[...,2]>70); ink=vivo&~lar
    ink=limpa(ink,16); lar=limpa(lar,14)
    livre=~(ink|lar)
    for x0,y0,x1,y1 in R.get('tampa',[]):    # fecha o que o desenho deixou aberto
        m=Image.new('L',(N,N)); ImageDraw.Draw(m).line([v*Z for v in(x0,y0,x1,y1)],fill=1,width=4); livre&=~(np.array(m)>0)
    lb,n=nd.label(livre); b=set(np.r_[lb[0],lb[-1],lb[:,0],lb[:,-1]].tolist())-{0}; aberto=np.isin(lb,list(b))
    dentro=~(ink|lar)&~aberto
    if R.get('tampa'):                       # a própria tampa pertence à área que ela fechou
        t=~(ink|lar)&~livre; dentro|=t; lb[t]=0; i=nd.distance_transform_edt(lb==0,return_distances=False,return_indices=True); q=lb[i[0],i[1]]; lb[t]=q[t]
    cl=np.where(ink,TINTA,np.where(lar,COR,np.where(dentro,CLARO,FORA)))
    li,_=nd.label(ink,np.ones((3,3))); lo,_=nd.label(lar,np.ones((3,3))); rot={'t':li,'o':lo,'l':lb,'x':lb,'f':lb,'X':lb}; cod={'t':TINTA,'o':COR,'l':CLARO}
    out=np.zeros((N,N,3)); op=np.zeros((N,N),int); tocado=np.zeros((N,N),bool); k=0
    def cor(c,m):
        if '>' not in c: return hx(c)
        a,b=c.split('>'); y=YY[m]; g=((y-y.min())/max(1,y.max()-y.min()))[:,None]; return hx(a)*(1-g)+hx(b)*g
    acoes=[(c,R[c] if c in R else '#e4a24a',) for c in 'tol']+R['a']
    for A in acoes:
        k+=1; cam,c,fs=A[0],A[1],A[2:]
        for f in fs or [None]:
            for u in cam:
                if f is None: m=cl==cod[u]
                elif isinstance(f,tuple) and len(f)==2:
                    r=rot[u]; x,y=int(f[0]*Z),int(f[1]*Z); v=r[y,x]
                    if v==0 or (u in 'lx' and cl[y,x]!=CLARO):   # caiu em cima do traço: pega a área mais perto
                        ok=(r>0)&(cl==(CLARO if u in 'lx' else cod[u])); w=np.where(ok,np.hypot(XX-f[0],YY-f[1]),1e9); q=w.argmin()
                        if w.flat[q]>9: print(f'  aviso: {d} ponto {f} de {A[:2]} não achou área'); continue
                        v=r.flat[q]
                    m=(r==v)&(cl==(CLARO if u in 'lx' else cod[u]))
                else:
                    m=forma(f)
                    if u=='f': m&=cl==FORA
                    elif u=='x': m&=cl==CLARO
                    elif u!='X': m&=cl==cod[u]
                if not m.any(): continue
                if u in 'xX': cl[m]=FORA; continue
                if u=='f': cl[m]=CLARO
                out[m]=cor(c,m); op[m]=k
                if f is not None: tocado|=m
    # cor de cada área clara: variação leve entre pedras, panos...
    rs=np.random.RandomState(500+d)
    if R.get('varia'):
        v=1+R['varia']*(rs.rand(n+2)*2-1); m=cl==CLARO; out[m]*=v[lb[m]][:,None]
    # frestas claras sem receita: brilho da cor vizinha
    dt=nd.distance_transform_edt(cl==CLARO)/Z; mx=nd.maximum(dt,lb,np.arange(n+1)); fresta=(cl==CLARO)&(mx[lb]<1.5)&~tocado
    if fresta.any():
        i=nd.distance_transform_edt(~((cl==TINTA)|(cl==COR)),return_distances=False,return_indices=True); viz=out[i[0],i[1]]; out[fresta]=(viz*.45+np.array([255,246,226])*.55)[fresta]
    return cl,op,out
def ruido(s,seed):
    r=np.random.RandomState(seed).rand(int(196/s)+3,int(196/s)+3); return nd.map_coordinates(r,[YY/s,XX/s],order=3)
def camadas(d):
    """cor final, folga até a borda, meia largura do traço, normal"""
    cl,op,out=pinta(d); R=D[d]; esc=R.get('esc',.56)
    cid=cl*100+op*(cl!=FORA)
    bd=np.zeros((N,N),bool); bd[:,1:]|=cid[:,1:]!=cid[:,:-1]; bd[1:]|=cid[1:]!=cid[:-1]; bd[0]=bd[-1]=bd[:,0]=bd[:,-1]=True
    par=(nd.distance_transform_edt(~bd)/Z).astype('f4')
    meia=np.zeros((N,N),'f4')
    for c in(TINTA,COR,CLARO): m=cl==c; w=nd.maximum_filter(np.where(m,par,0),size=11); meia[m]=w[m]
    fig=cl!=FORA; dt=nd.distance_transform_edt(np.pad(fig,1))[1:-1,1:-1]/Z
    alt=nd.gaussian_filter(np.minimum(dt,16.),5*Z/2)*1.; gy,gx=np.gradient(alt,1/Z); m=np.hypot(gx,gy)+1e-6; k=np.minimum(m*1.6,.95)/m; nx,ny=-gx*k,-gy*k
    luz=-(nx*.62+ny*.72); glob=1-(XX+YY)/196
    man=ruido(38,40+d)*.6+ruido(11,90+d)*.4-.5
    rgb=out*(1+.10*luz+.05*glob-.12*man)[...,None]
    # tinta: contorno escuro, miolo em tom médio com volume
    ti=cl==TINTA; dti=nd.distance_transform_edt(ti)/Z; larg=np.where(ti,nd.maximum_filter(dti,size=13),0)
    miolo=suave(dti,.9,2.4)*suave(larg,1.9,3.4)
    dti2=nd.gaussian_filter(np.minimum(dti,12.),4); gy,gx=np.gradient(dti2,1/Z); vol=(gx*.62+gy*.72)
    corpo=out*(1+.30*np.clip(vol,-1,1)+.16*luz+.12*glob-.16*man)[...,None]
    tr=out*esc; lt=tr.mean(2)
    piso=np.where(nd.distance_transform_edt(fig)/Z<3.2,72.,34.); tr=tr*np.maximum(1,piso/np.maximum(lt,1))[...,None]; tr=np.minimum(tr,np.maximum(out,tr*.0+34))
    rgb[ti]=(tr*(1-miolo[...,None])+corpo*miolo[...,None])[ti]
    return dict(cl=cl,rgb=np.clip(rgb,0,255),par=par,meia=meia,nx=nx,ny=ny)
def raios(M,q,g):
    """raio desejado em cada ponto; q = escala do desenho, g = 0 fina, 1 grande"""
    cl,par,h=M['cl'],M['par'],M['meia']
    r0=np.select([cl==TINTA,cl==COR],[.70,.86],.95)*q; rmax=np.select([cl==TINTA,cl==COR],[1.42,1.42],1.48)*q; piso=.52*max(1,q) if not g else .80*max(1,q/1.6)
    r=np.minimum(r0+.42*np.maximum(0,par-r0),rmax)
    r=np.where(h<1.75*r0,np.clip(h,piso,None),np.where(h<2.5*r0,np.clip(h/2,piso,None),r))
    r=np.where((cl==FORA),0,r)
    # traço mais fino que a bolinha: ela fica no eixo e transborda um pouco
    fino=(h<piso)&(cl!=FORA); eixo=par>=h-.12; pp=np.where(fino,np.where(eixo&(h>.30),r,0),par)
    return r.astype('f4'),pp.astype('f4')
def pontos(M,q,g,L,seed):
    r,par=raios(M,q,g); jit=(np.random.RandomState(seed).rand(N,N)*(.10+.5*suave(par,1.4,3.))).astype('f4'); sai=np.zeros((30000,3),'f4')
    n=L.empacota(N,N,Z,np.ascontiguousarray(r),np.ascontiguousarray(par),jit,(.50 if not g else .74)*max(1,q if not g else q/1.5),sai,30000); return sai[:n]
DT=np.dtype([('x','<i2'),('y','<i2'),('c','u1',3),('r','u1'),('t','u1'),('k','u1'),('n','i1',2)])
ALVO=((2750,.92,1.32),(1180,1.35,2.2))      # alvo de bolinhas, menor e maior escala
def faz(d):
    L=lib(); M=camadas(d); sai=[]
    for g,(alvo,qa,qb) in enumerate(ALVO):
        q=1. if not g else 1.6
        for it in range(3):
            P=pontos(M,q,g,L,d); n=len(P); q2=float(np.clip(q*(n/alvo)**.55,qa,qb))
            if abs(q2-q)<.012: break
            if it<2: q=q2
        i=np.clip((P[:,1]*Z).astype(int),0,N-1),np.clip((P[:,0]*Z).astype(int),0,N-1)
        o=np.zeros(len(P),DT); o['x']=np.rint((P[:,0]-98)*16); o['y']=np.rint((P[:,1]-98)*16); o['c']=np.rint(np.clip(M['rgb'][i]*(1+.045*np.random.RandomState(d+7).randn(len(P),1)),0,255)); c=M['cl'][i]
        o['r']=np.rint(P[:,2]*np.where(c==TINTA,.97,.94)*50); o['t']=np.select([c==TINTA,c==COR],[0,1],2); o['k']=d; o['n'][:,0]=np.rint(M['nx'][i]*127); o['n'][:,1]=np.rint(M['ny'][i]*127)
        sai.append(o[np.random.RandomState(d).permutation(len(o))])
    return d,sai
def folha(pts,fundo,cel=216,col=10,K=3):
    lin=-(-len(pts)//col); im=Image.new('RGB',(col*cel,lin*cel),fundo); e=cel/200
    for i,p in enumerate(pts):
        c=Image.new('RGB',(cel*K,cel*K),fundo); g=ImageDraw.Draw(c)
        for b in p:
            x,y,r=(b['x']/16*e+cel/2)*K,(b['y']/16*e+cel/2)*K,b['r']/50*K*e; g.ellipse([x-r,y-r,x+r,y+r],fill=tuple(int(v) for v in b['c']))
        im.paste(c.resize((cel,cel),Image.LANCZOS),(i%col*cel,i//col*cel))
    return im
def compila():
    open(TMP+'/empacota.c','w').write(C_SRC); subprocess.check_call(['gcc','-O3','-march=native','-ffast-math','-shared','-fPIC','-o',TMP+'/empacota.so',TMP+'/empacota.c','-lm'])
if __name__=='__main__':
    compila(); quais=[int(v) for v in sys.argv[1:]] or list(range(66))
    with Pool(2) as p: res=dict(p.map(faz,quais,chunksize=1))
    if len(sys.argv)>1:
        dia=folha([res[d][0] for d in quais],'#efe9da',440,4,2); nt=folha([res[d][0] for d in quais],'#101a38',440,4,2); S=Image.new('RGB',(dia.width,dia.height*2)); S.paste(dia,(0,0)); S.paste(nt,(0,dia.height)); S.save(TMP+'/amostra.png'); print({d:[len(v) for v in res[d]] for d in quais}); sys.exit()
    ind={}
    for g,nome in enumerate(('fina','grande')):
        t=np.concatenate([res[d][g] for d in range(66)]); n=[len(res[d][g]) for d in range(66)]; ini=np.r_[0,np.cumsum(n)[:-1]]
        with open(f'{AQUI}/desenhos-{nome}.bin','wb') as f: f.write(np.uint32(len(t)).tobytes()); f.write(t.tobytes())
        ind[nome]=[[int(a),int(b)] for a,b in zip(ini,n)]; print(nome,'total',len(t),'min',min(n),'max',max(n),'\n ',n)
    json.dump(ind,open(AQUI+'/indice.json','w'))
    # as folhas saem do arquivo gravado, para provar o formato
    for nome,sufixo in(('fina',''),('grande','-grande')):
        t=np.fromfile(f'{AQUI}/desenhos-{nome}.bin',DT,offset=4); pts=[t[a:a+b] for a,b in ind[nome]]
        base=AQUI if nome=='fina' else TMP
        folha(pts,'#efe9da').save(f'{base}/folha-dia{sufixo}.png'); folha(pts,'#101a38').save(f'{base}/folha-noite{sufixo}.png')
