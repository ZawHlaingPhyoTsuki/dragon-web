struct Crane{
    float4 p:TEXCOORD0;float4 n:TEXCOORD1;float4 c:TEXCOORD2;float4 uv:TEXCOORD3;
    float4 at:TEXCOORD4;float4 color:TEXCOORD5;float4 seed:TEXCOORD6;
};
struct Feather{float4 pos:SV_Position;float3 p:TEXCOORD0;float3 n:TEXCOORD1;float3 c:TEXCOORD2;};
Feather Soar(Crane v){
    Feather f;
    float3 p=v.p.xyz,n=v.n.xyz;
    float x=abs(p.x);
    if(v.p.w>1.5){
        float lift=.18+sin(v.seed.x)*v.seed.y*.894;
        float wrist=.009+sin(v.seed.x-.74)*v.seed.y*.89;
        float sweep=.77*v.seed.y*cos(v.seed.x-.317);
        float a=min(.873,x),b=max(0,x-.873);
        p.x=sign(p.x)*(a*cos(lift)+b*cos(wrist));
        p.y+=a*sin(lift)+b*sin(wrist);
        p.z+=.2*sweep*x;
        n.x-=sin(lerp(lift,wrist,ease(.6,1.12,x)))*sign(p.x);
    }
    p.y+=p.x*v.seed.w+p.z*v.seed.z+.116*v.seed.y*cos(v.seed.x);
    float2 r=float2(cos(v.color.w),-sin(v.color.w));
    float2 front=float2(-r.y,r.x);
    p.xz=p.x*r+p.z*front;n.xz=n.x*r+n.z*front;
    f.p=v.at.xyz+p*v.at.w;
    f.pos=position(f.p);
    f.n=n;f.c=sqr(v.c.rgb*v.color.rgb);
    return f;
}
float4 Eider(Feather f):SV_Target{
    float3 n=normalize(f.n);if(dot(n,EYE-f.p)<0)n=-n;
    float sh=sunShadow(f.p,n);
    float3 lit=float3(.16,.188,.224)+.21*n.y+float3(1.964,1.41,.846)*sh*(.08+sat(dot(n,SUN)));
    return float4(f.c*max(lit,.042),1);
}