void main(){vec4 a=fA(),b=fB();float lx=a.x*.5+.5,q=J==3?e*2.1-clamp((a.x+1.9)/3.8,0.,1.)*1.0-r.z*.10:J==7?e*1.9-r.z*.85:J==8?e*1.75-r.z*.7:e*1.55-r.z*.35-lx*.20;
 q=clamp(q,0.,1.);q=q*q*q*(q*(q*6.-15.)+10.);vec4 p=mix(a,b,q);float s=sin(q*3.14159);vec2 u=p.xy*2.3;
 vec2 fl=vec2(sin(u.y*2.1+t*.9)+sin(u.y*4.3-u.x*1.7+1.3)*.5,cos(u.x*1.9-t*.7)+cos(u.x*3.7+u.y*2.3)*.5);
 if(J==0)p.xy+=fl*s*(.10+.26*r.w);
 else if(J==1){float g1=s*(2.6-.9*min(length(p.xy),1.6))*(.7+.5*r.w);p.xy=mat2(cos(g1),sin(g1),-sin(g1),cos(g1))*p.xy*(1.-.25*s*r.w);}
 else if(J==2){p.y-=s*(.12+.75*r.w*r.w);p.x+=fl.x*s*.16*r.w;}
 else if(J==3){p.x+=s*(.10+.45*r.w*r.w);p.y+=fl.y*s*.07;}
 else if(J==4){vec2 dr=normalize(p.xy+vec2(r.x-.5,r.y-.5)*.6);p.xy+=dr*s*(.12+.75*r.w*r.w);}
 else if(J==5){p.y+=sin(p.x*5.-e*11.)*s*.24*(.4+r.w);p.xy+=fl*s*.05;}
 else if(J==6){float f=abs(cos(q*3.14159));p.x*=mix(1.,f,.96);p.y+=s*.10*sign(p.x)*r.w;}
 else if(J==7){p.y=q<.5?mix(a.y,-.75,s):mix(b.y,.95,s);p.x=mix(a.x,b.x,step(.5,q))+s*.05;}
 else if(J==8){vec2 z=p.xy;for(int i=0;i<4;i++)z+=normalize(ceu(z))*s*.15*(.4+r.w);p.xy=z;p.w=mix(p.w,r.y<.6?2.:1.,s*step(.4,r.z));}
 float k=0.;if(pu>0.&&pu<1.){float z=1.-pu,le=length(p.xy);vec2 dr=p.xy/(le+.001);
  if(Q==1){p.xy+=dr*r.w*r.w*r.w*.75*sin(pu*3.14159)*vec2(1.,.8);k=z*step(.45,r.w);}
  else if(Q==2){float f=exp(-sq((le-pu*2.1)*5.));p.xy+=dr*f*.15;k=f*1.2;}
  else if(Q==3){k=smoothstep(0.,.18,pu*2.8-.8-p.y)*z*1.4;}
  else if(Q==4){p.xy*=1.+.55*pow(max(0.,1.-pu*4.),2.)-.07*sin(min(pu*4.,1.)*3.14159);k=z*step(.2,pu);}
  else if(Q==5){p.x+=sin(pu*34.)*z*z*.05;p.y-=sin(pu*3.14159)*r.w*r.w*r.w*.55;p.z*=1.-.55*sin(pu*3.14159);}
  else if(Q==6){p.x+=sin(pu*22.)*z*z*.09;}
  if(Q<5){k=clamp(k,0.,1.);p.w=mix(p.w,1.,step(r.y,k));p.z*=1.+.7*k;}}
 vec2 px=L.xy+vec2(p.x,-p.y)*L.z;vec2 dm=px-mao.xy;float f=exp(-dot(dm,dm)/(95.*95.))*mao.z;px+=dm/(length(dm)+1.)*f*(12.+24.*r.w)+vec2(-dm.y,dm.x)*f*.10;
 float bx=(1.-smoothstep(B.x*.86,B.x*1.02,abs(px.x-L.x)))*(1.-smoothstep(B.y*.94,B.y*1.10,abs(px.y-L.y)));
 gl_Position=vec4(px/R*vec2(2,-2)+vec2(-1,1),0,1);gl_PointSize=D*(claro>.5?1.15:1.)*(.95+.55*r.w*r.w);
 float o=clamp(p.z,0.,1.5)*clamp(L.w,.12,1.)*bx*op*(1.-s*.25);cor=vec4(p.w<=1.?mix(ink,ac,p.w):mix(ac,ra,min(p.w-1.,1.)),o*(claro>.5?.78:.60));}
