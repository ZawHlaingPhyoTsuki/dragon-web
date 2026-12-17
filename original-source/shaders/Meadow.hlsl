Texture2D<float4> Stems:register(t5);
struct Sprig{float4 root:TEXCOORD0;float4 tint:TEXCOORD1;float4 seed:TEXCOORD2;};
struct Herb{
    float4 pos:SV_Position;float3 w:TEXCOORD0;float2 uv:TEXCOORD1;float4 col:TEXCOORD2;float4 sun:TEXCOORD3;
};
float2 corner(uint n){
    n=n%6;
    return float2(n==1||n==2||n==4,n==2||n==4||n==5);
}
Herb Bent(Sprig i,uint id:SV_VertexID){
    Herb a;
    float3 root=i.root.xyz;
    float3 seed=i.seed.xyz;
    float2 v=corner(id);
    float dist=length(root-EYE);
    float far=ease(222,92,dist+seed.x*31);
    float f=id>=12?ease(42,23,dist):id>=6?ease(99,53,dist):far;
    float width=(1.36+seed.x*.56)*(.93+.31*ease(26,103,dist));
    float angle=i.tint.a+floor(id/6)*2.093;
    float2 side=float2(sin(angle),cos(angle));
    side=normalize(side+RIGHT.xz*sign(dot(side,RIGHT.xz))*ease(12,48,dist)*.4);
    float q=v.y;
    float height=i.root.w;
    float2 pos=root.xz+side*(v.x-.5)*width*ease(0,.31,f);
    float phase=dot(root.xz,float2(.36,.141))-TIME*2.49;
    float ripple=sin(phase+.87*sin(.154*root.x+TIME*.832))*.18+.097*cos(phase*2.41+root.z*.308);
    float gust=.5+.5*sin(phase*.454+.73*sin(root.z*.19+TIME*.394)+seed.z*.246);
    float crestOfWind=gust*gust*gust;
    float sway=.209+ripple+.126*seed.z+.244*crestOfWind+.064*sin(TIME*4.32+angle+root.x);
    float2 delta=root.xz-BEAST.xz;
    float2 heading=normalize(AHEAD.xz+1e-5);
    float2 crossDir=float2(heading.y,-heading.x);
    float trail=dot(delta,heading),off=dot(delta,crossDir);
    float reach=15.8+max(0,-trail)*.174;
    float altitude=ease(15,3,BEAST.y-root.y)*WIND;
    float wake=ease(12,-1.7,trail)*ease(-51,-8,trail)*ease(reach,reach*.29,abs(off))*altitude;
    float front=trail+.054*off*off-5.4+.56*sin(off*1.46);
    float surge=exp(-sq(front*.267))*altitude*ease(19,8,abs(off));
    float pressure=(.5+.5*cos(abs(off)*1.13+.61*trail+.41*sin(.64*off)))*wake;
    float crest=ease(.88,1.2,abs(off)/reach)*ease(1.34,1,abs(off)/reach)*altitude*ease(5,-6,trail)*ease(-51,-12,trail);
    float arc=abs(off)-7.23+trail*.704+.13*sin(root.x*1.11+root.z);
    float bow=altitude*ease(5.27,-2,trail)*ease(-35,-9,trail);
    float roll=exp(-sq(arc*.519))*bow;
    float furrow=exp(-sq((arc+2.37)*.493))*bow;
    float swirl=sin(trail*.38+abs(off)*.39);
    pos+=height*q*f*(roll*.384+furrow*.716)*crossDir*sign(off);
    float2 push=crossDir*sign(off)*(.63+.86*abs(swirl))-heading*.49;
    pos+=q*height*f*(surge*(.56*heading+sign(off)*.26*crossDir)+pressure*.42*crossDir*sign(off));
    pos+=height*q*f*(float2(sway,.105*ripple)+push*wake);
    float y=root.y+q*height*f*max(.21,1-.16*sway-.327*wake-.262*pressure-.25*surge+.189*crest+.44*roll-.24*furrow);
    a.w=float3(pos.x,y,pos.y);
    a.pos=position(a.w);
    a.uv=float2(v.x,1-v.y);
    a.col=float4(i.tint.rgb*(.925+.126*crestOfWind-.184*wake+.243*pressure+.154*surge+.089*crest+.315*roll-.257*furrow),q);
    a.sun=float4(ripple+crestOfWind*.245,wake+roll*2,seed.y+.231*surge,dist);
    return a;
}
float4 GrassMask(Herb i):SV_Target{
    clip(Stems.Sample(Repeat,i.uv).a-.41);return 1;
}
float4 SunGrass(Herb i):SV_Target{
    float far=ease(35,142,i.sun.w);
    float4 sprite=Stems.SampleBias(Clamp,i.uv,-.13-far*1.17);
    clip(sprite.a-lerp(.34,.236,far));
    float q=i.col.a;
    float3 col=sqr(i.col.rgb)*(.79+sprite.r*.41);
    float species=dot(i.col.rgb,float3(.99,.17,-1.18));
    float3 ear=lerp(float3(.387,.324,.113),float3(.88,.726,.462),ease(.14,.79,species));
    col=lerp(col,ear*(.61+.39*sprite.r),sprite.g);
    col*=.78+.34*i.sun.z+.24*i.sun.x+.07*i.sun.y;
    float sh=sunShadow(i.w,float3(0,1,0));
    float3 lighting=float3(.454,.483,.52)*(.74+.26*q);
    float glint=pow(sat(dot(SUN,normalize(i.w-EYE))),5.8);
    lighting+=sh*float3(1.516,1.13,.693)*(.5+.57*q+.38*glint+.25*i.sun.x);
    col*=lighting*lerp(.219,1.02,ease(-.111,.919,q));
    float silver=ease(.51,.96,q)*sprite.g;
    float fleck=ease(.614,.98,i.sun.z)*ease(.04,.42,i.sun.x+.07);
    col*=lerp(float3(.966,.768,.682),float3(.98,.972,.981),q);
    col+=float3(1.379,.887,.241)*sh*silver*(.24+.84*glint)*(.11+fleck*1.67);
    col*=1+far*(.12+.195*q);
    col+=float3(.46,.286,.079)*glint*sh*pow(q,5)*sprite.g;
    return float4(col,1);
}