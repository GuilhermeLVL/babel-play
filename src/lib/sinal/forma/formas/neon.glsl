/* O beco de noite: a câmera respira para dentro dele, os letreiros zumbem e falham, e o chão molhado treme com a luz. */
vec2 V=vec2(0.,-.146);float l=length((q-V)*vec2(.7,1.));fundo=clamp(l*.95,.05,1.);q=V+(q-V)*(1.+.025*sin(t*.22)+vz*.02);
if(mapa>.8){float k=floor(q.x*4.2+.5),z=sin(t*(1.1+.3*k)+k*2.7),fa=1.-.75*step(.93,sin(t*2.7+k*4.1))*step(0.,sin(t*47.));if(d>.80){float h=b*P;q+=vec2(cos(h),sin(h))*.050*c;return vec4(q,W.w*.42*fa,co);}return vec4(q,W.w*(1.15+.18*z+vz*.7)*fa,co);}
if(mapa>.3){q.x+=(.014*sin(q.y*70.-t*2.4)+.006*sin(q.y*31.+t*1.7))*(1.+vz);return vec4(q,W.w*(.85+.45*sin(q.y*60.-t*2.2)),co);}
return vec4(q,W.w*(.86+.10*sin(t*.7+q.x*2.)),co);
