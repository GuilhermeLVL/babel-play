/* O disco gira: o grão corre pelo sulco sem borrar o reflexo, o selo roda inteiro e o braço acompanha a onda do vinil. */
float on=.006*sin(t*1.2);if(mapa>.35&&co<1.5){fundo=.5;vec2 A=vec2(-.221,.051),R1=vec2(1.226,.591),z=(q-A)/R1;float f=fract(t*(.42+.05*d)+c),an=-(f-.5)*.34-giro;float cu=length(z);z=vec2(z.x*cos(an)-z.y*sin(an),z.x*sin(an)+z.y*cos(an));q=A+z*R1;
q.y+=on+(.003+vz*.020)*sin(cu*70.-t*6.);return vec4(q,W.w*(.40+.95*sin(f*3.14159))*(1.+vz*.5),co);}
if(mapa>.12&&co<1.5){fundo=.5;vec2 A=vec2(-.221,.095),R1=vec2(.377,.197),z=(q-A)/R1;float an=(-t*.9-giro)*step(.36,length(z));z=vec2(z.x*cos(an)-z.y*sin(an),z.x*sin(an)+z.y*cos(an));float ra1=.86+.26*cos(atan(z.y,z.x)-an);q=A+z*R1;q.y+=on;return vec4(q,W.w*ra1,co);}
fundo=.72;q.y+=on*1.6*smoothstep(1.,.2,q.x);return vec4(q,W.w,co);
