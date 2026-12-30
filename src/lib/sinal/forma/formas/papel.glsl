float x=(a*2.-1.)*1.62,th=x*13.5+t*.0;float e1=.5+.5*sin(x*3.7+1.+t*.10),e2=.5+.5*sin(x*8.3+2.-t*.07);
float am=(.095+.26*e1*e1*e2+.05*e2)*(1.+vz*.7);float ph=th+t*.45;
vec2 p=vec2(x+(.125+.050*e1)*sin(ph)+.32*(am)*cos(ph),am*cos(ph)+.035*sin(x*2.+t*.2)+.05*e1);
vec2 dd=vec2(1.+13.5*(.125+.050*e1)*cos(ph)-4.3*am*sin(ph),-13.5*am*sin(ph));float dir=atan(dd.y,dd.x);
float la=.0030+.0215*abs(sin(dir-.62));vec2 pena=vec2(cos(.62),sin(.62));p+=pena*(b*2.-1.)*la;
float hd=mix(fract(t*.075)*2.6-1.3,T.x/1.25,Tf);float mo=exp(-max(0.,hd*1.25-x)*3.2)*step(x,hd*1.25);
if(c>.94){float q=(c-.94)*16.6;p+=vec2(fract(d*31.)-.5,fract(d*77.)-.5)*.16*q*q;return vec4(p,.22*fim(x,1.62),step(d,.5));}
return vec4(p,(.26+.22*abs(b*2.-1.)+mo*.55)*fim(x,1.70),step(d,.10+.85*mo));
