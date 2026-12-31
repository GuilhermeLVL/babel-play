/* Espalha as bolinhas: cada uma respeita o espaço da vizinha (disco de Poisson de raio variável), as miúdas primeiro. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
typedef struct{int W,H;float x0,y0,esc,z;int cam;}Cab;typedef struct{float x,y,s;}P;
static uint64_t S=88172645463325252ULL;static double rnd(){S^=S<<13;S^=S>>7;S^=S<<17;return(S>>11)/9007199254740992.0;}
#define CEL 2.0f
int main(int c,char**v){FILE*f=fopen(v[1],"rb"),*o=fopen(v[2],"wb");Cab h;int total=0;fseek(o,4,SEEK_SET);
while(fread(&h,sizeof h,1,f)==1){int n=h.W*h.H;uint8_t*rgb=malloc(n*3),*tp=malloc(n);float*e=malloc(n*4),*nx=malloc(n*4),*ny=malloc(n*4),*r=malloc(n*4);
if(fread(rgb,3,n,f)<(size_t)n||fread(e,4,n,f)<(size_t)n)return 1;fread(tp,1,n,f);fread(nx,4,n,f);fread(ny,4,n,f);fread(r,4,n,f);
int gw=(int)(h.W*h.esc/CEL)+3,gh=(int)(h.H*h.esc/CEL)+3;int*head=malloc(gw*gh*4);memset(head,-1,gw*gh*4);int cap=600000,np=0;P*p=malloc(cap*sizeof(P));int*nxt=malloc(cap*4),*src=malloc(cap*4);
/* baldes por espaçamento: primeiro onde o desenho é fino */
int NB=48;int*cnt=calloc(NB+1,4);uint8_t*bk=malloc(n);for(int i=0;i<n;i++){int b=255;if(e[i]>0){b=(int)((e[i]-1)*6);if(b<0)b=0;if(b>=NB)b=NB-1;cnt[b]++;}bk[i]=b;}
int passes=h.esc<1?3:7;for(int b=0;b<NB;b++){if(!cnt[b])continue;int*L=malloc(cnt[b]*4),k=0;for(int i=0;i<n;i++)if(bk[i]==b)L[k++]=i;
for(int t=0;t<passes;t++){for(int i=k-1;i>0;i--){int j=(int)(rnd()*(i+1));int q=L[i];L[i]=L[j];L[j]=q;}
for(int i=0;i<k;i++){int q=L[i];float x=(q%h.W+rnd())*h.esc,y=(q/h.W+rnd())*h.esc,s=e[q];int R=(int)(8.f/CEL)+1;if(s<4)R=(int)(4.5f/CEL)+1;int gx=(int)(x/CEL),gy=(int)(y/CEL),ok=1;
for(int Y=gy-R;Y<=gy+R&&ok;Y++){if(Y<0||Y>=gh)continue;for(int X=gx-R;X<=gx+R&&ok;X++){if(X<0||X>=gw)continue;for(int a=head[Y*gw+X];a>=0;a=nxt[a]){float d=p[a].x-x,g=p[a].y-y,m=(p[a].s+s)*.5f;if(d*d+g*g<m*m){ok=0;break;}}}}
if(ok&&np<cap){p[np]=(P){x,y,s};src[np]=q;nxt[np]=head[gy*gw+gx];head[gy*gw+gx]=np;np++;}}}free(L);}
for(int i=np-1;i>0;i--){int j=(int)(rnd()*(i+1));P q=p[i];p[i]=p[j];p[j]=q;int t=src[i];src[i]=src[j];src[j]=t;}
for(int i=0;i<np;i++){int q=src[i];int16_t xy[2]={(int16_t)lrintf((h.x0+p[i].x)*16),(int16_t)lrintf((h.y0+p[i].y)*16)};uint8_t b[8]={rgb[q*3],rgb[q*3+1],rgb[q*3+2],(uint8_t)fmin(255,r[q]*50),tp[q],(uint8_t)h.cam,(uint8_t)(int8_t)(fmax(-1,fmin(1,nx[q]))*127),(uint8_t)(int8_t)(fmax(-1,fmin(1,ny[q]))*127)};fwrite(xy,2,2,o);fwrite(b,1,8,o);}
printf("%s camada %d: %d\n",v[2],h.cam,np);total+=np;free(rgb);free(tp);free(e);free(nx);free(ny);free(r);free(head);free(p);free(nxt);free(src);free(cnt);free(bk);}
fseek(o,0,SEEK_SET);fwrite(&total,4,1,o);fclose(o);printf("total %d\n",total);}
