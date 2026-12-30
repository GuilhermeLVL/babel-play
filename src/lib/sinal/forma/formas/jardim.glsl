float j=floor(c*7.),q=j/6.;float np=6.+floor(q*7.);float k=floor(a*np),l=fract(a*np)*2.-1.;float u=pow(b,.62);
float ab=.5+.5*sin(t*.28)*.8+vz*.25+.75*Tf*exp(-dot(T,T)*1.1)+.8*impulso(2.2);float op=mix(1.36,.12,q*(.60+.40*ab));
float ang=(k+mod(j,2.)*.5+j*.21)*P/np+t*.035;float L=mix(.20,.80,pow(q,.85));
float la=(.62*P/np)*pow(sin(3.1416*pow(u,1.25)*.94+.05),.75);float an2=ang+la*l*(.95-.25*u);
float cu=op-u*u*.55+.10*l*l;float R=L*u*cos(cu)+.02,z=L*u*sin(cu);
vec3 p=vec3(cos(an2)*R,z-.20,sin(an2)*R);p=ry(p,giro);p=rx(p,.80+.06*sin(t*.2)-T.y*.22*Tf);p.x+=p.y*T.x*.20*Tf;p.x*=1.12;
float bo=smoothstep(.80,1.,abs(l)),ve=exp(-abs(l)*16.)*.35+.18*pow(.5+.5*sin(l*24.),3.);
float br=(.10+.62*bo+ve+smoothstep(.90,1.,u)*.4)*(.45+.55*u);
return vec4(p.xy+n*.002,br*(1.-.30*q),q<.34?step(d,.85):1.+step(d,.30+.55*u)*(q<.7?.75:1.));
