/* A Noite Estrelada: cada grão desliza pela pincelada em que mora, no sentido do redemoinho. O cipreste balança e a vila acende as janelas. */
if(mapa<.008){fundo=.75-.3*smoothstep(-.7,-.2,q.y);float ar=smoothstep(-.6,.6,q.y)*step(q.x,-.1);q.x+=.012*sin(t*.7+q.y*4.)*ar;return vec4(q,W.w*(co==1.?.7+.6*sin(t*(.5+c)+a*40.):.9),co);}
fundo=.2;float an=(mapa*63.-1.)/62.*P,f=fract(c+t*(.050+.03*d)*(1.+vz*1.5));vec2 v=vec2(cos(an),sin(an));q+=v*(f-.5)*(.050+.05*vz);
float s=sin(f*3.14159);return vec4(q,W.w*(.25+1.05*s)*(co==1.?1.+.25*sin(t*1.1+q.x*5.):1.),co);
