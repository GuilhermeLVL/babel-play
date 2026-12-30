if(d>.955){float v=fract(b*5.+t*(.10+.12*c)*(1.+vz)),q=floor(b*5.);float x=(a*2.-1.)*.22*(1.+v*2.2)+sin(v*9.+t*1.3+q*2.+a*20.)*.07;return vec4(x,-.25+v*1.05,(1.-v)*(.5+.5*sin(t*9.+a*90.))*1.1,step(c,.7));}
if(d>.80){float k=floor(c*3.),l=b*2.-1.,x=a*2.-1.;float inc=k<1.?.17:k<2.?-.17:0.;float y=-.56+x*inc*(k<2.?1.:0.)-(k<2.?0.:.045)+l*.038*(1.-.15*x*x);float an=pow(.5+.5*sin(l*9.+sin(x*7.+k)*1.4),3.);float br=pow(.5+.5*sin(x*13.+t*.9+k*2.),3.)*exp(-x*x*3.);
 return vec4(x*.62,y,.12+.40*an*(1.-.4*abs(x))+br*.7+.4*smoothstep(.88,1.,abs(l)),br>.25?1.:step(fract(d*77.),.3)*2.);}
float k=floor(c*6.),q=k/5.-.5;float v=fract(b+t*(.42+.10*sin(k*2.))*(1.+vz*.6));float l=a*2.-1.;l=sign(l)*pow(abs(l),.8);float al=(.98-.95*q*q)*(.86+.14*sin(t*1.7+k*1.9)+vz*.2);
float wi=.25*pow(1.-v,.85)*(.35+1.25*sqrt(v+.02));float x=q*.42*(1.-.55*v)+l*wi+sin(v*5.2-t*3.1+k*1.4)*.085*v+sin(v*11.-t*4.7+k)*.030*v;
float bo=abs(l);float ca=pow(.5+.5*sin(l*7.+v*9.-t*3.+k),2.);float br=(.09+.50*ca*(1.-bo)+.50*smoothstep(.80,1.,bo))*pow(1.-v,.75)*(1.-.6*exp(-v*14.));
float ho=(1.-bo)*(1.-v);return vec4(x,-.52+v*al,br*1.15,d<ho*.55?0.:d<.62?1.:mix(1.,2.,smoothstep(.2,.8,v)));
