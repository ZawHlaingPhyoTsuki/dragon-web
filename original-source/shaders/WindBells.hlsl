struct Source{float4 source:TEXCOORD0;float4 color:TEXCOORD1;float4 random:TEXCOORD2;};
struct Motif{float4 pos:SV_Position;float2 xy:TEXCOORD0;float4 color:TEXCOORD1;float2 phase:TEXCOORD2;};
Motif Ember(Source v,uint id:SV_VertexID){
    Motif o;
    float3 p=v.source.xyz;float r=v.source.w;
    float4 seed=v.random;
    float dist=length(EYE-p);
    float phase=TIME*(2.17+seed.y)+seed.z*35.15;
    float3 color=v.color.rgb;
    float bright=1;
    if(seed.w<.5){
        p+=normalize(EYE-p)*r*1.23;
        bright=.278*ease(390,156,dist)*(.95+.11*sin(phase));
        r*=4.87;
    }else if(seed.w<6.5){
        float angle=v.color.a+.37*TIME+.125*sin(seed.y*3.14+TIME*.7);
        float u=cos(angle),h=sin(angle);
        float approach=distance(p,BEAST)/r;
        float reveal=ease(16,5,approach);
        float flush=ease(2.34,.16,approach)*WIND;
        float flight=flush*(.36+seed.x*.74);
        float ring=r*(1+.058*sin(phase)+.044*(seed.x-.5)+flight*.67);
        float high=seed.w==6;
        float back=dot(p-BEAST,AHEAD);
        p+=float3(u,lerp(.617,.79,high)*h,-high*h*.57)*ring;
        p.y+=r*.182*(1-high);
        p.z+=r*((seed.y-.5)*.472-flight);
        color*=lerp(float3(1,.758,.39),float3(1,1,.964),seed.x+flush*.63);
        bright=reveal*(.47+.43*seed.x+.29*sin(phase))*(.76+.78*flush);
        bright*=ease(-13,4,back)*ease(1.6,6,dist);
        bright*=C[40].x>.5?1.56:.736;
        r=(.18+.414*seed.y)*(1+1.21*high+flush*.62);
    }else{
        p+=float3(.56*sin(phase),.67*sin(phase*.63),sin(phase*.27));
        float trail=length(BEAST-p);
        bright=ease(135,70,dist)*ease(8,27,trail)*(.533+.471*sin(phase));
        bright*=C[40].x>.5?1.42:.127;
        r*=2.06;
    }
    uint j=id%6;float2 xy=float2(j==1||j==2||j==4,j==2||j==4||j==5)*2-1;
    p+=r*xy.x*RIGHT+r*xy.y*UP;o.pos=clipPos(p);
    if(bright<.001)o.pos=float4(0,0,-1,1);
    o.color=float4(color,bright);o.xy=xy;o.phase=float2(seed.w,phase);return o;
}
float4 Lantern(Motif a):SV_Target{
    float r=dot(a.xy,a.xy);
    float halo=saturate(1-r);
    float falloff=halo*halo/(1+8*r);
    if(a.phase.x>.5){
        float leaf=abs(a.xy.x+.062*sin(a.phase.y))*1.21+abs(a.xy.y)*.653;
        falloff+=ease(.32,.036,leaf)*4.47;
    }
    return float4(a.color.rgb,a.color.a*falloff);
}