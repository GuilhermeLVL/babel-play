float s=a*P,s2=s+t*.10;vec3 p=vec3(sin(s2)+2.*sin(2.*s2),cos(s2)-2.*cos(2.*s2),-sin(3.*s2))*.215;
p=ry(p,t*.17);p=rx(p,.12);p.x*=1.25;float h=b*P;float halo=step(.62,c);float ra=halo>.5?.016+.15*pow((c-.62)/.38,2.2):.0115*sqrt(c/.62);
p.xy+=vec2(cos(h),sin(h))*ra;float pi_=.84+.16*sin(t*13.+floor(s*1.5))*step(.93,fract(sin(floor(t*1.3)+floor(s*.96))*43.7));
float br=(halo>.5?.16*(1.-(c-.62)/.40):.82+.3*(1.-c/.62))*pi_*(.62+.5*smoothstep(-.2,.2,p.z))*(1.+vz*.4);
float y=p.y+.16;if(d>.74){y=-.60-(y+.48)*.26;float on=sin(y*70.+t*1.4)*.030+sin(y*31.-t)*.02;p.x+=on*(1.+(-.55-y)*4.);br*=.42*smoothstep(-.80,-.56,y);p.x+=(fract(d*51.)-.5)*.03;}
return vec4(p.x,y,br,1.+smoothstep(.25,.75,.5+.5*sin(s*1.+t*.3)));
