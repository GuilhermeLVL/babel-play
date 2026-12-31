void main(){
 T=vec2(mt.x-L.x,L.y-mt.y)/L.z;Tf=clamp(mt.z,0.,1.)*(1.-smoothstep(1.7,2.5,length(T*vec2(.75,1.4))));K=O.z>0.?vec3((O.x-L.x)/L.z,(L.y-O.y)/L.z,O.z):vec3(0.,0.,99.);
 /* sutil: `cA` e `cB` são o detalhe que se vê de cada forma (centro, aumento) e a largura do oval em que ela some */
 T=T/cB.z+cB.xy;K.xy=K.xy/cB.z+cB.xy;fundo=r.w;vec4 b=fB();float fundoB=fundo;b.xy=(b.xy-cB.xy)*cB.z;if(cB.w>0.)b.z*=mix(1.,1.-smoothstep(.40,1.04,length(b.xy/vec2(cB.w,.80))),sutil);
 T=((T-cB.xy)*cB.z)/saida/cA.z+cA.xy;K.xy=((K.xy-cB.xy)*cB.z)/saida/cA.z+cA.xy;
#ifdef fB
 vec4 a=b;
#else
 fundo=r.w;vec4 a=fA();a.xy=(a.xy-cA.xy)*cA.z;if(cA.w>0.)a.z*=mix(1.,1.-smoothstep(.40,1.04,length(a.xy/vec2(cA.w,.80))),sutil);a.xy*=saida;
#endif
 T=(T-cA.xy)*cA.z*saida;K.xy=(K.xy-cA.xy)*cA.z*saida;float lx=a.x*.5+.5,q=J==3?e*2.1-clamp((a.x+1.9)/3.8,0.,1.)*1.0-r.z*.10:J==7?e*1.9-r.z*.85:J==8?e*1.75-r.z*.7:e*1.55-r.z*.35-lx*.20;
 q=clamp(q,0.,1.);q=q*q*q*(q*(q*6.-15.)+10.);vec4 p=mix(a,b,q);fundo=mix(fundo,fundoB,q);float s=sin(q*3.14159);vec2 u=p.xy*2.3;
 vec2 fl=vec2(sin(u.y*2.1+t*.9)+sin(u.y*4.3-u.x*1.7+1.3)*.5,cos(u.x*1.9-t*.7)+cos(u.x*3.7+u.y*2.3)*.5);
 if(J==0)p.xy+=fl*s*(.10+.26*r.w);
 else if(J==1){float g1=s*(2.6-.9*min(length(p.xy),1.6))*(.7+.5*r.w);p.xy=mat2(cos(g1),sin(g1),-sin(g1),cos(g1))*p.xy*(1.-.25*s*r.w);}
 else if(J==2){p.y-=s*(.12+.75*r.w*r.w);p.x+=fl.x*s*.16*r.w;}
 else if(J==3){p.x+=s*(.10+.45*r.w*r.w);p.y+=fl.y*s*.07;}
 else if(J==4){vec2 dr=normalize(p.xy+vec2(r.x-.5,r.y-.5)*.6);p.xy+=dr*s*(.12+.75*r.w*r.w);}
 else if(J==5){p.y+=sin(p.x*5.-e*11.)*s*.24*(.4+r.w);p.xy+=fl*s*.05;}
 else if(J==6){/* a folha vira: tem espessura e um lado chega mais perto, sem emenda no meio */
  float g1=q*3.14159,f=abs(cos(g1)),x0=p.x;p.y*=1.+sin(g1)*x0*.16;p.x=x0*mix(1.,f,.90)+(r.x-.5)*s*.42;p.xy+=fl*s*(.03+.14*r.w);p.z*=.55+.45*f;}
 else if(J==7){p.y=q<.5?mix(a.y,-.75,s):mix(b.y,.95,s);p.x=mix(a.x,b.x,step(.5,q))+s*.05;p.z*=1.-exp(-sq((q-.5)*9.));}
 else if(J==8){vec2 z=p.xy;for(int i=0;i<4;i++)z+=normalize(ceu(z))*s*.15*(.4+r.w);p.xy=z;p.w=mix(p.w,r.y<.6?2.:1.,s*step(.4,r.z));}
 float k=0.;if(pu>0.&&pu<1.){float z=1.-pu,le=length(p.xy);vec2 dr=p.xy/(le+.001);
  if(Q==1){p.xy+=dr*r.w*r.w*r.w*.75*sin(pu*3.14159)*vec2(1.,.8);k=z*step(.45,r.w);}
  else if(Q==2){float f=exp(-sq((le-pu*2.1)*5.));p.xy+=dr*f*.15;k=f*1.2;}
  else if(Q==3){k=smoothstep(0.,.18,pu*2.8-.8-p.y)*z*1.4;}
  else if(Q==4){p.xy*=1.+.55*pow(max(0.,1.-pu*4.),2.)-.07*sin(min(pu*4.,1.)*3.14159);k=z*step(.2,pu);}
  else if(Q==5){p.x+=sin(pu*34.)*z*z*.05;p.y-=sin(pu*3.14159)*r.w*r.w*r.w*.55;p.z*=1.-.55*sin(pu*3.14159);}
  else if(Q==6){p.x+=sin(pu*22.)*z*z*.09;}
  if(Q<5){k=clamp(k,0.,1.);p.w=mix(p.w,1.,step(r.y,k));p.z*=1.+.7*k;}}

 /* OS ATOS: de tempos em tempos a forma faz alguma coisa. V = (qual, quanto já foi, para que lado, força). Todos começam e acabam em nada. */
 if(V.x>.5){float v=V.y,z=sin(v*3.14159),le=length(p.xy),ka=0.;
  if(V.x<1.5){float c=exp(-sq((p.x-mix(-3.4,3.4,v)*V.z)*1.5));p.xy+=(vec2(.34*V.z,.17)*(.2+r.w*r.w)+fl*.11)*c*V.w;p.z*=1.+.9*c;}
  else if(V.x<2.5){float c=exp(-sq((le-v*2.4)*4.))*smoothstep(0.,.14,v)*(1.-smoothstep(.78,1.,v));p.xy+=p.xy/(le+.001)*c*.17*V.w;p.z*=1.+1.4*c;ka=c*.8;}
  else if(V.x<3.5){float c=z*z*V.w,g1=c*(1.+.7*r.w)*V.z*(1.6-min(le,1.4));p.xy=mat2(cos(g1),sin(g1),-sin(g1),cos(g1))*p.xy*(1.+c*(.04+.75*r.w*r.w*r.w));}
  else if(V.x<4.5){vec2 h=vec2(mix(-2.7,2.7,v)*V.z,.40*sin(v*7.+V.z)),dc=h-p.xy;float c=exp(-dot(dc,dc)*6.);p.xy+=dc*c*.85*r.w*V.w;p.z*=1.+2.4*c;ka=c;
   if(r.w>.986&&V.w>.5){p.xy=h-vec2(V.z*r.x*.75,.40*(sin(v*7.+V.z)-sin((v-r.x*.14)*7.+V.z)))+(vec2(r.y,r.z)-.5)*(.012+.05*r.x);p.z=(1.-r.x)*1.5*z;p.w=r.z<.4?0.:1.;}}
  else if(V.x<5.5){p.xy+=fl*z*(.09+.46*r.w)*V.w;p.z*=1.-.22*z;}
  else if(V.x<6.5){float g1=v*v*(3.-2.*v)*6.2831853*V.z,c=cos(g1);p.y*=1.+sin(g1)*p.x*.20;p.x=p.x*mix(1.,c,V.w)+(r.x-.5)*abs(sin(g1))*.30*V.w;p.z*=.62+.38*abs(c);}
  else if(V.x<7.5){float c=exp(-sq((p.x*.8+p.y*.6-mix(-2.8,2.8,v)*V.z)*3.));p.z*=1.+2.1*c;ka=c*.6;}
  else{float u2=clamp((v-r.y*.42)/.58,0.,1.);float d2=u2<.5?-(u2*2.)*(u2*2.)*1.5:(1.-smoothstep(.5,1.,u2))*1.3;p.y+=d2*V.w;p.z*=1.-.95*sin(u2*3.14159)*V.w;}
  p.w=mix(p.w,1.,step(r.y,ka*V.w));}
 /* A CHEGADA: os grãos vêm soltos da tela inteira, em redemoinho, e acham o lugar. */
 if(nasce<1.){float w=clamp(nasce*1.7-r.z*.7,0.,1.);w=1.-pow(1.-w,3.);float g1=(1.-w)*(1.6+r.w);vec2 i0=vec2((r.y*2.-1.)*2.8,(r.w*2.-1.)*1.7);p.xy=mix(mat2(cos(g1),sin(g1),-sin(g1),cos(g1))*i0,p.xy,w);p.z=mix(.30*r.x,p.z,w)*smoothstep(0.,.22,nasce);}
 vec2 px=L.xy+vec2(p.x,-p.y)*L.z+I*(fundo-.38)*L.z*.11;
 float ac2=0.;
 /* fora da forma, o toque solta uma onda leve que corre pela tela */
 if(O.z>0.&&O.z<1.2){vec2 d3=px-O.xy;float l=length(d3),c=exp(-sq((l-O.z*760.)/80.))*(1.-O.z/1.2);px+=d3/(l+1.)*c*24.*(.35+r.w);p.z*=1.+1.2*c;ac2=c;}
 p.w=mix(p.w,1.,step(r.x,ac2)*step(p.w,.99));
 float bx=(1.-smoothstep(B.x*.86,B.x*1.02,abs(px.x-L.x)))*(1.-smoothstep(B.y*.94,B.y*1.10,abs(px.y-L.y)));
 bx=mix(1.,bx,smoothstep(.55,1.,nasce));
 gl_Position=vec4(px/R*vec2(2,-2)+vec2(-1,1),0,1);gl_PointSize=D*(claro>.5?1.15:1.)*(.95+.55*r.w*r.w);
 float o=clamp(p.z,0.,1.5)*clamp(L.w,.12,1.)*bx*op*(1.-s*.25);cor=vec4(p.w<=1.?mix(ink,ac,p.w):mix(ac,ra,min(p.w-1.,1.)),o*(claro>.5?.78:.60));}
