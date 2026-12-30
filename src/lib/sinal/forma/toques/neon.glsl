/* O tubo acende perto da mão, e ela pinta com luz. */
float n1=perto(p.xy,.24);p.z*=1.+1.4*n1*(.8+.2*sin(t*37.));if(r.w>.86){vec3 z=solto();float f=z.x*18.99;int i=int(f);vec3 h=mix(H[i],H[i+1],fract(f));if(H[i].z>.01&&H[i+1].z>0.){float an=z.y*P;p.xy=vec2(h.x-L.x,L.y-h.y)/L.z+vec2(cos(an),sin(an))*(z.z<.7?.009:.08*z.z*z.z);p.z=h.z*h.z*(z.z<.7?1.:.16);p.w=1.+h.z;}}
