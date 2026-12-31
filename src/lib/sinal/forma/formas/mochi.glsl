/* A mesa de chá: o vapor sobe da xícara, o galho de cerejeira balança e solta uma pétala ou outra. */
if(mapa>.75){fundo=.55;float h=clamp((q.y-.18)/.55,0.,1.),f=fract(t*.22+c);q.x+=.045*sin(q.y*8.-t*1.3)*h;q.y+=(f-.5)*.07;return vec4(q,W.w*(.35+1.0*sin(f*3.14159))*(1.-.25*h),co);}
if(mapa>.2){fundo=.75;if(d>.972&&co>1.5){float k=floor(c*7.),f=fract(t*.055+k*.377);q=vec2(-1.0+k*.30+.45*f+.06*sin(f*11.+k),.55-1.25*f)+vec2(cos(a*P)*.020,sin(a*P)*.012*(1.+.6*sin(f*17.)))*sqrt(b);return vec4(q,sin(f*3.14159)*1.1,2.);}
q=giraEm(q,vec2(-1.22,-.33),.020*sin(t*.7)+.008*sin(t*1.7+q.x*3.));return vec4(q,W.w*(.94+.14*sin(q.x*6.-t)),co);}
fundo=.42;float m=exp(-sq((q.x+.02)*2.4))*max(0.,q.y+.52);q.y+=m*(.030*sin(t*1.1)+vz*.18);return vec4(q,W.w*(.93+.20*exp(-sq((q.x*.8+q.y-sin(t*.35)*1.5)*3.))),co);
