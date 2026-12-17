struct InputV{float4 p:TEXCOORD0;float4 n:TEXCOORD1;float4 col:TEXCOORD2;float4 uv:TEXCOORD3;};
struct Spiral{float4 pos:SV_Position;float4 uv:TEXCOORD0;float3 world:TEXCOORD1;};
Spiral Slip(InputV v){
    Spiral p;
    p.pos=clipPos(v.p.xyz);
    p.world=v.p.xyz;
    p.uv=float4(v.uv.xy,v.n.w,v.col.w);return p;
}
float4 Evaporate(Spiral p):SV_Target{
    float4 n=field(float2(.117*p.uv.x,.86*p.uv.w));
    float edge=p.uv.x-.5+.42*(n.g-.5)*p.uv.y;
    float water=exp(-23*edge*edge)*p.uv.z*(.28+1.145*n.y);
    float a=ease(1.5,7,length(EYE-p.world));
    float sh=sunShadow(p.world,float3(0,1,0));
    float3 c=float3(.74,.818,.867)+float3(1.78,1.251,.67)*sh;
    return float4(c,water*a);
}