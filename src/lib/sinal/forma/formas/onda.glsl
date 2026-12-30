float bal=.022*sin(t*.55)+T.y*.12*Tf;
if(d>.90){float k=floor(c*9.),x=(a*2.-1.)*1.95;float y=-.50-k*.030+(.050-.003*k)*sin(x*(3.+k*.22)-t*(.7+.05*k)+k*1.3)+bal;return vec4(x,y+fract(d*77.)*.004,(.62-.045*k)*(1.-smoothstep(1.2,1.95,abs(x))),step(fract(d*31.),.6)*2.);}
if(d>.865){float k=floor(c*12.),x=(a*2.-1.)*.42;float ht=.34*(1.-pow(abs(x)/.42,.72))-.03*step(.0,sin(x*60.))*step(abs(x),.12)*.0;float y=b*ht;float nev=smoothstep(.19,.21,y+.018*sin(x*70.));
 return vec4(1.22+x,-.42+y,(.16+nev*.70+.6*smoothstep(ht-.012,ht,y))*smoothstep(-.02,.05,y+.04),nev>.5?0.:2.);}
if(d>.82){float v=fract(b+t*(.10+.16*c)),an=a*2.6-.5;vec2 p=vec2(.78+cos(an)*(.05+v*.42),.26+sin(an)*(.05+v*.22)-v*v*.62);return vec4(p,(1.-v)*.75,0.);}
float k=floor(b*46.)/46.,u=a;float th=mix(3.72,-1.15,u),s=(th+1.15)/4.87;float ro=.215+.66*pow(s,1.18);ro*=1.-.60*k*pow(s,.42);
vec2 e1=vec2(cos(th),sin(th));vec2 p=vec2(.40,.115+bal)+e1*ro*vec2(1.62,.86);
float cr=1.-smoothstep(.30,.62,s);float ga=pow(abs(sin(th*13.+t*.5+k*2.)),2.4);
if(c>.55)p+=e1*vec2(1.62,.86)*cr*(.028+.095*ga)*(c-.55)*2.2*(.55+.45*sin(k*40.+th*30.))-vec2(0.,cr*ga*.05*(c-.55)*2.);
p.y-=smoothstep(.66,1.,s)*(.42-.10*k);p.x-=smoothstep(.72,1.,s)*(.22-.30*k);p.y=max(p.y,-.60+.03*sin(p.x*4.-t));p+=vec2(0.,vz*.03*sin(th*8.-t*6.));
float co=.5+.5*sin(k*31.+th*2.2+s*5.);float fl=.5+.5*sin(th*7.+t*1.6+k*9.);
float esp=c>.55?cr:0.;return vec4(p+n*.0016,(.20+.62*co*co*(.4+.6*fl)+esp*.42+.5*exp(-k*26.))*(1.-smoothstep(.90,1.,s))*(1.-smoothstep(-.42,-.62,p.y)*.7),(esp>.35||co>.86)?0.:2.);
