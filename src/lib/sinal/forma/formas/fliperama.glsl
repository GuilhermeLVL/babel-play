float col=floor(a*68.),X=(col-33.5)/33.5;float H=8.+5.*sin(X*3.1+t*.55)+3.6*sin(X*6.7-t*.8)+1.8*sin(X*13.+t*1.1);
H+=9.*exp(-sq((X*1.54-T.x)*3.4))*Tf*(.75+.5*T.y)+11.*exp(-sq((abs(X*1.54-K.x)-K.z*1.25)*5.))*max(0.,1.-K.z/1.5);H=max(1.,floor((H*(1.+vz*.8))*exp(-X*X*.55)+1.));float tam=.046;
float pico=H+1.+floor(2.6+2.*sin(t*.9+X*9.));bool pk=c>.93;float li=pk?pico:floor(b*H);
vec2 q=vec2(fract(a*68.),pk?fract(b*9.):fract(b*H))*2.-1.;
float bo=smoothstep(.70,1.,max(abs(q.x),abs(q.y)));
float al=li/20.;bool rf=d>.80;float yy=-.40+li*tam+q.y*tam*.38,fq=clamp(H/9.,.22,1.);if(rf){yy=-.40-.075-(li*tam+q.y*tam*.38)*.45;fq*=.34*exp(-li*.16);}return vec4((col-33.5)*tam+q.x*tam*.38,yy,fq*(pk?.95:.34+.22*bo+.34*al)*(1.-.45*X*X),pk?1.:(fract(d*7.)<al*1.15?2.:0.));
