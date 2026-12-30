float gi=t*.035+giro,x=0.,y=0.,br=0.,w3=0.;vec2 p;float bri;
if(c<.14){float k=floor(c/.14*5.);float R=k<1.?.70:k<2.?.655:k<3.?.345:k<4.?.315:.105;float an=b*P;p=vec2(cos(an),sin(an))*(R+n*.0035);bri=.62;}
else if(c<.27){float k=floor(a*12.);float an=(k+.5)*P/12.;p=vec2(cos(an),sin(an))*mix(.345,.655,b)+vec2(-sin(an),cos(an))*n*.0035;bri=.55;}
else if(c<.62){float k=floor(a*12.),u=fract(a*12.);float an=k*P/12.;vec2 e1=vec2(cos(an),sin(an)),e2=vec2(-e1.y,e1.x);float h=b*P;bool con=d<.30;float q=con?1.:sqrt(u);vec2 z=vec2(cos(h),sin(h))*q;z.x=z.x*.140;z.y*=.098*(1.+.55*z.x/.14);p=e1*(.505+z.x)+e2*z.y;float vd=pow(.5+.5*sin(q*13.+h*3.+k),3.);bri=con?.62:.26+.75*vd;w3=con?0.:mod(k,2.)<.5?1.:2.;}
else if(c<.84){float k=floor(a*12.),u=fract(a*12.);float an=(k+.5)*P/12.;vec2 e1=vec2(cos(an),sin(an)),e2=vec2(-e1.y,e1.x);float l=b*2.-1.;bool con=d<.30;if(con)l=sign(l);float s=u;float la=.044*sin(3.1416*pow(s,1.35));p=e1*mix(.115,.305,s)+e2*la*l;bri=con?.60:.28+.60*pow(.5+.5*sin(s*16.+k),2.);w3=con?0.:mod(k,2.)<.5?2.:1.;}
else{float k=floor(a*6.),h=b*P,q=d<.35?1.:sqrt(fract(a*6.));float an=k*P/6.;p=vec2(cos(an),sin(an))*.052+vec2(cos(h),sin(h))*.040*q;bri=d<.35?.55:.34;w3=d<.35?0.:1.;}
float ang=atan(p.y,p.x);p=mat2(cos(gi),sin(gi),-sin(gi),cos(gi))*p;float lu=pow(.5+.5*cos(atan(p.y,p.x)-t*.45),4.);float pul=1.+vz*.05*sin(length(p)*20.-t*7.);
vec3 q3=ry(vec3(p*pul,0.),.35*sin(t*.23));return vec4(q3.xy,bri*(.48+1.0*lu),w3);
