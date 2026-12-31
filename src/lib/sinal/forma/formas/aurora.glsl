/* A aurora sobre a serra: duas cortinas de raios que andam, a beira de baixo mais acesa, o lago devolvendo a luz e as estrelas atrás. */
float x=(a*2.-1.)*1.95,lar=smoothstep(1.95,1.0,abs(x));
if(d>.984){fundo=.02;float s=pow(.5+.5*sin(t*(.6+c)+b*90.),3.);return vec4(x,-.05+.78*b,(.25+.9*s)*(.3+c)*lar,0.);}
if(d>.82){fundo=.62;float s1=x*.62+.31,s2=x*1.55+.12,s3=x*4.3+.7,r1=abs(fract(s1)-.5)*2.,r2=abs(fract(s2)-.5)*2.,r3=abs(fract(s3)-.5)*2.,r4=abs(fract(x*11.3)-.5)*2.;
float se=-.66+.17*r1+.12*r2+.045*r3+.016*r4,de=(step(.5,fract(s1))*2.-1.)*.55+(step(.5,fract(s2))*2.-1.)*.45+(step(.5,fract(s3))*2.-1.)*.30,pr=c*(se+.645);
float lu=smoothstep(-.2,.9,de+(b-.5)*.9);return vec4(x+pr*.22*(b-.5),se-pr,(c<.05?1.2:.06+1.05*lu*(1.-.75*c))*lar,step(b,.12));}
float k=step(.62,b),q0=fract(b*7.),an=x*1.05+k*2.6,X=x+.20*sin(an*1.9+t*.13+k);float r0=X*12.+sin(X*2.7+t*.19)*2.8+t*.30+k*2.;X+=.040*sin(r0)+.0055*sin(X*52.+t*.6+sin(X*9.)*2.);
float ra1=pow(.5+.5*cos(r0+3.14),1.5),fi=.5+.5*sin(X*47.+sin(X*13.)*2.+t*.5),pe=ra1*(.55+.45*fi);
float ba=-.17+k*.22+.15*sin(X*.95+k*1.7+t*.12+.6)+.05*sin(X*2.6-t*.2+k),H=(.36+.50*pe)*(1.-.25*k)*(1.+vz*.6);
float on=exp(-sq((X-mix(-2.6,2.6,fract(t*.040+k*.4)))*1.2)),al=pow(c,1.7),br=((1.-al)*(1.-al)*(.22+1.15*pe)+.5*exp(-al*40.))*(.80+.8*on)*lar*(1.-.30*k);
if(d>.74){fundo=.75;float y0=-.655-.075*q0;return vec4(X+.03*sin(y0*160.+t*1.4),y0,br*.8*(.55+.45*sin(y0*260.-t*1.1)),step(c,.8)+step(.9,c));}
fundo=.10+.12*k;return vec4(X,ba+al*H+n*.004,br*1.7,al>.30+.3*fi?2.:1.);
