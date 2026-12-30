vec2 A0=vec2(-1.45,.34);float cx=1.02;
if(c<.70){float v=pow(a,.72),u=b*2.-1.;float filme=sin(u*13.+sin(t*.9)*3.)*sin(u*31.-t*1.7)+sin(u*5.+t*.6);
 float ra=.35+.65*smoothstep(-.6,1.4,filme);vec2 fimP=vec2(cx+u*.05,-.02+u*.47);vec2 p=mix(A0,fimP,v);
 float po=sin(p.x*9.+t*.5+sin(p.y*13.-t*.4)*1.6)*sin(p.y*17.+t*.35);p+=vec2(0.,n*.006*v);
 return vec4(p,ra*(.62*pow(1.-v,1.2)+.13+.16*max(po,0.))*(1.+vz*.5),step(d,.30+.25*ra));}
if(c<.965){float X=a*2.-1.,Y=b*2.-1.;float s1=sin(X*2.6+t*.35)*.25+sin(X*6.-t*.5)*.08;float ceu=smoothstep(-.02,.02,Y-s1);
 float sol=exp(-(sq(X*.62-.25)+sq(Y-.38-.05*sin(t*.3)))*26.);float bo=max(smoothstep(.97,1.,abs(X)),smoothstep(.965,1.,abs(Y)));
 float per=1.+.10*X;return vec4(cx+X*.40,-.02+Y*.49*per,(ceu>.5?.12+sol*1.3:.26+.34*(1.-smoothstep(0.,.9,s1-Y)))+bo*.6,ceu>.5?step(d,sol*1.6):step(d,.25));}
float an=b*P,rr=a*a*.05;return vec4(A0+vec2(cos(an),sin(an))*rr,.5*(1.-a),step(d,.3));
