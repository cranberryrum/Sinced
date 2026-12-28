// Furry Sinced monsters: a ray-marched body with a coat of strands.
// The camera is flat (orthographic), so a point at x, y lands on the same x, y
// in the icon and the app can draw the pupils exactly on top.
#include <metal_stdlib>
using namespace metal;

struct Params { int variant; int size; int sample; int pupils; int decals; int pad0, pad1, pad2; };
struct Decal { float4 at; float4 shape; };        // xy, radius, kind | hue index, turn, -, -
struct Spot { float4 position; float4 normal; };

static float h11(float n){ return fract(sin(n)*43758.5453); }
static float3 h33(float3 p){ uint3 q=uint3(int3(p)+32768)*uint3(1597334673u,3812015801u,2798796415u); uint n=(q.x^q.y^q.z);
  uint3 r=n*uint3(1597334673u,3812015801u,2798796415u); r^=r>>16; r*=0x45d9f3bu; r^=r>>16; return float3(r)*(1.0/4294967295.0); }
static float noise(float3 p){ float3 i=floor(p), f=fract(p); f=f*f*(3-2*f); float s=0;
  for(int k=0;k<8;k++){ float3 o=float3(k&1,(k>>1)&1,k>>2); float3 w=mix(1-f,f,o); s+=w.x*w.y*w.z*h33(i+o).x; } return s; }
static float fbm(float3 p){ float a=.5,s=0; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=.5; } return s; }
static float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.0)/k; return min(a,b)-h*h*k*.25; }
static float ball(float3 p,float3 c,float r){ return length(p-c)-r; }
static float egg(float3 p,float3 c,float3 r){ p-=c; float k0=length(p/r), k1=length(p/(r*r)); return k0*(k0-1)/k1; }
static float limb(float3 p,float3 a,float3 b,float ra,float rb){ float3 pa=p-a,ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0); return length(pa-ba*h)-mix(ra,rb,h); }

struct Look { float fur; float2 eye; float2 eyeSize; float gap; float density; };
static Look lookOf(int v){
  if(v==0) return { .058, float2(-.05,.13), float2(.160,.250), .05, 96 };
  if(v==1) return { .058, float2(.02,.06), float2(.155,.245), .05, 94 };
  if(v==2) return { .052, float2(.06,.06), float2(.150,.235), .05, 100 };
  return             { .058, float2(-.02,.04), float2(.160,.250), .05, 94 };
}

static float body(float3 p,int v){
  if(v==0){                                         // a leaning gumdrop
    float2 c=float2(-.02,.0); float2 u=p.xy-c; float s=sin(.16),k=cos(.16); float3 h=float3(u.x*k+u.y*s,-u.x*s+u.y*k,p.z);
    float d=egg(h,float3(-.02,.10,0),float3(.70,.68,.54));
    d=smin(d,egg(p,float3(.10,-1.02,-.02),float3(.86,.74,.56)),.42);
    return d; }
  if(v==1){                                         // a heap of cloud
    float d=ball(p,float3(0,.02,0),.56);
    d=smin(d,ball(p,float3(-.40,.24,-.05),.33),.10);
    d=smin(d,ball(p,float3(-.05,.50,-.05),.37),.10);
    d=smin(d,ball(p,float3(.40,.30,-.05),.33),.10);
    d=smin(d,ball(p,float3(-.60,-.30,0),.38),.10);
    d=smin(d,ball(p,float3(.60,-.26,0),.40),.10);
    d=smin(d,egg(p,float3(0,-.86,.02),float3(.84,.56,.54)),.14);
    return d; }
  if(v==2){                                         // round ears
    float d=egg(p,float3(.03,.02,0),float3(.64,.60,.52));
    d=smin(d,ball(p,float3(-.44,.56,-.08),.20),.14);
    d=smin(d,ball(p,float3(.50,.56,-.08),.20),.14);
    d=smin(d,egg(p,float3(.03,-1.0,-.05),float3(.74,.66,.55)),.22);
    return d; }
  float d=egg(p,float3(0,-.35,0),float3(.74,1.10,.58));  // a tall striped one, two horns
  d=smin(d,limb(p,float3(-.36,.48,-.05),float3(-.50,.80,-.05),.13,.075),.12);
  d=smin(d,limb(p,float3(.36,.48,-.05),float3(.50,.80,-.05),.13,.075),.12);
  return d;
}
static float3 grad(float3 p,int v,float e){ float2 k=float2(1,-1); return normalize(k.xyy*body(p+k.xyy*e,v)+k.yyx*body(p+k.yyx*e,v)+k.yxy*body(p+k.yxy*e,v)+k.xxx*body(p+k.xxx*e,v)); }

static float pill(float2 p,float2 r){ p=abs(p); p.y=max(p.y-(r.y-r.x),0.0); return length(p)-r.x; }

// The two eyes: glossy, slightly domed pills sunk into the fur
static float eyes(float3 p,int v,constant Spot*spots,thread int&which){
  Look l=lookOf(v); float best=1e5;
  for(int i=0;i<2;i++){ float3 q=p-spots[i].position.xyz; float2 r=l.eyeSize;
    q.y-=clamp(q.y,-(r.y-r.x),r.y-r.x); q.z*=1.55; float d=(length(q)-r.x)*.62; if(d<best){best=d;which=i;} }
  return best;
}

static float3 srgb(int hex){ float3 c=float3((hex>>16)&255,(hex>>8)&255,hex&255)/255.0; return pow(c,2.2); }

static float flower(float2 q,float r,float turn){ float a=atan2(q.y,q.x)+turn; float n=5; float s=fmod(a+20*M_PI_F,2*M_PI_F/n)-M_PI_F/n;
  float2 e=length(q)*float2(cos(s),sin(s)); return min(length(e-float2(r*.60,0))-r*.40, length(q)-r*.5); }

// A cartoon cloud, about 2 wide, flat underneath
static float puff(float2 q){ float d=min(min(length(q-float2(-.55,-.08))-.30,length(q-float2(-.12,.16))-.44),min(length(q-float2(.38,.04))-.36,length(q-float2(.76,-.14))-.22));
  d=min(d,max(abs(q.x-.08)-.72,abs(q.y+.22)-.15)); return max(d,-q.y-.36); }

// Coat colour at a root, and how long the fur is there
static float3 coat(float3 q,float3 n,int v,constant Decal*decals,constant Spot*spots,int count,thread float&len){
  len=1;
  if(v==0){
    float2 w=float2(fbm(q*1.1+3.0),fbm(q*1.1+19.0))-.47;
    float2 m=q.xy+w*.55; float g=dot(m,normalize(float2(.75,.66)));     // pink on the left to gold at the top right
    float3 c=mix(srgb(0xFF3FA4),srgb(0xFF5B45),smoothstep(-.75,-.05,g));
    c=mix(c,srgb(0xFF8F1F),smoothstep(-.20,.35,g));
    c=mix(c,srgb(0xFFC93C),smoothstep(.20,.80,g));
    c=mix(c,srgb(0xFF4FA0),smoothstep(-.12,-.62,m.y)*.9);
    c=mix(c,srgb(0x7B3FF2),smoothstep(-.42,-1.12,m.y));
    return c; }
  if(v==1){
    float3 c=mix(srgb(0x3D7BFF),srgb(0x8FD3FF),smoothstep(-.9,.9,q.y+.5*(fbm(q*2)-.5)));
    for(int i=0;i<count;i++){ float3 o=spots[2+i].position.xyz, m=spots[2+i].normal.xyz; float r=decals[i].at.z; float3 e=q-o;
      if(dot(e,e)>r*r*3||dot(n,m)<.05) continue;
      float3 u=normalize(cross(float3(0,1,.01),m)), w=cross(m,u); float2 f=float2(dot(e,u)*decals[i].shape.y,dot(e,w))/r;
      float k=puff(f)+.10*(fbm(q*16)-.5); if(k<0){ c=mix(srgb(0xFFFFFF),srgb(0xC4E3FF),smoothstep(.15,-.34,f.y)*.8); len=1.35; } }
    return c; }
  if(v==2){
    float3 c=srgb(0xFFFCF7);
    const int hues[6]={0xFF7DBE,0xFFC91F,0xFF3B3B,0x2E8BFF,0xFF7A1A,0x8A55FF};
    for(int i=0;i<count;i++){ float3 o=spots[2+i].position.xyz, m=spots[2+i].normal.xyz; float r=decals[i].at.z; float3 e=q-o;
      if(dot(e,e)>r*r*1.7||dot(n,m)<.1) continue;
      float3 u=normalize(cross(float3(0,1,.01),m)), w=cross(m,u); float2 f=float2(dot(e,u),dot(e,w));
      float wob=.012*(noise(q*60)-.5);
      if(decals[i].at.w>.5){ if(length(f)+wob<r) { c=srgb(hues[int(decals[i].shape.x)]); len=1.16; } }
      else if(flower(f,r,decals[i].shape.y)+wob<0){ c=srgb(hues[int(decals[i].shape.x)]); len=1.2; if(length(f)+wob<r*.27){ c=srgb(decals[i].shape.x==1?0xFF7A1A:0xFFC928); len=1.05; } } }
    return c; }
  float r=length((q.xy-float2(-.02,.06))*float2(1,.86))+.05*(fbm(q*2.2)-.5);
  const int bands[6]={0xFFF4E0,0xFF9ED2,0xFF4A2E,0xC3A6FF,0x3F48F0,0x2A2BB8};
  float b=clamp((r-.30)/.165,-.5,4.99); int i=int(floor(b+1)); return srgb(bands[clamp(i,0,5)]);
}

static float shadow(float3 p,float3 l,int v){ float s=1,t=.05; for(int i=0;i<16;i++){ float d=body(p+l*t,v); s=min(s,.5+.5*d/(.16*t+.02)); if(s<0||t>1.4) break; t+=clamp(d,.03,.14);} s=max(s,0.0); return s*s*(3-2*s); }

static float3 backdrop(float2 uv,int v){
  if(v==0) return mix(srgb(0xF6F2FF),srgb(0xC5CBF2),smoothstep(.1,1.5,length(uv-float2(.35,.1))));
  if(v==1){ float3 c=mix(srgb(0xD9DEFF),srgb(0x5A7CF5),smoothstep(-1.0,1.0,uv.y-.2*uv.x));
    float w=fbm(float3(uv*float2(2.2,3.6)+4,2)); return mix(c,float3(1),smoothstep(.56,.80,w)*.6); }
  if(v==2) return mix(srgb(0xEDE4FF),srgb(0xBFA6FF),smoothstep(.0,1.5,length(uv-float2(-.2,.3))));
  return mix(srgb(0xFFF6BF),srgb(0xFFDB57),smoothstep(.0,1.5,length(uv-float2(-.2,.35))));
}

kernel void probe(constant Params&P[[buffer(0)]],constant Decal*decals[[buffer(1)]],device Spot*out[[buffer(2)]],uint id[[thread_position_in_grid]]){
  Look l=lookOf(P.variant); float2 xy; float sink=0;
  if(id<2){ xy=l.eye+float2((id==0?-1:1)*(l.eyeSize.x+l.gap/2),0); sink=.020; } else xy=decals[id-2].at.xy;
  float3 p=float3(xy,1.6); for(int i=0;i<200;i++){ float d=body(p,P.variant); if(d<.0005||p.z<-1.5) break; p.z-=d*.8; }
  float3 n=grad(p,P.variant,.004); out[id].normal=float4(n,0); p.z+=lookOf(P.variant).fur*(id<2?1.0:0)-sink; out[id].position=float4(p,0);
}

kernel void render(constant Params&P[[buffer(0)]],constant Decal*decals[[buffer(1)]],constant Spot*spots[[buffer(2)]],device float4*acc[[buffer(3)]],uint2 id[[thread_position_in_grid]]){
  if(id.x>=uint(P.size)||id.y>=uint(P.size)) return;
  int v=P.variant; Look L=lookOf(v);
  float3 j=h33(float3(id.x,id.y,P.sample)); float3 j2=h33(float3(id.y+77,id.x+31,P.sample+900));
  float2 uv=((float2(id)+j.xy)/P.size*2-1)*float2(1,-1);
  float3 key=normalize(float3(-.55,.75,.75)+(j2-.5)*.35), rim=normalize(float3(.8,.45,-.55)), rd=float3(0,0,-1);
  float3 p=float3(uv,1.6); float3 col=0; float a=0; float t=0; float reach=L.fur*1.25;
  float stepLen=L.fur/13; bool jit=true;
  for(int i=0;i<260&&a<.985&&p.z>-1.3;i++){
    int w=0; float e=eyes(p,v,spots,w);
    if(e<.0015){
      float2 r=L.eyeSize; float3 q=p-spots[w].position.xyz; q.y-=clamp(q.y,-(r.y-r.x),r.y-r.x); float3 n=normalize(float3(q.xy,q.z*1.55*1.55));
      float2 c=p.xy-spots[w].position.xy; float3 base=srgb(0xFFFDF8);
      float2 pr=r*float2(.56,.54);
      if(P.pupils){ float m=pill(c-float2(0,r.y*2*.09),pr); base=mix(srgb(0x17110F),base,smoothstep(-.004,.004,m)); }
      float dif=.5+.5*dot(n,key); float edge=pow(1-max(n.z,0.0),2.2);
      float3 c3=base*(.35+.75*dif)*(1-.42*edge); float3 h=normalize(key+float3(0,0,1)); 
      float sp=smoothstep(.972,.985,dot(n,normalize(float3(-.42,.52,.80)))); c3+=sp*.9+pow(max(dot(n,h),0.0),40.0)*.12;
      col+=(1-a)*c3; a=1; break; }
    float d=body(p,v);
    if(d>reach){ float s=min(d-reach+.002,e); p.z-=max(s*.8,.002); continue; }
    if(jit){ p.z-=stepLen*j.z; jit=false; d=body(p,v); }
    float3 n=grad(p,v,.006);
    float3 q=p-n*d; float len; float3 base=coat(q,n,v,decals,spots,P.decals,len);
    // Strands near the eyes are trimmed so they frame them
    float2 ep=p.xy-spots[p.x<L.eye.x?0:1].position.xy; float trim=smoothstep(.0,.07,pill(ep,L.eyeSize)); len*=mix(.55,1.0,trim);
    float hgt=d/(L.fur*len);
    if(hgt<1){
      float3 flow=float3(noise(q*3.1+1)-.5,noise(q*3.1+9)-.5-.35,noise(q*3.1+17)-.5); flow-=n*dot(flow,n);
      float3 clump=float3(noise(q*15),noise(q*15+31),noise(q*15+57))-.5; clump-=n*dot(clump,n);
      float hh=max(hgt,0.0); float3 g=(q-(flow*.75+clump*.55)*L.fur*hh*hh*1.1)*L.density;
      float3 c0=floor(g-.5); float best=9; float3 id3=0; for(int k=0;k<8;k++){ float3 c=c0+float3(k&1,(k>>1)&1,k>>2); float3 f=c+.5+(h33(c)-.5)*.7; float m=dot(g-f,g-f); if(m<best){best=m;id3=c;} }
      float3 rnd=h33(id3+5); float tip=hh/(.62+.38*rnd.x);
      float dens= hgt<.12?1.0 : (1-smoothstep(.30,.62,sqrt(best)+.42*tip))*step(tip,1.0);
      if(dens>.01){
        float3 T=normalize(n+(flow*.75+clump*.55)*2.2*hh); 
        float sh=shadow(q+n*L.fur*1.2,key,v);
        float ao=.5+.5*smoothstep(-.02,.34,body(q+n*.34,v)); float self=mix(.56,1.06,smoothstep(0.05,.9,hh));
        float wrap=saturate((dot(n,key)+.45)/1.45); float tl=dot(T,key); float strand=sqrt(max(0.0,1-tl*tl));
        float3 c=base*mix(.82,1.14,rnd.y); float hue=max(max(base.x,base.y),base.z); float3 deep=mix(base,base*base/max(hue,.05),.60); if(v==0) deep=mix(deep,srgb(0xFF4A52),.55*smoothstep(.25,.6,base.x-base.z));
        float3 amb=mix(deep,base,ao)*mix(float3(.80,.74,.80),float3(.95,.95,.99),n.y*.5+.5);
        float3 lit=c*(wrap*mix(.30,1.0,sh)*(.75+.35*strand)*.86)+amb*mix(.42,1.0,ao)*.68;
        float3 tint=v==0?float3(self):deep/max(base,.02)*self; lit=mix(lit,deep*.80,v==0?.55*(1-wrap*mix(.5,1.0,sh)):0.0); lit*=mix(tint,float3(1),self); 
        float edge=pow(1-saturate(n.z),2.6); lit+=mix(base,float3(1),.35)*edge*(.22+.75*saturate(dot(n,rim)+.25))*hh*.8;
        float spec=pow(max(0.0,dot(normalize(T+n*.3),normalize(key+float3(0,0,1)))),14.0); lit+=spec*.10*hh*sh;
        float al=dens*.62; if(hgt<.12) al=1; col+=(1-a)*al*lit; a+=(1-a)*al;
      }
    }
    p.z-=min(stepLen,max(e,.0012));
  }
  col+=(1-a)*backdrop(uv,v);
  acc[id.y*P.size+id.x]+=float4(col,1);
}
