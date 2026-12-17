cbuffer Frame : register(b0){float4 C[128];}
SamplerState Repeat : register(s0);
SamplerState Clamp : register(s1);
SamplerState PointClamp : register(s2);
SamplerComparisonState ShadowTap : register(s3);
Texture2D<float4> Field : register(t0);
Texture3D<float4> Vapor : register(t1);
Texture2D<float> S0 : register(t2);
Texture2D<float> S1 : register(t3);
Texture2D<float> S2 : register(t4);
#define EYE C[0].xyz
#define TIME C[0].w
#define RIGHT C[1].xyz
#define UP C[2].xyz
#define LOOK C[3].xyz
#define TANF C[1].w
#define SUN C[4].xyz
#define SX C[5].xyz
#define SY C[6].xyz
#define BEAST C[7].xyz
#define WIND C[7].w
#define AHEAD C[8].xyz
#define BANK C[8].w
#define ULTRA C[18].z
#define CALM C[18].w
#define MASTER C[18].y
#define PASS C[9].x
#define JITTER C[9].yz
#define EDGE .32
#define FAR 24500.
#define PIXEL float2(1./1920.,1./1080.)
#define RATIO (16./9.)
struct Quad {float4 pos:SV_Position;float2 uv:TEXCOORD0;};
Quad Panel(uint id:SV_VertexID) {
    Quad o;o.uv=float2((id<<1)&2,id&2);
    o.pos=float4(o.uv*float2(2,-2)+float2(-1,1),0,1);
    return o;
}
float sq(float x){return x*x;}
float sat(float x){return saturate(x);}
float3 sqr(float3 x){return x*x;}
float ease(float a,float b,float x){float f=saturate((x-a)/(b-a));return f*f*(3-2*f);}
float hash(float2 p){float3 h=frac(float3(p.xyx)*.1031);h+=dot(h,h.yzx+33.33);return frac((h.x+h.y)*h.z);}
float igrain(float2 p){return frac(52.982189*frac(.06711056*p.x+.00583715*p.y));}
float eyeZ(float raw){return (FAR*EDGE)/(FAR-raw*(FAR-EDGE));}
float3 viewRay(float2 uv){float2 d=(uv-.5-JITTER*PIXEL)*float2(2*RATIO,-2)*TANF;return LOOK+d.x*RIGHT+d.y*UP;}
float4 clipPos(float3 world){
    float3 delta=world-EYE;
    float z=dot(delta,LOOK);
    float2 q=float2(dot(delta,RIGHT)/RATIO,dot(delta,UP))/TANF;
    return float4(q+JITTER*PIXEL*float2(2,-2)*z,(z-EDGE)*(FAR/(FAR-EDGE)),z);
}
float4 sunSpace(float3 p,float4 center){
    float3 delta=p-center.xyz;
    return float4(dot(delta,SX)/center.w,dot(delta,SY)/center.w,.55-dot(delta,SUN)/max(272.,center.w*4.1),1);
}
float4 position(float3 world){
    if(PASS<.5)return clipPos(world);
    return sunSpace(world,C[10+(int)PASS]);
}
float3 sunUV(float3 p,float4 center){float3 q=sunSpace(p,center).xyz;return float3(q.xy*float2(.5,-.5)+.5,q.z);}
float pcf(Texture2D<float> tex,float3 q,float pixelSize) {
    float3 s=float3(pixelSize*.65,pixelSize*.65,0);
    return (tex.SampleCmpLevelZero(ShadowTap,q.xy+s.xy,q.z)+tex.SampleCmpLevelZero(ShadowTap,q.xy-s.xy,q.z)
        +tex.SampleCmpLevelZero(ShadowTap,q.xy+float2(s.x,-s.y),q.z)+tex.SampleCmpLevelZero(ShadowTap,q.xy+float2(-s.x,s.y),q.z))*.25;
}
float border(float3 p){float2 v=abs(p.xy-.5);return ease(.406,.495,max(v.x,v.y));}
float sunShadow(float3 p,float3 n){
    float3 a=sunUV(p+n*.04+SUN*.028,C[11]);
    float3 b=sunUV(p+n*.26+SUN*.22,C[12]);
    float3 c=sunUV(p+n*1.64+SUN*.91,C[13]);
    float t=border(a),f=border(b);
    float sh=1;
    if(f>0)sh=lerp(pcf(S2,c,1./3072.),1,.382+.618*border(c));
    if(t>0&&f<1)sh=lerp(lerp(.152,1,pcf(S1,b,1./2048.)),sh,f);
    if(t<1)sh=lerp(pcf(S0,a,1./2048.),sh,t);
    return sh;
}
float4 field(float2 uv){return Field.Sample(Repeat,uv);}
float4 noise0(float2 uv){return Field.SampleLevel(Repeat,uv,0);}
// The same wind-sheared opening in the upper clouds modulates the sun
// on the mountains, in the mist, through the canopy and on the river.
float canopyLight(float3 p){
    float2 x=(p.xz-SUN.xz*p.y/SUN.y)*float2(.00026,.00021)+float2(.423-TIME*.00042,.143);
    float4 a=noise0(x);
    return ease(.349,.605,a.x*.82+a.y*.18);
}
float3 skyBase(float3 rd){
    float mu=saturate(dot(rd,SUN)),y=saturate(rd.y);
    float3 blue=lerp(float3(.172,.448,.661),float3(.015,.068,.186),pow(y,.762));
    float3 horizon=lerp(float3(.873,1.085,1.22),float3(2.34,1.167,.443),pow(mu,4.2));
    float3 col=lerp(horizon,blue,1-exp(-y*7.91));
    col+=float3(1,.454,.163)*(pow(mu,9)*.52+pow(mu,88)*1.95+pow(mu,670)*3.13);
    return col;
}
// Long cirrus above broken, backlit rolls of altocumulus. Shape and 
// self-occlusion use the same displaced field in sun space.
float3 sky(float3 rd){
    float3 col=skyBase(rd);
    float mu=sat(dot(rd,SUN));
    float2 h=rd.xz/(max(rd.y,.004)+.134);
    float2 uv=mul(h,float2x2(.839,.544,-.544,.839));
    float4 wind=noise0(uv*.057+float2(.624,.43)-TIME*.00074);
    float2 thread=uv*float2(.054,.215)+wind.r*.069+float2(-.00237*TIME,.58);
    float4 ice=noise0(thread);
    float w=ease(.416,.694,.28*wind.g+.55*ice.r+.17*ice.g)*ease(.038,.245,rd.y);
    col=lerp(col,float3(1.23,1.32,1.37)+float3(1.88,.916,.301)*pow(mu,6),w*.58);
    float2 st=h*float2(.178,.105)+float2(.693,.312)-TIME*float2(.0013,.00029);
    float4 curl=noise0(st*2.87+wind.r*.32);
    float2 warp=(curl.xy-.5)*.045+(ice.r-.5)*.043;
    float4 body=noise0(st+warp);
    float4 lit=noise0(st+warp+(SUN.xz-rd.xz)*.026+float2(-.001,.003));
    float f=.63*body.x+.18*body.y+.097*curl.g+.093*wind.x;
    float shade=f-.68*lit.x-.21*lit.y-.11*curl.x;
    float density=ease(.472,.57,f+rd.y*.054)*ease(.04,.173,rd.y)*(1-.91*pow(mu,126));
    float3 base=lerp(float3(.12,.226,.337),float3(.54,.631,.734),sat(1.28-f));
    float sunlit=sat(.37+4.75*shade-3.21*(f-.578));
    float3 gold=lerp(float3(1.4,1.53,1.68),float3(4.58,2.25,.831),pow(mu,6));
    float3 cloud=base*(.84+.24*curl.g)+gold*(.042+.87*sunlit*sunlit);
    cloud+=float3(.87,.461,.188)*pow(mu,9)*(.79+.89*sunlit);
    col=lerp(col,cloud,density*.943);
    return col+float3(34,24,12)*ease(.99968,.99983,mu);
}
