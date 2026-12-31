/* A onda de Hokusai: o mar respira de lado a lado, a crista ameaça cair e não cai, a espuma ferve e as gotas voam e voltam. */
if(mapa>.94){float f=fract(t*(.05+.07*c)*(1.+vz)+d),s=sin(f*3.14159);return vec4(q+vec2(.05+.16*f*(.4+b),.10*s*(.3+a)-.10*f*f),W.w*(.35+.9*s),co);}
float vivo=smoothstep(.02,.3,mapa),alto=smoothstep(.3,.8,mapa);fundo=.25+.55*alto+.15*smoothstep(.2,-.7,q.y);
float ar=.030*sin(t*.42)+vz*.05;vec2 z=q-vec2(-.55,-.35);q+=vec2(z.y,-z.x)*ar*alto*alto;
q.y+=(.016*sin(q.x*2.6-t*.85)+.008*sin(q.x*6.1-t*1.35+q.y*3.))*vivo+vz*.05*sin(q.x*7.-t*5.)*vivo;
float fe=vivo*step(co,.5)*(.4+.6*alto);q+=vec2(sin(t*1.3+b*P+q.y*22.),cos(t*1.1+b*P+q.x*20.))*.0045*fe*(.3+d);
if(c>.985&&alto>.4){float f=fract(t*.16+a);q+=vec2(.30*f,.05*f-.30*f*f)*(.4+d);return vec4(q,W.w*(1.-f)*1.3,0.);}
float luz=.86+.34*sin(q.x*3.4+q.y*2.-t*.7)*vivo;return vec4(q,W.w*luz,co);
