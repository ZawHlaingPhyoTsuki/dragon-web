Texture2D<float4> Scene : register(t8);
Texture2D<float> ZBuffer : register(t9);
Texture2D<float4> Haze : register(t10);
Texture2D<float4> Bright : register(t11);
Texture2D<float4> Wide : register(t12);

float density(float3 p,float detail){
    float3 pos=p-float3(TIME*2.34,TIME*.39,TIME*.63);
    float4 shape=Vapor.SampleLevel(Repeat,pos*float3(.00057,.00098,.00062),0);
    float4 billow=Vapor.SampleLevel(Repeat,pos*.00218+shape.g*.124,0);
    float4 curls=Vapor.SampleLevel(Repeat,pos*.00712+billow.x*.082,0);
    float3 localP=p-float3(0,340,1698);
    float wetCore=exp(-sq(localP.x/258)-sq(localP.z/238));
    float3 curlP=pos+9.3*(curls.rgb-.5)+float3(TIME*.736,TIME*.183,0);
    float4 drift=Vapor.SampleLevel(Repeat,curlP*.0241,0);
    float bank=exp(-sq(localP.x/572)-sq(localP.z/402));
    float farCloud=ease(1120,2230,length(p.xz-float2(20,1620)));
    float gap=ease(1720,2630,p.z)*ease(4590,3530,p.z)*ease(1740,650,abs(p.x-260));
    float base=324+194*(shape.a-.5)+74*(billow.a-.5)+86*sin(p.x*.00158+.42);
    float vary=(shape.x-.5)*.798+(billow.x-.5)*.426+(curls.x-.5)*(.184*detail);
    float layer=1-abs(p.y-base)/(84+136*shape.y+63*bank);
    float d=(.512+.33*bank+.076*farCloud-.126*gap)+vary+.27*layer-.765;
    // A coarse sheet dissolves into travelling billows, threads, and pockets
    // of clear air near the saddle through the mountain pass.
    float threads=.68*(billow.g-.5)+.943*(curls.g-.5)+.586*(drift.r-.5);
    float front=sin(p.y*.051+p.z*.022+curls.r*4.3+TIME*.35);
    d+=wetCore*(threads-.158+.069*front);
    d+=.149*(drift.g-.5)*detail;
    float3 to=p-BEAST;
    float trail=dot(to,AHEAD);
    float radial=length(to-AHEAD*trail);
    d-=ease(17.6,4.2,radial+(drift.r-.5)*8)*ease(6,-3,trail)*ease(-48,-15,trail)*.129*WIND;
    d-=.32*(1-ease(128,226,p.y))+.25*ease(518,651,p.y);
    return sat(4.17*d);
}
// The clouds are volumes in world space. The ray terminates on mountains and the rider.
float4 Clouds(Quad i):SV_Target{
    float3 ray=viewRay(i.uv);float dist=eyeZ(ZBuffer.SampleLevel(PointClamp,i.uv,0))*length(ray);
    float3 dir=normalize(ray);
    float ta=(128-EYE.y)/(abs(dir.y)<.0001?.0001:dir.y);
    float tb=(687-EYE.y)/(abs(dir.y)<.0001?.0001:dir.y);
    float lo=max(min(ta,tb),0),hi=min(max(ta,tb),min(dist,7200));
    float3 col=0;float tr=1;
    if(hi>lo){
        float spread=hi-lo;
        float stride=clamp(spread*(MASTER>.5?.0075:lerp(.0209,.0145,ULTRA)),MASTER>.5?1.21:2.41,MASTER>.5?48:lerp(122,86,ULTRA));
        float t=lo+stride*frac(igrain(i.pos.xy)+JITTER.x+.61);
        float mu=saturate(dot(dir,SUN));
        float3 light=float3(1.62,1.26,.781)+float3(1.76,.898,.248)*pow(mu,9)+float3(7,4.16,1.7)*pow(mu,69);
        [loop]for(int j=0;j<154;j++){
            if(t>hi||tr<.012)break;
            float3 p=EYE+dir*t;
            float d=density(p,1);
            if(d>.001){
                float occ=density(p+SUN*23,.46)*1.56+density(p+SUN*72,.23)*1.15+density(p+SUN*157,0)*.93;
                [branch]if(MASTER>.5||ULTRA>.5)occ+=density(p+SUN*253,0)*.61;
                float soft=density(p+float3(0,34,0),.48);
                float close=ease(362,23,t);
                float cavity=density(p+SUN*8.18,.93);
                float rim=saturate(1-cavity*.96)*close;
                float refill=(.46+.54*ease(.23,.89,d))*saturate(1-soft);
                float3 ambient=lerp(float3(.036,.081,.161),float3(.267,.417,.633),ease(202,517,p.y))*(1-.48*soft);
                ambient*=.84+.26*refill+.24*(1-cavity);
                float skin=ease(.85,.06,d)*exp(-occ*2.43);
                float3 shade=ambient+light*(.034+exp(-occ*1.69)*(1.25-.31*d));
                shade+=skin*(.39+pow(mu,12)*1.04)*float3(2.02,1.02,.406);
                shade+=float3(.163,.072,.032)*exp(-occ*.53)*ease(413,245,p.y);
                shade+=float3(.448,.477,.492)*rim*(.16+.69*refill+.037*mu);
                shade+=light*rim*rim*.131*(.49+.69*refill);
                shade=lerp(shade,lerp(float3(.605,.674,.71),float3(.93,.711,.432),pow(mu,3)),1-exp(-t*.000222));
                float alpha=1-exp(-stride*.0254*d);
                col+=tr*alpha*shade;
                tr*=1-alpha;
            }
            t+=stride;
        }
    }
    return float4(col,tr);
}
float shadowSun(float3 p){
    float3 a=sunUV(p,C[12]),b=sunUV(p,C[13]);
    float first=S1.SampleCmpLevelZero(ShadowTap,a.xy,a.z-.00014);
    float distant=S2.SampleCmpLevelZero(ShadowTap,b.xy,b.z-.00021);
    return lerp(first,distant,border(a));
}
float contact(float2 uv,float z,float seed){
    float hits=0;
    float rad=clamp(1.6*530/(z*TANF),2,39);
    float phi=seed*6.2832;
    float s,c;sincos(phi,s,c);
    float2 u=float2(s,c);
    [unroll]for(int j=0;j<7;j++){
        u=mul(u,float2x2(-.73737,.67549,-.67549,-.73737));
        float r=(j+.8)/7;
        float test=eyeZ(ZBuffer.SampleLevel(PointClamp,uv+u*r*rad*PIXEL,0));
        float delta=z-test;
        hits+=ease(.008+.00048*z,.089+.0028*z,delta)*ease(2.6+.0031*z,.21,delta);
    }
    return 1-.066*hits;
}
float4 Atmosphere(Quad i):SV_Target{
    float2 uv=i.uv;
    float raw=ZBuffer.SampleLevel(PointClamp,uv,0);
    float3 ray=viewRay(uv),dir=normalize(ray);
    float dist=eyeZ(raw)*length(ray);
    float3 p=EYE+dir*dist;
    float3 air=sky(dir);
    float3 color=Scene.SampleLevel(PointClamp,uv,0).rgb;
    float seed=frac(igrain(i.pos.xy)+.723+JITTER.y);
    float cosSun=saturate(dot(dir,SUN));
    if(raw<.9999997){
        color*=contact(uv,eyeZ(raw),seed);
        float ground=exp(-max(0,p.y+EYE.y)*.0012);
        float bank=Vapor.SampleLevel(Repeat,(p+float3(TIME*1.88,0,0))*float3(.00037,.0015,.00037),0).r;
        float mist=ease(190,2,p.y)*ease(260,1150,dist);
        float localFog=ease(820,986,EYE.z)*ease(1700,1518,EYE.z)*ease(281,71,abs(EYE.x))*ease(190,23,EYE.y);
        float depth=dist*(.000112+.000336*ground+localFog*.00139)+mist*(.046+.29*bank);
        float ridge=ease(460,1790,dist)*ease(1140,370,p.y);
        float sheet=ease(.31,.66,bank)*ease(57,210,dist)*exp(-abs(p.y-64)*.0089);
        depth+=sheet*(.166+.19*localFog)+.091*ridge;
        float3 extinction=exp(-float3(1,.905,.833)*depth);
        float3 horizon=lerp(float3(.112,.287,.464),float3(.64,.471,.312),pow(cosSun,4.93));
        horizon=lerp(horizon,air,ease(1600,10350,dist)*.8);
        horizon=lerp(horizon,float3(.109,.278,.361)+float3(.091,.128,.14)*cosSun,localFog*.857);
        color=lerp(horizon,color,extinction);
    }else color=air;
    float woodland=ease(435,637,EYE.z)*ease(966,854,EYE.z)*ease(126,26,abs(EYE.x))*ease(66,15,EYE.y);
    float chasm=ease(787,967,EYE.z)*ease(1660,1428,EYE.z)*ease(126,36,abs(EYE.x))*ease(161,21,EYE.y);
    // Stratified integration through the actual shadow maps. Broken clouds
    // project a second penumbra outside the range of the foreground map.
    float valley=ease(270,44,EYE.y)*ease(2100,490,length(EYE.xz-float2(0,620)));
    float thick=sat(woodland+chasm);
    float shaftLen=min(dist,lerp(1340,219,thick));
    float3 sc=0;
    float sight=0,gleam=0,veils=0;
    float3 axis=lerp(normalize(float3(.74,.92,.437)),normalize(float3(-.582,1,.358)),chasm);
    int steps=MASTER>.5?24:(ULTRA>.5?14:10);
    float inv=1./steps;
    [loop]for(int k=0;k<steps;k++){
        float u=(k+seed)*inv;
        float weights=(.47+1.06*u);
        float travel=u*(.47+.53*u)*shaftLen;
        float3 pt=EYE+dir*travel;
        float shade=shadowSun(pt);
        float nearGround=exp(-max(0,pt.y-15)*.00316);
        float open=canopyLight(pt);
        float warm=shade*(.19+.81*open);
        sight+=warm*nearGround*weights;
        float mist=ease(131,5,pt.y)*ease(7,45,travel);
        veils+=weights*mist*shade*(.072+.89*open);
        [branch]if(thick>.005){
            float ceiling=lerp(24,92,chasm);
            float2 source=pt.xz+axis.xz*(ceiling-pt.y)/axis.y;
            float2 uv0=source*lerp(.0082,.0034,chasm)+float2(.321,.681);
            float4 gap=noise0(uv0-TIME*float2(.00074,.00042));
            float shafts=ease(.508,.649,.44*gap.g+.51*gap.r+.05*gap.b);
            float ray=ease(ceiling,ceiling*.72,pt.y)*ease(2,14,travel);
            gleam+=ray*shafts*(.69+.56*shade)*exp(-travel*.014)*weights;
        }
    }
    float low=1-exp(-shaftLen*.00156);
    float sunlit=sight*inv;
    float scattering=(.12+.96*pow(cosSun,8.5))*low;
    sc+=float3(1.39,.766,.259)*sunlit*scattering;
    sc+=veils*inv*low*(float3(.42,.293,.149)*valley+float3(.068,.21,.25)*chasm);
    sc+=(float3(1.55,.685,.128)*woodland+float3(.451,.736,.927)*chasm)*sunlit*(.24+.73*pow(cosSun,6))*(1-exp(-shaftLen*.005));
    float shaft=gleam*inv*min(3.17,shaftLen*.014);
    float3 pool=float3(2.91,1.29,.198)*woodland+float3(.612,1.317,1.48)*chasm;
    sc+=pool*shaft*(.787+.43*pow(cosSun,5));
    sc+=float3(.066,.029,.005)*woodland*ease(3,58,dist)*ease(59,19,p.y);
    color+=sc;
    float4 cloud=Haze.SampleLevel(Clamp,uv,0);
    float above=ease(365,571,EYE.y);
    color*=lerp(float3(1,1,1),float3(1.132,1,.863),above);
    color=color*cloud.a+cloud.rgb;
    return float4(color,1);
}
float4 Bloom(Quad i):SV_Target{
    float2 step=PIXEL*C[14].xy;
    float3 c=0;
    [unroll]for(int j=-5;j<=5;j++){
        float3 a=Scene.SampleLevel(Clamp,i.uv+step*j,0).rgb;
        if(C[14].z>0)a=max(0,a-.73)*.82;
        c+=min(a,7)*exp(-.122*j*j);
    }
    return float4(c*.198,1);
}
float3 curve(float3 rgb){
    float3 x=max(0,rgb*.927-.0086);
    float3 y=x*(2.07*x+.037)/(x*(2.059*x+.624)+.159);
    return sat(1)*saturate(y);
}
float4 Grade(Quad i):SV_Target{
    float2 uv=i.uv;
    float3 c=Scene.SampleLevel(Clamp,uv,0).rgb;
    // Lens focused at the rider. Reject foreground depth across the
    // silhouette, leave common flying distances in focus and keep a narrow
    // circle of confusion at the horizon.
    [branch]if(C[20].z>.5&&CALM<.5){
        float z=eyeZ(ZBuffer.SampleLevel(PointClamp,uv,0));
        float coc=clamp((C[20].y/z-1)*1.61,-1.29,6.2);
        if(abs(coc)>.48){
            float golden=6.283185*(igrain(i.pos.xy)+JITTER.y);
            float2 tap=float2(sin(golden),cos(golden));
            float total=1;float3 soft=c;
            [unroll]for(int k=0;k<7;k++){
                float2 q=uv+tap*PIXEL*abs(coc)*sqrt((k+.78)/7);
                float range=eyeZ(ZBuffer.SampleLevel(PointClamp,q,0));
                float weight=1-ease(.37,.77,abs(z-range)/max(z,range));
                float3 n=Scene.SampleLevel(Clamp,q,0).rgb;
                weight*=1+min(1.56,dot(n,float3(.2,.26,.052)));
                soft+=n*weight;total+=weight;
                tap=mul(tap,float2x2(-.73737,.67549,-.67549,-.73737));
            }
            c=lerp(c,soft/total,ease(.48,1.54,abs(coc))*(coc>0?.96:.62));
        }
    }
    float3 glow=Bright.SampleLevel(Clamp,uv,0).rgb*.15+Wide.SampleLevel(Clamp,uv,0).rgb*.23;
    float summit=ease(271,551,EYE.y);
    float mu=saturate(dot(normalize(viewRay(uv)),SUN));
    float3 beam=pow(mu,6)*float3(.098,.047,.013)*summit;
    c+=glow*(.96+summit*.37)+beam;
    float sky=ease(500,649,EYE.y);
    float nearWater=ease(158,14,EYE.y)*ease(839,994,EYE.z)*ease(1690,1480,EYE.z)*ease(245,81,abs(EYE.x));
    c*=lerp(float3(1.004,1.021,1.052),float3(1.049,.996,.938),sky);
    c*=lerp(float3(1,1,1),float3(.944,1.073,1.16),nearWater);
    float3 sheen=Wide.SampleLevel(Clamp,uv+float2(.062,0),0).rgb+
        Wide.SampleLevel(Clamp,uv-float2(.062,0),0).rgb;
    c+=max(0,sheen-.162)*float3(.048,.029,.012);
    float v=dot(uv-.5,uv-.5);
    c*=1-.69*v;
    c=curve(c);
    c=lerp(dot(c,float3(.22,.68,.10)).xxx,c,1.032);
    c=pow(saturate(c),float3(.486,.478,.462));
    float3 deep=float3(.009,.031,.057);
    c=c*float3(1.012,1.003,.993)+deep*sq(1-sat(c.g*1.26));
    float value=dot(c,float3(.246,.66,.094));
    c+=.042*(c-.46)*ease(.025,.26,value)*ease(1,.79,value);
    c=lerp(c,value.xxx,.098*ease(.79,.986,value));
    c+=float3(.018,.006,-.013)*ease(.46,.88,c.r);
    return float4(saturate(c),1);
}
float luma(float3 c){return dot(c,float3(.299,.587,.114));}
float4 Finish(Quad i):SV_Target{
    float2 uv=i.uv;
    float3 c=Scene.SampleLevel(Clamp,uv,0).rgb;
    float3 a=Scene.SampleLevel(Clamp,uv-PIXEL,0).rgb;
    float3 b=Scene.SampleLevel(Clamp,uv+PIXEL*float2(1,-1),0).rgb;
    float3 d=Scene.SampleLevel(Clamp,uv+PIXEL*float2(-1,1),0).rgb;
    float3 e=Scene.SampleLevel(Clamp,uv+PIXEL,0).rgb;
    float4 lum=float4(luma(a),luma(b),luma(d),luma(e));
    float lo=min(min(lum.x,lum.w),min(lum.y,lum.z)),hi=max(max(lum.x,lum.w),max(lum.y,lum.z));
    float2 v=float2(lum.z+lum.w-lum.x-lum.y,lum.x+lum.z-lum.y-lum.w);
    v=clamp(v/(min(abs(v.x),abs(v.y))+max(.013,.03*dot(lum,1))),-5,5)*PIXEL;
    float3 aa=.5*(Scene.SampleLevel(Clamp,uv+v*.176,0).rgb+Scene.SampleLevel(Clamp,uv-v*.176,0).rgb);
    float3 alt=.5*aa+.25*(Scene.SampleLevel(Clamp,uv+v*.5,0).rgb+Scene.SampleLevel(Clamp,uv-v*.5,0).rgb);
    aa=(luma(alt)<lo||luma(alt)>hi)?aa:alt;
    c=lerp(c,aa,.8*ease(.053,.28,hi-lo));
    c+=(hash(i.pos.xy+frac(TIME)*131)-.5)*.009;
    return float4(c,1);
}
float4 Accumulate(Quad i):SV_Target{
    float3 c=Scene.SampleLevel(PointClamp,i.uv,0).rgb;
    return float4(c*c,C[19].x);
}
float4 Expose(Quad i):SV_Target{
    float3 c=Scene.SampleLevel(PointClamp,i.uv,0).rgb;
    float3 neighbors=Scene.SampleLevel(Clamp,i.uv+PIXEL*float2(-1,0),0).rgb+
               Scene.SampleLevel(Clamp,i.uv+PIXEL*float2(1,0),0).rgb+
               Scene.SampleLevel(Clamp,i.uv+PIXEL*float2(0,-1),0).rgb+
               Scene.SampleLevel(Clamp,i.uv+PIXEL*float2(0,1),0).rgb;
    c+=clamp((c-neighbors*.25)*.2,-.014,.014);
    return float4(sqrt(saturate(c))+(hash(i.pos.xy+frac(TIME)*131)-.5)*.008,1);
}

// Visibility test target. Red records the animated mesh, green geometry too
// close to the camera, blue an obstruction ahead of the sternum.
float4 Audit(Quad i):SV_Target{
    float z=eyeZ(ZBuffer.SampleLevel(PointClamp,i.uv,0));
    float a=Scene.SampleLevel(PointClamp,i.uv,0).a;
    float id=abs(a-.5625)<.0001;
    float block=saturate((distance(EYE,BEAST)-5-z)*.39)*(1-id);
    return float4(id,ease(4.3,1.2,z),block,1);
}