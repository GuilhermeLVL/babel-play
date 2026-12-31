float ca=fract(t*.035),s=a,id=fract(ca-s),k=3.,gi=t*.02;
if(c>.90){float q=fract(b*3.+t*.20);id=q*.03;s=ca-id;}
float S=s*P;vec2 p=.40*vec2(cos(S),sin(S))+.255*vec2(cos(k*S+.4),-sin(k*S+.4));
vec2 dS=vec2(-.40*sin(S)-.255*k*sin(k*S+.4),.40*cos(S)-.255*k*cos(k*S+.4));vec2 no=normalize(vec2(-dS.y,dS.x));
mat2 G=mat2(cos(gi),sin(gi),-sin(gi),cos(gi));p=G*p;no=G*no;p.x*=1.22;
if(c>.90){float q=id/.03;return vec4(p.x+n*.03*(1.+q),p.y-q*q*.42,(1.-q)*.42,step(a,.35));}
float w3=b*2.-1.;float gr=fract(sin(floor(s*3400.)*12.9+floor(w3*6.)*78.2)*437.5);
float some=smoothstep(.70,.98,id);p+=no*w3*(.0110+.02*some);p.y-=some*some*(.05+.42*c*c);p.x+=some*n*.03;
float cab=exp(-id*34.);return vec4(p,(.06+.42*step(.50,gr)*(1.-.5*w3*w3))*(1.-some)*(1.-.35*id)+some*(1.-some)*.35+cab*.35,step(d,cab*.95+.08));
