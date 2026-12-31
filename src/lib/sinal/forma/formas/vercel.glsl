/* A escada em caracol, vista do alto: ela gira devagar e a luz desce de degrau em degrau até o fundo. */
vec2 A=vec2(-.01,-.088),z=q-A;float l=length(z)+1e-3,an=atan(z.y,z.x),g1=giro*.6+.16*sin(t*.12)-(1.-min(l,1.))*.10*sin(t*.31),k=1.+.035*sin(t*.19)+vz*.03;fundo=clamp(.05+l*.75,0.,1.);
float lu=pow(.5+.5*sin(log(l)*3.2+an+t*.9),5.);z=vec2(z.x*cos(g1)-z.y*sin(g1),z.x*sin(g1)+z.y*cos(g1))*k;
if(co>.5||l<.05)return vec4(A+z,W.w*(1.1+.35*sin(t*1.7)+vz),1.);
return vec4(A+z,W.w*(.74+.75*lu+.6*vz*lu)*(1.-smoothstep(1.28,1.62,length(z*vec2(1.,1.7)))),step(d,lu*.30));
