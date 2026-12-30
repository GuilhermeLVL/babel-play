float K=22.,k=floor(a*K),fa=fract(k/K+t*.026-T.x*.16*Tf+giro*.12);float ph=3.14159*(.045+.91*smoothstep(.20,.80,fa));
float u=b,v=c;bool tx=d<.42;if(tx){float li=floor(c*9.);v=(li+1.2)/10.4;float ff=fract(b*1.);u=.16+.70*ff*(.72+.28*sin(li*2.3+k));}
else if(d<.60){if(d<.51)u=1.;else v=step(.5,c);}
float be=sin(ph)*.62*(fa<.5?1.:1.);float q=ph+(u*u)*be*(1.+vz*.4)*.55*(cos(ph)>=0.?1.:1.);
float U=u*.86;vec3 p=vec3(0.);float qm=ph+u*be*.36;p.x=cos(qm)*U*1.05;p.y=sin(qm)*U*.78-.30;p.z=(v-.5)*.94;
p=ry(p,-.42+.06*sin(t*.2));p=rx(p,.46);float vivo=smoothstep(.0,.10,fa)*(1.-smoothstep(.90,1.,fa));
float br=tx?.62:d<.60?.62:.085;float meio=sin(ph);return vec4(p.x*1.12,p.y+.06+n*.0016,br*vivo*(.42+.58*meio+.25*smoothstep(.4,.0,meio)),tx?step(fract(d*77.),.65):0.);
