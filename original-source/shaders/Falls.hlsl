struct Vertex{float4 p:TEXCOORD0;float4 n:TEXCOORD1;float4 col:TEXCOORD2;float4 uv:TEXCOORD3;};
struct Drop{float4 pos:SV_Position;float4 uv:TEXCOORD0;float3 p:TEXCOORD1;float layer:TEXCOORD2;};
Drop Pour(Vertex v){
    Drop o;
    float wave=sin(v.uv.y*15-TIME*5+v.uv.w);
    o.p=v.p.xyz+.24*v.n.xyz*wave;
    o.pos=clipPos(o.p);
    o.uv=v.uv;o.layer=v.col.w;
    return o;
}
float4 Current(Drop d):SV_Target{
    if(C[15].x>.5&&d.p.y<-.16)discard;
    float v=d.uv.y;
    float u=d.uv.w*.016+d.layer*.434;
    float speed=sqrt(4.91/d.uv.z);
    float flow=v-TIME*speed;
    float4 variation=field(float2(.239*u+.072*d.layer,.053*v));
    float4 current=field(float2(.672*u+variation.y*.11,.106*flow));
    u+=v*(.106*current.g-.049);
    float flutter=.087*sin(d.uv.w*.712+4*flow)+.046*cos(16.44*flow+d.uv.w*1.34);
    u+=flutter*v*v*.115;
    float4 stripes=field(float2(u*.527,.076*v+d.layer*.134));
    float4 billow=field(float2(u+.035*stripes.g,.157*flow));
    float4 spray=field(float2(u*2.58+.028*billow.g,.41*flow));
    float center=abs(d.uv.x-.5)*2;
    float stream=ease(1,.72,center+.13*(billow.y-.44));
    float shape=(.354*stripes.r+.214*billow.g+.155*spray.g+.073*spray.a+.16*current.r+.044*variation.g)*stream;
    clip(shape-(.327+.061*d.layer+.054*v));
    float sheen=ease(.132,.78,shape);
    float3 up=float3(.1,.8,-.32);
    float3 fade=float3(.48,1,-.51)*(5.21+3.48*billow.y);
    float light=sunShadow(d.p,up)*.58;
    light+=.21*sunShadow(d.p+fade,up)+.21*sunShadow(d.p-fade,up);
    light=light*.65+.143+.086*billow.r;
    float body=ease(.264,.683,shape+.46*(billow.r-.38)+.28*(spray.b-.53));
    float3 a=lerp(float3(.025,.147,.173),float3(.79,.87,.91),lerp(sheen,body,.823));
    float foam=pow(saturate((billow.r-.28)*1.92),2.3)*.435+ease(.64,1,v)*.36;
    a=lerp(a,float3(1,1.067,1.085),foam);
    a*=.663+.386*stripes.b+.244*spray.a+.27*(spray.g-.37);
    a*=float3(.379,.573,.687)+light*float3(.935,.68,.295);
    a+=float3(.066,.082,.083)*ease(.49,.59,billow.g)*ease(.3,.83,v);
    float ribbon=ease(.415,.681,.69*variation.r+.283*current.g+.1*spray.y);
    float4 drop=field(float2(u*6.93+.066*billow.x,.74*flow));
    float streak=ease(.482,.719,dot(drop.rg,float2(.73,.27)));
    float beads=ease(.381,.742,drop.z+.33*(current.g-.514));
    a*=.391+.61*ribbon+.187*current.g;
    a+=float3(.321,.487,.499)*streak*(.23+.547*beads+.393*spray.x)*(.516+light);
    a+=float3(.432,.519,.581)*ease(.356,.887,billow.g+drop.r*.21)*ease(.48,.848,v);
    return float4(a,1);
}
struct Seed{float4 p:TEXCOORD0;float4 n:TEXCOORD1;float4 seed:TEXCOORD2;};
struct Puff{float4 pos:SV_Position;float2 uv:TEXCOORD0;float3 p:TEXCOORD1;float4 noise:TEXCOORD2;};
Puff Spray(Seed v,uint id:SV_VertexID){
    Puff a;
    uint j=id%6;float2 q=float2(j==1||j==2||j==4,j==2||j==4||j==5)*2-1;
    float3 p=v.p.xyz;
    float f=frac(v.seed.x+TIME*(.17+.28*v.seed.y));
    float radius=v.p.w*(.65+.85*f);
    if(v.seed.w<.5){
        p+=v.n.xyz*f*4;
        p.y=.172+.183*v.seed.z;
        p+=float3(q.x,0,q.y)*radius;
    }else{
        p+=v.n.xyz*f*6.42;
        p.y+=f*(3+8*v.seed.y);
        p+=radius*(q.x*RIGHT+q.y*UP);
    }
    if(v.seed.w>1.5){
        float time=frac(TIME*(.473+v.seed.y*.579)+v.seed.x);
        f=time;
        p=v.p.xyz+v.n.xyz*time*(3.16+8.46*v.seed.z);
        p.y+=(8.1+23.5*v.seed.y)*time*(1-time);
        p+=v.p.w*(RIGHT*q.x+UP*q.y*(.88+2*abs(.5-time)));
    }
    a.pos=clipPos(p);a.p=p;a.uv=q;
    a.noise=float4(f,v.seed.z,v.seed.w,v.seed.y);
    return a;
}
float4 SprayLight(Puff v):SV_Target{
    float4 n=field(v.uv*.134+float2(v.noise.g,.863*v.noise.g+.081*v.noise.x));
    float dist=length(v.uv)+(n.g-.516)*.38;
    float b=ease(1,.12,dist)*sin(v.noise.x*3.14159);
    if(v.noise.z>1.5){
        return float4(float3(.997,1.42,1.61)*(.71+v.noise.w),b*.813);
    }
    float foam=lerp(.73,.106,v.noise.z);
    float alpha=b*foam*(.29+n.r+.32*n.a);
    float sh=sunShadow(v.p,float3(0,1,0));
    return float4(float3(.597,.772,.877)+float3(.81,.612,.314)*sh,alpha);
}