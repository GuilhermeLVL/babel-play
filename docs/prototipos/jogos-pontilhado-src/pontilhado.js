/* O ESTILO PONTILHADO PARA QUALQUER CENA three.js (piloto).
   Entra na frente do R.render: cada malha vira uma silhueta da cor do fundo (é ela que esconde o que está atrás) coberta de
   pontos presos à superfície. O ponto sabe a normal, a cor original e a posição dele: a luz decide quais aparecem e de que
   tamanho. Uma tinta só, e o destaque para o que se toca. A regra do jogo não muda nada.
     Pontilhado.ligar(C,{quente:(obj,material)=>true|false, some:obj=>bool, densidade:1})  logo depois de J3D.cena(...)         */
const Pontilhado=(()=>{
 const T=THREE,TETO=26000;
 const VS=`#include <common>
 #include <skinning_pars_vertex>
 attribute vec4 ex;uniform vec2 uTela;uniform float uPx,uDens,uClaro,uAlb,uOnda,uT,uEsc,uChao,uForma,uTam;uniform vec3 uSol;varying vec2 vC;varying float vQ,vA;
 void main(){vec3 objectNormal=vec3(normal);vec3 transformed=vec3(position);
 #include <skinbase_vertex>
 #include <skinnormal_vertex>
 #include <skinning_vertex>
 mat4 M=modelMatrix;
 #ifdef USE_INSTANCING
 M=M*instanceMatrix;
 #endif
 vec4 w=M*vec4(transformed,1.);if(uOnda>0.){w.y+=(sin(w.x*.55+uT*1.3)*.5+sin(w.z*.9-uT*1.7+w.x*.2)*.35)*uOnda;}
 /* o objeto se forma: cada ponto vem de longe, na vez dele */
 if(uForma<1.){float f=smoothstep(ex.y*.5,ex.y*.5+.5,uForma),g=1.-f,a=ex.x*6.283+g*2.4;w.xyz+=vec3(cos(a),fract(ex.y*37.3)*1.3-.15,sin(a))*(.35+fract(ex.x*53.7))*g*uTam;}
 vec3 n=normalize(mat3(M)*objectNormal),v=normalize(cameraPosition-w.xyz);vec4 c=projectionMatrix*viewMatrix*w;
 float d=dot(n,v),luz=max(dot(n,normalize(uSol)),0.),lum=clamp(ex.z*uAlb,0.,1.);
 float claro=(.18+.82*lum)*(.3+.85*luz);
 /* no papel a sombra é que tem tinta; no escuro, a luz */
 float tom=mix(smoothstep(.12,.92,claro),smoothstep(.1,.86,1.-claro),uClaro);
 float borda=smoothstep(.42,.02,d);tom=max(tom*.94+.05,borda);tom=mix(tom,.035+tom*.16+.3*smoothstep(28.,75.,c.w),uChao);if(uOnda>0.)tom=.03+.62*smoothstep(.5,.98,.5+.5*sin(w.z*2.1+sin(w.x*.55+uT*.6)*1.6-uT*1.1))*(.55+.45*sin(w.x*.31+w.z*.17));
 /* quantos pontos por área de tela: longe pede menos, perto pede todos */
 float pxu=uTela.y*projectionMatrix[1][1]*.5/max(c.w,.01)*uEsc,quer=tom*uDens*pxu*pxu/ex.w;
 float r=(.72+.5*fract(ex.y*91.7))*uPx*(.82+.5*tom);float some=step(ex.x,quer)*step(.0,d);
 vA=smoothstep(1.,.55,c.z/c.w*0.+(c.w-26.)/90.);vQ=ex.y;int k=gl_VertexID%3;vC=k==0?vec2(-1.732,-1.):k==1?vec2(1.732,-1.):vec2(0.,2.);
 c.xy+=vC*r*2./uTela*c.w*some;c.z-=.0006*c.w;gl_Position=some>0.?c:vec4(2.,2.,2.,1.);}`;
 const FS=`uniform vec3 uTinta,uQuente;uniform float uHot;varying vec2 vC;varying float vQ,vA;void main(){float l=dot(vC,vC);if(l>1.)discard;gl_FragColor=vec4(mix(uTinta,uQuente,uHot),(1.-smoothstep(.55,1.,l))*vA);}`;
 const lumD=c=>{const h={};c.getHSL(h);return .3*c.r+.59*c.g+.11*c.b},base=c=>Math.pow(lumD(c),.4545);
 const G={uTela:{value:new T.Vector2(1,1)},uPx:{value:1.5},uDens:{value:.095},uClaro:{value:1},uSol:{value:new T.Vector3(-.5,.9,.6)},uTinta:{value:new T.Color()},uQuente:{value:new T.Color()},uT:{value:0}};
 let fundo=new T.Color(),op={},feitos=new Set(),t0=performance.now(),geoC=new WeakMap();
 const tampa=new T.MeshBasicMaterial({fog:false,polygonOffset:true,polygonOffsetFactor:1.5,polygonOffsetUnits:2}),tampaD=tampa.clone();tampaD.side=T.DoubleSide;
 const v=()=>new T.Vector3(),A=v(),B=v(),C_=v(),E1=v(),E2=v();
 /* sorteia pontos por área; cada um leva posição, normal, ossos e a ordem dele na fila */
 /* textura de paleta: lê a cor no ponto, uma vez */
 const tex=new WeakMap(),leTex=m=>{const i=m&&m.image;if(!i||!i.width)return null;if(tex.has(i))return tex.get(i);let r=null;try{const c=document.createElement('canvas');c.width=Math.min(i.width,256);c.height=Math.min(i.height,256);const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(i,0,0,c.width,c.height);r={d:x.getImageData(0,0,c.width,c.height).data,w:c.width,h:c.height,f:m.flipY}}catch(e){}tex.set(i,r);return r};
 function pontos(geo,grupos,escala,mats,onda){const uv=geo.attributes.uv,TX=mats.map(m=>leTex(m.map));const pos=geo.attributes.position,ix=geo.index,nm=geo.attributes.normal,si=geo.attributes.skinIndex,sw=geo.attributes.skinWeight,cor=geo.attributes.color,tri=(ix?ix.count:pos.count)/3|0,ac=new Float64Array(tri);let s=0;const id=(t,k)=>ix?ix.getX(t*3+k):t*3+k,ms=new Uint8Array(tri);
  if(grupos)for(const g of geo.groups)for(let t=g.start/3|0;t<(g.start+g.count)/3;t++)ms[t]=g.materialIndex;
  for(let t=0;t<tri;t++){A.fromBufferAttribute(pos,id(t,0)).multiply(escala);B.fromBufferAttribute(pos,id(t,1)).multiply(escala);C_.fromBufferAttribute(pos,id(t,2)).multiply(escala);s+=E1.subVectors(B,A).cross(E2.subVectors(C_,A)).length()/2;ac[t]=s}
  const N=onda?64000:Math.max(si?7000:500,Math.min(TETO,Math.round(s*(op.porArea||(si?3600:1300))))),P=new Float32Array(N*9),NN=new Float32Array(N*9),X=new Float32Array(N*12),SI=si&&new Uint16Array(N*12),SW=sw&&new Float32Array(N*12),M=new Uint8Array(N);
  for(let i=0;i<N;i++){const u0=(i+Math.random())/N*s;let a=0,b=tri-1;while(a<b){const m=a+b>>1;ac[m]<u0?a=m+1:b=m}let p=Math.random(),q=Math.random();if(p+q>1){p=1-p;q=1-q}const r=1-p-q,i0=id(a,0),i1=id(a,1),i2=id(a,2);M[i]=ms[a];
   const x=[0,1,2].map(k=>pos.getComponent(i0,k)*r+pos.getComponent(i1,k)*p+pos.getComponent(i2,k)*q);let n;if(nm)n=[0,1,2].map(k=>nm.getComponent(i0,k)*r+nm.getComponent(i1,k)*p+nm.getComponent(i2,k)*q);else{A.fromBufferAttribute(pos,i0);B.fromBufferAttribute(pos,i1);C_.fromBufferAttribute(pos,i2);E1.subVectors(B,A).cross(E2.subVectors(C_,A)).normalize();n=[E1.x,E1.y,E1.z]}
   const w=Math.random(),z=Math.random(),tx=uv&&TX[ms[a]]||null;let lt=1;if(tx){const uu=((uv.getX(i0)*r+uv.getX(i1)*p+uv.getX(i2)*q)%1+1)%1,vv=((uv.getY(i0)*r+uv.getY(i1)*p+uv.getY(i2)*q)%1+1)%1,j=(Math.min(tx.h-1,(tx.f?1-vv:vv)*tx.h|0)*tx.w+Math.min(tx.w-1,uu*tx.w|0))*4;lt=(.3*tx.d[j]+.59*tx.d[j+1]+.11*tx.d[j+2])/255}const l=lt*(cor?Math.pow(.3*cor.getX(i0)+.59*cor.getY(i0)+.11*cor.getZ(i0),.4545):1),m=[p,q,r].indexOf(Math.max(p,q,r)),io=m==0?i1:m==1?i2:i0;
   for(let k=0;k<3;k++){P.set(x,(i*3+k)*3);NN.set(n,(i*3+k)*3);X.set([w,z,l,N/s],(i*3+k)*4);if(SI)for(let j=0;j<4;j++){SI[(i*3+k)*4+j]=si.getComponent(io,j);SW[(i*3+k)*4+j]=sw.getComponent(io,j)}}}
  return{P,NN,X,SI,SW,M,N}}
 function geoDe(mesh,mi,onda){const geo=mesh.geometry,arr=Array.isArray(mesh.material),es=mesh.getWorldScale(v()),chave=[mi,es.x.toFixed(2),es.y.toFixed(2),es.z.toFixed(2)].join();let c=geoC.get(geo);if(!c)geoC.set(geo,c={});if(c[chave])return c[chave];const kk='_'+chave.slice(chave.indexOf(','));const q=c[kk]??=pontos(geo,arr,es,arr?mesh.material:[mesh.material],onda);
  const L=[];for(let i=0;i<q.N;i++)if(!arr||q.M[i]===mi)L.push(i);L.sort((a,b)=>q.X[a*12]-q.X[b*12]);const g=new T.BufferGeometry(),pega=(a,n,C)=>{const o=new C(L.length*3*n);L.forEach((i,j)=>o.set(a.subarray(i*3*n,i*3*n+3*n),j*3*n));return o};if(!L.length)return c[chave]=null;
  g.setAttribute('position',new T.BufferAttribute(pega(q.P,3,Float32Array),3));g.setAttribute('normal',new T.BufferAttribute(pega(q.NN,3,Float32Array),3));g.setAttribute('ex',new T.BufferAttribute(pega(q.X,4,Float32Array),4));if(q.SI){g.setAttribute('skinIndex',new T.BufferAttribute(pega(q.SI,4,Uint16Array),4));g.setAttribute('skinWeight',new T.BufferAttribute(pega(q.SW,4,Float32Array),4))}
  geo.boundingSphere||geo.computeBoundingSphere();g.boundingSphere=geo.boundingSphere;g.userData={dens:q.X[3],n:L.length};return c[chave]=g}
 const BS=new T.Sphere();
 /* os pontos estão na ordem em que aparecem: manda desenhar só até onde esta distância pede */
 function corta(R,cena,cam,g){const u=this.material.uniforms;BS.copy(g.boundingSphere).applyMatrix4(this.matrixWorld);const w=Math.max(cam.near,BS.center.distanceTo(cam.position)-BS.radius*(this.isSkinnedMesh?1.6:1.05)),px=G.uTela.value.y*cam.projectionMatrix.elements[5]*.5/w;g.setDrawRange(0,3*Math.ceil(g.userData.n*Math.min(1,(u.uChao.value?.55:1.02)*G.uDens.value*px*px/g.userData.dens+.01)))}
 function converte(o){feitos.add(o);const mats=Array.isArray(o.material)?o.material:[o.material];if(op.some?.(o)||mats[0].isShaderMaterial||mats[0].side===T.BackSide){o.visible=false;o.userData.pt={some:1};return}
  const onda=!!(mats[0].transparent&&mats[0].opacity<.75&&o.geometry.type==='PlaneGeometry'),D=[];
  const cx=new T.Box3().setFromObject(o),tm=cx.getSize(v()),chao=!onda&&tm.x*tm.z>260&&!o.isInstancedMesh;
  mats.forEach((m,mi)=>{const g=geoDe(o,mi,onda);if(!g)return;const hot=op.quente?op.quente(o,m):false,u={...G,uAlb:{value:1},uHot:{value:hot?1:0},uOnda:{value:onda?(op.onda??.16):0},uEsc:{value:1},uChao:{value:chao?1:0},uForma:{value:1},uTam:{value:Math.min(3.5,Math.max(.5,tm.length()*.6))}},mt=new T.ShaderMaterial({uniforms:u,vertexShader:VS,fragmentShader:FS,transparent:true,depthWrite:false,side:T.DoubleSide});
   let d;if(o.isSkinnedMesh){d=new T.SkinnedMesh(g,mt);d.bind(o.skeleton,o.bindMatrix);d.bindMode=o.bindMode;d.frustumCulled=false}else if(o.isInstancedMesh){d=new T.InstancedMesh(g,mt,o.count);d.instanceMatrix=o.instanceMatrix;d.frustumCulled=false}else{d=new T.Mesh(g,mt);if(onda)d.frustumCulled=false}
   d.userData.ponto=1;d.castShadow=d.receiveShadow=false;d.raycast=()=>{};if(!o.isInstancedMesh&&!onda)d.onBeforeRender=corta;d.renderOrder=(o.renderOrder||0)+2;o.add(d);d.matrixAutoUpdate=false;D.push([d,mi,hot])});
  o.castShadow=false;o.receiveShadow=false;o.userData.pt={D,orig:o.material,onda,forma:!onda&&!chao&&!o.isInstancedMesh,nasceu:-9}}
 function antes(cena){for(const o of feitos){const p=o.userData.pt;if(p.some){o.visible=false;continue}
   if(!p.tampa||o.material!==p.tampa){p.orig=o.material;p.tampa=p.onda?null:Array.isArray(o.material)?o.material.map(()=>tampa):o.material.side===T.DoubleSide?tampaD:tampa}
   let vis=true;for(let q=o;q;q=q.parent)if(!q.visible){vis=false;break}
   if(p.forma){if(vis&&!p.vis)p.nasceu=G.uT.value;const f=calmo?1:Math.min(1,(G.uT.value-p.nasceu)/1.05);p.D.forEach(([d])=>d.material.uniforms.uForma.value=f);p.nova=f<.62}p.vis=vis;
   const M=Array.isArray(p.orig)?p.orig:[p.orig];p.D.forEach(([d,mi,hot])=>{const m=M[mi]||M[0],u=d.material.uniforms;u.uAlb.value=m.color?base(m.color):.8;if(op.quente)u.uHot.value=op.quente(o,m)?1:0;d.visible=m.visible!==false&&!(m.transparent&&m.opacity<.02)});
   if(p.onda){o.userData.vm=1;o.material=vazio}else o.material=p.nova?vazios(p.orig):p.tampa}}
 const calmo=matchMedia('(prefers-reduced-motion: reduce)').matches,vazios=m=>Array.isArray(m)?m.map(()=>vazio):vazio;
 /* etiquetas que se cobrem se afastam na vertical, sem mexer na posição que o jogo deu */
 function afasta(){const L=[...document.querySelectorAll('.placa')].filter(e=>e.offsetParent).map(e=>{const b=e.getBoundingClientRect(),dy=e._dy||0;return{e,x:b.left,w:b.width,h:b.height,y:b.top-dy}}).sort((a,b)=>b.y-a.y),F=[];for(const l of L){let y=l.y;for(let k=0;k<6;k++){const c=F.find(f=>f.x<l.x+l.w+4&&l.x<f.x+f.w+4&&f.y<y+l.h+4&&y<f.y+f.h+4);if(!c)break;y=c.y-l.h-5}F.push({...l,y});const alvo=y-l.y,d=(l.e._dy||0)+(alvo-(l.e._dy||0))*.25;l.e._dy=Math.abs(d)<.4?0:d;l.e.style.translate=l.e._dy?`0 ${l.e._dy.toFixed(1)}px`:''}}
 const vazio=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});
 const depois=()=>{for(const o of feitos){const p=o.userData.pt;if(!p.some)o.material=p.orig}};
 function cores(){const s=getComputedStyle(document.documentElement),k=n=>new T.Color(s.getPropertyValue('--'+n).trim());fundo=k('canvas');G.uTinta.value.copy(k('ink')).convertLinearToSRGB();G.uQuente.value.copy(k('accent')).convertLinearToSRGB();tampa.color.copy(fundo);tampaD.color.copy(fundo);G.uClaro.value=base(fundo)>.5?1:0}
 function ligar(C,o={}){op=o;const R=C.R,rd=R.render.bind(R);R.shadowMap.enabled=false;let n=0;
  R.render=(cena,cam)=>{if(n++%20===0)cores();G.uT.value=(performance.now()-t0)/1000;const dp=R.getPixelRatio();G.uTela.value.set(C.W*dp,C.H*dp);G.uPx.value=(o.ponto||.95)*dp;G.uDens.value=(o.densidade||1)*.2/(dp*dp);
   if(n<240?n%4===1:n%20===1||cena.children.length!==ligar.c){ligar.c=cena.children.length;cena.updateMatrixWorld();const L=[];cena.traverse(x=>{if((x.isMesh)&&!x.userData.ponto&&!feitos.has(x))L.push(x)});L.forEach(converte);for(const x of feitos){let q=x;while(q.parent)q=q.parent;if(q!==cena)feitos.delete(x)}}
   antes(cena);const bg=cena.background,fg=cena.fog;cena.background=fundo;cena.fog=null;rd(cena,cam);cena.background=bg;cena.fog=fg;depois();afasta()}}
 return{ligar,cores}})();

/* dentro da página de prévia, "voltar aos jogos" fecha a moldura em vez de navegar */
if(parent!==window)addEventListener('click',e=>{const a=e.target.closest?.('a[href$="index.html"]');if(a){e.preventDefault();parent.postMessage('sair-do-jogo','*')}},true);
if(location.hash==='#escuro')document.documentElement.classList.add('dark');
