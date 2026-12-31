/* O projetor: os três rolos giram, a luz sai da lente e a poeira anda dentro dela. */
if(mapa>.85){vec2 A=vec2(-.087,.117),z=q-A;float f=fract(t*(.07+.07*d)+c),s=sin(f*3.14159);fundo=.35+.4*d;q=A+z*(1.+(f-.5)*.34);q+=vec2(sin(t*.6+b*P),cos(t*.5+a*P))*.010;
return vec4(q,W.w*(.35+1.0*s)*(.90+.13*sin(t*19.)*sin(t*7.3)+vz*.8),co);}
fundo=.5;if(mapa>.2){vec4 R1=mapa<.4?vec4(-.417,.479,.142,.231):mapa<.6?vec4(-.645,.270,.123,.190):vec4(-.567,-.146,.118,.183);
vec2 z=(q-R1.xy)/R1.zw;if(dot(z,z)>.80)return vec4(q,W.w,co);float an=t*(mapa<.4?.55:.8)+giro;z=vec2(z.x*cos(an)-z.y*sin(an),z.x*sin(an)+z.y*cos(an));q=R1.xy+z*R1.zw;return vec4(q,W.w*(.92+.22*sin(z.x*3.+z.y*2.)),co);}
q.x+=.0012*sin(t*41.);float pe=exp(-dot(q-vec2(-.12,.117),q-vec2(-.12,.117))*14.);return vec4(q,W.w*(.92+pe*(.35*sin(t*5.)+.3)),co);
