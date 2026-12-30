float k=floor(a*17.),l=fract(a*17.);float q=k*2.399;bool cab=l<.24;float at=cab?0.:pow((l-.24)/.76,1.35)*5.5;float T2=(t-at)*.36+k*3.1;
vec2 p=vec2(1.35*sin(T2*.71+q)+.34*sin(T2*1.9+q*2.),.42*sin(T2*.93+q*1.7)+.19*cos(T2*2.3+q));
float pis=pow(.5+.5*sin((t-at)*1.15-k*.48),3.);p=mix(p,T+vec2(cos(q+t*1.5-at*1.2),sin(q*1.7+t*1.9-at*1.4))*(.17+.13*sin(q*5.)),Tf*.86*(1.-.45*at/5.5));pis=mix(pis,pow(.5+.5*sin((t-at)*2.4),2.),Tf*.8);float an=b*P;
if(cab){float ra=c<.12?.009*sqrt(d):.17*pow(d,1.7)*(.5+.6*pis);return vec4(p+vec2(cos(an),sin(an))*ra,(c<.12?.8:.34*(1.-d)*(1.-d))*(.25+.95*pis)*(1.+vz*.6),c<.12?step(d,.6):1.);}
float f=at/5.5;p+=vec2(cos(an),sin(an))*(.0030+.050*f*f)*sqrt(c)+vec2(0.,-.05*f*f);
return vec4(p,.50*pow(1.-f,1.3)*(.22+.95*pis),step(d,.80-.6*f)+step(.93,d)*2.);
